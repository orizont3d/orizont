import { describe, expect, it } from 'vitest';
import { DEFAULT_FOV, fovAt, PLAN_FOV, scaleRatio } from './plan';
import { metresPerPixel } from './scale';

describe('plan mode', () => {
  it('moves the field of view from one end to the other, monotonically', () => {
    expect(fovAt(0, DEFAULT_FOV, PLAN_FOV)).toBeCloseTo(DEFAULT_FOV, 6);
    expect(fovAt(1, DEFAULT_FOV, PLAN_FOV)).toBeCloseTo(PLAN_FOV, 6);
    let prev = Infinity;
    for (let t = 0; t <= 1.0001; t += 0.05) { const f = fovAt(t, DEFAULT_FOV, PLAN_FOV); expect(f).toBeLessThanOrEqual(prev + 1e-9); prev = f; }
    // Outside 0..1 it stays at the ends.
    expect(fovAt(-1, DEFAULT_FOV, PLAN_FOV)).toBeCloseTo(DEFAULT_FOV, 6);
    expect(fovAt(2, DEFAULT_FOV, PLAN_FOV)).toBeCloseTo(PLAN_FOV, 6);
  });

  it('halfway in the camera distance, not halfway in degrees', () => {
    const mid = fovAt(0.5, DEFAULT_FOV, PLAN_FOV);
    const tan = (d: number) => Math.tan((d * Math.PI) / 360);
    expect(tan(mid)).toBeCloseTo(Math.sqrt(tan(DEFAULT_FOV) * tan(PLAN_FOV)), 6);
  });

  it('gives a numeric scale with two significant figures', () => {
    const r = scaleRatio(46.77, 15);
    const raw = metresPerPixel(46.77, 15) / (0.0254 / 96);
    expect(Math.abs(r.n - raw) / raw).toBeLessThan(0.05);
    expect(String(r.n).replace(/0+$/, '').length).toBeLessThanOrEqual(2);
    expect(r.label).toMatch(/^1:\d{1,3}( \d{3})*$/);
    // A zoom further in is a larger scale (smaller N).
    expect(scaleRatio(46.77, 17).n).toBeLessThan(r.n);
  });
});
