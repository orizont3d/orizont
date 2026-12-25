// The floating island: the diorama as an island in the air, its underside rock in the place's geological strata, a
// sea of clouds below it, golden light, warm haze, light shafts. A look; the caption says which part is real: the
// cloud sea is "a real cloud inversion" only at an hour of the place's snapshot whose low deck is closed and whose
// mid and high decks are open (Cluj's winter inversions, note 27); otherwise "stylised atmosphere".
import type { CloudSnapshot } from './real-clouds';

export const ISLAND = {
  enabled: false,
  /** The underside's depth, share of the island's width. */
  depth: 0.55,
  /** Rock jaggedness of the underside, share of its radius. */
  rough: 0.1,
  cloudSea: true,
  /** The cloud sea under the island's base, share of the width (lower: it read too high). */
  seaBelow: 0.6,
  /** A few puffy clouds drifting close around the buildings, just over the island's top; 0 = none. */
  puffs: 5,
  golden: true,
  /** Light shafts from the sun through the haze. */
  rays: true,
  /** Haze in the sun's warm colour; 0 = none. */
  haze: 0.35,
  /** Beyond the island the air turns everything toward `aerialColor`, the farther the paler, while the island
   *  itself stays at full contrast; 0 = off (the haze above instead). */
  aerial: 0,
  aerialColor: '#ced3dd',
};
export type IslandLook = typeof ISLAND;

/** Low deck at least 80 %, mid under 30 %, high under 50 %: the look of an inversion from above. */
export const INVERSION = { low: 80, mid: 30, high: 50 };

/** Whether the snapshot's hour at local time `t` is a cloud inversion; null without the data (null over wrong). */
export function inversionAt(snap: CloudSnapshot | null | undefined, t: string | undefined): boolean | null {
  if (!snap || !t || t.length < 13) return null;
  const start = Date.UTC(+snap.start.slice(0, 4), +snap.start.slice(5, 7) - 1, +snap.start.slice(8, 10), +snap.start.slice(11, 13));
  const at = Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), +t.slice(11, 13));
  const i = Math.round((at - start) / 3600000);
  if (i < 0 || i >= snap.hours) return null;
  const low = snap.low[i], mid = snap.mid[i], high = snap.high[i];
  if (low === null || low === undefined || mid === null || mid === undefined || high === null || high === undefined) return null;
  return low >= INVERSION.low && mid < INVERSION.mid && high < INVERSION.high;
}

/** The caption's line: what the cloud sea is. */
export function islandCaption(real: boolean | null, date: string, lang: 'ro' | 'en'): string {
  if (real) return lang === 'ro' ? `inversiune reală de nori, ${date} (Open-Meteo)` : `real cloud inversion, ${date} (Open-Meteo)`;
  return lang === 'ro' ? 'atmosfera stilizată' : 'stylised atmosphere';
}

