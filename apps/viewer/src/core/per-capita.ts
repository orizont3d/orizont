// Rates "per 1,000 residents" where a raw count would only show where people live (noise complaints, services,
// reports). Three rules, all tested: a rate needs a known, positive population (null over wrong, never 0); a unit with
// a very small population is flagged "unstable" (one complaint moves its rate a lot) and kept out of the ranking's
// ends; and the unit counts are cross-checked against the place's total before a rate is shown. Pure.
export interface UnitCount { id: string; name: string; count: number | null; population: number | null }
export interface UnitRate extends UnitCount { rate: number | null; unstable: boolean }

/** Below this many residents a rate is flagged unstable: a choice of this app (not a standard), named in the legend. */
export const MIN_POPULATION = 500;

export const rate = (count: number | null | undefined, population: number | null | undefined, per = 1000): number | null =>
  typeof count === 'number' && Number.isFinite(count) && typeof population === 'number' && Number.isFinite(population) && population > 0 ? (count / population) * per : null;

export function unitRates(units: UnitCount[], per = 1000, minPopulation = MIN_POPULATION): UnitRate[] {
  return units.map((u) => ({ ...u, rate: rate(u.count, u.population, per), unstable: typeof u.population === 'number' && u.population > 0 && u.population < minPopulation }));
}

/** The ranking: units with a rate and a stable population, highest first; the others listed after it, unranked. */
export function ranking(rates: UnitRate[]): { ranked: UnitRate[]; unranked: UnitRate[] } {
  const ranked = rates.filter((r) => r.rate !== null && !r.unstable).sort((a, b) => b.rate! - a.rate! || a.name.localeCompare(b.name));
  return { ranked, unranked: rates.filter((r) => !ranked.includes(r)) };
}

export interface CrossCheck { ok: boolean; sum: number; total: number; missing: number; difference: number }
/** The units' counts against the place's total: `ok` when they agree within `tolerance` (a share of the total, default 0:
 *  exact), with the number of units without a count. Counts that do not add up are shown to the person, not smoothed. */
export function crossCheck(units: UnitCount[], total: number, tolerance = 0): CrossCheck {
  const have = units.filter((u) => typeof u.count === 'number' && Number.isFinite(u.count));
  const sum = have.reduce((s, u) => s + (u.count as number), 0);
  const difference = sum - total;
  return { ok: Math.abs(difference) <= Math.abs(total) * tolerance, sum, total, missing: units.length - have.length, difference };
}
