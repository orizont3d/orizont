// The motion kit, part 8: noise and loops, for subtle motion that is the same on every render. `noise1d` is value
// noise on a line (a fixed number at every whole x from an integer hash, a smooth blend between them); `loopNoise`
// repeats exactly every `period`, so a short clip can loop without a seam. Never for the camera
// and never for a label's place; for what is uncertain or alive (a ring that breathes, a soft opacity).
// Pure: no Math.random, no clock.

/** A whole number and a seed to a number in 0..1: FNV-1a over their bytes (public domain, the hash core/drawn-reveal.ts
 *  already uses for its ids), then two more rounds so neighboring numbers give unrelated values. */
export function hash01(i: number, seed = 0): number {
  let h = 2166136261;
  for (const v of [i | 0, seed | 0]) for (let b = 0; b < 4; b++) { h ^= (v >>> (8 * b)) & 0xff; h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 16777619);
  h ^= h >>> 13; h = Math.imul(h, 16777619);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth noise at x, in -1..1. `period` (a whole number above 0): the noise repeats every `period` units of x. */
export function noise1d(x: number, seed = 0, period = 0): number {
  const i = Math.floor(x), f = x - i, p = Math.round(period);
  const at = (k: number) => hash01(p > 0 ? ((k % p) + p) % p : k, seed) * 2 - 1;
  return at(i) + (at(i + 1) - at(i)) * smooth(f);
}

/** The time inside a loop: 'cycle' runs 0..period again and again, 'pingpong' goes there and back. */
export function loop(t: number, period: number, mode: 'cycle' | 'pingpong' = 'cycle'): number {
  if (!(period > 0)) return t;
  if (mode === 'cycle') return ((t % period) + period) % period;
  const u = ((t % (2 * period)) + 2 * period) % (2 * period);
  return u <= period ? u : 2 * period - u;
}

export interface WiggleLook {
  /** Changes a second. */
  freq: number;
  /** The largest change, in the unit of what is wiggled. */
  amp: number;
  seed: number;
  /** Seconds after which the motion repeats exactly (0 = it never repeats). */
  loop: number;
}
export const WIGGLE: WiggleLook = { freq: 0.6, amp: 1, seed: 1, loop: 0 };

/** A value wandering between -amp and amp at `t` seconds. With `loop`, the same value every `loop` seconds (the
 *  frequency rounded so a whole number of changes fits the loop). Reduced motion: 0, the still value. */
export function wiggle(t: number, look: Partial<WiggleLook> = {}, reduced = false): number {
  if (reduced) return 0;
  const l = { ...WIGGLE, ...look };
  if (l.loop > 0) {
    const cells = Math.max(1, Math.round(l.freq * l.loop));
    return l.amp * noise1d((loop(t, l.loop) / l.loop) * cells, l.seed, cells);
  }
  return l.amp * noise1d(t * l.freq, l.seed);
}
