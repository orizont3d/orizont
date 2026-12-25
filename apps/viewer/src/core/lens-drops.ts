// Drops on the lens: rain seen from behind a wet glass, a layer of drops in the
// foreground that trickle down slowly. Honest: with `source` 'real' the drops come only when the place's weather
// snapshot has rain at the clock's hour (as the rain itself, core/precip.ts), as many as it rained; 'manual' always.
// Pure: a drop's place from its seed and the time, so the export draws the same frame twice.
import type { PrecipLook } from './precip';

export interface LensDropsLook { enabled: boolean; source: 'real' | 'manual'; amount: number; size: number }
export const LENS_DROPS: LensDropsLook = { enabled: false, source: 'real', amount: 0.6, size: 1 };

/** How much of the glass is wet, 0..1: the look's amount scaled by the real rain's density (0 when it is not raining). */
export function wetness(look: LensDropsLook, precip: Pick<PrecipLook, 'kind' | 'density'> | null): number {
  if (!look.enabled) return 0;
  if (look.source === 'manual') return Math.min(1, look.amount);
  if (!precip || precip.kind !== 'rain') return 0;
  return Math.min(1, look.amount * Math.min(2, precip.density / 1.5));
}

const frac = (x: number) => x - Math.floor(x);
const hash = (seed: number, k: number) => frac(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453);

/** A drop's place in its cell (0..1 across and down, the trickle wrapping), its radius (share of the cell) and
 *  whether it trickles at all (a third do); the same in the shader (three/lens-drops-layer.ts). */
export function dropAt(seed: number, t: number): { x: number; y: number; r: number; moving: boolean } {
  const moving = hash(seed, 3) < 0.34;
  const speed = 0.02 + hash(seed, 4) * 0.05;
  return { x: 0.2 + hash(seed, 1) * 0.6, y: moving ? frac(hash(seed, 2) + t * speed) : hash(seed, 2), r: 0.08 + hash(seed, 5) * 0.16, moving };
}
