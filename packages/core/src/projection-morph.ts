// Morph between map projections with the graticule. The projections are standard, with their published formulas, no
// own heuristic in the maths. The morph between two of them is a drawing convention, not a method: the plain linear
// blend of each point's two projected positions (the way projection transitions are usually drawn, as in d3's
// examples); the in-between shapes are not projections (the step's note says so). equirectangular x = lambda, y = phi
// Mercator x = lambda, y = ln(tan(pi/4 + phi/2)), phi clamped to +-85.0511 deg (the web square) Natural Earth Tom
// Patterson's projection as the polynomial of Šavrič, Jenny, Patterson, Petrovič and Hurni (2011),
//                    "A polynomial equation for the Natural Earth projection", Cartography and Geographic Information
//                    Science 38(4), 363-372; forward formula and coefficients after d3-geo's naturalEarth1Raw (ISC, see THIRD_PARTY.md)
//   Equal Earth      Šavrič, Patterson and Jenny (2018), "The Equal Earth map projection", IJGIS 33(3), 454-465,
//                    doi:10.1080/13658816.2018.1504949; equal-area; forward formula and coefficients after d3-geo's
//                    equalEarthRaw (ISC, see THIRD_PARTY.md)
//   orthographic     the globe seen from infinitely far, centered on a point; the far side is not drawn, its points are
//                    held on the limb so a line can unroll from the globe's edge into a flat map without a jump
//   perspective      the vertical perspective (near-side) projection, the globe seen from a finite distance P (in radii,
//                    from the globe's center): k = (P - 1) / (P - cos c), x = k cos(phi) sin(dl), ... (Snyder 1987, "Map
//                    Projections: A Working Manual", USGS PP 1395, ch. 23); the visible cap ends where cos c = 1 / P,
//                    on a limb of radius sqrt((P - 1) / (P + 1)); true scale at the center. This is how MapLibre draws
//                    Sanson-Flamsteed
//   Mollweide        Carl B. Mollweide, 1805: equal-area, the world in an ellipse
//   Cassini          César-François Cassini de Thury, 1745: the transverse aspect of the plate carrée, on the sphere
//                    x = asin(cos(phi) sin(lambda)), y = atan2(sin(phi), cos(phi) cos(lambda)); central meridian 0
//   equidistant conic  with two standard parallels, Joseph-Nicolas De l'Isle, 1745 (a one-parallel form goes back to
//                    Ptolemy); here the parallels are the equator and 60 N, d3-geo's own default
//   polyconic        the American polyconic, Ferdinand R. Hassler, about 1820
//   Robinson         Arthur H. Robinson, 1963 (published 1974): a table of values, interpolated as d3 does
// Every flat projection is scaled as a whole (x and y alike, so its shape is its own) to an equator 2 pi long, the
// circumference of the unit globe: every flat map has the same equator length (their area scales differ), and a morph
// keeps the equator's length. Two of the nine have no straight full-length equator, and are left at the scale of the
// unit sphere, where the rule still holds along the curve:
//   Cassini          the equator is perpendicular to the central meridian, so it is drawn at true scale, 2 pi in all,
//                    in pieces (the near half across the middle, the far half along the top and bottom edges, where the
//                    map is cut); the central meridian's whole circle is 2 pi long too
//   equidistant conic  the equator is a standard parallel, so its arc is exactly 2 pi long
// Units: radians of the unit sphere; x right, y up. Pure. The graticule is a cartographic aid, not data.
// See THIRD_PARTY.md (d3-geo, d3-geo-projection).
import { MAX_VALID_LATITUDE } from './globe-camera';

export type Projection = 'equirectangular' | 'mercator' | 'naturalEarth' | 'equalEarth' | 'orthographic' | 'perspective'
  | 'vanDerGrinten' | 'eckert3' | 'eckert5' | 'sinusoidal' | 'mollweide' | 'cassini' | 'conicEquidistant' | 'polyconic' | 'robinson';
export const PROJECTIONS: readonly Projection[] = ['equirectangular', 'mercator', 'naturalEarth', 'equalEarth', 'orthographic', 'perspective',
  'vanDerGrinten', 'eckert3', 'eckert5', 'sinusoidal', 'mollweide', 'cassini', 'conicEquidistant', 'polyconic', 'robinson'];
