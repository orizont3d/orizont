import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildCar } from './vehicle-models';
import { LOOK } from './vehicle-layer';

const colours = (g: THREE.Object3D) => {
  const out = new Set<string>();
  g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (m && 'color' in m && m.type === 'MeshLambertMaterial') out.add(`#${m.color.getHexString()}`); });
  return out;
};

describe('the local car (F23)', () => {
  // The headlight beams draw a small canvas gradient: a stand-in context is enough for the shapes.
  beforeAll(() => {
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  it('a Dacia 1300 in ivory, narrower and lower than the generic car', () => {
    const d = buildCar({ ...LOOK, car: 'dacia-1300' }), c = buildCar(LOOK);
    expect(colours(d.group).has('#ece4cf')).toBe(true);
    const bd = new THREE.Box3().setFromObject(d.group), bc = new THREE.Box3().setFromObject(c.group);
    expect(bd.max.z).toBeLessThan(bc.max.z);
  });
  it('a yellow New York taxi with its roof sign', () => {
    const t = buildCar({ ...LOOK, car: 'taxi-ny' });
    expect(colours(t.group).has('#f6b800')).toBe(true);
    expect(new THREE.Box3().setFromObject(t.group).max.z).toBeGreaterThan(2);
  });
  it("a theme's own body colour wins over the local one", () => {
    const d = buildCar({ ...LOOK, body: '#123456', car: 'dacia-1300' });
    expect(colours(d.group).has('#123456')).toBe(true);
    expect(colours(d.group).has('#ece4cf')).toBe(false);
  });
});
