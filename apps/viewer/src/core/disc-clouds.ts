// "Only the globe" for the clouds: while a map has a disc (core/disc-clip.ts), the field of 4 km cells gives way to a
// few clouds over the disc alone, sized to it, each one whole inside the disc's cylinder (its centre plus its puffs'
// reach within the radius), drifting along the wind on a chord and fading in and out at the chord's ends, so the wrap
// is never seen. Deterministic on the clip clock (hash, no random): a pure function of t.
import { hash, type Cloud, type Clouds } from './clouds';

export interface DiscClouds {
  /** Metres above the ground of the clouds' base (default 140). */
  discAltitude?: number;
  /** A middle cloud's width, metres (default 0.3 x the radius), scaled by the sky's own size (core/clouds.ts SKIES). */
  discSize?: number;
  /** Metres per second along the wind over the disc (default 6: a shadow seen to move in a few seconds). */
  discDrift?: number;
  /** The clouds at full coverage (default 12). */
  discCount?: number;
}

/** How far a puffs cloud of width `size` reaches from its centre (three/cloud-puffs.ts: bounds half the width, plus
 *  the puffs' own volume). */
export const reachOf = (size: number, puff = 0.28) => size * (0.5 + puff);

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The clouds over a disc of `radius` metres centred at (cx, cy) (local metres) at time `t` seconds, `ground` the
 *  height of the ground (the clouds' alt is above the sea, as the field's). None with no coverage or no opacity. */
export function discCloudsAt(cx: number, cy: number, radius: number, t: number, look: Clouds & DiscClouds, ground = 0): Cloud[] {
  if (look.mode === 'off' || !(look.coverage > 0) || !(look.opacity > 0) || !(radius > 0)) return [];
  const N = Math.max(1, Math.round(look.discCount ?? 12));
  const n = Math.max(1, Math.min(N, Math.round(look.coverage * N)));
  const base = (look.discSize ?? radius * 0.3) * ((look.size || 1500) / 1500);
  const alt0 = look.discAltitude ?? 140, drift = look.discDrift ?? 6;
  const w = (look.wind * Math.PI) / 180, ux = Math.sin(w), uy = Math.cos(w), px = uy, py = -ux;
  const out: Cloud[] = [];
  for (let k = 0; k < n; k++) {
    const size = base * (0.7 + 0.6 * hash(k, 28, 5));
    const ru = radius - reachOf(size, look.puff);
    if (ru <= 1) continue;
    // Across the wind: a lane; along it: a chord of the reachable circle, crossed and wrapped.
    const q = (hash(k, 28, 2) * 2 - 1) * ru * 0.85;
    const L = Math.sqrt(ru * ru - q * q);
    const span = 2 * L;
    const s = ((((hash(k, 28, 3) * span + drift * t) % span) + span) % span) - L;
    const fade = 1 - ss(0.65 * L, L, Math.abs(s));
    if (fade <= 0.001) continue;
    out.push({
      x: cx + ux * s + px * q, y: cy + uy * s + py * q,
      alt: ground + alt0 * (0.85 + 0.3 * hash(k, 28, 4)),
      size, opacity: look.opacity * (0.7 + 0.3 * hash(k, 28, 6)) * fade,
      rotation: hash(k, 28, 7) * Math.PI * 2,
      // The size in the seed: a new sky's cloud is a new puff (the pool keeps a puff's shape by its seed).
      seed: k + Math.round(size) * 100 + 0.5,
    });
  }
  return out;
}