/** The nine of the burst, in the clip's order. */
export const BURST: readonly Projection[] = ['vanDerGrinten', 'eckert3', 'eckert5', 'sinusoidal', 'mollweide', 'cassini', 'conicEquidistant', 'polyconic', 'robinson'];
export const MERCATOR_MAX_LAT = MAX_VALID_LATITUDE;
const RAD = Math.PI / 180, PI = Math.PI, HALF_PI = Math.PI / 2, EPS = 1e-6;
/** Natural Earth's equator is 0.8707 of the sphere's; the whole map is scaled by its inverse. */
const NE_K = 1 / 0.8707;
// Equal Earth (d3-geo equalEarthRaw).
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
/** Equal Earth's equator is 1 / of the sphere's; the whole map is scaled by its inverse. */
const EE_K = M * A1;

/** Where a globe is centered, degrees; for the perspective one, also the eye's distance from the globe's center, in
 *  radii (PERSPECTIVE_DISTANCE when left out). */
export type Centre = readonly [lng: number, lat: number, distance?: number];
const ORIGIN: Centre = [0, 0];
/** The eye 3.5 radii above the ground: near MapLibre's globe at its low zooms. The clip passes the map's own. */
export const PERSPECTIVE_DISTANCE = 4.5;

const naturalEarthRaw = (l: number, phi: number): [number, number] => {
  const p2 = phi * phi, p4 = p2 * p2;
  return [l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))), phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))];
};
const equalEarthRaw = (lambda: number, phi: number): [number, number] => {
  const l = Math.asin(M * Math.sin(phi)), l2 = l * l, l6 = l2 * l2 * l2;
  return [(lambda * Math.cos(l)) / (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2))), l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2))];
};

// ---- the nine, as their sources write them (radians in, the source's own scale out) ----
type Raw = (lambda: number, phi: number) => [number, number];
/** d3-geo-projection vanDerGrintenRaw. */
export const vanDerGrintenRaw: Raw = (lambda, phi) => {
  if (Math.abs(phi) < EPS) return [lambda, 0];
  const sinTheta = Math.abs(phi / HALF_PI), theta = Math.asin(sinTheta);
  if (Math.abs(lambda) < EPS || Math.abs(Math.abs(phi) - HALF_PI) < EPS) return [0, Math.sign(phi) * PI * Math.tan(theta / 2)];
  const cosTheta = Math.cos(theta), A = Math.abs(PI / lambda - lambda / PI) / 2, a2 = A * A, G = cosTheta / (sinTheta + cosTheta - 1),
    P = G * (2 / sinTheta - 1), P2 = P * P, P2A2 = P2 + a2, GP2 = G - P2, Q = a2 + G;
  // (the roots' arguments are zero in exact arithmetic on the outer circle and the central meridian: kept from going
  // a rounding error under it)
  return [(Math.sign(lambda) * PI * (A * GP2 + Math.sqrt(Math.max(0, a2 * GP2 * GP2 - P2A2 * (G * G - P2))))) / P2A2,
    (Math.sign(phi) * PI * (P * Q - A * Math.sqrt(Math.max(0, (a2 + 1) * P2A2 - Q * Q)))) / P2A2];
};
/** d3-geo-projection eckert3Raw. */
export const eckert3Raw: Raw = (lambda, phi) => { const k = Math.sqrt(PI * (4 + PI)); return [(2 / k) * lambda * (1 + Math.sqrt(Math.max(0, 1 - (4 * phi * phi) / (PI * PI)))), (4 / k) * phi]; };
/** d3-geo-projection eckert5Raw. */
export const eckert5Raw: Raw = (lambda, phi) => [(lambda * (1 + Math.cos(phi))) / Math.sqrt(2 + PI), (2 * phi) / Math.sqrt(2 + PI)];
/** d3-geo-projection sinusoidalRaw. */
export const sinusoidalRaw: Raw = (lambda, phi) => [lambda * Math.cos(phi), phi];
/** d3-geo-projection mollweideRaw (mollweideBromleyRaw(sqrt 2 / (pi / 2), sqrt 2, pi), with its Newton iteration for the
 *  auxiliary angle). At the poles the iteration's equation has the exact root pi / 2, taken here directly (the
 *  iteration crawls there, the derivative being zero). */
