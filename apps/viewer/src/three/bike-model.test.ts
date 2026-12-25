import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildBike, triangles } from './bike-model';

describe('the bicycle model', () => {
  const b = buildBike('#e8f1f2', '#ffc53d');
  it('stays under 1,500 triangles', () => {
    expect(triangles(b.group)).toBeLessThan(1500);
    expect(triangles(b.group)).toBeGreaterThan(200);
  });
  it('stands on the ground, about 1.7 m tall and 1.8 m long, facing north', () => {
    const box = new THREE.Box3().setFromObject(b.group);
    expect(box.min.z).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.z).toBeGreaterThan(1.5);
    expect(box.max.z).toBeLessThan(1.9);
    expect(box.max.y - box.min.y).toBeGreaterThan(1.5);
    expect(box.max.y - box.min.y).toBeLessThan(2);
    expect(box.max.x - box.min.x).toBeLessThan(0.7);
  });
  it('has two wheels and the cranks apart, so they can turn', () => {
    expect(b.wheels).toHaveLength(2);
    expect(b.wheels[1].position.y).toBeGreaterThan(b.wheels[0].position.y);
    expect(b.cranks.children.length).toBe(4);
  });
});

import { buildMoto } from './bike-model';
describe('the motorcycle', () => {
  it('two wheels apart, under 1,500 triangles', () => {
    const mo = buildMoto('#c9d2dc', '#e4572e');
    expect(mo.wheels).toHaveLength(2);
    expect(mo.wheels[1].position.y).toBeGreaterThan(mo.wheels[0].position.y);
    expect(triangles(mo.group)).toBeLessThan(1500);
  });
});
