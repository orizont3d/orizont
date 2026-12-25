import { describe, expect, it } from 'vitest';
import { Box3, Matrix4, Vector3, Vector4 } from 'three';
import { MercatorCoordinate } from 'maplibre-gl';
import { WGS84_ELLIPSOID } from '3d-tiles-renderer';
import { localFrame } from '../layer-camera';
import { lowestUp, sceneToClip, sphereScale, stretchMatrix, tilesetToScene, verticalPlacement } from './frames';

const RAD = Math.PI / 180;
// Cluj-Napoca's Union Square, for the numbers only.
const LON = 23.5899, LAT = 46.7695;

const ecef = (lon: number, lat: number, h: number) => WGS84_ELLIPSOID.getCartographicToPosition(lat * RAD, lon * RAD, h, new Vector3());

describe('verticalPlacement', () => {
  const base = { base: 390, geoid: 41, lift: 0 };
  it('lift, flat map: the lowest point on 0, true heights', () => {
    expect(verticalPlacement({ mode: 'lift', terrain: null, groundExaggerated: null, ...base })).toEqual({ offset: -390, stretch: 1 });
  });
  it('lift, terrain on: the lowest point on the (exaggerated) ground at the anchor, not stretched', () => {
    expect(verticalPlacement({ mode: 'lift', terrain: { exaggeration: 1.5 }, groundExaggerated: 525, ...base })).toEqual({ offset: 525 - 390, stretch: 1 });
  });
  it('lift, terrain tile not loaded yet: as a flat map until it is', () => {
    expect(verticalPlacement({ mode: 'lift', terrain: { exaggeration: 2 }, groundExaggerated: null, ...base }).offset).toBe(-390);
  });
  it('stretch, terrain on: heights above sea level times the exaggeration, the lift in real meters', () => {
    const v = verticalPlacement({ mode: 'stretch', terrain: { exaggeration: 2 }, groundExaggerated: 700, base: 390, geoid: 41, lift: 10 });
    expect(v.stretch).toBe(2);
    expect(v.stretch * (391 + v.offset)).toBeCloseTo(2 * 350 + 10, 9);
  });
  it('stretch, flat map: as lift (the lowest point on 0)', () => {
    expect(verticalPlacement({ mode: 'stretch', terrain: null, groundExaggerated: null, ...base })).toEqual({ offset: -390, stretch: 1 });
  });
  it('a broken exaggeration is ignored, not multiplied', () => {
    expect(verticalPlacement({ mode: 'stretch', terrain: { exaggeration: NaN }, groundExaggerated: 1, ...base }).stretch).toBe(1);
  });
});

describe('tilesetToScene', () => {
  const enu = WGS84_ELLIPSOID.getEastNorthUpFrame(LAT * RAD, LON * RAD, 0, new Matrix4());

  it('ECEF to scene meters: east, north and up around the set center', () => {
    const m = tilesetToScene(enu, [0, 0], 0);
    const p = ecef(LON, LAT, 400).applyMatrix4(m);
    expect(p.x).toBeCloseTo(0, 4);
    expect(p.y).toBeCloseTo(0, 4);
    expect(p.z).toBeCloseTo(400, 4);
    // ~100 m north: y grows, x stays (the ENU frame is tangent at the center).
    const north = ecef(LON, LAT + 100 / 111_200, 400).applyMatrix4(m);
    expect(north.y).toBeGreaterThan(99);
    expect(north.y).toBeLessThan(101);
    expect(Math.abs(north.x)).toBeLessThan(0.01);
  });

  it('a local set (its own east-north-up meters, z up) is only moved: no turn', () => {
    const m = tilesetToScene(null, [12, -5], -3);
    expect(new Vector3(1, 2, 3).applyMatrix4(m).toArray()).toEqual([13, -3, 0]);
  });

  it('ECEF to scene to Mercator lands where MapLibre puts that lng / lat / height', () => {
    const origin = new Matrix4();
    const toLocal = localFrame([LON, LAT], origin);
    const at = toLocal(LON, LAT);
    const toScene = tilesetToScene(enu, at, 0);
    for (const [dLon, dLat, hgt] of [[0, 0, 0], [0.002, 0.001, 50], [-0.003, -0.0015, 120]]) {
      const lon = LON + dLon, lat = LAT + dLat;
      const scene = ecef(lon, lat, hgt).applyMatrix4(toScene);
      const [ke, kn] = sphereScale(LAT);
      const merc = scene.clone().multiply(new Vector3(ke, kn, 1)).applyMatrix4(origin);
      const want = MercatorCoordinate.fromLngLat([lon, lat], hgt);
      const m1 = want.meterInMercatorCoordinateUnits();
      // Within 2 cm east / north over ~250 m (the tangent plane and the Mercator meter's change with latitude), and the
      // height to the earth's curvature.
      expect(Math.abs(merc.x - want.x) / m1).toBeLessThan(0.02);
      expect(Math.abs(merc.y - want.y) / m1).toBeLessThan(0.02);
      // Without the sphere factors the same point is off by tens of centimeters (what sphereScale is for).
      if (dLon) expect(Math.abs(scene.clone().applyMatrix4(origin).x - want.x) / m1).toBeGreaterThan(0.2);
      expect(Math.abs(merc.z - want.z) / m1).toBeLessThan(0.05 * Math.max(1, hgt) + 0.02);
    }
  });
});

describe('sceneToClip', () => {
  it('sphere factors near 1, east and north apart (N and M differ)', () => {
    const [ke, kn] = sphereScale(LAT);
    expect(ke).toBeGreaterThan(0.995); expect(ke).toBeLessThan(1);
    expect(kn).toBeGreaterThan(0.995); expect(kn).toBeLessThan(1.005);
    expect(ke).not.toBeCloseTo(kn, 4);
  });
  it('is main x origin x stretch (the stretch on z only, the tile group uniform)', () => {
    const main = new Matrix4().makePerspective(-1, 1, 1, -1, 1, 100);
    const origin = new Matrix4().makeTranslation(3, 4, 0);
    const m = sceneToClip(main.elements, origin, 2);
    const want = main.clone().multiply(origin).multiply(stretchMatrix(2));
    expect(m.elements).toEqual(want.elements);
    const p = new Vector4(0, 0, 10, 1).applyMatrix4(stretchMatrix(2));
    expect(p.z).toBe(20);
  });
});

describe('lowestUp', () => {
  it('the lowest corner of a turned box, in the up frame', () => {
    const box = new Box3(new Vector3(-10, -10, -5), new Vector3(10, 10, 5));
    const turned = new Matrix4().makeTranslation(0, 0, 100).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    // Turned 90 degrees about x: the box's y becomes z, so its lowest point is 100 - 10.
    expect(lowestUp(box, turned, null)).toBeCloseTo(90, 9);
  });
  it('for an ECEF box, the height above the ellipsoid at the center', () => {
    const enu = WGS84_ELLIPSOID.getEastNorthUpFrame(LAT * RAD, LON * RAD, 0, new Matrix4());
    // A 40 m box standing from 380 m above the ellipsoid, in ECEF.
    const boxMatrix = enu.clone().multiply(new Matrix4().makeTranslation(0, 0, 400));
    const box = new Box3(new Vector3(-20, -20, -20), new Vector3(20, 20, 20));
    expect(lowestUp(box, boxMatrix, enu.clone().invert())).toBeCloseTo(380, 6);
  });
});
