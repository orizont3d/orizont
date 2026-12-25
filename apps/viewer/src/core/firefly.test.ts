// The firefly look's numbers: three passes per light, sizes by zoom, the breathing and its stillness.
import { describe, expect, it } from 'vitest';
import { FIREFLY, byZoom, fireflyFilter, fireflyIds, fireflyNightShare, fireflyPasses, twinkleFactors, twinkleOpacity, TWINKLE_GROUPS } from './firefly';
import { fxDefaults } from './fx';

describe('the firefly look', () => {
  it('is off by default and has its defaults in fx.firefly', () => {
    expect(FIREFLY.enabled).toBe(false);
    expect(fxDefaults().firefly).toEqual(FIREFLY);
  });
  it('draws a light as a wide faint halo, a smaller brighter one and a small core', () => {
    const [outer, inner, core] = fireflyPasses(FIREFLY);
    expect(outer.size).toBe(FIREFLY.radius);
    expect(inner.size).toBeLessThan(outer.size); expect(core.size).toBeLessThan(inner.size);
    expect(inner.opacity).toBeGreaterThan(outer.opacity); expect(core.opacity).toBeGreaterThan(inner.opacity);
    expect(outer.blur).toBe(1); expect(core.core).toBe(true);
  });
  it('scales the halos with the intensity, caps every opacity at 1 and goes dark at 0', () => {
    const half = fireflyPasses({ ...FIREFLY, intensity: 0.5 }), full = fireflyPasses(FIREFLY), over = fireflyPasses({ ...FIREFLY, intensity: 9 });
    expect(half[0].opacity).toBeCloseTo(full[0].opacity / 2, 6);
    for (const p of over) expect(p.opacity).toBeLessThanOrEqual(1);
    expect(fireflyPasses({ ...FIREFLY, intensity: 0 }).map((p) => p.opacity)).toEqual([0, 0, 0]);
  });
  it('keeps the core share and the radius inside their bounds', () => {
    expect(fireflyPasses({ ...FIREFLY, radius: 20, coreShare: 5 })[2].size).toBe(10);
    expect(fireflyPasses({ ...FIREFLY, radius: -3, coreShare: 0 })[0].size).toBe(1);
  });
  it('shrinks a size with the zoom', () => {
    expect(byZoom(20)).toEqual(['interpolate', ['linear'], ['zoom'], 10, 6, 16, 20, 19, 32]);
  });
  it('reads the layer list without blanks or repeats', () => {
    expect(fireflyIds(' od:zboruri, ,od:rute-aeriene,od:zboruri ')).toEqual(['od:zboruri', 'od:rute-aeriene']);
    expect(fireflyIds('')).toEqual([]);
  });
  it('stands still without a twinkle and for a visitor who asked for less motion', () => {
    expect(twinkleFactors(123, { twinkle: 0, period: 600 })).toEqual([1, 1, 1, 1]);
    expect(twinkleFactors(123, { twinkle: 0.5, period: 600 }, true)).toEqual([1, 1, 1, 1]);
    expect(twinkleOpacity(0.4, [1, 1, 1, 1])).toBe(0.4);
  });
  it('breathes in groups a quarter of a period apart, never below 1 - twinkle, the same at the same clock', () => {
    const look = { twinkle: 0.4, period: 600 };
    const f = twinkleFactors(0, look);
    expect(f).toHaveLength(TWINKLE_GROUPS);
    expect(f[0]).toBe(1); expect(f[2]).toBeCloseTo(0.6, 6); expect(f[1]).toBeCloseTo(0.8, 6);
    for (let s = 0; s < 1200; s += 37) for (const v of twinkleFactors(s, look)) { expect(v).toBeGreaterThanOrEqual(0.6 - 1e-9); expect(v).toBeLessThanOrEqual(1); }
    expect(twinkleFactors(600, look)).toEqual(f);
    expect(twinkleFactors(4321, look)).toEqual(twinkleFactors(4321, look));
  });
  it('gives the opacity by the point\'s group', () => {
    expect(twinkleOpacity(0.5, [1, 0.8, 0.6, 0.8])).toEqual(['match', ['%', ['id'], 4], 0, 0.5, 1, 0.4, 2, 0.3, 0.4]);
  });
  it('narrows a line\'s filter to the features with a property, and leaves it alone without a usable name', () => {
    const f = ['==', ['get', 'kind'], 'airline'];
    expect(fireflyFilter(f, 'low')).toEqual(['all', f, ['to-boolean', ['get', 'low']]]);
    expect(fireflyFilter(undefined, ' low ')).toEqual(['to-boolean', ['get', 'low']]);
    expect(fireflyFilter(f, '')).toBe(f);
    expect(fireflyFilter(f, '["get"]')).toBe(f);
    expect(FIREFLY.only).toBe('');
  });
  it('keeps its lights whatever the hour, unless it follows the Sun: whole at night, gone by day, falling in between', () => {
    expect(fireflyNightShare(30, FIREFLY)).toBe(1);
    const look = { ...FIREFLY, bySun: true };
    expect(fireflyNightShare(-20, look)).toBe(1);
    expect(fireflyNightShare(-6, look)).toBe(1);
    expect(fireflyNightShare(2, look)).toBe(0);
    expect(fireflyNightShare(40, look)).toBe(0);
    expect(fireflyNightShare(-2, look)).toBe(0.5);
    const shares = [-6, -4, -2, 0, 2].map((a) => fireflyNightShare(a, look));
    expect(shares.every((s, i) => i === 0 || s < shares[i - 1])).toBe(true);
  });
});
