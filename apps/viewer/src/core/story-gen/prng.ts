// The story generator's only source of chance (spec 4.1): mulberry32, a 32-bit seeded generator, the same sequence in
// Node and in the browser. Never Math.random, never the clock. The generator draws in a fixed order, so one seed gives
// one story.

/** mulberry32 (public domain, Tommy Ettinger): a float in [0, 1) per call. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  /** A float in [0, 1). */
  next(): number;
  /** A number in [lo, hi), rounded to `d` decimals. */
  range(lo: number, hi: number, d?: number): number;
  /** An integer in [lo, hi]. */
  int(lo: number, hi: number): number;
  /** One item, all equally likely. */
  pick<T>(xs: readonly T[]): T;
  /** One item, likely in proportion to its weight (weights <= 0 never drawn while any is > 0). */
  weighted<T>(xs: readonly T[], weight: (x: T) => number): T;
  /** True with probability p. */
  chance(p: number): boolean;
}

export function rngOf(seed: number): Rng {
  if (!Number.isInteger(seed) || seed < 1 || seed > 2 ** 31) throw new Error(`the seed is an integer from 1 to 2^31, got ${seed}`);
  const next = mulberry32(seed);
  const r: Rng = {
    next,
    range: (lo, hi, d = 2) => Number((lo + next() * (hi - lo)).toFixed(d)),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (xs) => { if (!xs.length) throw new Error('pick from nothing'); return xs[Math.floor(next() * xs.length)]; },
    weighted: (xs, weight) => {
      if (!xs.length) throw new Error('pick from nothing');
      const ws = xs.map((x) => Math.max(0, weight(x))), sum = ws.reduce((a, b) => a + b, 0);
      if (sum <= 0) return r.pick(xs);
      let u = next() * sum;
      for (let i = 0; i < xs.length; i++) { u -= ws[i]; if (u < 0) return xs[i]; }
      return xs[xs.length - 1];
    },
    chance: (p) => next() < p,
  };
  return r;
}
