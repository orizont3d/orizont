// The city markers without React: two instanced sets (the steady cores, then the flares), made again only when the
// cities or their look change, and a click finds the city under the pointer.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCityMarkers, markersAt, markersKey } from './city-markers';
import { latLngToVector3 } from './utils/coordinates';

const cities = [{ id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77 }, { id: 'manhattan', name: 'Manhattan', lng: -73.97, lat: 40.78 }];
const labels = { current: new Map<string, HTMLButtonElement>() };

describe('the start globe city markers', () => {
  it('adds the steady cores, then the flares, to the scene, and takes them out at dispose', () => {
    const scene = new THREE.Scene();
    const m = createCityMarkers(scene, { cities, labels, accent: '#ff6a00' });
    expect(m.meshes).toHaveLength(2);
    expect(m.meshes[0].id).toBeLessThan(m.meshes[1].id);
    expect(m.meshes.every((x) => x.count === 2 && (x.material as THREE.ShaderMaterial).blending === THREE.AdditiveBlending)).toBe(true);
    expect(scene.children).toHaveLength(2);
    m.dispose();
    expect(scene.children).toHaveLength(0);
  });
  it('only the steady cores with steadyOnly, nothing for no cities', () => {
    expect(createCityMarkers(new THREE.Scene(), { cities, labels, steadyOnly: true }).meshes).toHaveLength(1);
    expect(createCityMarkers(new THREE.Scene(), { cities: [], labels }).meshes).toHaveLength(0);
  });
  it('keys by content: a new array with the same cities is the same set', () => {
    expect(markersKey({ cities: cities.map((c) => ({ ...c })), labels, accent: '#ff6a00' })).toBe(markersKey({ cities, labels, accent: '#ff6a00' }));
    expect(markersKey({ cities, labels, accent: '#ff6a00' })).not.toBe(markersKey({ cities, labels, accent: '#43d9cd' }));
  });
  it('a click on the screen point of a city finds it', () => {
    const m = createCityMarkers(new THREE.Scene(), { cities, labels });
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    latLngToVector3(46.77, 23.59, 3, cam.position);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const size = { width: 800, height: 800 };
    const p = latLngToVector3(46.77, 23.59, 1.01).project(cam);
    const hits = markersAt(m, cam, ((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height, size);
    expect(hits.map((h) => h.id)).toContain('cluj-napoca');
    expect(markersAt(m, cam, 5, 5, size)).toEqual([]);
  });
});