export const mollweideRaw: Raw = (lambda, phi) => {
  let t = phi;
  if (HALF_PI - Math.abs(phi) < EPS) t = Math.sign(phi) * HALF_PI;
  else { const cp = PI * Math.sin(phi); let i = 30, delta: number; do { t -= delta = (t + Math.sin(t) - cp) / (1 + Math.cos(t)); } while (Math.abs(delta) > EPS && --i > 0); t /= 2; }
  return [(Math.SQRT2 / HALF_PI) * lambda * Math.cos(t), Math.SQRT2 * Math.sin(t)];
};
/** d3-geo-projection polyconicRaw. */
export const polyconicRaw: Raw = (lambda, phi) => {
  if (Math.abs(phi) < EPS) return [lambda, 0];
  const tanPhi = Math.tan(phi), k = lambda * Math.sin(phi);
  return [Math.sin(k) / tanPhi, phi + (1 - Math.cos(k)) / tanPhi];
};
// d3-geo-projection robinsonRaw: Robinson's table every 5 degrees (the parallel's length, its distance from the
// equator), with one row before the equator, interpolated by d3's quadratic.
const ROBINSON: readonly (readonly [number, number])[] = ([[0.9986, -0.062], [1, 0], [0.9986, 0.062], [0.9954, 0.124], [0.99, 0.186], [0.9822, 0.248], [0.973, 0.31], [0.96, 0.372], [0.9427, 0.434], [0.9216, 0.4958],
  [0.8962, 0.5571], [0.8679, 0.6176], [0.835, 0.6769], [0.7986, 0.7346], [0.7597, 0.7903], [0.7186, 0.8435], [0.6732, 0.8936], [0.6213, 0.9394], [0.5722, 0.9761], [0.5322, 1]] as const).map(([x, y]) => [x, y * 1.593415793900743] as const);
/** d3-geo-projection robinsonRaw. */
export const robinsonRaw: Raw = (lambda, phi) => {
  const i = Math.min(18, (Math.abs(phi) * 36) / PI), i0 = Math.floor(i), di = i - i0;
  const [ax, ay] = ROBINSON[i0], [bx, by] = ROBINSON[i0 + 1], [cx, cy] = ROBINSON[Math.min(19, i0 + 2)];
  return [lambda * (bx + (di * (cx - ax)) / 2 + (di * di * (cx - 2 * bx + ax)) / 2), Math.sign(phi) * (by + (di * (cy - ay)) / 2 + (di * di * (cy - 2 * by + ay)) / 2)];
};
/** d3-geo conicEquidistantRaw(y0, y1): the two standard parallels in radians. */
export const conicEquidistantRaw = (y0: number, y1: number): Raw => {
  const cy0 = Math.cos(y0), n = y0 === y1 ? Math.sin(y0) : (cy0 - Math.cos(y1)) / (y1 - y0), g = cy0 / n + y0;
  if (Math.abs(n) < EPS) return (x, y) => [x, y];
  return (x, y) => { const gy = g - y, nx = n * x; return [gy * Math.sin(nx), g - gy * Math.cos(nx)]; };
};
/** The equidistant conic's standard parallels here, degrees: the equator and 60 N (d3-geo's default for its conics). */
export const CONIC_PARALLELS: readonly [number, number] = [0, 60];
const conicRaw = conicEquidistantRaw(CONIC_PARALLELS[0] * RAD, CONIC_PARALLELS[1] * RAD);
/** Cassini on the sphere, central meridian 0 (the plate carrée turned a quarter: x across the central meridian, y
 *  along it). Own code. The whole sphere is a strip pi wide and 2 pi tall, cut along the far half of the equator. */
export const cassiniRaw: Raw = (lambda, phi) => [Math.asin(Math.max(-1, Math.min(1, Math.cos(phi) * Math.sin(lambda)))), Math.atan2(Math.sin(phi), Math.cos(phi) * Math.cos(lambda))];

