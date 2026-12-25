import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { lampGeometry } from './lamp-shapes';

describe('the lamp models', () => {
  it('stands the cobra-head on the ground, z up, its lens 9 m up and out toward -y', () => {
    const { metal, lensAt } = lampGeometry('cobra');
    metal.computeBoundingBox();
    expect(metal.boundingBox!.min.z).toBeCloseTo(0, 5);
    expect(metal.boundingBox!.max.z).toBeGreaterThan(9);
    expect(lensAt.z).toBeGreaterThan(8.8);
    expect(lensAt.y).toBeLessThan(-2);
  });

  it('turns the arm toward a road to the east with a quarter turn', () => {
    const { lensAt } = lampGeometry('flat');
    const yaw = Math.atan2(1, -0); // a road due east (+x)
    const p = lensAt.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw));
    expect(p.x).toBeGreaterThan(1);
    expect(Math.abs(p.y)).toBeLessThan(0.01);
  });
});
