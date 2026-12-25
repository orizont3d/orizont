import { describe, expect, it } from 'vitest';
import { aerialFog, aerialMean, lightVector, orientRings, shade, type V3 } from './volumes';

const S = { intensity: 0.5, lightColor: [1, 1, 1] as V3, verticalGradient: true };
const grey: V3 = [0.5, 0.5, 0.5];

describe('the volumes shader twins', () => {
  it('turns MapLibre light positions into our frame', () => {
    const up = lightVector([1, 0, 0]);
    expect(up[2]).toBeCloseTo(1, 9);
    // azimuth 90 (MapLibre's convention), polar 90: along the ground; its y flips from tile space to north-up
    const flat = lightVector([1.15, 90, 90]);
    expect(Math.hypot(...flat)).toBeCloseTo(1.15, 9);
    expect(flat[2]).toBeCloseTo(0, 9);
  });
  it('lights a face towards the light more than one away from it, with the ambient floor', () => {
    const light = lightVector([1.15, 210, 30]);
    const towards = shade(grey, [light[0], light[1], 0].map((v, _i, a) => v / Math.hypot(a[0], a[1])) as V3, light, S, 1, 0, 30);
    const away = shade(grey, [-light[0], -light[1], 0].map((v, _i, a) => v / Math.hypot(a[0], a[1])) as V3, light, S, 1, 0, 30);
    expect(towards[0]).toBeGreaterThan(away[0]);
    expect(away[0]).toBeGreaterThanOrEqual(0);
    const roof = shade(grey, [0, 0, 1], light, S, 1, 0, 30);
    expect(roof[0]).toBeGreaterThan(away[0]);
  });
  it('darkens the foot of a wall with the vertical gradient, and not without', () => {
    const light = lightVector([1.15, 210, 30]);
    const n: V3 = [0, -1, 0];
    // MapLibre's gradient only bites on tall buildings (its floor is 0.84 at this intensity): a 300 m tower.
    expect(shade(grey, n, light, S, 0, 0, 300)[0]).toBeLessThan(shade(grey, n, light, S, 1, 0, 300)[0]);
    expect(shade(grey, n, light, S, 0, 0, 30)[0]).toBeCloseTo(shade(grey, n, light, S, 1, 0, 30)[0], 9);
    const flat = { ...S, verticalGradient: false };
    expect(shade(grey, n, light, flat, 0, 0, 300)[0]).toBeCloseTo(shade(grey, n, light, flat, 1, 0, 300)[0], 9);
  });
  it('averages the haze along the ray in closed form', () => {
    expect(aerialMean(0, 0, 1500)).toBe(1);
    expect(aerialMean(0, 3000, 1500)).toBeCloseTo((1 - Math.exp(-2)) / 2, 9);
    expect(aerialMean(3000, 0, 1500)).toBeCloseTo(aerialMean(0, 3000, 1500), 9); // the same ray either way
    expect(aerialMean(0, 1e6, 1500)).toBeLessThan(0.01);
  });
  it('fogs more with distance and nothing when off', () => {
    const look = { enabled: true, density: 0.14, height: 1500, strength: 1 };
    expect(aerialFog(0, 1, look)).toBe(0);
    expect(aerialFog(5000, 1, look)).toBeGreaterThan(aerialFog(1000, 1, look));
    expect(aerialFog(50000, 1, look)).toBeCloseTo(1, 3);
    expect(aerialFog(5000, 1, { ...look, strength: 0 })).toBe(0);
  });
  it('winds the outer ring counter-clockwise and the holes clockwise', () => {
    const outer: [number, number][] = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]; // clockwise as given
    const hole: [number, number][] = [[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]];   // counter-clockwise as given
    const [o, h] = orientRings([outer, hole]);
    expect(o[1]).toEqual([10, 0]);
    expect(h[1]).toEqual([2, 4]);
  });
});
