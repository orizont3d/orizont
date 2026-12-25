// As the hero car park's asphalt sinks (core/park-grow.ts `asphalt` 1 to 0), particles spread over its footprint lift
// and gather into a leaf above it, then fade as the green completes: an interlude between "today" and "park".
// Decorative; said in the note. Pure.
import { clamp01, rnd, smooth } from './park-fx-common';

export interface MorphLeafLook { enabled: boolean; count: number; /** The leaf's length (m) and its height over the ground (m). */ length: number; lift: number; size: number; color: string }
export const MORPH_LEAF: MorphLeafLook = { enabled: false, count: 420, length: 170, lift: 45, size: 2.6, color: '#b9f08f' };

/** Point i of n on a leaf `length` m long pointing north (outline and midrib, x across, y along, centred on 0, 0). */
export function leafPoint(i: number, n: number, length: number): [number, number] {
  const rib = Math.floor(n * 0.2);
  if (i < rib) { const u = i / Math.max(1, rib - 1); return [0, (u - 0.5) * length]; }
  const k = i - rib, m = Math.max(1, n - rib), u = (k / m) * 2;
  const side = u < 1 ? 1 : -1, v = u < 1 ? u : 2 - u;
  const w = Math.sin(Math.PI * v) * (0.32 + 0.06 * Math.sin(Math.PI * v * 3)) * length;
  return [side * w * (0.5 + 0.5 * rnd(i + 1, 1) ** 0.15), (v - 0.5) * length];
}

/** The morph at a stage: 0 on the footprint, 1 the leaf; the points' opacity (none on today, gone once green). */
export function morphAt(asphalt: number, hero: number): { u: number; a: number } {
  const u = smooth(clamp01((1 - asphalt) / 0.8));
  return { u, a: asphalt >= 0.999 ? 0 : clamp01((1 - hero) / 0.3) * clamp01((1 - asphalt) * 5) };
}

export const morphLeafNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Frunza din particule e decorativă: un interludiu între azi și parc.' : 'The leaf of particles is decorative: an interlude between today and the park.';
