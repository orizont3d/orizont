// Tissot's indicatrix: what a projection does to an infinitely small circle on the ground at one point. Pure, no map.
//
// The method is Snyder's (John P. Snyder, "Map Projections: A Working Manual", USGS Professional Paper 1395, 1987,
// section 4 "Scale and distortion", eq. 4-10 to 4-15, with the ellipsoidal h and k of eq. 4-27 and 4-28): from the
// partial derivatives of x and y by longitude and latitude come the scale along the meridian (h) and along the
// parallel (k), the angle between them on the map, and from those the ellipse's semi-axes (a, b), the areal scale
// factor (s = a b) and the maximum angular deformation (omega). The derivatives are taken numerically, so any
// forward projection works. The projections below follow the same book and the IOGP note where said, and the tests
// hold them against PROJ 9.4 (`Proj.get_factors`).

const RAD = Math.PI / 180;

export interface Ellipsoid { a: number; e2: number }
const ellipsoid = (a: number, invF: number): Ellipsoid => { const f = invF ? 1 / invF : 0; return { a, e2: f * (2 - f) }; };
export const GRS80 = ellipsoid(6378137, 298.257222101);
export const KRASOVSKY = ellipsoid(6378245, 298.3);
/** Web Mercator's own surface: a sphere with the WGS 84 equatorial radius (EPSG:3857 is the spherical formulas). */
export const WEB_SPHERE = ellipsoid(6378137, 0);

export interface Projection {
  id: 'web-mercator' | 'laea-europe' | 'stereo70';
  epsg: number;
  /** The surface the distortion is measured against. */
  on: Ellipsoid;
  /** Degrees in, meters out. */
  forward(lon: number, lat: number): [number, number];
}

/** Web Mercator (EPSG:3857), Snyder eq. 7-1 and 7-2. */
export const webMercator: Projection = {
  id: 'web-mercator', epsg: 3857, on: WEB_SPHERE,
  forward: (lon, lat) => [WEB_SPHERE.a * lon * RAD, WEB_SPHERE.a * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))],
};

/** Lambert azimuthal equal-area, oblique, on the ellipsoid (Snyder eq. 24-17 to 24-22 with 3-11 and 3-12). */
function laea(id: Projection['id'], epsg: number, on: Ellipsoid, lat0: number, lon0: number, fe: number, fn: number): Projection {
  const e = Math.sqrt(on.e2);
  const q = (phi: number) => { const s = Math.sin(phi); return (1 - on.e2) * (s / (1 - on.e2 * s * s) - Math.log((1 - e * s) / (1 + e * s)) / (2 * e)); };
  const qp = q(Math.PI / 2), rq = on.a * Math.sqrt(qp / 2);
  const p1 = lat0 * RAD, b1 = Math.asin(q(p1) / qp);
  const d = (on.a * Math.cos(p1)) / Math.sqrt(1 - on.e2 * Math.sin(p1) ** 2) / (rq * Math.cos(b1));
  return { id, epsg, on, forward: (lon, lat) => {
    const beta = Math.asin(Math.max(-1, Math.min(1, q(lat * RAD) / qp))), dl = (lon - lon0) * RAD;
    const bb = rq * Math.sqrt(2 / (1 + Math.sin(b1) * Math.sin(beta) + Math.cos(b1) * Math.cos(beta) * Math.cos(dl)));
    return [fe + bb * d * Math.cos(beta) * Math.sin(dl), fn + (bb / d) * (Math.cos(b1) * Math.sin(beta) - Math.sin(b1) * Math.cos(beta) * Math.cos(dl))];
  } };
}
export const laeaEurope = laea('laea-europe', 3035, GRS80, 52, 10, 4321000, 3210000);

/** Oblique (double) stereographic on the ellipsoid, through the conformal sphere (IOGP Guidance Note 7-2, method 9809). */
function sterea(id: Projection['id'], epsg: number, on: Ellipsoid, lat0: number, lon0: number, k0: number, fe: number, fn: number): Projection {
  const e = Math.sqrt(on.e2), p0 = lat0 * RAD, s0 = Math.sin(p0);
  const r = Math.sqrt(((on.a * (1 - on.e2)) / (1 - on.e2 * s0 * s0) ** 1.5) * (on.a / Math.sqrt(1 - on.e2 * s0 * s0)));
  const n = Math.sqrt(1 + (on.e2 * Math.cos(p0) ** 4) / (1 - on.e2));
  const w = (phi: number) => { const s = Math.sin(phi); return (((1 + s) / (1 - s)) * ((1 - e * s) / (1 + e * s)) ** e) ** n; };
  const w1 = w(p0), sx = (w1 - 1) / (w1 + 1);
  const c = ((n + s0) * (1 - sx)) / ((n - s0) * (1 + sx));
  const chi0 = Math.asin((c * w1 - 1) / (c * w1 + 1));
  return { id, epsg, on, forward: (lon, lat) => {
    const ww = c * w(lat * RAD), chi = Math.asin((ww - 1) / (ww + 1)), dl = n * (lon - lon0) * RAD;
    const bb = 1 + Math.sin(chi) * Math.sin(chi0) + Math.cos(chi) * Math.cos(chi0) * Math.cos(dl);
    return [fe + (2 * r * k0 * Math.cos(chi) * Math.sin(dl)) / bb, fn + (2 * r * k0 * (Math.sin(chi) * Math.cos(chi0) - Math.cos(chi) * Math.sin(chi0) * Math.cos(dl))) / bb];
  } };
}
/** Stereo 70 (EPSG:3844), Romania's plane, on the Krasovsky ellipsoid; x is the easting, y the northing, in meters.
 *  No datum shift: the distortion does not depend on it (the grid coordinates differ by about 120 m from WGS 84 input). */
