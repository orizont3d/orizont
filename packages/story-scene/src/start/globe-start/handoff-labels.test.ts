import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seenOverGlobe } from './city-markers';
import { latLngToVector3 } from './utils/coordinates';

// A city's dot near the globe's edge keeps its name.
describe('a city name shows whenever its dot does', () => {
  const cam = new THREE.Vector3(0, 0, 3);
  const at = (deg: number) => new THREE.Vector3(Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180)).multiplyScalar(1.01);
  it('is seen up to the horizon from 3 radii (~70.5 degrees), a little past it at 1.01', () => {
    expect(seenOverGlobe(at(0), cam)).toBe(true);
    expect(seenOverGlobe(at(63), cam)).toBe(true);
    expect(seenOverGlobe(at(70), cam)).toBe(true);
    expect(seenOverGlobe(at(85), cam)).toBe(false);
    expect(seenOverGlobe(at(120), cam)).toBe(false);
  });
  it('shows Cluj from the start view (latitude 10, longitude -38)', () => {
    const c = latLngToVector3(10, -38, 3);
    expect(seenOverGlobe(latLngToVector3(46.7697, 23.5899, 1.01), c)).toBe(true);
    expect(seenOverGlobe(latLngToVector3(40.72585, -74.0004, 1.01), c)).toBe(true);
  });
});
