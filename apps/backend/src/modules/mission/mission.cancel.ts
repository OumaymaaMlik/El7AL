import { db } from '../../config/db.js';
import { MissionStatus } from '@el7al/shared';
import { publish } from '../../events/domain-events.js';
import { ONGOING_STATUSES } from './mission.matching.js';

/** The step a job was at when it was cancelled, in the words of the admin's report. */
const STEP_NAMES: Partial<Record<string, string>> = {
  ACCEPTED: 'demande acceptée',
  EN_ROUTE: 'artisan en route',
  ARRIVED: 'artisan sur place',
  IN_PROGRESS: 'travaux en cours',
  DUAL_CONFIRM: 'travaux déclarés terminés',
};

export async function cancelMission(missionId: string, userId: string, reason: string) {
  const mission = await db.mission.findUnique({
    where: { id: missionId },
    include: {
      provider: { include: { user: true } },
      client: { include: { user: true } },
    },
  });

  if (!mission) {
    throw new Error('Mission not found');
  }

  const isClient = mission.client?.userId === userId;
  const isProvider = mission.provider?.userId === userId;
  if (!isClient && !isProvider) {
    throw new Error('Only a participant of this mission can cancel it.');
  }
  if (mission.status === MissionStatus.CANCELLED) return mission;
  if (mission.status === MissionStatus.COMPLETED) {
    throw new Error('Cette mission est déjà terminée.');
  }

  // Once an artisan is on the job, either side may still cancel, but must say why: the admins verify it.
  const wasAccepted = (ONGOING_STATUSES as MissionStatus[]).includes(mission.status as MissionStatus);
  const why = reason.trim();
  if (wasAccepted && why.length < 5) throw new Error("Indiquez la raison de l'annulation.");

  await db.$transaction(async (tx) => {
    // Only from the state just read: a job accepted or closed in between is not overwritten.
    const cancelled = await tx.mission.updateMany({
      where: { id: missionId, status: mission.status },
      data: {
        status: MissionStatus.CANCELLED,
        cancellationReason: why,
        cancelledByRole: isClient ? 'CLIENT' : 'PROVIDER',
      },
    });
    if (cancelled.count === 0) throw new Error("La mission vient de changer d'état. Réessayez.");
    if (!wasAccepted) return;
    const who = isClient ? 'le client' : "l'artisan";
    await tx.dispute.create({
      data: {
        missionId,
        reporterId: userId,
        reason: `Annulation par ${who} (${STEP_NAMES[mission.status] ?? mission.status}) : ${why}`,
      },
    });
  });
  if (wasAccepted) {
    const reporter = isClient ? mission.client.user : mission.provider!.user;
    await publish('dispute.opened', { reporterName: reporter.fullName, missionId });
  }

  const updatedMission = await db.mission.findUniqueOrThrow({
    where: { id: missionId },
    include: {
      provider: { include: { user: true } },
      client: { include: { user: true } },
    },
  });

  await publish('mission.cancelled', {
    mission: {
      id: missionId,
      clientUserId: updatedMission.client?.user?.id,
      providerUserId: updatedMission.provider?.user?.id,
    },
    reason: why,
    wasAccepted,
    cancelledBy: isClient ? 'CLIENT' : 'PROVIDER',
  });

  return updatedMission;
}
