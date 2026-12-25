import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FigureLayer } from './figure-layer';
import { PERSON_M, STRIDE_M } from '../core/figure';

type Inside = { people: Map<string, { group: THREE.Group; legs: THREE.Object3D[] }> };

describe('the figure layer', () => {
  it('a person 1.75 m tall, at the place, turned to the heading; hidden with null', () => {
    const layer = new FigureLayer('#c62f36');
    layer.set('scale', { lng: 23.5895, lat: 46.7698, alt: 340, heading: 90, distance: null });
    const p = (layer as unknown as Inside).people.get('scale')!;
    const box = new THREE.Box3().setFromObject(p.group);
    expect(box.max.z - box.min.z).toBeCloseTo(PERSON_M, 1);
    const [x, y, z] = p.group.position.toArray();
    expect(Math.abs(x) + Math.abs(y)).toBeLessThan(1e-6);
    expect(z).toBe(340);
    expect(p.group.rotation.z).toBeCloseTo(-Math.PI / 2, 9);
    layer.set('scale', null);
    expect(p.group.visible).toBe(false);
  });
  it('the walker strides with the distance; standing, the legs hang straight', () => {
    const layer = new FigureLayer('#c62f36');
    layer.set('walker', { lng: 23.59, lat: 46.77, alt: 0, heading: 0, distance: STRIDE_M / 4 });
    const p = (layer as unknown as Inside).people.get('walker')!;
    expect(p.legs[0].rotation.x).toBeCloseTo(0.45, 9);
    expect(p.legs[1].rotation.x).toBeCloseTo(-0.45, 9);
    layer.set('walker', { lng: 23.59, lat: 46.77, alt: 0, heading: 0, distance: null });
    expect(p.legs[0].rotation.x).toBe(0);
  });
});
