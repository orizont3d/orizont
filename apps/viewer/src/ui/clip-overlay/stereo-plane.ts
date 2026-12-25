// How Stereo 70 (EPSG:3844, oblique stereographic) is made, drawn on the descent while the globe is still round. A
// step asks with `fx.stereoPlane`. The construction, as the EPSG method 9809 defines it (a double projection): the
// ellipsoid goes conformally onto the Gaussian sphere at the origin; from the ANTIPODE of the origin on that sphere,
// straight rays through the sphere's points meet one plane, perpendicular to the axis origin-antipode. With the scale
// factor k0 at the origin the plane is SECANT: it stands at (2 k0 - 1) R from the sphere's centre, 2 R (1 - k0) under
// the surface at the origin, and cuts the sphere along a circle (no scale error on it: lengths along it are true).
// `rayToPlane` is exactly that ray and that plane, in 3D; its grid coordinates are PROJ's (the test sets them against
// pyproj's, pipeline/sources/stereo70_plane.py). Every parameter comes from the manifest (`stereo70-plane.*`, read by
// the pipeline from the CRS definition): with a key missing nothing is drawn. The outline and the rays' points:
// core/stereo70-plane.json (the pipeline's file). Two views, in step, both at the TRUE geometry (nothing exaggerated):
// on the map: the plane, the circle where it cuts the sphere, the points where the rays land and the outline they
//     draw, placed with the map's own perspective (MapLibre's globe: radius worldSize / 2 pi / cos(lat), the camera 1.5
//     canvas heights from the centre point; core/ending.ts). Seen from above, the rays arrive almost end-on.
//   in a card, top right: the Earth seen from the side, exactly edge-on to the plane (orthographic, from the origin's
//     meridian): the origin at the top of the disc, its antipode at the bottom, both on the limb (the antipode, 46 S
//     155 W, is in the Pacific: on this globe it is where the far side begins, never over the near side's land); the
//     axis and the rays run THROUGH the Earth, so they are dotted; the plane, seen edge-on, is a line perpendicular
//     to the axis. Beside it the place round the origin enlarged (a magnified detail, joined to its place by two
//     once (stereoSequence): the outline traced on the map (`trace` seconds), then the plane, the circle where it cuts
//     the Earth and the rays; then everything held (`hold` seconds); only then the card. The card never stands on the
//     outline: on 4:5 and 9:16 it is a band under the chapter title, above the outline's top (stereoMapBounds: the same
//     view the drawing uses); on 16:9 a column at the right of the plane.
// Fades in and out as the figure cards do (figureAlpha). Pure of time: the same second, the same frame.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { orthographic, type Centre } from '@orizont3d/core/projection-morph';
import { maplibreGlobe } from '@orizont3d/core/globe-camera';
import type { Lang } from '../../core/types';
import land from '../../core/world-land-110m.json';
import plane from '../../core/stereo70-plane.json';
import { figureAlpha, numberOf, TALL_FIGURE_W, type FigureColors } from './projection-figures';
import type { Ctx } from './step-at-time';

type T = Record<Lang, string>;
type V3 = readonly [number, number, number];
export interface StereoPlaneFx {
  enabled?: boolean;
  /** The manifest layer with the projection's definition. */
  layer?: string;
  /** The card's line, the antipode's name and the note on the secant plane (texts live in the story). */
  headline?: T; antipodeLabel?: T; planeLabel?: T;
  /** The small line under the card's line, what the two views are. */
  dek?: T;
  /** On the map, the dotted circle's label and the rays' (once); beside the detail, the note on the rays. */
  circleLabel?: T; raysLabel?: T; lensLabel?: T;
  /** Seconds into the step: in, out. */
  at?: number; to?: number;
  /** Seconds the outline's trace takes on the map; seconds everything is held before the card comes. */
  trace?: number; hold?: number;
  /** The detail's tilt above the plane's edge-on view, degrees (the side view itself is edge-on). */
  tilt?: number;
  /** The drawing on the map itself; the rays under it (hidden by the Earth, dashed); the card. */
  onMap?: boolean; mapRays?: boolean; card?: boolean;
}
/** The plane's line in the side view, radii to each side of the axis (the plane has no end; this much is drawn). */
export const SIDE_PLANE = 0.55;
export const STEREO_PLANE = { layer: 'stereo70-plane', at: 0.4, to: 5.2, tilt: 30, onMap: true, mapRays: true, card: true, trace: 3, hold: 2 } as const;
/** The sequence's other parts, seconds: the plane settling, the rays (the last one's start after the first's, each
 *  one's growth), the fades; the share of the window the drawing and its hold may take (the rest is the card's). */
export const STEREO_SEQ = { plane: 0.7, stagger: 0.6, grow: 0.5, fade: 0.35, share: 0.7 } as const;

