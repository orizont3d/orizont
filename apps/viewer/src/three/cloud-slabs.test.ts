import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cloudSlabs, slabGeometry } from './cloud-slabs';
import { CLOUDS } from '../core/clouds';

describe('stylised cloud plates', () => {
  it('two or three low-poly plates, the same for the same seed', () => {
    const a = slabGeometry(0.42), b = slabGeometry(0.42);
    expect(a.length).toBeGreaterThanOrEqual(2);
    expect(a.length).toBeLessThanOrEqual(3);
    expect(Array.from(a[0].attributes.position.array)).toEqual(Array.from(b[0].attributes.position.array));
    for (const g of a) expect((g.index?.count ?? 0) / 3).toBeLessThan(60);
  });
  it('flat: much wider than deep', () => {
    const box = new THREE.Box3();
    for (const g of slabGeometry(0.7)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    expect(box.max.z - box.min.z).toBeLessThan(0.5 * (box.max.x - box.min.x));
  });
  it('the pool follows the field', () => {
    const s = cloudSlabs();
    const c = { x: 0, y: 0, alt: 1500, size: 1000, opacity: 0.5, rotation: 0, seed: 0.3 };
    s.sync([c, { ...c, seed: 0.6, x: 4000 }], 'z', CLOUDS, '#ffffff');
    expect(s.group.children).toHaveLength(2);
    s.sync([c], 'z', CLOUDS, '#ffffff');
    expect(s.group.children).toHaveLength(1);
  });
});
