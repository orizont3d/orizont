// The painted sheet's pure parts (map/taste-sheet.ts) and the board's place on the map (three/layer-camera.ts).
import { MercatorCoordinate } from 'maplibre-gl';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { localFrame } from '../three/layer-camera';
import { rateText, ringCentroid, ringsOf } from './taste-sheet';

describe('the sheet', () => {
  it('reads the outer rings of polygons and the lines, nothing else', () => {
    const ring = [[0, 0], [1, 0], [1, 1], [0, 0]], hole = [[0.2, 0.2], [0.4, 0.2], [0.3, 0.3], [0.2, 0.2]];
    expect(ringsOf({ type: 'Polygon', coordinates: [ring, hole] })).toEqual([ring]);
    expect(ringsOf({ type: 'MultiPolygon', coordinates: [[ring, hole], [ring]] })).toEqual([ring, ring]);
    expect(ringsOf({ type: 'LineString', coordinates: ring })).toEqual([ring]);
    expect(ringsOf({ type: 'MultiLineString', coordinates: [ring, ring] })).toHaveLength(2);
    expect(ringsOf({ type: 'Point', coordinates: [0, 0] })).toEqual([]); expect(ringsOf(null)).toEqual([]);
  });
  it('a ring\'s centroid and area, whichever way it turns', () => {
    const sq = [[0, 0], [10, 0], [10, 4], [0, 4]];
    expect(ringCentroid(sq)).toEqual({ x: 5, y: 2, area: 40 });
    expect(ringCentroid([...sq].reverse())).toEqual({ x: 5, y: 2, area: 40 });
  });
  it('writes a rate by language: the Romanian decimal comma, never a typed figure', () => {
    expect(rateText(4.52, 'en')).toBe('4.52'); expect(rateText(4.52, 'ro')).toBe('4,52'); expect(rateText(1, 'en')).toBe('1.0'); expect(rateText(0.6, 'ro')).toBe('0,6');
  });
});

describe('the board\'s meters on the map (the transform every Three.js layer shares)', () => {
  it('a local meter is a Mercator meter at the block\'s latitude on all three axes: a terrace 1,100 m tall stands 1,100 m', () => {
    const origin = new THREE.Matrix4(), center = { lng: 23.5899, lat: 46.7697 };
    const toLocal = localFrame(center, origin);
    const o = MercatorCoordinate.fromLngLat(center, 0), unit = o.meterInMercatorCoordinateUnits();
    const up = new THREE.Vector3(0, 0, 1100).applyMatrix4(origin);
    expect(up.x).toBeCloseTo(o.x, 12); expect(up.y).toBeCloseTo(o.y, 12);
    expect(up.z).toBeCloseTo(MercatorCoordinate.fromLngLat(center, 1100).z, 12);
    expect(up.z / unit).toBeCloseTo(1100, 6);
    // east and north: 1 km on the ground is 1,000 local units (the frame is in ground meters at the block's latitude)
    const [ex] = toLocal(center.lng + 1000 / (111320 * Math.cos((center.lat * Math.PI) / 180)), center.lat), [, ny] = toLocal(center.lng, center.lat + 1000 / 110574);
    expect(ex).toBeGreaterThan(990); expect(ex).toBeLessThan(1010); expect(ny).toBeGreaterThan(990); expect(ny).toBeLessThan(1010);
  });
});
