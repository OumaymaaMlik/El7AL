import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { db } from '../../config/db.js';
import { forgetChosen, rememberChosen } from './mission.lateOffers.js';
import { acquireMissionLock, withLock } from '../../services/redis.service.js';
import { scheduleMissionTimeout, scheduleSearchWidening } from '../../queues/mission.queue.js';
import { FIRST_RADIUS_KM } from './mission.radius.js';
import { MissionStatus } from '@el7al/shared';
import { COMMISSION_DUE_MESSAGE, COMMISSION_FEE_TND, TERMS_VERSION } from '../../config/business.js';
import { isBlocked } from '../wallet/wallet.standing.js';
import { publish } from '../../events/domain-events.js';
import {
  ONGOING_STATUSES,
  broadcastOffer,
  findCandidateProviders,
  type CreateMissionInput,
} from './mission.matching.js';
import { logger } from '../../utils/logger.js';

/** An offer nobody accepts is closed after a minute (the queue worker cancels it and tells the client). */
async function scheduleOfferExpiry(missionId: string, widening: boolean) {
  try {
    await scheduleMissionTimeout(missionId, 60000);
    if (widening) await scheduleSearchWidening(missionId);
  } catch (e) {
    logger.warn({ err: e }, 'Could not schedule the offer expiry');
  }
}

const ALREADY_SEARCHING = 'Vous avez déjà une recherche en cours ou une mission active.';
const OFFER_GONE = "Cette offre n'est plus disponible.";

/** One request at a time per client, so a double tap cannot open two searches. */
export function requestMission(input: CreateMissionInput) {
  return withLock(`request:${input.clientId}`, ALREADY_SEARCHING, () => createMission(input));
}

async function createMission(input: CreateMissionInput) {
  const clientProfile = await db.clientProfile.findUnique({
    where: { userId: input.clientId },
    include: { user: true },
  });

  if (!clientProfile) {
    throw new Error('Client profile not found');
  }

  // 1a. Block multiple active searches/missions
  const activeMission = await db.mission.findFirst({
    where: {
      clientId: clientProfile.id,
      status: {
        in: [MissionStatus.BROADCASTED, ...ONGOING_STATUSES],
      },
    },
  });

  if (activeMission) {
    throw new Error(ALREADY_SEARCHING);
  }

  // Saved before the mission exists, so that nobody else can be offered it in between.
  const id = randomUUID();
  if (input.selectedProviderIds?.length) await rememberChosen(id, input.selectedProviderIds);

  // 1. Create Mission record in DB
  const mission = await db.mission.create({
    data: {
      id,
      clientId: clientProfile.id,
      categoryId: input.categoryId,
      pickupLat: input.pickupLat,
      pickupLng: input.pickupLng,
      addressText: input.addressText,
      description: input.description || null,
      status: MissionStatus.BROADCASTED,
      commissionFee: COMMISSION_FEE_TND,
    },
    include: {
      category: true,
      client: {
        include: { user: true },
      },
    },
  });

  // 2-3. Find the artisans in range and send them the offer in real time.
  const candidateProviders = await findCandidateProviders(
    input.categoryId,
    input.pickupLat,
    input.pickupLng,
    // Artisans picked by the client are asked at once; an open search starts close and widens.
    input.selectedProviderIds?.length ? 25 : FIRST_RADIUS_KM,
    input.selectedProviderIds,
  );
  await broadcastOffer(mission, clientProfile, candidateProviders);

  await scheduleOfferExpiry(mission.id, !input.selectedProviderIds?.length);

  return {
    mission,
    notifiedProviderCount: candidateProviders.length,
    candidateProviderIds: candidateProviders.map((p) => p.id),
  };
}

