import { describe, expect, it } from 'vitest';
import { DESCENT, WINDOWS, descentAt, descentFade, descentOf, fadeExpression } from './descent-fade';
import { OPENING } from './globe-opening';
import { atmosphereBlend } from '../map/atmosphere';

describe('descent fade', () => {
  it('is all there at the globe and gone at the city', () => {
    expect(descentFade(0)).toEqual({ atmosphere: 1, halo: 1, stars: 1 });
    expect(descentFade(12)).toEqual({ atmosphere: 0, halo: 0, stars: 0 });
  });
  it('empties the sky first, the atmosphere last, and never goes up with the zoom', () => {
    const f = descentFade(5.5);
    expect(f.stars).toBeLessThan(f.halo); expect(f.halo).toBeLessThan(f.atmosphere);
    let prev = 2;
    for (let z = 3; z <= 8; z += 0.25) { const a = descentFade(z).atmosphere; expect(a).toBeLessThanOrEqual(prev); prev = a; }
  });
  it('agrees with the blend map/atmosphere.ts uses (4.5 to 7)', () => { expect(WINDOWS.atmosphere).toEqual([4.5, 7]); });
  it('builds a monotonic interpolate expression over zoom', () => {
    const e = fadeExpression([4.5, 7]);
    expect(e.slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']]);
    const stops = e.slice(3) as number[];
    expect(stops).toHaveLength(10); expect(stops[1]).toBe(1); expect(stops[9]).toBeCloseTo(0, 12);
    for (let i = 2; i < stops.length; i += 2) expect(stops[i]).toBeGreaterThan(stops[i - 2]);
  });
  it('the wired descent: off unless the clip asks, the look or its own numbers', () => {
    expect(descentOf({})).toBeNull(); expect(descentOf({ clip: {} })).toBeNull(); expect(descentOf({ clip: { descent: false } })).toBeNull();
    expect(descentOf({ clip: { descent: true } })).toEqual(DESCENT);
    expect(descentOf({ clip: { descent: { blend: 0.5, stars: [2, 3] } } })).toEqual({ ...DESCENT, blend: 0.5, stars: [2, 3] });
    expect(descentOf({ clip: { descent: { blend: 7, stars: [3, 2] } } })).toEqual({ ...DESCENT, blend: 1 }); // nonsense falls back, the blend clamped
  });
  it('the wired descent: stars and a thin atmosphere on the far globe, both gone by the bare zoom where the map takes over', () => {
    expect(descentAt(0, DESCENT)).toEqual({ stars: 1, atmosphere: DESCENT.blend, veil: 'rgba(3, 6, 12, 0.000)' });
    expect(DESCENT.blend).toBeLessThanOrEqual(0.4); // thin
    const at = descentAt(OPENING.bareBelow, DESCENT);
    expect(at.stars).toBe(0); expect(at.atmosphere).toBe(0); expect(at.veil).toBe('rgba(3, 6, 12, 1.000)');
    expect(DESCENT.stars[1]).toBeLessThanOrEqual(OPENING.bareBelow); expect(DESCENT.atmosphere[1]).toBeLessThanOrEqual(OPENING.bareBelow);
    // the map's own sky starts its atmosphere from 0 above the bare zoom: no jump at the hand-over
    const own = atmosphereBlend(0.8) as unknown[];
    expect(own[3]).toBeGreaterThanOrEqual(OPENING.bareBelow); expect(own[4]).toBe(0);
  });
  it('the wired descent: the sky empties first, nothing rises on the way down, the same zoom gives the same frame, no NaN', () => {
    let s = 2, a = 2;
    for (let z = 0; z <= 6; z += 0.05) {
      const now = descentAt(z, DESCENT);
      expect(now.stars).toBeLessThanOrEqual(s); expect(now.atmosphere).toBeLessThanOrEqual(a); s = now.stars; a = now.atmosphere;
      expect(now).toEqual(descentAt(z, DESCENT));
      if (now.stars > 0 && now.stars < 1) expect(now.atmosphere).toBeGreaterThan(0); // stars never outlast the haze
    }
    expect(descentAt(NaN, DESCENT).stars).toBe(1);
  });
});