const PAPER = '#fbf6ea', INK = '#2b2420', INK2 = '#4a3f35', SIENNA = '#a0522d';
const RAD = Math.PI / 180;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The projection as its CRS defines it (degrees, metres). */
export interface StereoDef { lat0: number; lon0: number; k0: number; a: number; rf: number; fe: number; fn: number }
/** The definition from the manifest, or null with any key missing (then nothing is drawn). */
export function stereoDefOf(manifest: Manifest | null, layer: string = STEREO_PLANE.layer): StereoDef | null {
  const v = (['lat0_deg', 'lon0_deg', 'k0', 'ellipsoid_a_m', 'ellipsoid_rf', 'false_easting_m', 'false_northing_m'] as const).map((k) => numberOf(manifest, `${layer}.${k}`));
  if (v.some((x) => x === null)) return null;
  const [lat0, lon0, k0, a, rf, fe, fn] = v as number[];
  return k0 > 0.5 && k0 <= 1 && a > 0 && rf > 1 && Math.abs(lat0) < 90 ? { lat0, lon0, k0, a, rf, fe, fn } : null;
}

/** The antipode of a point (lng, lat in degrees). */
export const antipodeOf = (lng: number, lat: number): [number, number] => [lng > 0 ? lng - 180 : lng + 180, -lat];

/** The Gaussian (conformal) sphere of the method (EPSG Guidance Note 7-2, Oblique Stereographic): its radius and the
 *  constants that carry the ellipsoid onto it. */
export function gaussSphere(d: StereoDef) {
  const f = 1 / d.rf, e2 = 2 * f - f * f, e = Math.sqrt(e2), s0 = Math.sin(d.lat0 * RAD), c0 = Math.cos(d.lat0 * RAD);
  const R = (d.a * Math.sqrt(1 - e2)) / (1 - e2 * s0 * s0); // sqrt(M N) at the origin
  const n = Math.sqrt(1 + (e2 * c0 ** 4) / (1 - e2));
  const w1 = (((1 + s0) / (1 - s0)) * ((1 - e * s0) / (1 + e * s0)) ** e) ** n, sc = (w1 - 1) / (w1 + 1);
  const c = ((n + s0) * (1 - sc)) / ((n - s0) * (1 + sc)), w2 = c * w1, chi0 = Math.asin((w2 - 1) / (w2 + 1));
  /** A point of the ellipsoid on the sphere: its longitude from the origin's and its latitude, radians. */
  const at = (lngDeg: number, latDeg: number): [number, number] => {
    const s = Math.sin(latDeg * RAD), w = c * (((1 + s) / (1 - s)) * ((1 - e * s) / (1 + e * s)) ** e) ** n;
    return [n * (lngDeg - d.lon0) * RAD, Math.asin((w - 1) / (w + 1))];
  };
  return { R, chi0, at };
}

/** The secant plane's height over the sphere's centre, in radii: the rays from the antipode give the scale k0 at the
 *  origin when the plane stands at 2 k0 - 1 (the tangent plane, at 1, gives k0 = 1). */
export const planeHeight = (k0: number) => 2 * k0 - 1;

/** The construction for one point. In the frame of the origin (x east, y north, z up along the axis, the sphere's
 *  centre at 0, its radius 1): `p` the point on the sphere, `q` where the straight line from the antipode (0, 0, -1)
 *  through `p` meets the plane z = 2 k0 - 1; and `q` as grid coordinates (metres, with the false origin). */
export function rayToPlane(lngDeg: number, latDeg: number, d: StereoDef, sphere = gaussSphere(d)): { p: V3; q: V3; easting: number; northing: number } {
  const [dl, chi] = sphere.at(lngDeg, latDeg), chi0 = sphere.chi0;
  const p: V3 = [Math.cos(chi) * Math.sin(dl), Math.cos(chi0) * Math.sin(chi) - Math.sin(chi0) * Math.cos(chi) * Math.cos(dl), Math.sin(chi0) * Math.sin(chi) + Math.cos(chi0) * Math.cos(chi) * Math.cos(dl)];
  // the antipode A = (0, 0, -1); A + t (p - A) on the plane z = h: -1 + t (p.z + 1) = h
  const h = planeHeight(d.k0), t = (h + 1) / (p[2] + 1);
  const q: V3 = [t * p[0], t * p[1], h];
  return { p, q, easting: d.fe + sphere.R * q[0], northing: d.fn + sphere.R * q[1] };
}

// ---- the scene, in the origin's frame (radii) ----
type Feature = { properties: { kind: string; vertex?: number; easting_m?: number; northing_m?: number }; geometry: { coordinates: unknown } };
const FEATURES = (plane as unknown as { features: Feature[] }).features;
/** The outline (lng, lat; closed) and the vertices the rays pass through, as the pipeline chose them. */
export const OUTLINE = (FEATURES.find((f) => f.properties.kind === 'outline')?.geometry.coordinates ?? []) as [number, number][];
export const RAYS = FEATURES.filter((f) => f.properties.kind === 'ray').map((f) => ({ vertex: f.properties.vertex ?? 0, lngLat: f.geometry.coordinates as [number, number], easting: f.properties.easting_m ?? NaN, northing: f.properties.northing_m ?? NaN }));

