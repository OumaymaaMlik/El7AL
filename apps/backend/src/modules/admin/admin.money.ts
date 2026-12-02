import { db } from '../../config/db.js';

/** What a job cost the artisan, and whether it has been paid. */
export interface ArtisanCharge {
  commission: number;
  /** The one-time fee, on the first job only. */
  activation: number;
  /** Still to be paid for this job, 0 once paid. */
  unpaid: number;
}

/**
 * The charge of each of these jobs. Transfers settle the oldest charges first, so an artisan's debt (a negative
 * wallet) sits on their newest charges.
 */
export async function chargesByMission(missionIds: string[]): Promise<Map<string, ArtisanCharge>> {
  const wanted = new Set(missionIds);
  const involved = await db.walletCharge.findMany({
    where: { missionId: { in: missionIds } },
    select: { providerId: true },
    distinct: ['providerId'],
  });
  const providers = await db.providerProfile.findMany({
    where: { id: { in: involved.map((c) => c.providerId) } },
    select: { walletBalance: true, charges: { orderBy: { createdAt: 'desc' } } },
  });

  const result = new Map<string, ArtisanCharge>();
  for (const provider of providers) {
    let debt = Math.max(0, -Number(provider.walletBalance));
    for (const charge of provider.charges) {
      const commission = Number(charge.commission);
      const activation = Number(charge.activation);
      const unpaid = Math.min(debt, commission + activation);
      debt -= unpaid;
      if (wanted.has(charge.missionId)) result.set(charge.missionId, { commission, activation, unpaid });
    }
  }
  return result;
}
