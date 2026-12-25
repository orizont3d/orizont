// The car parks and their areas are OpenStreetMap's (ODbL, level A); the running sum is the wave's reach over their
// pipeline areas, scaled to the manifest's total so the count ends on the number the text says (the tiles' 454
// areas sum to 83.6 ha, the pipeline's own total is 86). Pure.
import { clamp01, type Stage } from './park-fx-common';

export interface HaCounterLook { enabled: boolean; /** The card's height over the ground (m). */ lift: number }
export const HA_COUNTER: HaCounterLook = { enabled: false, lift: 70 };

/** The share (0..1) of the car parks' area the wave has reached at stage `city` (the same reach as fx.greenWave). */
export function reachedShare(d: number[], ha: number[], max: number, city: number, span = 0.16): number {
  const total = ha.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  const reach = clamp01(city) * max * (1 + span);
  let got = 0;
  d.forEach((di, i) => { if (di <= reach) got += ha[i]; });
  return clamp01(got / total);
}

const fmt = (v: number, digits: number, lang: 'en' | 'ro') => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The counter's lines and opacity at a stage: nothing on "today", the hero's hectares while it grows, the city's
 *  while the wave runs, fading as the square comes in. */
export function counterAt(stage: Stage, share: number, stats: { hero_ha?: unknown; parking_ha?: unknown }, lang: 'en' | 'ro'): { lines: string[]; alpha: number } {
  const hero = Number(stats.hero_ha) || 0, all = Number(stats.parking_ha) || 0;
  if (!hero || !all) return { lines: [], alpha: 0 };
  if (stage.city > 0.001) {
    const v = Math.max(hero, all * share);
    const done = stage.city >= 0.999;
    return { lines: [`${fmt(done ? all : v, done ? 0 : 1, lang)} ha`, lang === 'ro' ? 'de parcări la sol devenite parc' : 'of surface car parks turned park'], alpha: clamp01(1 - stage.square * 1.5) };
  }
  if (stage.hero > 0.001) {
    const done = stage.hero >= 0.999;
    return { lines: [`${fmt(hero * stage.hero, done ? 2 : 1, lang)} ha`, lang === 'ro' ? 'de asfalt devenit parc' : 'of asphalt turned park'], alpha: clamp01(stage.hero * 4) };
  }
  return { lines: [], alpha: 0 };
}

export const haCounterNote = (lang: 'en' | 'ro') => lang === 'ro'
  ? 'Contorul: hectarele celei mai mari parcări la sol din date (2,93 ha), apoi ale parcărilor atinse de unda verde, până la totalul de 86 ha (OpenStreetMap, ODbL).'
  : 'The counter: the hectares of the largest surface car park in the data (2.93 ha), then of the car parks the green wave has reached, up to the 86 ha total (OpenStreetMap, ODbL).';
