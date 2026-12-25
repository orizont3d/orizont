// Clouds: a deterministic field, drifting and wrapping, with shadows cast away from the sun.
import { describe, expect, it } from 'vitest';
import { CLOUDS, cloudsAround, hash, shadowOffset, SKIES, withSky } from './clouds';

describe('cloud field', () => {
  const p = { ...CLOUDS, mode: 'sprite' as const };
  it('gives the same clouds for the same place and time, about the coverage asked, none when off', () => {
    const a = cloudsAround(0, 0, 10000, 100, p), b = cloudsAround(0, 0, 10000, 100, p);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(5); expect(a.length).toBeLessThan(40);
    expect(cloudsAround(0, 0, 10000, 100, { ...p, mode: 'off' })).toEqual([]);
    expect(cloudsAround(0, 0, 10000, 0, { ...p, coverage: 1 }).length).toBeGreaterThan(a.length);
  });
  it('drifts with the wind and stays inside its cell', () => {
    const t0 = cloudsAround(0, 0, 3000, 0, { ...p, coverage: 1, wind: 90 });
    const t1 = cloudsAround(0, 0, 3000, 10, { ...p, coverage: 1, wind: 90 });
    const c0 = t0.find((c) => c.seed === t1[0]?.seed) ?? t0[0];
    const c1 = t1.find((c) => c.seed === c0.seed);
    if (c1) { expect(Math.abs(c1.x - c0.x)).toBeLessThanOrEqual(4000); expect(c1.y).toBeCloseTo(c0.y); }
    expect(hash(3, 4)).toBe(hash(3, 4)); expect(hash(3, 4)).not.toBe(hash(4, 3));
  });
  it('casts the shadow away from the sun, further when the sun is low, none at night', () => {
    const noon = shadowOffset(180, 60, 1500)!, evening = shadowOffset(270, 20, 1500)!;
    expect(noon[1]).toBeGreaterThan(0); expect(Math.abs(noon[0])).toBeLessThan(1);
    expect(evening[0]).toBeGreaterThan(0); expect(Math.hypot(...evening)).toBeGreaterThan(Math.hypot(...noon));
    expect(shadowOffset(0, -5, 1500)).toBeNull();
  });
});

describe('named skies', () => {
  it('fills the amounts from the word, keeps the values a theme wrote itself, leaves a look without a word alone', () => {
    const p = { ...CLOUDS, mode: 'sprite' as const };
    expect(withSky(p)).toEqual(p);
    const broken = withSky({ ...p, sky: 'broken' });
    expect(broken.coverage).toBe(SKIES.broken.coverage);
    expect(broken.size).toBe(SKIES.broken.size);
    const own = withSky({ ...p, sky: 'broken', coverage: 0.2 }, new Set(['coverage', 'sky']));
    expect(own.coverage).toBe(0.2);
    expect(own.opacity).toBe(SKIES.broken.opacity);
    // the words climb: more cover, more opacity, bigger clouds
    const order = ['clear', 'fair', 'scattered', 'broken', 'overcast'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(SKIES[order[i]].coverage).toBeGreaterThan(SKIES[order[i - 1]].coverage);
      expect(SKIES[order[i]].size).toBeGreaterThanOrEqual(SKIES[order[i - 1]].size);
    }
    expect(SKIES.overcast.coverage).toBe(1);
    // more clouds from the word, deterministically
    expect(cloudsAround(0, 0, 10000, 100, broken).length).toBeGreaterThan(cloudsAround(0, 0, 10000, 100, withSky({ ...p, sky: 'clear' })).length);
  });
});
