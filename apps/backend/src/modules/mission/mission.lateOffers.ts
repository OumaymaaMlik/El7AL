import { db } from '../../config/db.js';
import { redis } from '../../services/redis.service.js';
import { MissionStatus } from '@el7al/shared';
import { publish } from '../../events/domain-events.js';
import { calculateDistanceKm } from '../../utils/geo.js';
import { searchRadiusKm } from './mission.radius.js';
import { findCandidateProviders } from './mission.matching.js';
import { logger } from '../../utils/logger.js';
import { isBlocked } from '../wallet/wallet.standing.js';
import { COMMISSION_FEE_TND, TERMS_VERSION } from '../../config/business.js';
import { ONGOING_STATUSES } from './mission.matching.js';

const REMEMBER_SECONDS = 15 * 60;

const offeredKey = (missionId: string) => `mission:offered:${missionId}`;
const declinedKey = (missionId: string) => `mission:declined:${missionId}`;
const chosenKey = (missionId: string) => `mission:chosen:${missionId}`;

async function remember(key: string, providerUserId: string) {
  await redis.sadd(key, providerUserId);
  await redis.expire(key, REMEMBER_SECONDS);
}

export async function rememberOffered(missionId: string, providerUserIds: string[]) {
  try {
    for (const userId of providerUserIds) await remember(offeredKey(missionId), userId);
  } catch (err) {
    logger.warn({ err }, 'Could not remember who was offered a mission');
  }
}

/** A request limited to some artisans must stay limited to them when others come online. */
export async function rememberChosen(missionId: string, providerIds: string[]) {
  for (const providerId of providerIds) await remember(chosenKey(missionId), providerId);
}

/** A relaunched search goes to every artisan in range. */
export async function forgetChosen(missionId: string) {
  await redis.del(chosenKey(missionId));
}

/** How far this request reaches for this artisan right now, or null when it is reserved for other artisans. */
async function reachFor(mission: { id: string; updatedAt: Date }, providerId: string) {
  const chosen = await redis.smembers(chosenKey(mission.id));
  if (chosen.length === 0) return searchRadiusKm(mission.updatedAt);
  // A request sent to artisans picked by the client does not start small.
  return chosen.includes(providerId) ? 25 : null;
}

/** An artisan who refused a request is not shown it again. */
export async function rememberDeclined(missionId: string, providerUserId: string) {
  try {
    await remember(declinedKey(missionId), providerUserId);
  } catch (err) {
    logger.warn({ err }, 'Could not remember a refused offer');
  }
}

/** The artisan, if they can receive a request right now. */
async function availableArtisan(providerUserId: string) {
  const profile = await db.providerProfile.findUnique({
    where: { userId: providerUserId },
    include: {
      user: { select: { status: true } },
      categories: { select: { categoryId: true } },
      acceptedMissions: { where: { status: { in: ONGOING_STATUSES } }, select: { id: true } },
    },
  });
  if (!profile || !profile.isAvailable || profile.user.status !== 'ACTIVE') return null;
  if (profile.termsVersion !== TERMS_VERSION) return null;
  if (profile.acceptedMissions.length > 0 || profile.currentLat === null || profile.currentLng === null) return null;
  return (await isBlocked(profile)) ? null : profile;
}

/**
 * Requests still searching when an artisan becomes reachable (goes online, or reopens the app): each one of their
 * trade and close enough is offered to them. The client is told once that another artisan was found.
 */
export async function offerOpenMissionsTo(providerUserId: string): Promise<void> {
  try {
    const profile = await availableArtisan(providerUserId);
    if (!profile) return;
    const open = await db.mission.findMany({
      where: {
        status: MissionStatus.BROADCASTED,
        providerId: null,
        categoryId: { in: profile.categories.map((c) => c.categoryId) },
      },
      include: { category: true, client: { include: { user: true } } },
      orderBy: { updatedAt: 'asc' },
      take: 10,
    });
    for (const mission of open) {
      const distance = calculateDistanceKm(
        profile.currentLat as number,
        profile.currentLng as number,
        mission.pickupLat,
        mission.pickupLng,
      );
      const reach = await reachFor(mission, profile.id);
      if (reach === null || distance > Math.min(reach, profile.radiusKm)) continue;
      if (await redis.sismember(declinedKey(mission.id), providerUserId)) continue;
      const firstTime = !(await redis.sismember(offeredKey(mission.id), providerUserId));
      await rememberOffered(mission.id, [providerUserId]);
      await publish('mission.offeredLate', {
        mission: {
          id: mission.id,
          categoryId: mission.categoryId,
          categoryName: mission.category?.name || 'Intervention',
          addressText: mission.addressText,
          description: mission.description,
          commissionFee: Number(mission.commissionFee) || COMMISSION_FEE_TND,
          pickupLat: mission.pickupLat,
          pickupLng: mission.pickupLng,
          createdAt: mission.createdAt,
        },
        client: {
          userId: mission.client.userId,
          fullName: mission.client.user.fullName,
          avatarUrl: mission.client.user.avatarUrl,
        },
        providerUserId,
        firstTime,
      });
    }
  } catch (err) {
    logger.warn({ err }, 'Could not send open requests to an artisan');
  }
}

/**
 * The search for this mission now reaches `km`: the artisans who came into range and have not had the offer (or
 * refused it) receive it. Does nothing once the mission was accepted or closed.
 */
export async function widenSearch(missionId: string, km: number): Promise<void> {
  const mission = await db.mission.findUnique({
    where: { id: missionId },
    include: { category: true, client: { include: { user: true } } },
  });
  if (!mission || mission.status !== MissionStatus.BROADCASTED || mission.providerId) return;
  if ((await redis.scard(chosenKey(missionId))) > 0) return;

  const candidates = await findCandidateProviders(mission.categoryId, mission.pickupLat, mission.pickupLng, km);
  for (const { userId } of candidates) {
    if (await redis.sismember(offeredKey(missionId), userId)) continue;
    if (await redis.sismember(declinedKey(missionId), userId)) continue;
    await rememberOffered(missionId, [userId]);
    await publish('mission.offeredLate', {
      mission: {
        id: mission.id,
        categoryId: mission.categoryId,
        categoryName: mission.category.name,
        addressText: mission.addressText,
        description: mission.description,
        commissionFee: Number(mission.commissionFee) || COMMISSION_FEE_TND,
        pickupLat: mission.pickupLat,
        pickupLng: mission.pickupLng,
        createdAt: mission.createdAt,
      },
      client: {
        userId: mission.client.userId,
        fullName: mission.client.user.fullName,
        avatarUrl: mission.client.user.avatarUrl,
      },
      providerUserId: userId,
      firstTime: true,
    });
  }
}
