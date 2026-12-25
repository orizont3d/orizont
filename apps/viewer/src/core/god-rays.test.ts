// The god rays' numbers. Off by default; three shrinking passes; the Sun's place
// on screen from the real Sun; gone with the Sun down, high, behind the camera or far off frame.
import { describe, expect, it } from 'vitest';
import { GOD_RAYS, godRaysLook, godRaysWeight, passSteps, sunPointMerc, toUv } from './god-rays';
import { readFileSync } from 'node:fs';

describe('god rays (fx.godRays, after three.js GodRaysShader, MIT)', () => {
  it('is off by default, at a quarter of the size', () => {
    expect(GOD_RAYS.enabled).toBe(false); expect(GOD_RAYS.resolution).toBe(0.25);
    expect(godRaysLook({ fx: { godRays: { enabled: true } } }).enabled).toBe(true);
  });
  it('three passes, each step a sixth of the last (216 effective taps)', () => {
    const [a, b, c] = passSteps(1);
    expect(a).toBeCloseTo(1 / 6, 9); expect(b).toBeCloseTo(1 / 36, 9); expect(c).toBeCloseTo(1 / 216, 9);
  });
  it('the Sun\'s point lies along its azimuth, up by its altitude (mercator: y grows south)', () => {
    const [x, y, z] = sunPointMerc([0.5, 0.5], 1e-7, 270, 3.8);
    expect(x).toBeLessThan(0.5); expect(y).toBeCloseTo(0.5, 9); expect(z).toBeGreaterThan(0);
    const [, ys] = sunPointMerc([0.5, 0.5], 1e-7, 180, 20);
    expect(ys).toBeGreaterThan(0.5);
  });
  it('projects through a column-major matrix; behind the camera is not in front', () => {
    const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    expect(toUv(id, [0, 0, 0])).toEqual({ u: 0.5, v: 0.5, front: true });
    const flip = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1];
    expect(toUv(flip, [0, 0, 0]).front).toBe(false);
  });
  it('weighs the rays: the low Sun on frame full; down, high, behind or far off frame none', () => {
    const on = { u: 0.5, v: 0.6, front: true };
    expect(godRaysWeight(3.8, on)).toBeCloseTo(1, 6);
    expect(godRaysWeight(0.2, on)).toBe(0);
    expect(godRaysWeight(40, on)).toBe(0);
    expect(godRaysWeight(3.8, { ...on, front: false })).toBe(0);
    expect(godRaysWeight(3.8, { u: 1.6, v: 0.5, front: true })).toBe(0);
    expect(godRaysWeight(3.8, { u: 1.2, v: 0.5, front: true })).toBeGreaterThan(0);
  });
  it('the layer keeps the six unrolled taps and adds, never replaces', () => {
    const src = readFileSync(new URL('../three/god-rays-layer.ts', import.meta.url), 'utf8');
    expect(src.match(/<= iters && uv\.y < 1\.0/g)).toHaveLength(6);
    expect(src).toContain('blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor');
  });
});
