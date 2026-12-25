import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeSunDirection } from './utils/sun';
import { latLngToVector3 } from './utils/coordinates';

// `?w=2026-11-01T06:00&only=map`: is the Sun of the link's moment where it should be?
const lit = (lat: number, lng: number, when: string) => latLngToVector3(lat, lng, 1).normalize().dot(computeSunDirection(new THREE.Vector3(), new Date(when)));
const CLUJ = [46.7697, 23.5899] as const, NYC = [40.78, -73.97] as const;

describe('the start globe\'s Sun at the link\'s moment', () => {
  it('2026-11-01 06:00 UTC: Cluj just after sunrise, Manhattan in the night', () => {
    const c = lit(...CLUJ, '2026-11-01T06:00:00Z');
    expect(c).toBeGreaterThan(0.05);
    expect(c).toBeLessThan(0.3);
    expect(lit(...NYC, '2026-11-01T06:00:00Z')).toBeLessThan(-0.3);
  });
  it('2026-11-01 23:00 UTC: both in the night', () => {
    expect(lit(...CLUJ, '2026-11-01T23:00:00Z')).toBeLessThan(0);
    expect(lit(...NYC, '2026-11-01T23:00:00Z')).toBeLessThan(0);
  });
  it('2025-06-21 12:00 UTC (the fixed date): the Sun over 0 degrees longitude, 23.4 degrees north', () => {
    const s = computeSunDirection(new THREE.Vector3(), new Date('2025-06-21T12:00:00Z'));
    expect(s.angleTo(latLngToVector3(23.44, 0, 1).normalize())).toBeLessThan(0.06);
  });
  it('the view at the start (latitude 10, longitude -38) is mostly in the night at 06:00 UTC', () => {
    expect(lit(10, -38, '2026-11-01T06:00:00Z')).toBeLessThan(-0.5);
  });
});
