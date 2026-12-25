// The interest score of a fact (spec 3.2): score = w_kind x (R + E + V + C) x H x F, small numbers, no statistics.
// Pure over `Fact`; deterministic: every part in fixed decimals, the order stable by (score desc, id asc). The day the
// freshness is measured from is an input (`asOf`), never the clock, so the same input gives the same order.
import defaults from './defaults.json';
import type { Fact, FactKind } from './fact';

export const W_KIND: Record<FactKind, number> = {
  'series-peak': 1.2, 'part-of': 1.2, share: 1.0, 'series-top': 1.0, 'series-trend': 1.1, measure: 0.9, count: 0.8, 'series-spread': 1.0,
};
export const H_OF = { measured: 1.0, mixed: 0.9, modelled: 0.8, unknown: 0 } as const;
export const HERO_SCORE = 3.0;
const FRESH_DAYS = 60;

export interface ScoreParts { R: number; E: number; V: number; C: number; H: number; F: number; w: number; score: number }
export interface Scored { fact: Fact; parts: ScoreParts }

const fix = (n: number, d = 3) => Number(n.toFixed(d));
const ratioBand = (r: number) => (r >= 2 ? 3 : r >= 1.5 ? 2 : 1);

/** R, rarity / extreme (0-3). Spec 3.2 names peak, share / part-of and count; for the other kinds (not in the spec,
 *  proposed): series-top and series-trend use the same ratio bands as the peak (top / second, last / first, a fall
 *  read as its inverse), measure and spread 1. */
export function rarity(f: Fact, otherKinds: 'peak-bands' | 'one' = defaults.rarityOtherKinds as 'peak-bands'): number {
  // 'peak-bands' = series-top / series-trend banded like the peak; 'one' = 1
  if (otherKinds === 'one' && (f.kind === 'series-top' || f.kind === 'series-trend')) return 1;
  switch (f.kind) {
    case 'series-peak': case 'series-top': return ratioBand(f.value);
    case 'series-trend': return ratioBand(f.value >= 1 ? f.value : f.value > 0 ? 1 / f.value : 1);
    case 'share': case 'part-of': return fix((Math.abs(Math.min(100, Math.max(0, f.value)) - 50) / 50) * 3);
    default: return 1;
  }
}
/** E, hero on the map (0-2): a module and a camera from a story 2, a module only 1, no map 0. */
export const heroOnMap = (f: Fact) => (f.module && f.cam ? 2 : f.module ? 1 : 0);
/** V, readable by a person (0-1): a concrete unit (or a series, or a count of objects) 1, completeness 0. */
export const visible = (f: Fact) => (f.quality ? 0 : f.unit !== null || f.series || f.kind === 'count' ? 1 : 0);
/** C, internal contrast (0-2): a whole on the same layer, or two classes of one series (top vs second, peak vs median). */
export const contrast = (f: Fact) => (f.whole || f.kind === 'series-top' || f.kind === 'series-peak' ? 2 : 0);
/** F, freshness: extracted within 60 days of `asOf` 1.0, older 0.9 (order only; nothing is excluded for its age). */
export function freshness(f: Fact, asOf: string): number {
  const a = Date.parse(asOf.slice(0, 10)), e = f.extracted ? Date.parse(f.extracted.slice(0, 10)) : NaN;
  if (!Number.isFinite(a) || !Number.isFinite(e)) return 0.9;
  return (a - e) / 86_400_000 <= FRESH_DAYS ? 1.0 : 0.9;
}

export function scoreFact(f: Fact, asOf: string): ScoreParts {
  const R = rarity(f), E = heroOnMap(f), V = visible(f), C = contrast(f), H = H_OF[f.honesty], F = freshness(f, asOf), w = W_KIND[f.kind];
  return { R, E, V, C, H, F, w, score: fix(w * (R + E + V + C) * H * F) };
}

/** A hero: score >= 3.0 and E >= 1 (spec 3.3); a completeness key never (spec 3.2 V: only the "how we know" step). */
export const isHero = (p: ScoreParts, f?: Fact) => p.score >= HERO_SCORE && p.E >= 1 && !f?.quality;

/** Every fact scored, sorted stably by (score desc, id asc). */
export function rankFacts(facts: Fact[], asOf: string): Scored[] {
  return facts.map((fact) => ({ fact, parts: scoreFact(fact, asOf) }))
    .sort((a, b) => b.parts.score - a.parts.score || (a.fact.id < b.fact.id ? -1 : a.fact.id > b.fact.id ? 1 : 0));
}

/** The default day for freshness: the newest `extracted` of the facts (from the data, so a run is reproducible). */
export function newestExtracted(facts: Fact[]): string {
  return facts.reduce((m, f) => (f.extracted && f.extracted.slice(0, 10) > m ? f.extracted.slice(0, 10) : m), '0000-00-00');
}