/** The factor that makes each raw map's equator 2 pi long (1 where it already is; see the header for Cassini and the conic). */
const SCALE: Partial<Record<Projection, number>> = { vanDerGrinten: 1, eckert3: Math.sqrt(PI * (4 + PI)) / 4, eckert5: Math.sqrt(2 + PI) / 2, sinusoidal: 1, mollweide: PI / (2 * Math.SQRT2), cassini: 1, conicEquidistant: 1, polyconic: 1, robinson: 1 };
const RAWS: Partial<Record<Projection, Raw>> = { vanDerGrinten: vanDerGrintenRaw, eckert3: eckert3Raw, eckert5: eckert5Raw, sinusoidal: sinusoidalRaw, mollweide: mollweideRaw, cassini: cassiniRaw, conicEquidistant: conicRaw, polyconic: polyconicRaw, robinson: robinsonRaw };
/** A map that repeats along y (the cut of Cassini's strip joins its top edge to its bottom one): the period. */
export const PERIOD_Y: Partial<Record<Projection, number>> = { cassini: 2 * PI };

export const isGlobe = (p: Projection): boolean => p === 'orthographic' || p === 'perspective';

/** The orthographic view centered on `centre`: the point on the unit disc and whether it is on the near side. A point
 *  of the far side is held on the limb, in its own direction from the centre (the antipode, which has none, at the
 *  bottom), so it is always inside the disc and never NaN. */
export function orthographic(lngDeg: number, latDeg: number, centre: Centre = ORIGIN): { x: number; y: number; near: boolean } {
  const dl = (lngDeg - centre[0]) * RAD, phi = latDeg * RAD, phi0 = centre[1] * RAD;
  const x = Math.cos(phi) * Math.sin(dl), y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(dl);
  const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(dl);
  if (cosc >= 0) return { x, y, near: true };
  const r = Math.hypot(x, y);
  return r > 1e-12 ? { x: x / r, y: y / r, near: false } : { x: 0, y: -1, near: false };
}

/** The limb's radius of the globe seen from `distance` radii (from its center), in radii. */
export const limbRadius = (distance: number): number => Math.sqrt((distance - 1) / (distance + 1));
/** The vertical perspective view centered on `centre`, the eye `centre[2]` radii from the globe's center: the point in
 *  radii (true scale at the centre) and whether the eye sees it. A hidden point is held on the limb, in its own
 *  direction from the centre, as on the orthographic globe. */
export function perspective(lngDeg: number, latDeg: number, centre: Centre = ORIGIN): { x: number; y: number; near: boolean } {
  const P = Math.max(1 + 1e-9, centre[2] ?? PERSPECTIVE_DISTANCE);
  const dl = (lngDeg - centre[0]) * RAD, phi = latDeg * RAD, phi0 = centre[1] * RAD;
  const x = Math.cos(phi) * Math.sin(dl), y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(dl);
  const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(dl);
  if (cosc >= 1 / P) { const k = (P - 1) / (P - cosc); return { x: k * x, y: k * y, near: true }; }
  const r = Math.hypot(x, y), limb = limbRadius(P);
  return r > 1e-12 ? { x: (x / r) * limb, y: (y / r) * limb, near: false } : { x: 0, y: -limb, near: false };
}
/** A point on either globe. */
export const globePoint = (p: Projection, lngDeg: number, latDeg: number, centre: Centre = ORIGIN) => (p === 'perspective' ? perspective(lngDeg, latDeg, centre) : orthographic(lngDeg, latDeg, centre));

