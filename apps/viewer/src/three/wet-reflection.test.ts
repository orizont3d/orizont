import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mirrorAbout, wetReflection } from './wet-reflection';

describe('the lights mirrored in the wet road (after three.js Reflector)', () => {
  it('mirrors a point about the road plane: a lamp 0.7 m over a road at 412 m lands 0.7 m under it, the place kept', () => {
    const p = new THREE.Vector3(12, -5, 412.7).applyMatrix4(mirrorAbout(412));
    expect(p.x).toBe(12);
    expect(p.y).toBe(-5);
    expect(p.z).toBeCloseTo(411.3, 9);
  });
  it('leaves a point of the road where it is, and twice is the identity', () => {
    expect(new THREE.Vector3(3, 4, 7).applyMatrix4(mirrorAbout(7)).z).toBe(7);
    const twice = mirrorAbout(7).multiply(mirrorAbout(7));
    expect(twice.elements.map((v) => Math.round(v * 1e9) / 1e9)).toEqual(new THREE.Matrix4().elements);
  });
  it('is off until a layer draws it', () => {
    expect(wetReflection.texture).toBeNull();
    expect(wetReflection.strength).toBe(0);
  });
});
