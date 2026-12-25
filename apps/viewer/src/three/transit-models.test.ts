import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { busGeometry, cyclistGeometry, sedanGeometry, tramSectionGeometry } from './transit-models';
import { BUS_LENGTH, TRAM_SECTION } from '../core/transit';

const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
const tris = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;

describe('W7 vehicle bodies', () => {
  it('a car 4.4 x 1.8 x ~1.5 m with colours and normals, light enough to instance by the thousand', () => {
    const g = sedanGeometry(), s = size(g);
    expect(s.x).toBeGreaterThan(4.3); expect(s.x).toBeLessThan(4.7);
    expect(s.y).toBeGreaterThan(1.7); expect(s.y).toBeLessThan(1.9);
    expect(s.z).toBeGreaterThan(1.4); expect(s.z).toBeLessThan(1.6);
    expect(g.getAttribute('color')).toBeTruthy(); expect(g.getAttribute('normal')).toBeTruthy();
    expect(tris(g)).toBeLessThan(1200);
  });
  it('a tram section, a bus, a cyclist at their real sizes', () => {
    const t = size(tramSectionGeometry());
    expect(t.x).toBeCloseTo(TRAM_SECTION, 1); expect(t.y).toBeGreaterThan(2.3); expect(t.z).toBeGreaterThan(3); expect(t.z).toBeLessThan(3.4);
    const b = size(busGeometry());
    expect(b.x).toBeCloseTo(BUS_LENGTH, 0); expect(b.z).toBeGreaterThan(3); expect(b.z).toBeLessThan(3.5);
    const c = size(cyclistGeometry());
    expect(c.x).toBeGreaterThan(1.5); expect(c.x).toBeLessThan(2); expect(c.z).toBeGreaterThan(1.6); expect(c.z).toBeLessThan(1.9);
  });
  it('every body stands on the ground', () => {
    for (const g of [sedanGeometry(), tramSectionGeometry(), busGeometry(), cyclistGeometry()]) { g.computeBoundingBox(); expect(g.boundingBox!.min.z).toBeGreaterThanOrEqual(-0.01); expect(g.boundingBox!.min.z).toBeLessThan(0.1); }
  });
});