export function project(p: Projection, lngDeg: number, latDeg: number, centre: Centre = ORIGIN): [number, number] {
  const l = lngDeg * RAD;
  if (p === 'equirectangular') return [l, latDeg * RAD];
  if (p === 'mercator') {
    const phi = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, latDeg)) * RAD;
    return [l, Math.log(Math.tan(Math.PI / 4 + phi / 2))];
  }
  if (p === 'naturalEarth') { const [x, y] = naturalEarthRaw(l, latDeg * RAD); return [x * NE_K, y * NE_K]; }
  if (p === 'equalEarth') { const [x, y] = equalEarthRaw(l, latDeg * RAD); return [x * EE_K, y * EE_K]; }
  const raw = RAWS[p];
  if (raw) { const k = SCALE[p] ?? 1, [x, y] = raw(l, latDeg * RAD); return [x * k, y * k]; }
  const o = globePoint(p, lngDeg, latDeg, centre);
  return [o.x, o.y];
}

/** The box of a projection's whole map: [x min, x max, y min, y max]. The four first ones and the globes by their
 *  formulas; the others measured once on a 1 degree net (their extremes are on the net's lines). */
const BOUNDS = new Map<Projection, readonly [number, number, number, number]>();
export function bounds(p: Projection, centre: Centre = ORIGIN): readonly [number, number, number, number] {
  if (isGlobe(p)) { const r = p === 'perspective' ? limbRadius(Math.max(1 + 1e-9, centre[2] ?? PERSPECTIVE_DISTANCE)) : 1; return [-r, r, -r, r]; }
  let b = BOUNDS.get(p);
  if (!b) {
    if (p === 'equirectangular') b = [-PI, PI, -HALF_PI, HALF_PI];
    else if (p === 'cassini') b = [-HALF_PI, HALF_PI, -PI, PI];
    else if (!RAWS[p]) { const y = project(p, 0, 90)[1]; b = [-PI, PI, -y, y]; }
    else {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let lng = -180; lng <= 180; lng += 1) for (let lat = -90; lat <= 90; lat += 1) { const [x, y] = project(p, lng, lat); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      b = [x0, x1, y0, y1];
    }
    BOUNDS.set(p, b);
  }
  return b;
}
/** Half the width and half the height of a box round the origin that holds a projection's whole map. */
export function halfExtent(p: Projection, centre: Centre = ORIGIN): [number, number] {
  const b = bounds(p, centre);
  return [Math.max(-b[0], b[1]), Math.max(-b[2], b[3])];
}

/** Smoothstep easing so the morph starts and ends gently (t clamped to 0..1). */
export const ease = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** The point between two projections: t = 0 is `a`, t = 1 is `b`. */
export function morphPoint(a: Projection, b: Projection, lng: number, lat: number, t: number, centre: Centre = ORIGIN): [number, number] {
  const k = ease(t), pa = project(a, lng, lat, centre), pb = project(b, lng, lat, centre);
  return [pa[0] + (pb[0] - pa[0]) * k, pa[1] + (pb[1] - pa[1]) * k];
}

/** The box the morph is inside at t: the two maps' boxes blended the same way as their points (a point is a convex
 *  mix of two points, each inside its own box, so it is inside the mixed box). */
export function morphExtent(a: Projection, b: Projection, t: number, centre: Centre = ORIGIN): [number, number] {
  const k = ease(t), ea = halfExtent(a, centre), eb = halfExtent(b, centre);
  return [ea[0] + (eb[0] - ea[0]) * k, ea[1] + (eb[1] - ea[1]) * k];
}

/** How much of a far-side point shows at t: nothing on the finished globe, all of it on a flat map (the share of the
 *  flat projection in the blend; 1 when neither end is the globe, or for a near-side point). */
export function farShare(a: Projection, b: Projection, t: number): number {
  const k = ease(t), ga = isGlobe(a), gb = isGlobe(b);
  return ga && gb ? 0 : ga ? k : gb ? 1 - k : 1;
}

