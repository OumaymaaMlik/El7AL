import type { Prisma } from '@prisma/client';
import { db } from '../../config/db.js';
import { ARRIVAL_RADIUS_METERS, MissionStatus } from '@el7al/shared';
import { calculateDistanceKm, calculateEtaMinutes } from '../../utils/geo.js';
import { ACTIVATION_FEE_TND, COMMISSION_FEE_TND, endOfBillingWeek } from '../../config/business.js';
import { isBlocked } from '../wallet/wallet.standing.js';
import { publish } from '../../events/domain-events.js';
import { removeProviderGeoLocation } from '../../services/redis.service.js';

type MissionWithUsers = NonNullable<Awaited<ReturnType<typeof loadMission>>>;

function loadMission(missionId: string) {
  return db.mission.findUnique({
    where: { id: missionId },
    include: { client: { include: { user: true } }, provider: { include: { user: true } } },
  });
}

/**
 * Moves a mission one step forward, safely:
 * - only the named participant (the assigned artisan, or the mission's client) may do it;
 * - only from the allowed states, enforced in the UPDATE itself so two taps or two devices cannot both win;
 * - repeating a step that already happened is a harmless no-op (`changed: false`).
 */
async function advance(
  missionId: string,
  userId: string,
  actor: 'PROVIDER' | 'CLIENT',
  from: MissionStatus[],
  to: MissionStatus,
  extra: { startedAt?: Date; completedAt?: Date; declaredAmount?: number } = {},
  /** Runs in the same transaction as the status change, so both happen or neither does. */
  after?: (tx: Prisma.TransactionClient, mission: MissionWithUsers) => Promise<void>,
): Promise<{ mission: MissionWithUsers; changed: boolean }> {
  const mission = await loadMission(missionId);
  if (!mission) throw new Error('Mission not found');

  const allowedUserId = actor === 'PROVIDER' ? mission.provider?.userId : mission.client?.userId;
  if (!allowedUserId || allowedUserId !== userId) {
    throw new Error(
      actor === 'PROVIDER' ? 'Only the assigned artisan can do this.' : 'Only the client of this mission can do this.',
    );
  }
  if (mission.status === to) return { mission, changed: false };

  const moved = await db.$transaction(async (tx) => {
    const result = await tx.mission.updateMany({
      where: { id: missionId, status: { in: from } },
      data: { status: to, ...extra },
    });
    if (result.count === 0) return false;
    if (after) await after(tx, mission);
    return true;
  });
  if (!moved) throw new Error(`Cette étape n'est pas possible quand la mission est « ${mission.status} ».`);

  return { mission: (await loadMission(missionId)) as MissionWithUsers, changed: true };
}

/** Sends a status update (and optional chat line) to the mission room and both participants. */
async function announce(
  mission: MissionWithUsers,
  event: 'mission:status_update' | 'mission:completed',
  payload: Record<string, unknown>,
  chat?: { senderId: string; content: string },
) {
  const message = chat
    ? await db.chatMessage.create({ data: { missionId: mission.id, senderId: chat.senderId, content: chat.content } })
    : undefined;
  await publish('mission.progressed', {
    event,
    mission: {
      id: mission.id,
      clientUserId: mission.client?.user?.id,
      providerUserId: mission.provider?.user?.id,
      providerName: mission.provider?.user?.fullName,
    },
    payload,
    chatMessage: message as unknown as Record<string, unknown> | undefined,
  });
}

export async function startRouteMission(missionId: string, providerUserId: string, position: Position = {}) {
  const { mission, changed } = await advance(
    missionId,
    providerUserId,
    'PROVIDER',
    [MissionStatus.ACCEPTED],
    MissionStatus.EN_ROUTE,
  );
  if (!changed) return { success: true, status: 'EN_ROUTE' };

  // The ETA comes from the artisan's last known position; without one we do not invent a figure.
  let distanceKm: number | undefined;
  let etaMinutes: number | undefined;
  const currentLat = position.lat ?? mission.provider!.currentLat;
  const currentLng = position.lng ?? mission.provider!.currentLng;
  if (currentLat != null && currentLng != null) {
    distanceKm = calculateDistanceKm(currentLat, currentLng, mission.pickupLat, mission.pickupLng);
    etaMinutes = calculateEtaMinutes(distanceKm);
  }
  const text = etaMinutes !== undefined ? `J'arrive dans ${etaMinutes} min` : 'Je suis en route';

  await announce(
    mission,
    'mission:status_update',
    { status: 'EN_ROUTE', etaMinutes, distanceKm, addressText: mission.addressText, message: text },
    { senderId: providerUserId, content: text },
  );
  return { success: true, status: 'EN_ROUTE', etaMinutes, distanceKm };
}

export interface Position {
  lat?: number;
  lng?: number;
}

/**
 * "I am here" is accepted only next to the client: the position the phone sends with it (or the last one it shared)
 * must be within ARRIVAL_RADIUS_METERS of the address. Other callers are left to the checks of `advance`.
 */
async function requireNearClient(missionId: string, providerUserId: string, position: Position) {
  const mission = await loadMission(missionId);
  const waiting: string[] = [MissionStatus.ACCEPTED, MissionStatus.EN_ROUTE];
  if (!mission?.provider || mission.provider.userId !== providerUserId || !waiting.includes(mission.status)) return;
  const lat = position.lat ?? mission.provider.currentLat;
  const lng = position.lng ?? mission.provider.currentLng;
  if (lat == null || lng == null) throw new Error('Activez la localisation pour signaler votre arrivée.');
  const meters = Math.round(calculateDistanceKm(lat, lng, mission.pickupLat, mission.pickupLng) * 1000);
  if (meters <= ARRIVAL_RADIUS_METERS) return;
  const away = meters >= 1000 ? `${(meters / 1000).toFixed(1).replace('.', ',')} km` : `${meters} m`;
  throw new Error(`Vous êtes à ${away} du client. Approchez-vous à moins de ${ARRIVAL_RADIUS_METERS} m.`);
}