export async function relaunchMission(missionId: string, clientId: string) {
  const clientProfile = await db.clientProfile.findUnique({
    where: { userId: clientId },
  });

  if (!clientProfile) {
    throw new Error('Client profile not found');
  }

  const mission = await db.mission.findUnique({
    where: { id: missionId },
    include: { category: true, client: { include: { user: true } } },
  });

  if (!mission || mission.clientId !== clientProfile.id) {
    throw new Error('Mission not found or unauthorized');
  }
  // Only a search that ended without an artisan can be started again; a job under way must not be reset.
  const relaunchable: MissionStatus[] = [MissionStatus.CREATED, MissionStatus.BROADCASTED, MissionStatus.CANCELLED];
  if (!relaunchable.includes(mission.status as MissionStatus) || mission.providerId) {
    throw new Error('Cette demande ne peut plus être relancée.');
  }

  const updatedMission = await db.mission.update({
    where: { id: missionId },
    data: {
      status: MissionStatus.BROADCASTED,
      providerId: null,
      cancellationReason: null,
    },
    include: { category: true, client: { include: { user: true } } },
  });

  // Re-broadcast to the artisans currently in range.
  await forgetChosen(missionId);
  const candidates = await findCandidateProviders(
    updatedMission.categoryId,
    updatedMission.pickupLat,
    updatedMission.pickupLng,
    FIRST_RADIUS_KM,
  );
  await broadcastOffer(updatedMission, updatedMission.client, candidates);
  await scheduleOfferExpiry(updatedMission.id, true);

  return updatedMission;
}

export async function acceptMission(missionId: string, providerUserId: string) {
  const providerProfile = await db.providerProfile.findUnique({
    where: { userId: providerUserId },
    include: { user: true },
  });

  if (!providerProfile) {
    throw new Error('Provider profile not found');
  }

  if (providerProfile.user.status !== 'ACTIVE') {
    throw new Error('Votre compte doit être vérifié par El 7al avant de recevoir des demandes.');
  }

  if (providerProfile.termsVersion !== TERMS_VERSION) {
    throw new Error("Acceptez les frais d'El 7al avant de prendre une demande.");
  }

  if (await isBlocked(providerProfile)) throw new Error(COMMISSION_DUE_MESSAGE);

  // One accept at a time per artisan: two different offers cannot both be taken.
  return withLock(`accept:${providerProfile.id}`, OFFER_GONE, () => assignMission(missionId, providerProfile));
}

type AcceptingProvider = Prisma.ProviderProfileGetPayload<{ include: { user: true } }>;

async function assignMission(missionId: string, providerProfile: AcceptingProvider) {
  const busy = await db.mission.count({
    where: { providerId: providerProfile.id, status: { in: ONGOING_STATUSES } },
  });
  if (busy > 0) throw new Error('Terminez votre intervention en cours avant d’en accepter une autre.');

  // 1. Acquire Redis Atomic Lock (Redlock algorithm) to guarantee first-to-accept pairing
  const lockAcquired = await acquireMissionLock(missionId, providerProfile.id);
  if (!lockAcquired) {
    throw new Error('Mission déjà acceptée par un autre prestataire.');
  }

  // 2-3. Assign it only if it is still searching, checked in the update itself: a cancellation or the expiry that
  // happened meanwhile wins.
  const taken = await db.mission.updateMany({
    where: { id: missionId, providerId: null, status: { in: [MissionStatus.CREATED, MissionStatus.BROADCASTED] } },
    data: { providerId: providerProfile.id, status: MissionStatus.ACCEPTED, startedAt: new Date() },
  });
  if (taken.count === 0) throw new Error(OFFER_GONE);
  const updatedMission = await db.mission.findUniqueOrThrow({
    where: { id: missionId },
    include: {
      client: { include: { user: true } },
      provider: { include: { user: true } },
      category: true,
    },
  });

  // 4. Tell the platform (pairing events and notifications are the notification module's job)
  await publish('mission.accepted', {
    missionId,
    clientUserId: updatedMission.client.userId,
    clientName: updatedMission.client.user.fullName,
    provider: {
      id: providerProfile.id,
      userId: providerProfile.userId,
      fullName: providerProfile.user.fullName,
      phoneNumber: providerProfile.user.phoneNumber,
      avatarUrl: providerProfile.user.avatarUrl,
      ratingAverage: providerProfile.ratingAverage,
    },
  });

  return updatedMission;
}