export interface Scene { h: number; /** The plane's drawn half sides on the map, east and north (the plane has no end; this much round the outline). */ hx: number; hy: number; /** The outline on the plane, from the first ray's vertex round, closed; `len` its length up to each point (0-1). */ outline: V3[]; len: number[]; rays: { q: V3; at: number }[]; /** The plane's half side; the radius of the circle where it cuts the sphere. */ half: number; secant: number }
const scenes = new Map<string, Scene>();
export function sceneOf(d: StereoDef): Scene | null {
  const key = [d.lat0, d.lon0, d.k0, d.a, d.rf].join('|');
  let s = scenes.get(key);
  if (!s) {
    const n = OUTLINE.length - 1;
    if (n < 3 || !RAYS.length) return null;
    const sphere = gaussSphere(d), first = RAYS[0].vertex % n;
    const outline: V3[] = [];
    for (let i = 0; i <= n; i++) { const [lng, lat] = OUTLINE[(first + i) % n]; outline.push(rayToPlane(lng, lat, d, sphere).q); }
    const len = [0];
    for (let i = 1; i <= n; i++) len.push(len[i - 1] + Math.hypot(outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]));
    const total = len[n] || 1;
    for (let i = 0; i <= n; i++) len[i] /= total;
    const h = planeHeight(d.k0);
    const ext = (k: 0 | 1) => 1.1 * Math.max(...outline.map((q) => Math.abs(q[k])));
    s = { h, hx: ext(0), hy: ext(1), outline, len, rays: RAYS.map((r) => { const i = (((r.vertex - first) % n) + n) % n; return { q: outline[i], at: len[i] }; }), half: 1.15 * Math.max(...outline.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1])))), secant: Math.sqrt(Math.max(0, 1 - h * h)) };
    scenes.set(key, s);
  }
  return s;
}

// ---- time ----
/** The sequence's moments, seconds into the step: the trace from `at` to `traced`, the plane settled at `settled`, the
 *  rays landed at `landed`, the card from `cardAt`, all out at `to`. In a window too short for it the drawing and its
 *  hold are squeezed evenly into STEREO_SEQ.share of the window, so the card always has its part. */
export function stereoSequence(fx: StereoPlaneFx | undefined, duration: number) {
  const at = fx?.at ?? STEREO_PLANE.at, to = Math.min(fx?.to ?? STEREO_PLANE.to, duration);
  const trace = Math.max(0.1, fx?.trace ?? STEREO_PLANE.trace), hold = Math.max(0, fx?.hold ?? STEREO_PLANE.hold);
  const need = trace + STEREO_SEQ.plane + STEREO_SEQ.stagger + STEREO_SEQ.grow + hold, f = Math.min(1, (STEREO_SEQ.share * Math.max(0, to - at)) / need);
  const traced = at + trace * f, settled = traced + STEREO_SEQ.plane * f, landed = settled + (STEREO_SEQ.stagger + STEREO_SEQ.grow) * f;
  return { at, to, f, traced, settled, landed, cardAt: landed + hold * f };
}
/** The parts at `u` seconds, one after the other: the outline's traced share (0-1, an even pen), the plane settling
 *  (0-1), each ray's reach (0-1, one after the other), the card's presence (0-1, after the hold). Under reduced motion
 *  all are whole: the final state. */
export function stereoPlaneAt(fx: StereoPlaneFx | undefined, u: number, duration: number, rays: number, still = false) {
  if (!fx?.enabled || !Number.isFinite(u) || !(duration > 0)) return null;
  const q = stereoSequence(fx, duration);
  if (!(q.to > q.at) || u < q.at || u > q.to) return null;
  if (still) return { alpha: 1, settle: 1, rays: Array.from({ length: rays }, () => 1), outline: 1, card: 1 };
  const alpha = figureAlpha(u, duration, q.at, q.to);
  if (alpha <= 0.002) return null;
  const step = (STEREO_SEQ.stagger * q.f) / Math.max(1, rays - 1), grow = Math.max(1e-6, STEREO_SEQ.grow * q.f);
  return { alpha, outline: Math.min(1, Math.max(0, (u - q.at) / Math.max(1e-6, q.traced - q.at))), settle: smooth((u - q.traced) / Math.max(1e-6, q.settled - q.traced)), rays: Array.from({ length: rays }, (_, i) => smooth((u - q.settled - i * step) / grow)), card: smooth((u - q.cardAt) / (STEREO_SEQ.fade * Math.max(q.f, 0.3))) };
}
export type StereoPlaneNow = NonNullable<ReturnType<typeof stereoPlaneAt>>;