export const stereo70 = sterea('stereo70', 3844, KRASOVSKY, 46, 25, 0.99975, 500000, 500000);

export interface Indicatrix {
  /** Scale along the meridian and along the parallel (1 = true to the map's stated scale). */
  h: number; k: number;
  /** The ellipse's semi-axes, as scale factors: the largest and the smallest scale at the point. */
  a: number; b: number;
  /** How many times the projection multiplies a small area here. */
  areaFactor: number;
  /** The largest change of an angle at the point, in degrees (0 = conformal). */
  maxAngularDeg: number;
  /** The direction on the ground that the projection stretches most: degrees clockwise from north, in (-90, 90]. */
  groundAzimuthDeg: number;
  /** The major axis as drawn in the projection's own plane: degrees counterclockwise from its x axis, in (-90, 90]. */
  planeAngleDeg: number;
}

/** The radii of curvature along the meridian (M) and across it (N), in meters. */
export function curvatureRadii(on: Ellipsoid, lat: number): { m: number; n: number } {
  const w = 1 - on.e2 * Math.sin(lat * RAD) ** 2;
  return { m: (on.a * (1 - on.e2)) / w ** 1.5, n: on.a / Math.sqrt(w) };
}

const half = (deg: number) => { const d = ((deg + 90) % 180 + 180) % 180 - 90; return d === -90 ? 90 : d; };

/** The indicatrix of a projection at a point (degrees). Not for the poles, where the parallel has no length. */
export function indicatrix(p: Projection, lon: number, lat: number): Indicatrix {
  const d = 1e-5 / RAD; // 1e-5 rad each way: about 64 m on the ground
  const [xe1, ye1] = p.forward(lon + d, lat), [xe0, ye0] = p.forward(lon - d, lat);
  const [xn1, yn1] = p.forward(lon, lat + d), [xn0, yn0] = p.forward(lon, lat - d);
  const { m, n } = curvatureRadii(p.on, lat), step = 2e-5;
  // The images of one meter eastwards and one meter northwards on the ground.
  const ex = (xe1 - xe0) / (step * n * Math.cos(lat * RAD)), ey = (ye1 - ye0) / (step * n * Math.cos(lat * RAD));
  const nx = (xn1 - xn0) / (step * m), ny = (yn1 - yn0) / (step * m);
  const h = Math.hypot(nx, ny), k = Math.hypot(ex, ey);
  const areaFactor = Math.abs(ex * ny - ey * nx); // h k sin(theta'), eq. 4-15
  const ap = Math.sqrt(h * h + k * k + 2 * areaFactor), bp = Math.sqrt(Math.max(0, h * h + k * k - 2 * areaFactor)); // 4-12, 4-13
  const a = (ap + bp) / 2, b = (ap - bp) / 2;
  // The most stretched ground direction, from the east: half the angle of (k^2 - h^2, 2 e.n); a circle has none (0).
  const dot = ex * nx + ey * ny, round = bp / ap < 1e-7;
  const alpha = round ? Math.PI / 2 : Math.atan2(2 * dot, k * k - h * h) / 2;
  const ux = ex * Math.cos(alpha) + nx * Math.sin(alpha), uy = ey * Math.cos(alpha) + ny * Math.sin(alpha);
  return { h, k, a, b, areaFactor, maxAngularDeg: (2 * Math.asin(Math.min(1, bp / ap))) / RAD,
    groundAzimuthDeg: half(90 - alpha / RAD), planeAngleDeg: round ? 0 : half(Math.atan2(uy, ux) / RAD) };
}

/** A small ellipse on the ground as a closed ring of [lon, lat]: semi-axes in meters, the major one at `azimuthDeg`
 *  clockwise from north. Local (tangent plane) geometry, good for a few kilometers. */
export function groundEllipse(on: Ellipsoid, lon: number, lat: number, majorM: number, minorM: number, azimuthDeg: number, points = 64): [number, number][] {
  const { m, n } = curvatureRadii(on, lat), az = azimuthDeg * RAD, ring: [number, number][] = [];
  for (let i = 0; i < points; i++) {
    const t = (i / points) * 2 * Math.PI, u = majorM * Math.cos(t), v = minorM * Math.sin(t);
    const east = u * Math.sin(az) + v * Math.cos(az), north = u * Math.cos(az) - v * Math.sin(az);
    ring.push([lon + east / (n * Math.cos(lat * RAD)) / RAD, lat + north / m / RAD]);
  }
  ring.push(ring[0]);
  return ring;
}
