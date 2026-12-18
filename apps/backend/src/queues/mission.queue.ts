import { Queue, Worker } from 'bullmq';
import { redis } from '../services/redis.service.js';
import { db } from '../config/db.js';
import { MissionStatus } from '@el7al/shared';
import { publish } from '../events/domain-events.js';
import { logger } from '../utils/logger.js';
import { SEARCH_STEPS } from '../modules/mission/mission.radius.js';
import { widenSearch } from '../modules/mission/mission.lateOffers.js';

const MISSION_TIMEOUT_QUEUE = 'mission-timeout-queue';

const missionTimeoutQueue = new Queue(MISSION_TIMEOUT_QUEUE, {
  connection: redis,
});

/**
 * Schedule the expiration check for a newly broadcasted mission request
 */
export async function scheduleMissionTimeout(missionId: string, delayMs = 60000) {
  // A timer still waiting under the same id would make the queue ignore the new one.
  await missionTimeoutQueue.remove(`mission-timeout-${missionId}`);
  await missionTimeoutQueue.add(
    'check-timeout',
    { missionId },
    // Removed once run, so that a relaunched search can be given a new expiry under the same id.
    { delay: delayMs, jobId: `mission-timeout-${missionId}`, removeOnComplete: true, removeOnFail: true },
  );
  logger.info(`Scheduled the timeout check for mission: ${missionId}`);
}

/** Schedules the moments at which a search (new or relaunched) reaches further. */
export async function scheduleSearchWidening(missionId: string) {
  for (const step of SEARCH_STEPS.slice(1)) {
    const jobId = `mission-widen-${missionId}-${step.km}`;
    await missionTimeoutQueue.remove(jobId);
    await missionTimeoutQueue.add(
      'widen',
      { missionId, km: step.km },
      { delay: step.afterSeconds * 1000, jobId, removeOnComplete: true, removeOnFail: true },
    );
  }
}

/**
 * BullMQ Worker handling mission expirations and search widening
 */
const missionWorker = new Worker(
  MISSION_TIMEOUT_QUEUE,
  async (job) => {
    const { missionId, km } = job.data as { missionId: string; km?: number };
    if (job.name === 'widen') return widenSearch(missionId, km as number);
    const mission = await db.mission.findUnique({
      where: { id: missionId },
      include: { client: { select: { userId: true } } },
    });

    if (mission && (mission.status === MissionStatus.CREATED || mission.status === MissionStatus.BROADCASTED)) {
      const reason = 'Aucun artisan n’a accepté la demande à temps.';
      const expired = await db.mission.updateMany({
        where: { id: missionId, status: { in: [MissionStatus.CREATED, MissionStatus.BROADCASTED] } },
        data: { status: MissionStatus.CANCELLED, cancellationReason: reason },
      });
      if (expired.count === 0) return; // accepted or cancelled meanwhile
      // The client hears it, and the artisans who were shown the offer see it withdrawn.
      await publish('mission.cancelled', {
        mission: { id: mission.id, clientUserId: mission.client.userId, providerUserId: null },
        reason,
        wasAccepted: false,
        cancelledBy: 'SYSTEM',
      });
    }
  },
  { connection: redis },
);

missionWorker.on('completed', (job) => {
  logger.info(`Mission timeout job ${job.id} completed.`);
});

missionWorker.on('failed', (job, err) => {
  logger.error({ err }, `Mission timeout job ${job?.id} failed`);
});

/** Stops the worker and closes the queue (used when the server shuts down). */
export async function closeMissionQueue(): Promise<void> {
  await missionWorker.close();
  await missionTimeoutQueue.close();
}