// ---- morph or dissolve ----
// The linear blend of two maps is a drawing convention, and between some pairs it draws something broken. Two measures
// decide, on the 15 degree graticule (each map round the center of its own box, as the frame sets them):
//   torn    one of the two maps is cut inside the net: somewhere along a line of the net the map jumps, that is, a
//           piece between two samples halved eight times toward its longer half still spans more than TORN (in equator radians;
//           a stretched but continuous piece shrinks under the halving, a cut does not). The blend would drag lines
//           across the map.
//   folds   the cells of the net that the blend turns over or flattens, at a quarter, a half and three quarters of the
//           way (a cell's signed area there under FLAT of the two maps' own, blended): the in-between picture lies
//           over itself there, its lines crossing.
// A torn map or one folded cell makes the change a dissolve. A change with a globe is always a morph (the far side
// held on the limb is that morph's own convention).
export interface Blend { torn: boolean; folds: number }
export const BLEND_LIMITS = { torn: 0.5, flat: 0.05 } as const;
const BLENDS = new Map<string, Blend>(), TORN = new Map<Projection, boolean>();
const centred = (p: Projection, lng: number, lat: number): [number, number] => { const b = bounds(p), q = project(p, lng, lat); return [q[0] - (b[0] + b[1]) / 2, q[1] - (b[2] + b[3]) / 2]; };
/** Whether the map is cut somewhere along the 15 degree net's lines. */
export function isTorn(p: Projection): boolean {
  let torn = TORN.get(p);
  if (torn === undefined) {
    torn = false;
    const g = graticule(15, 3), dist = (u: [number, number], v: [number, number]) => { const a = project(p, u[0], u[1]), b = project(p, v[0], v[1]); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    for (const line of [...g.meridians, ...g.parallels]) for (let i = 1; i < line.length && !torn; i++) {
      let u = line[i - 1], v = line[i];
      if (dist(u, v) <= BLEND_LIMITS.torn) continue;
      for (let k = 0; k < 8; k++) { const m: [number, number] = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (dist(u, m) >= dist(m, v)) v = m; else u = m; }
      torn = dist(u, v) > BLEND_LIMITS.torn;
    }
    TORN.set(p, torn);
  }
  return torn;
}
export function blendOf(a: Projection, b: Projection): Blend {
  const key = `${a}>${b}`;
  let out = BLENDS.get(key);
  if (!out) {
    let folds = 0;
    const area = (q: [number, number][]) => { let s = 0; for (let i = 0; i < 4; i++) { const u = q[i], v = q[(i + 1) % 4]; s += u[0] * v[1] - v[0] * u[1]; } return s / 2; };
    for (let lng = -180; lng < 180; lng += 15) for (let lat = -90; lat < 90; lat += 15) {
      const corners: [number, number][] = [[lng, lat], [lng + 15, lat], [lng + 15, lat + 15], [lng, lat + 15]];
      const qa = corners.map(([x, y]) => centred(a, x, y)), qb = corners.map(([x, y]) => centred(b, x, y)), sa = area(qa), sb = area(qb);
      if ([0.25, 0.5, 0.75].some((k) => { const own = sa + (sb - sa) * k; return own > 1e-9 && area(qa.map((u, i) => [u[0] + (qb[i][0] - u[0]) * k, u[1] + (qb[i][1] - u[1]) * k])) < BLEND_LIMITS.flat * own; })) folds++;
    }
    out = { torn: isTorn(a) || isTorn(b), folds };
    BLENDS.set(key, out);
  }
  return out;
}
/** How one map gives way to the next: point by point, or as a quick dissolve of the two drawings. */
export function transitionOf(a: Projection, b: Projection): 'morph' | 'dissolve' {
  if (a === b || isGlobe(a) || isGlobe(b)) return 'morph';
  const q = blendOf(a, b);
  return q.torn || q.folds > 0 ? 'dissolve' : 'morph';
}

/** Under reduced motion the morph does not animate: the two states cross over at the middle of the window. */
export function morphT(seconds: number, window: [number, number], reducedMotion: boolean): number {
  const [from, to] = window;
  if (reducedMotion) return seconds >= (from + to) / 2 ? 1 : 0;
  return to > from ? Math.max(0, Math.min(1, (seconds - from) / (to - from))) : seconds >= to ? 1 : 0;
}

/** A sequence of projections on a step's clock: a still of `lead` seconds on the first; then, when the plan has one,
 *  the burst (its maps one after another, `burstEach` seconds each, `burstMoving` of it changing); then every change
 *  between the named stages takes the same share of what is left before the `tail`, part of it moving (`moving`,
 *  0..1) and the rest held on the arrival. The first named change leaves from the burst's last map. The same second
 *  always gives the same state. */
export interface MorphPlan { stages: Projection[]; lead: number; tail: number; moving: number; burst?: Projection[]; burstEach?: number; burstMoving?: number }
export interface MorphState { a: Projection; b: Projection; t: number; /** The named stage the picture is on or arriving at (the first one all through the burst). */ stage: number; /** Inside the burst: which of its changes (0 = the first named map into the burst's first); -1 outside it. */ burst: number }
/** The seconds the burst takes in a plan. */
export const burstSeconds = (plan: Pick<MorphPlan, 'stages' | 'burst' | 'burstEach'>): number => (plan.stages.length > 1 && plan.burst?.length ? plan.burst.length * Math.max(0, plan.burstEach ?? 0) : 0);
export function morphAt(seconds: number, duration: number, plan: MorphPlan, reducedMotion: boolean): MorphState | null {
  const n = plan.stages.length;
  if (!n) return null;
  const first = plan.stages[0];
  if (n === 1) return { a: first, b: first, t: 0, stage: 0, burst: -1 };
  const burstFor = burstSeconds(plan), burst = burstFor > 0 ? plan.burst! : [], be = burst.length ? burstFor / burst.length : 0;
  const lead = Math.max(0, plan.lead), room = Math.max(0, duration - lead - burstFor - Math.max(0, plan.tail)), each = room / (n - 1);
  const u = Number.isFinite(seconds) ? seconds - lead : 0;
  if (u <= 0 || !(each > 0)) return { a: first, b: burst[0] ?? plan.stages[1], t: 0, stage: 0, burst: burst.length ? 0 : -1 };
  if (u < burstFor) {
    const i = Math.min(burst.length - 1, Math.floor(u / be));
    const t = morphT(u, [i * be, i * be + be * Math.max(0.05, Math.min(1, plan.burstMoving ?? plan.moving))], reducedMotion);
    return { a: i ? burst[i - 1] : first, b: burst[i], t, stage: 0, burst: i };
  }
  const v = u - burstFor, i = Math.min(n - 2, Math.floor(v / each)), from = i * each;
  const t = morphT(v, [from, from + each * Math.max(0.05, Math.min(1, plan.moving))], reducedMotion);
  return { a: i === 0 && burst.length ? burst[burst.length - 1] : plan.stages[i], b: plan.stages[i + 1], t, stage: t > 0 ? i + 1 : i, burst: -1 };
}

/** The stages named in a comma separated list, unknown names dropped. */
export const stagesOf = (list: string): Projection[] => list.split(',').map((s) => s.trim()).filter((s): s is Projection => (PROJECTIONS as readonly string[]).includes(s));

export type Line = [number, number][];
// Close to a pole some maps turn a short piece of a meridian into a long curve (Van der Grinten: the last 3 degrees
// are a fifth of the outer circle), so the lines are sampled finer there: these latitudes, on both sides.
const POLE_LADDER: readonly number[] = [82.5, 85.5, 87, 88, 88.8, 89.4, 89.7, 89.9, 89.97, 89.99, 89.999];
/** The latitudes a meridian is sampled at: every `sampleDeg`, and the ladder near each pole. */
export function latSamples(sampleDeg = 3): number[] {
  const set = new Set<number>();
  for (let lat = -90; lat <= 90; lat += sampleDeg) set.add(lat);
  for (const l of POLE_LADDER) { set.add(l); set.add(-l); }
  return [...set].sort((x, y) => x - y);
}
/** A ring of lng / lat pairs (flat) with the ladder put into every edge that runs along a meridian to a pole's
 *  neighbourhood (the land's closing edges on the 180 meridian), so the edge follows the map's own curve there. */
export function withPoleLadder(ring: readonly number[]): number[] {
  const n = ring.length / 2, out: number[] = [];
  for (let i = 0; i < n; i++) {
    const lng = ring[2 * i], lat = ring[2 * i + 1], j = (i + 1) % n, lng1 = ring[2 * j], lat1 = ring[2 * j + 1];
    out.push(lng, lat);
    if (lng !== lng1 || Math.max(Math.abs(lat), Math.abs(lat1)) <= POLE_LADDER[0] || lat * lat1 < 0) continue;
    const sign = lat + lat1 < 0 ? -1 : 1, lo = Math.min(Math.abs(lat), Math.abs(lat1)), hi = Math.max(Math.abs(lat), Math.abs(lat1));
    const between = POLE_LADDER.filter((l) => l > lo && l < hi);
    for (const l of Math.abs(lat) < Math.abs(lat1) ? between : [...between].reverse()) out.push(lng, sign * l);
  }
  return out;
}
/** The graticule as lng / lat polylines: a meridian and a parallel every `stepDeg`, sampled every `sampleDeg` (the
 *  meridians finer near the poles). The poles are left out of the parallels (a point in Natural Earth, a line at
 *  infinity in Mercator). Every parallel runs from -180 to 180, the same point of the sphere, so on the globe it is a
 *  closed ring. */
export function graticule(stepDeg = 15, sampleDeg = 3): { meridians: Line[]; parallels: Line[] } {
  const meridians: Line[] = [], parallels: Line[] = [], lats = latSamples(sampleDeg);
  for (let lng = -180; lng <= 180; lng += stepDeg) meridians.push(lats.map((lat) => [lng, lat]));
  for (let lat = -90 + stepDeg; lat < 90; lat += stepDeg) {
    const line: Line = [];
    for (let lng = -180; lng <= 180; lng += sampleDeg) line.push([lng, lat]);
    parallels.push(line);
  }
  return { meridians, parallels };
}

/** The edge of the whole map as one closed ring of lng / lat: up the 180 meridian's west copy, along the north pole
 *  line, down the east copy, back along the south pole line. Its first and last points are the same. */
export function outline(sampleDeg = 3): Line {
  const ring: Line = [], lats = latSamples(sampleDeg);
  for (const lat of lats) ring.push([-180, lat]);
  for (let lng = -180 + sampleDeg; lng <= 180; lng += sampleDeg) ring.push([lng, 90]);
  for (const lat of [...lats].reverse().slice(1)) ring.push([180, lat]);
  for (let lng = 180 - sampleDeg; lng >= -180; lng -= sampleDeg) ring.push([lng, -90]);
  return ring;
}

export const morphLine = (line: Line, a: Projection, b: Projection, t: number, centre: Centre = ORIGIN): Line => line.map(([x, y]) => morphPoint(a, b, x, y, t, centre));

/** The names a viewer reads. */
export const PROJECTION_NAME: Record<Projection, { en: string; ro: string }> = {
  equirectangular: { en: 'Plate carrée', ro: 'Plate carrée' }, mercator: { en: 'Mercator', ro: 'Mercator' }, naturalEarth: { en: 'Natural Earth', ro: 'Natural Earth' },
  equalEarth: { en: 'Equal Earth', ro: 'Equal Earth' }, orthographic: { en: 'Globe', ro: 'Glob' }, perspective: { en: 'Globe', ro: 'Glob' },
  vanDerGrinten: { en: 'Van der Grinten', ro: 'Van der Grinten' }, eckert3: { en: 'Eckert III', ro: 'Eckert III' }, eckert5: { en: 'Eckert V', ro: 'Eckert V' },
  sinusoidal: { en: 'Sinusoidal', ro: 'Sinusoidală' }, mollweide: { en: 'Mollweide', ro: 'Mollweide' }, cassini: { en: 'Cassini', ro: 'Cassini' },
  conicEquidistant: { en: 'Equidistant conic', ro: 'Conică echidistantă' }, polyconic: { en: 'Polyconic', ro: 'Policonică' }, robinson: { en: 'Robinson', ro: 'Robinson' },
};

/** The sentence for the legend / aria: what the picture is doing, in both languages. */
export function morphCaption(a: Projection, b: Projection, lang: 'en' | 'ro'): string {
  const na = PROJECTION_NAME[a][lang], nb = PROJECTION_NAME[b][lang];
  return lang === 'ro' ? `Aceeași lume trecând din ${na} în ${nb}; graticula e un ajutor decorativ.` : `The same world turning from ${na} into ${nb}; the graticule is a decorative aid.`;
}