// ---- views ----
/** East, north and up at a point of the globe (Earth-centred axes). */
function frameAt(lngDeg: number, latDeg: number): [V3, V3, V3] {
  const l = lngDeg * RAD, p = latDeg * RAD, sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p), cp = Math.cos(p);
  return [[-sl, cl, 0], [-sp * cl, -sp * sl, cp], [cp * cl, cp * sl, sp]];
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A turn from the frame of one point of the globe to the frame of another. */
function turn(from: [V3, V3, V3], to: [V3, V3, V3]) {
  const m = to.map((t) => from.map((f) => dot(t, f)));
  return (v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}

/** The map's own view of a point given in the origin's frame (radii): frame pixels. MapLibre's globe under a camera
 *  looking straight down: the sphere's radius R = 512 * 2 ** zoom / (2 pi cos(lat)) canvas pixels, the camera 1.5
 *  canvas heights above the centre point (core/ending.ts globeZoom). The canvas is the map's own, `mapH` CSS px tall
 *  (the frame's height when not given: Play and the export draw the map at the frame's size), not 1080. */
export function mapView(w: number, h: number, cam: readonly number[], d: StereoDef, mapH?: number) {
  const canvasH = mapH && mapH > 0 ? mapH : h, globe = maplibreGlobe(cam[2], cam[1], canvasH, h), { R, c, px } = globe;
  const toCam = turn(frameAt(d.lon0, d.lat0), frameAt(cam[0], cam[1])), b = (cam[3] ?? 0) * RAD, cb = Math.cos(b), sb = Math.sin(b);
  const at = (v: V3): [number, number] => {
    const q = toCam(v), k = (c * R) / (c + R * (1 - q[2]));
    return [w / 2 + px * k * (q[0] * cb - q[1] * sb), h / 2 - px * k * (q[0] * sb + q[1] * cb)];
  };
  return { at, R, c, px, /** The globe's outline on the frame, px (ending.ts globeRadiusAt). */ outline: globe.outline };
}

/** The map drawing's place on the frame under a camera looking straight down (null under any other: nothing is drawn on
 *  the map then): the outline's bounds and the plane's, px, through the same view the drawing uses (mapView). */
export const looksDown = (cam: readonly number[] | undefined): cam is readonly number[] => !!cam && cam.length >= 3 && Math.abs(cam[4] ?? 0) <= 1 && cam.slice(0, 3).every(Number.isFinite);
export function stereoMapBounds(w: number, h: number, cam: readonly number[] | undefined, d: StereoDef, mapH?: number) {
  const s = sceneOf(d);
  if (!s || !looksDown(cam)) return null;
  const view = mapView(w, h, cam, d, mapH), box = (pts: [number, number][]) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
  return { outline: box(s.outline.map((q) => view.at(q))), plane: box(([[-s.hx, -s.hy], [s.hx, -s.hy], [s.hx, s.hy], [-s.hx, s.hy]] as const).map(([x, y]) => view.at([x, y, s.h]))) };
}

/** The side view: orthographic, from the origin's meridian, `tilt` degrees above the plane's edge (north up, so the
 *  origin stands at the top and its antipode at the bottom, on the far side). The view's centre on the globe. */
export const sideCentre = (d: StereoDef, tilt: number): Centre => [d.lon0, Math.max(-89, Math.min(89, d.lat0 - 90 + tilt))];

function panel(g: Ctx, x: number, y: number, cw: number, ch: number, unit: number) {
  g.fillStyle = PAPER; g.globalAlpha *= 0.96; g.fillRect(x, y, cw, ch); g.globalAlpha /= 0.96;
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.setLineDash([]); g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
}
function wrap(g: Ctx, text: string, width: number, lines: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width || !line) line = next; else { out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out.slice(0, lines);
}

// The land on the side view's globe, placed once per view centre (near side only). Read on first use, not at module
// load: in the public build this module and the JSON's chunk import each other, and a top-level read found it not yet
// set.
const landPolygons = () => (land as { polygons: number[][][] }).polygons;
const lands = new Map<string, { xy: Float64Array; near: Uint8Array }[]>();
function landOf(centre: Centre) {
  const key = centre.join(',');
  let out = lands.get(key);
  if (!out) {
    out = [];
    for (const rings of landPolygons()) for (const ring of rings) {
      const n = ring.length / 2, xy = new Float64Array(n * 2), near = new Uint8Array(n);
      for (let i = 0; i < n; i++) { const o = orthographic(ring[2 * i], ring[2 * i + 1], centre); xy[2 * i] = o.x; xy[2 * i + 1] = o.y; near[i] = o.near ? 1 : 0; }
      out.push({ xy, near });
    }
    lands.set(key, out);
  }
  return out;
}

type At = (v: V3) => [number, number];
/** The construction's strokes through one view: rays, plane, the circle where it cuts the sphere, outline, landings. */
function drawConstruction(g: Ctx, at: At, s: Scene, now: StereoPlaneNow, alpha: number, unit: number, o: { rays: boolean; dashedRays: boolean; lift: number; dot: number; /** The plane seen edge-on: a line this many radii to each side, no face. */ edge?: number }) {
  const A: V3 = [0, 0, -1];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // the rays, under the plane: each from the antipode as far as it has come
  if (o.rays) {
    g.strokeStyle = SIENNA; g.lineWidth = Math.max(1, 1.3 * unit); g.setLineDash(o.dashedRays ? [5 * unit, 5 * unit] : []);
    g.globalAlpha = alpha * (o.dashedRays ? 0.45 : 0.85);
    const a = at(A);
    g.beginPath();
    s.rays.forEach((r, i) => { const k = now.rays[i] ?? 0; if (k <= 0) return; const b = at([A[0] + (r.q[0] - A[0]) * k, A[1] + (r.q[1] - A[1]) * k, A[2] + (r.q[2] - A[2]) * k]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); });
    g.stroke(); g.setLineDash([]);
  }
  // the plane, coming down the axis onto its place
  const z = s.h + (1 - now.settle) * o.lift;
  if (o.edge) {
    // edge-on: the plane is a line across the axis (it has no end; drawn `edge` radii to each side)
    const l = at([-o.edge, 0, z]), r = at([o.edge, 0, z]);
    g.globalAlpha = alpha * (0.35 + 0.6 * now.settle); g.strokeStyle = INK; g.lineWidth = Math.max(1, 1.4 * unit);
    g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(r[0], r[1]); g.stroke();
  } else {
    const quad = ([[-s.hx, -s.hy], [s.hx, -s.hy], [s.hx, s.hy], [-s.hx, s.hy]] as const).map(([x, y]) => at([x, y, z]));
    g.beginPath(); quad.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    g.globalAlpha = alpha * 0.34 * now.settle; g.fillStyle = PAPER; g.fill();
    g.globalAlpha = alpha * (0.35 + 0.6 * now.settle); g.strokeStyle = INK; g.lineWidth = Math.max(1, 1.4 * unit); g.stroke();
  }
  // where the settled plane cuts the sphere (edge-on it lies on the plane's line)
  if (now.settle > 0.5 && !o.edge) {
    g.globalAlpha = alpha * 0.7 * smooth((now.settle - 0.5) * 2); g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.setLineDash([3 * unit, 4 * unit]);
    g.beginPath();
    for (let i = 0; i <= 72; i++) { const t = (i / 72) * 2 * Math.PI, p = at([s.secant * Math.cos(t), s.secant * Math.sin(t), s.h]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
    g.stroke(); g.setLineDash([]);
  }
  // the outline, traced first (the rays land on its points afterwards)
  if (now.outline > 0) {
    g.globalAlpha = alpha; g.strokeStyle = SIENNA; g.lineWidth = Math.max(1.2, 2 * unit);
    g.beginPath();
    for (let i = 0; i < s.outline.length; i++) {
      if (s.len[i] <= now.outline) { const p = at(s.outline[i]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); continue; }
      const k = (now.outline - s.len[i - 1]) / Math.max(1e-9, s.len[i] - s.len[i - 1]), a = s.outline[i - 1], b = s.outline[i], p = at([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, s.h]);
      g.lineTo(p[0], p[1]); break;
    }
    g.stroke();
  }
  // where each ray has met the plane
  g.fillStyle = SIENNA;
  s.rays.forEach((r, i) => { const k = now.rays[i] ?? 0; if (k < 1) return; const p = at(r.q); g.globalAlpha = alpha; g.beginPath(); g.arc(p[0], p[1], o.dot, 0, 2 * Math.PI); g.fill(); });
}

/** Draws the frame of the construction; returns the card's box (null when nothing was drawn). `top` (px): the room
 *  under the chapter title; `still`: reduced motion (the finished drawing, no fade). */
export function drawStereoPlane(g: Ctx, w: number, h: number, format: Format, fx: StereoPlaneFx | undefined, u: number, duration: number, cam: readonly number[] | undefined, manifest: Manifest | null, lang: Lang, colors: FigureColors, top?: number, still = false, mapH?: number) {
  const d = stereoDefOf(manifest, fx?.layer ?? STEREO_PLANE.layer), s = d ? sceneOf(d) : null;
  const now = d && s ? stereoPlaneAt(fx, u, duration, s.rays.length, still) : null;
  if (!fx || !d || !s || !now) return null;
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9';
  g.save();
  // 1. on the map: only under a camera looking straight down (the view's maths is that camera's)
  if ((fx.onMap ?? STEREO_PLANE.onMap) && looksDown(cam)) {
    const view = mapView(w, h, cam, d, mapH);
    const mapRays = fx.mapRays ?? STEREO_PLANE.mapRays;
    drawConstruction(g, view.at, s, now, now.alpha, unit, { rays: mapRays, dashedRays: true, lift: 0.25, dot: 4 * unit });
    // the story's labels on the map (small italic, on a halo of the paper): the circle's under its lowest point, the
    // rays' once, in the widest gap between them, half-way out to the circle
    const ms = Math.max(14, Math.round(15 * unit)), label = (t: T | undefined, x: number, y: number, al: number) => {
      const txt = t?.[lang] ? fillNumbers(t[lang], manifest, lang) : '';
      if (!txt || al <= 0.02) return;
      g.font = `italic 400 ${ms}px ${colors.ui}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
      const lines = wrap(g, txt, Math.min(0.42 * w, 30 * ms), 2), half = Math.max(...lines.map((l) => g.measureText(l).width)) / 2, cx = Math.max(half + 8 * unit, Math.min(w - half - 8 * unit, x));
      lines.forEach((l, i) => { g.globalAlpha = now.alpha * al * 0.8; g.strokeStyle = PAPER; g.lineWidth = 4 * unit; g.strokeText(l, cx, y + i * ms * 1.25); g.globalAlpha = now.alpha * al; g.fillStyle = INK; g.fillText(l, cx, y + i * ms * 1.25); });
    };
    const low = [0, 1, 2, 3].map((i) => view.at([s.secant * Math.cos((i * Math.PI) / 2), s.secant * Math.sin((i * Math.PI) / 2), s.h])).sort((p, q) => q[1] - p[1])[0];
    label(fx.circleLabel, low[0], low[1] + 8 * unit, smooth((now.settle - 0.5) * 2));
    if (mapRays && s.rays.length) {
      const c0 = view.at([0, 0, s.h]), ang = s.rays.map((r) => Math.atan2(r.q[1], r.q[0])).sort((p, q) => p - q);
      let best = 0, mid = Math.PI / 2;
      ang.forEach((a0, i) => { const a1 = i + 1 < ang.length ? ang[i + 1] : ang[0] + 2 * Math.PI; if (a1 - a0 > best) { best = a1 - a0; mid = (a0 + a1) / 2; } });
      const p = view.at([0.5 * s.secant * Math.cos(mid), 0.5 * s.secant * Math.sin(mid), s.h]);
      label(fx.raysLabel, c0[0] + (p[0] - c0[0]), p[1] - ms / 2, now.rays[0] ?? 0);
    }
  }
  // 2. the card, after the hold: the side view and its enlarged detail
  let box: { x: number; y: number; w: number; h: number } | null = null;
  const ca = now.alpha * now.card;
  if ((fx.card ?? STEREO_PLANE.card) && ca > 0.002) {
    const safe = safeInsets(format), pad = (tall ? 12 : 16) * unit, y0 = Math.max(h * safe.top, top ?? 0);
    const text = (t: T | undefined) => (t?.[lang] ? fillNumbers(t[lang], manifest, lang) : '');
    // where the map drawing stands (the same view as above): the card keeps off the outline, and off the plane where it can
    const on = (fx.onMap ?? STEREO_PLANE.onMap) ? stereoMapBounds(w, h, cam, d, mapH) : null;
    // 16:9: a column at the right; 4:5 and 9:16: a band under the chapter title, the text at the left, the two views at
    // the right, as tall as the room above the outline allows (its text 14 px or more at 1080)
    const hs = (tall ? 20 : 24) * unit, ls = (tall ? 15 : 16) * unit, gap = 10 * unit;
    let cw: number, r: number, col: number, ch: number, bx: number;
    let head: string[], antipode: string[], note: string[], dek: string[];
    const measure = (width: number, headRows: number) => {
      g.font = `600 ${hs}px ${colors.ui}`; head = wrap(g, text(fx.headline), width, headRows);
      g.font = `400 ${ls}px ${colors.ui}`; dek = text(fx.dek) ? wrap(g, text(fx.dek), width, 2) : [];
      g.font = `400 ${ls}px ${colors.ui}`; antipode = wrap(g, text(fx.antipodeLabel), width - 16 * unit, 2);
      g.font = `italic 400 ${ls}px ${colors.ui}`; note = [...wrap(g, text(fx.lensLabel), width, 2), ...wrap(g, text(fx.planeLabel), width, 2)];
    };
    if (tall) {
      // at most TALL_FIGURE_W of the width, at the right; the line and the small line across it, then the names at the
      // left of the two views
      cw = TALL_FIGURE_W * w; bx = w * (1 - safe.right) - cw;
      const inner = cw - 2 * pad;
      g.font = `600 ${hs}px ${colors.ui}`; head = wrap(g, text(fx.headline), inner, 3);
      g.font = `400 ${ls}px ${colors.ui}`; dek = text(fx.dek) ? wrap(g, text(fx.dek), inner, 3) : [];
      const headH = head.length * hs * 1.2 + (head.length ? 6 * unit : 0) + dek.length * ls * 1.3 + (dek.length ? 8 * unit : 0);
      const limit = on ? (on.plane.y - 4 * unit - y0 >= 2 * pad + headH + 94 * unit ? on.plane.y - 4 * unit : on.outline.y - 10 * unit) : Infinity;
      r = Math.max(44 * unit, Math.min(84 * unit, (limit - y0 - 2 * pad - headH - 6 * unit) / 2));
      col = inner - 4.9 * r - pad; // beside the views: two discs and the room between them for the detail's lines
      g.font = `400 ${ls}px ${colors.ui}`; antipode = wrap(g, text(fx.antipodeLabel), col - 16 * unit, 2);
      g.font = `italic 400 ${ls}px ${colors.ui}`; note = [...wrap(g, text(fx.lensLabel), col, 2), ...wrap(g, text(fx.planeLabel), col, 2)];
      ch = 2 * pad + headH + Math.max(2 * r + 6 * unit, (antipode.length + note.length) * ls * 1.3);
    } else {
      // at the right of the outline: narrower where the outline reaches further right (a smaller 16:9 frame), never under a fifth of the width
      cw = Math.max(0.2 * w, Math.min(0.28 * w, on ? w * (1 - safe.right) - (on.outline.x + on.outline.w) - 10 * unit : Infinity)); bx = w * (1 - safe.right) - cw; r = 0.2 * cw; col = (cw - 3 * pad) / 2;
      measure(cw - 2 * pad, 3);
      g.font = `400 ${ls}px ${colors.ui}`; antipode = wrap(g, text(fx.antipodeLabel), col - 16 * unit, 2);
      g.font = `italic 400 ${ls}px ${colors.ui}`; note = [...wrap(g, text(fx.lensLabel), col, 2), ...wrap(g, text(fx.planeLabel), col, 2)];
      const labels = Math.max(antipode.length, note.length);
      ch = pad + head!.length * hs * 1.2 + dek!.length * ls * 1.3 + (head!.length ? gap : 0) + 2 * r + (labels ? gap + labels * ls * 1.3 : 0) + pad;
    }
    const lr = r;
    box = { x: bx, y: y0, w: cw, h: ch };
    g.globalAlpha = ca;
    panel(g, box.x, box.y, cw, ch, unit);
    g.textBaseline = 'top'; g.textAlign = 'left';
    let y = box.y + pad;
    if (tall) {
      g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; for (const l of head!) { g.fillText(l, box.x + pad, y); y += hs * 1.2; }
      if (head!.length) y += 6 * unit;
      g.font = `400 ${ls}px ${colors.ui}`; g.fillStyle = INK2; for (const l of dek!) { g.fillText(l, box.x + pad, y); y += ls * 1.3; }
      if (dek!.length) y += 8 * unit;
      // beside the views: the antipode's key and name, the notes
      let ty = y + 3 * unit;
      if (antipode!.length) { g.fillStyle = PAPER; g.strokeStyle = SIENNA; g.lineWidth = Math.max(1, 1.6 * unit); g.beginPath(); g.arc(box.x + pad + 5 * unit, ty + ls * 0.55, 4.5 * unit, 0, 2 * Math.PI); g.fill(); g.stroke(); g.fillStyle = INK; for (const l of antipode!) { g.fillText(l, box.x + pad + 16 * unit, ty); ty += ls * 1.3; } }
      g.fillStyle = INK2; g.font = `italic 400 ${ls}px ${colors.ui}`; for (const l of note!) { g.fillText(l, box.x + pad, ty); ty += ls * 1.3; }
      y += 3 * unit;
    } else {
      g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; for (const l of head!) { g.fillText(l, box.x + pad, y); y += hs * 1.2; }
      g.fillStyle = INK2; g.font = `400 ${ls}px ${colors.ui}`; for (const l of dek!) { g.fillText(l, box.x + pad, y); y += ls * 1.3; }
      if (head!.length) y += gap;
    }
    // the side view: x right, y up, the view's own frame; the origin's frame turned into it
    // (the side view edge-on to the plane; the detail from `tilt` degrees above its edge)
    const centre = sideCentre(d, 0), toSide = turn(frameAt(d.lon0, d.lat0), frameAt(centre[0], centre[1]));
    const up = sideCentre(d, fx.tilt ?? STEREO_PLANE.tilt), toLens = turn(frameAt(d.lon0, d.lat0), frameAt(up[0], up[1]));
    const gx = tall ? box.x + cw - pad - 3.9 * r : box.x + pad + r, gy = y + r, lx = box.x + cw - pad - lr, ly = y + r;
    const side: At = (v) => { const q = toSide(v); return [gx + q[0] * r, gy - q[1] * r]; };
    const o0 = toLens([0, 0, s.h]), reach = 1.35 * s.half, m = lr / (reach * r); // the detail: `reach` radii round the origin fill the lens
    const lens: At = (v) => { const q = toLens(v); return [lx + (q[0] - o0[0]) * r * m, ly - (q[1] - o0[1]) * r * m]; };
    // the Earth: its disc, the land of the near side, the axis from the antipode to the origin
    g.globalAlpha = ca * 0.07; g.fillStyle = INK; g.beginPath(); g.arc(gx, gy, r, 0, 2 * Math.PI); g.fill();
    g.globalAlpha = ca * 0.4; g.strokeStyle = INK2; g.lineWidth = Math.max(1, 0.8 * unit); g.lineJoin = 'round';
    g.beginPath();
    for (const ring of landOf(centre)) { let pen = false; for (let i = 0; i < ring.near.length; i++) { if (!ring.near[i]) { pen = false; continue; } const X = gx + ring.xy[2 * i] * r, Y = gy - ring.xy[2 * i + 1] * r; if (pen) g.lineTo(X, Y); else { g.moveTo(X, Y); pen = true; } } }
    g.stroke();
    g.globalAlpha = ca; g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.2 * unit); g.beginPath(); g.arc(gx, gy, r, 0, 2 * Math.PI); g.stroke();
    const a = side([0, 0, -1]), c0 = side([0, 0, s.h]);
    g.globalAlpha = ca * 0.5; g.setLineDash([3 * unit, 4 * unit]); g.lineWidth = Math.max(1, unit); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c0[0], c0[1]); g.stroke(); g.setLineDash([]);
    // the rays run through the Earth, not on it: dotted, like the axis; the plane edge-on, a line across the axis
    drawConstruction(g, side, s, now, ca, unit, { rays: true, dashedRays: true, lift: 0.22, dot: 1.6 * unit, edge: SIDE_PLANE });
    // the antipode: where the far side begins (on the limb), so a ring, not a dot
    const ring = (x: number, yy: number) => { g.globalAlpha = ca; g.fillStyle = PAPER; g.strokeStyle = SIENNA; g.lineWidth = Math.max(1, 1.6 * unit); g.beginPath(); g.arc(x, yy, 4.5 * unit, 0, 2 * Math.PI); g.fill(); g.stroke(); };
    ring(a[0], a[1]);
    // the detail: the circle it enlarges, the two lines to the lens, the lens
    const sr = reach * r, dx = lx - c0[0], dy = ly - c0[1], dist = Math.hypot(dx, dy), th = Math.atan2(dy, dx), ph = Math.acos(Math.max(-1, Math.min(1, (sr - lr) / Math.max(1e-6, dist))));
    g.globalAlpha = ca * 0.8; g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit);
    g.beginPath(); g.arc(c0[0], c0[1], sr, 0, 2 * Math.PI); g.stroke();
    g.beginPath(); for (const sgn of [1, -1]) { const t = th + sgn * ph; g.moveTo(c0[0] + sr * Math.cos(t), c0[1] + sr * Math.sin(t)); g.lineTo(lx + lr * Math.cos(t), ly + lr * Math.sin(t)); } g.stroke();
    g.save();
    g.beginPath(); g.arc(lx, ly, lr, 0, 2 * Math.PI); g.clip();
    g.globalAlpha = ca; g.fillStyle = PAPER; g.fillRect(lx - lr, ly - lr, 2 * lr, 2 * lr);
    g.globalAlpha = ca * 0.07; g.fillStyle = INK; g.fillRect(lx - lr, ly - lr, 2 * lr, 2 * lr);
    drawConstruction(g, lens, s, now, ca, unit, { rays: true, dashedRays: false, lift: 0.22, dot: 3.5 * unit });
    g.restore();
    g.globalAlpha = ca; g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.2 * unit); g.beginPath(); g.arc(lx, ly, lr, 0, 2 * Math.PI); g.stroke();
    // under the views (16:9): the antipode's key and name; the note on the secant plane
    if (!tall) {
      y += 2 * r + gap;
      g.textBaseline = 'top'; g.textAlign = 'left'; g.font = `400 ${ls}px ${colors.ui}`;
      if (antipode!.length) { ring(box.x + pad + 5 * unit, y + ls * 0.55); g.fillStyle = INK; antipode!.forEach((l, i) => g.fillText(l, box!.x + pad + 16 * unit, y + i * ls * 1.3)); }
      g.globalAlpha = ca; g.fillStyle = INK2; g.font = `italic 400 ${ls}px ${colors.ui}`;
      note!.forEach((l, i) => g.fillText(l, box!.x + 2 * pad + col, y + i * ls * 1.3));
    }
  }
  g.restore();
  return box;
}
