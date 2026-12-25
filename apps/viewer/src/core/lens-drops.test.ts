import { describe, expect, it } from 'vitest';
import { LENS_DROPS, dropAt, wetness } from './lens-drops';
import { fxDefaults } from './fx';

describe('the drops on the lens', () => {
  it('are dry without rain, wetter with more rain, always there by hand', () => {
    const on = { ...LENS_DROPS, enabled: true };
    expect(wetness(LENS_DROPS, { kind: 'rain', density: 3 })).toBe(0);
    expect(wetness(on, null)).toBe(0);
    expect(wetness(on, { kind: 'snow', density: 3 })).toBe(0);
    expect(wetness(on, { kind: 'rain', density: 1.5 })).toBeCloseTo(0.6, 6);
    expect(wetness(on, { kind: 'rain', density: 3 })).toBeCloseTo(1, 6);
    expect(wetness({ ...on, source: 'manual' }, null)).toBeCloseTo(0.6, 6);
    expect(fxDefaults().lensDrops.enabled).toBe(false);
  });
  it('places a drop from its seed, the same twice, trickling or not', () => {
    const a = dropAt(7, 3), b = dropAt(7, 3);
    expect(a).toEqual(b);
    for (let s = 1; s < 40; s++) { const d = dropAt(s, 10); expect(d.x).toBeGreaterThanOrEqual(0.2); expect(d.x).toBeLessThanOrEqual(0.8); expect(d.y).toBeGreaterThanOrEqual(0); expect(d.y).toBeLessThan(1); expect(d.r).toBeGreaterThanOrEqual(0.08); }
    const movers = Array.from({ length: 300 }, (_, s) => dropAt(s + 1, 0).moving).filter(Boolean).length;
    expect(movers).toBeGreaterThan(60); expect(movers).toBeLessThan(150);
    const m = Array.from({ length: 300 }, (_, s) => s + 1).find((s) => dropAt(s, 0).moving)!;
    expect(dropAt(m, 5).y).not.toBe(dropAt(m, 0).y);
  });
});
