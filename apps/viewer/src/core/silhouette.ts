// Trees as silhouettes against the light when the fog is dense: the trees' colour goes toward near-black as the
// height fog thickens, as dark shapes read in a real fog. Off by default (fx.fog.silhouette 0); how dark follows
// the fog actually on (fx.fogHeight): none without it.
import { parseHex } from './color';
import type { HeightFog } from './height-fog';

export const SILHOUETTE_INK = '#0d0f0e';

/** 0..1: how far toward the silhouette, from the strength asked and how much of the light the fog column takes. */
export function silhouetteK(fog: Pick<HeightFog, 'enabled' | 'density' | 'thickness' | 'falloff'>, strength: number): number {
  if (!fog.enabled || strength <= 0) return 0;
  // The share of the light a column of the fog takes (its lower half, where the trees stand).
  const taken = 1 - Math.exp(-fog.density * fog.thickness * 0.5 * (1 + fog.falloff / 4));
  return Math.min(1, Math.max(0, strength * taken));
}

/** Two hex colours mixed (t = 0 the first, 1 the second); a colour that is not hex is returned as it is. */
export function mixHex(a: string, b: string, t: number): string {
  const x = parseHex(a), y = parseHex(b);
  if (!x || !y) return a;
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
