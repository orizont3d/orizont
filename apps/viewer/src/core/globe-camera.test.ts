// The outline is measured on MapLibre's own screen: the camera's position in its unit globe
// (GlobeTransform.cameraPosition) gives the circle where the eye's rays graze the sphere (p . eye = 1), each of its
// points goes back to a longitude / latitude (sphereSurfacePointToCoordinates) and through
// GlobeTransform.locationToScreenPoint, and the circle those screen points make is MapLibre's globe on its canvas.
// Then the three users of the model (core/ending.ts globeRadiusAt, ui/clip-overlay/projection-morph-draw.ts
// globeViewOf, ui/clip-overlay/stereo-plane.ts mapView) are read on the same cameras.
import { beforeAll, describe, expect, it } from 'vitest';
import { cameraHeights, globeRadiusPixels, maplibreGlobe, MAPLIBRE_FOV, MAX_VALID_LATITUDE, zoomForOutline } from '@orizont3d/core/globe-camera';
import { globeRadiusAt, globeZoom } from './ending';
import { globeViewOf, PROJECTION_MORPH } from '../ui/clip-overlay/projection-morph-draw';
import { mapView, type StereoDef } from '../ui/clip-overlay/stereo-plane';
import { exportFrameOf } from './play-frame';

type V3 = [number, number, number];

// MapLibre's own src, loaded at run time (a path tsc does not follow: the package's sources are not type-checked with
// the app's settings).
interface Transform { resize(w: number, h: number): void; setZoom(z: number): void; setCenter(c: unknown): void; setBearing(b: number): void; readonly cameraPosition: ArrayLike<number>; readonly cameraToCenterDistance: number; readonly fovInRadians: number; locationToScreenPoint(l: unknown): { x: number; y: number } }
let GlobeTransform: new () => Transform, LngLat: new (lng: number, lat: number) => unknown;
let sphereSurfacePointToCoordinates: (p: V3) => unknown, getGlobeRadiusPixels: (worldSize: number, lat: number) => number, ML_MAX_LAT: number;
const SRC = '../../node_modules/maplibre-gl/src/';
const load = (p: string) => import(/* @vite-ignore */ `${SRC}${p}`);
beforeAll(async () => {
  ({ GlobeTransform } = await load('geo/projection/globe_transform.ts'));
  ({ sphereSurfacePointToCoordinates, getGlobeRadiusPixels } = await load('geo/projection/globe_utils.ts'));
  ({ MAX_VALID_LATITUDE: ML_MAX_LAT } = await load('util/util.ts'));
  ({ LngLat } = await load('geo/lng_lat.ts'));
});

/** MapLibre's globe on its own canvas (mapW x mapH CSS px) at a camera: the outline's center and radius (mean of 360
 *  limb points), and the spread of the limb points' distances (a circle: ~0). */
function maplibreDisc(mapW: number, mapH: number, lng: number, lat: number, zoom: number, bearing = 0) {
  const tr = new GlobeTransform();
  tr.resize(mapW, mapH);
  tr.setZoom(zoom);
  tr.setCenter(new LngLat(lng, lat));
  tr.setBearing(bearing);
  const e = Array.from(tr.cameraPosition) as V3, d = Math.hypot(...e), n: V3 = [e[0] / d, e[1] / d, e[2] / d];
  const a: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const u = cross(n, a), ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul;
  const v = cross(n, u), rho = Math.sqrt(1 - 1 / (d * d));
  const pts: [number, number][] = [];
  for (let i = 0; i < 360; i++) {
    const t = (i * Math.PI) / 180, p: V3 = [n[0] / d + rho * (Math.cos(t) * u[0] + Math.sin(t) * v[0]), n[1] / d + rho * (Math.cos(t) * u[1] + Math.sin(t) * v[1]), n[2] / d + rho * (Math.cos(t) * u[2] + Math.sin(t) * v[2])];
    const s = tr.locationToScreenPoint(sphereSurfacePointToCoordinates(p));
    pts.push([s.x, s.y]);
  }
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const ds = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy)), r = ds.reduce((s, x) => s + x, 0) / ds.length;
  return { cx, cy, r, spread: Math.max(...ds) - Math.min(...ds), tr };
}

const ZERO: StereoDef = { lat0: 0, lon0: 0, k0: 1, a: 1, rf: 298, fe: 0, fn: 0 };
const LOOK = { ...PROJECTION_MORPH } as { globe: number; globeTall: number; centre: readonly number[] };