export async function arrivedAtMission(missionId: string, providerUserId: string, position: Position = {}) {
  await requireNearClient(missionId, providerUserId, position);
  const { mission, changed } = await advance(
    missionId,
    providerUserId,
    'PROVIDER',
    [MissionStatus.ACCEPTED, MissionStatus.EN_ROUTE],
    MissionStatus.ARRIVED,
  );
  if (changed) {
    await announce(
      mission,
      'mission:status_update',
      { status: 'ARRIVED', message: 'Je suis sur place' },
      { senderId: providerUserId, content: 'Je suis sur place' },
    );
  }
  return { success: true, status: 'ARRIVED' };
}

export async function startWorkMission(missionId: string, providerUserId: string) {
  const { mission, changed } = await advance(
    missionId,
    providerUserId,
    'PROVIDER',
    [MissionStatus.ARRIVED],
    MissionStatus.IN_PROGRESS,
    { startedAt: new Date() },
  );
  if (changed) {
    await announce(
      mission,
      'mission:status_update',
      { status: MissionStatus.IN_PROGRESS, startedAt: mission.startedAt, message: 'Intervention démarrée' },
      { senderId: providerUserId, content: 'Intervention démarrée' },
    );
  }
  return { success: true, status: MissionStatus.IN_PROGRESS, startedAt: mission.startedAt };
}

/** The most an artisan can declare for one job, in TND: a guard against a slipped finger, not a price list. */
export const MAX_DECLARED_AMOUNT_TND = 100000;

/**
 * The amount the artisan declares when the work is finished. Cash only, so a plain positive number of TND
 * (a comma is accepted as the decimal mark). Absent is allowed so older clients keep working; present but
 * invalid is refused.
 */
export function parseDeclaredAmount(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0 || value > MAX_DECLARED_AMOUNT_TND) {
    throw new Error(`Le montant doit être un nombre positif, au plus ${MAX_DECLARED_AMOUNT_TND} TND.`);
  }
  return Math.round(value * 1000) / 1000;
}

/**
 * The two-sided completion: the artisan declares the work finished (-> DUAL_CONFIRM), then the
 * client confirms (-> COMPLETED). `role` is the caller's account role; it only picks which side acts.
 */
export async function dualConfirmMission(missionId: string, userId: string, role: string, amount?: unknown) {
  if (role === 'PROVIDER') {
    const declaredAmount = parseDeclaredAmount(amount);
    // The client confirms a price, so the artisan always states one.
    if (declaredAmount === undefined) throw new Error('Indiquez le montant payé en espèces par le client.');
    const { mission, changed } = await advance(
      missionId,
      userId,
      'PROVIDER',
      [MissionStatus.IN_PROGRESS],
      MissionStatus.DUAL_CONFIRM,
      { declaredAmount },
    );
    if (changed) {
      await announce(
        mission,
        'mission:status_update',
        {
          status: 'DUAL_CONFIRM',
          providerConfirmed: true,
          clientConfirmed: false,
          declaredAmount: mission.declaredAmount === null ? undefined : Number(mission.declaredAmount),
          message: "L'artisan a indiqué la fin des travaux. Confirmez-vous ?",
        },
        { senderId: userId, content: "Travaux terminés par l'artisan" },
      );
    }
    return { success: true, status: 'DUAL_CONFIRM', providerConfirmed: true, declaredAmount };
  }

  // The fixed commission is taken from the artisan's balance in the same transaction that completes the mission.
  const { mission, changed } = await advance(
    missionId,
    userId,
    'CLIENT',
    [MissionStatus.DUAL_CONFIRM],
    MissionStatus.COMPLETED,
    { completedAt: new Date() },
    async (tx, current) => {
      if (!current.providerId) return;
      const fee = Number(current.commissionFee);
      const commission = Number.isFinite(fee) && fee > 0 ? fee : COMMISSION_FEE_TND;
      // The activation fee is charged once, with the commission of the artisan's first finished job (15 + 30).
      const owner = await tx.providerProfile.findUniqueOrThrow({
        where: { id: current.providerId },
        select: { activationChargedAt: true },
      });
      const activation = owner.activationChargedAt ? 0 : ACTIVATION_FEE_TND;
      const profile = await tx.providerProfile.update({
        where: { id: current.providerId },
        data: {
          walletBalance: { decrement: commission + activation },
          ...(activation > 0 ? { activationChargedAt: new Date() } : {}),
        },
      });
      // The line the artisan can read later: what this job cost, and why. The first job (with the activation fee) is
      // paid at once; later jobs are added up and paid at the end of the week.
      const now = new Date();
      await tx.walletCharge.create({
        data: {
          providerId: current.providerId,
          missionId: current.id,
          commission,
          activation,
          dueAt: activation > 0 ? now : endOfBillingWeek(now),
        },
      });
      // Only an overdue amount takes the artisan offline.
      if (await isBlocked(profile, tx)) {
        await tx.providerProfile.update({ where: { id: profile.id }, data: { isAvailable: false } });
        await removeProviderGeoLocation(profile.id).catch(() => undefined);
      }
    },
  );
  if (changed) {
    await announce(
      mission,
      'mission:completed',
      {
        status: MissionStatus.COMPLETED,
        completedAt: mission.completedAt,
        message: 'Intervention clôturée avec succès !',
      },
      { senderId: userId, content: 'Intervention validée et clôturée' },
    );
  }
  return { success: true, status: MissionStatus.COMPLETED, completedAt: mission.completedAt };
}
