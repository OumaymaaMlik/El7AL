/**
 * A search starts close to the client and widens while nobody has accepted. Each artisan's own radius still applies.
 * The apps show the same steps on the search screen.
 */
export const SEARCH_STEPS = [
  { afterSeconds: 0, km: 5 },
  { afterSeconds: 20, km: 10 },
  { afterSeconds: 40, km: 25 },
] as const;

export const FIRST_RADIUS_KM = SEARCH_STEPS[0].km;

/** How far a search reaches now, given when it was started (or relaunched). */
export function searchRadiusKm(startedAt: Date, now = new Date()): number {
  const seconds = (now.getTime() - startedAt.getTime()) / 1000;
  return SEARCH_STEPS.reduce<number>((km, step) => (seconds >= step.afterSeconds ? step.km : km), FIRST_RADIUS_KM);
}
