// The Sun's two shadow cascades (core/sun-cascades.ts, after slop-newyork, MIT).
import { describe, expect, it } from 'vitest';
import { cascadeBias, cascadeRadii, casterReach, fitCascade, lightBasis, packDepth, shadedBy, shadowCoord, unpackDepth } from './sun-cascades';
import { sunLocal } from './ink';
import { CSM } from './realism-light';

describe('the cascades', () => {
  const sun = sunLocal(200, 22);
  it('are two, 2048 px, his normal bias of 0.05 m, the far one four times the near one', () => {
    expect(CSM).toEqual({ cascades: 2, size: 2048, normalBias: 0.05 });
    const [near, far] = cascadeRadii(400);
    expect(near).toBe(300); expect(far).toBe(1200);
    expect(cascadeRadii(10)[0]).toBe(60); expect(cascadeRadii(1e5)[1]).toBe(3000);
  });
  it('have axes across the Sun\'s ray', () => {
    for (const s of [sun, sunLocal(90, 2), [0, 0, 1] as const]) {
      const { right, up } = lightBasis(s);
      const d = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      expect(d(right, up)).toBeCloseTo(0, 9); expect(d(right, s)).toBeCloseTo(0, 9); expect(d(up, s)).toBeCloseTo(0, 9);
      expect(Math.hypot(...right)).toBeCloseTo(1, 9); expect(Math.hypot(...up)).toBeCloseTo(1, 9);
    }
  });
  it('put the focus in the middle of the map and nearer the Sun at a smaller depth', () => {
    const c = fitCascade([120, -40, 5], 300, sun, 2048, casterReach(sun, 150, 600));
    const [u, v, d] = shadowCoord(c, [120, -40, 5]);
    expect(Math.abs(u - 0.5)).toBeLessThan(1 / 2048); expect(Math.abs(v - 0.5)).toBeLessThan(1 / 2048);
    expect(d).toBeGreaterThan(0); expect(d).toBeLessThan(1);
    const towards = shadowCoord(c, [120 + sun[0] * 50, -40 + sun[1] * 50, 5 + sun[2] * 50]);
    expect(towards[2]).toBeLessThan(d);
    expect(Math.abs(towards[0] - u)).toBeLessThan(1e-9); expect(Math.abs(towards[1] - v)).toBeLessThan(1e-9);
  });
  it('snap to whole texels: a small move of the view does not move the map', () => {
    const a = fitCascade([100, 100, 0], 300, sun, 2048, 400), b = fitCascade([100.05, 100.02, 0], 300, sun, 2048, 400);
    const p: [number, number, number] = [130, 80, 12];
    const ca = shadowCoord(a, p), cb = shadowCoord(b, p);
    // the same texel, or exactly one whole texel apart
    for (const k of [0, 1]) { const steps = (ca[k] - cb[k]) * 2048; expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6); }
  });
  it('shade the ground behind a roof and not beside it', () => {
    const c = fitCascade([0, 0, 0], 300, sun, 2048, casterReach(sun, 150, 600));
    const h = 20, k = h / sun[2], top: [number, number, number] = [10, 10, h];
    const behind: [number, number, number] = [top[0] - sun[0] * k, top[1] - sun[1] * k, 0];
    expect(shadedBy(c, behind, top)).toBe(true);
    expect(shadedBy(c, [behind[0] + 30, behind[1], 0], top)).toBe(false);
    expect(shadedBy(c, top, top)).toBe(false); // a roof does not shade itself
  });
  it('offset by his normal bias plus the cascade\'s own texels', () => {
    const c = fitCascade([0, 0, 0], 300, sun, 2048, 400), b = cascadeBias(c, CSM.normalBias);
    expect(b.normal).toBeCloseTo(0.05 + 1.5 * (600 / 2048), 9);
    expect(b.depth * c.depth).toBeCloseTo(0.15 + 0.5 * (600 / 2048), 9);
  });
  it('pack a depth into four channels and back', () => {
    for (const d of [0, 0.000123, 0.25, 0.5, 0.73219, 0.99999]) {
      const p = packDepth(d);
      expect(unpackDepth(p)).toBeCloseTo(d, 7);
      // as stored in 8 bits per channel
      expect(unpackDepth(p.map((v) => Math.round(v * 255) / 255))).toBeCloseTo(d, 4);
    }
  });
});
