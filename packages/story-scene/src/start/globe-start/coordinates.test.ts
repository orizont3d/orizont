// The point pick (flag `loc`): a point picked on the start globe is read back with the inverse of the globe's own mapping.
import { describe, expect, it } from 'vitest';
import { latLngToVector3, vector3ToLatLng } from './utils/coordinates';

describe('vector3ToLatLng', () => {
  it('is the inverse of latLngToVector3, at any radius', () => {
    for (const [lat, lng] of [[46.7712, 23.5923], [40.7831, -73.9712], [-33.8568, 151.2153], [0, 0], [10, -179.5], [-70, 179.9], [85, 45]]) {
      const v = latLngToVector3(lat, lng, 1.37);
      const p = vector3ToLatLng(v.x, v.y, v.z);
      expect(p.lat).toBeCloseTo(lat, 9);
      expect(p.lng).toBeCloseTo(lng, 9);
    }
  });
  it('gives the longitude in [-180, 180) and the poles at +-90', () => {
    expect(vector3ToLatLng(0, 1, 0).lat).toBeCloseTo(90, 9);
    expect(vector3ToLatLng(0, -2, 0).lat).toBeCloseTo(-90, 9);
    const v = latLngToVector3(0, 180, 1);
    expect(vector3ToLatLng(v.x, v.y, v.z).lng).toBeCloseTo(-180, 9);
  });
});