describe('our constants are MapLibre\'s own', () => {
  it('the field of view, the camera distance (1.5 heights), the latitude cap and the sphere radius', () => {
    const tr = new GlobeTransform();
    tr.resize(2560, 1440);
    expect(tr.fovInRadians).toBe(MAPLIBRE_FOV);
    expect(cameraHeights() * 1440).toBeCloseTo(tr.cameraToCenterDistance, 9);
    expect(MAX_VALID_LATITUDE).toBe(ML_MAX_LAT);
    for (const [z, lat] of [[1.5, 0], [3, 46.77], [6, 70], [4, 89]]) expect(globeRadiusPixels(z, lat)).toBeCloseTo(getGlobeRadiusPixels(512 * 2 ** z, lat), 9);
  });
});

describe('MapLibre\'s real globe (GlobeTransform) vs our camera, outline and center', () => {
  // The export: the map canvas is the frame (2560 x 1440 the whole 16:9 clip, play-frame.ts exportFrameOf). Play: the
  // map drawn at the export's CSS size and scaled whole (clip-preview.css: width var(--clip-w), transform scale), so
  // mapSizeOf reads 2560 x 1440 there too; and the older layout, the map under the whole window (1367 CSS px tall) with
  // the 1440 frame scaled over it, frame px = map px * 1440 / 1367.
  const [EW, EH] = exportFrameOf('16x9', 'full');
  const CASES: { name: string; mapW: number; mapH: number; frameW: number; frameH: number }[] = [
    { name: 'export 2560x1440', mapW: EW, mapH: EH, frameW: EW, frameH: EH },
    { name: 'Play, map at the CSS size 2560x1440', mapW: EW, mapH: EH, frameW: EW, frameH: EH },
    { name: 'Play, window map 2430x1367 under a 1440 frame', mapW: 2430, mapH: 1367, frameW: EW, frameH: EH },
    { name: 'export 4:5', mapW: 1080, mapH: 1350, frameW: 1080, frameH: 1350 },
    { name: 'export 9:16', mapW: 1080, mapH: 1920, frameW: 1080, frameH: 1920 },
  ];
  const CAMS: [number, number, number, number][] = [];
  for (const z of [1.5, 2.5, 4, 6]) for (const lat of [0, 46.77, 70]) for (const b of [0, 33]) CAMS.push([23.59, lat, z, b]);
  for (const c of CASES) {
    it(c.name, () => {
      let worstR = 0, worstC = 0;
      for (const [lng, lat, zoom, bearing] of CAMS) {
        const ml = maplibreDisc(c.mapW, c.mapH, lng, lat, zoom, bearing);
        expect(ml.spread, 'MapLibre\'s outline is a circle (pitch 0)').toBeLessThan(1e-6 * c.mapH);
        // MapLibre's disc on the frame: the frame covers the map's whole height, centered
        const k = c.frameH / c.mapH, rFrame = ml.r * k;
        const ours = maplibreGlobe(zoom, lat, c.mapH, c.frameH);
        worstR = Math.max(worstR, Math.abs(ours.outline - rFrame));
        // the center: pitch 0, any bearing, the canvas's center (the overlay draws the disc at the frame's center)
        worstC = Math.max(worstC, Math.hypot(ml.cx - c.mapW / 2, ml.cy - c.mapH / 2) * k);
        // the three users, on the same camera
        const cam = [lng, lat, zoom, bearing, 0];
        if (bearing === 0) {
          expect(globeViewOf(c.frameW, c.frameH, '16x9', LOOK, cam, c.mapH).r).toBeCloseTo(ours.outline, 9);
          expect(globeViewOf(c.frameW, c.frameH, '16x9', LOOK, cam, c.mapH).view[2]).toBeCloseTo(ours.eye, 9);
        }
        expect(mapView(c.frameW, c.frameH, cam, ZERO, c.mapH).outline).toBeCloseTo(ours.outline, 9);
        expect(globeRadiusAt(zoom, c.mapH, lat) * k).toBeCloseTo(ours.outline, 9);
        // and the zoom read back from an outline is MapLibre's zoom
        expect(zoomForOutline(ml.r, c.mapH, lat)).toBeCloseTo(zoom, 6);
        expect(globeZoom(ml.r, c.mapH, lat)).toBeCloseTo(zoom, 6);
      }
      expect(worstR, 'outline, frame px').toBeLessThan(0.01);
      expect(worstC, 'center, frame px').toBeLessThan(0.01);
    });
  }

  it('the eye stands c + R from the globe\'s center: MapLibre\'s camera position, in radii', () => {
    for (const [lng, lat, zoom] of [[23.59, 46.77, 2], [0, 0, 5], [10, 70, 3.5]]) {
      const tr = new GlobeTransform();
      tr.resize(2560, 1440); tr.setZoom(zoom); tr.setCenter(new LngLat(lng, lat));
      expect(Math.hypot(...Array.from(tr.cameraPosition))).toBeCloseTo(maplibreGlobe(zoom, lat, 1440).eye, 9);
    }
  });
});
