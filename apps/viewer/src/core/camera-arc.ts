// The camera's long moves in the clip (E1, E4 of the cinematic study): the van Wijk and Nuij smooth zoom-and-pan arc
// (the flight `flyTo` makes live: out, across, in), and a path through several views in one step, a centripetal
// Catmull-Rom curve through them. Pure functions of a 0..1 progress; video-timeline.ts calls them.

type Cam = [number, number, number, number, number];

const RHO = 1.42; // MapLibre's flyTo curve
const lngK = (lat: number) => Math.cos((lat * Math.PI) / 180);

/** The van Wijk arc from `a` to `b` at progress k (0..1): the centre moves and the zoom dips out and back in, so a
 *  long move travels high and the ground slides past at an even pace (as d3.interpolateZoom and MapLibre's flyTo).
 *  The view's width is 360 / 2^zoom degrees; longitudes are shrunk by the cosine of the mean latitude. Bearing and
 *  pitch follow k. */
export function vanWijk(a: Cam, b: Cam, k: number, rho = RHO): Cam {
  const c = lngK((a[1] + b[1]) / 2);
  const ux0 = a[0] * c, uy0 = a[1], w0 = 360 / Math.pow(2, a[2]);
  const ux1 = b[0] * c, uy1 = b[1], w1 = 360 / Math.pow(2, b[2]);
  const dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy;
  let ux: number, uy: number, w: number;
  if (d2 < 1e-12) {
    const S = Math.log(w1 / w0) / rho;
    ux = ux0; uy = uy0; w = w0 * Math.exp(rho * k * S);
  } else {
    const d1 = Math.sqrt(d2), r2 = rho * rho, r4 = r2 * r2;
    const b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1);
    const b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    const S = (r1 - r0) / rho, s = k * S, coshr0 = Math.cosh(r0);
    const u = (w0 / (r2 * d1)) * (coshr0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
    ux = ux0 + u * dx; uy = uy0 + u * dy; w = (w0 * coshr0) / Math.cosh(rho * s + r0);
  }
  const db = ((b[3] - a[3] + 540) % 360) - 180;
  return [ux / c, uy, Math.log2(360 / w), (a[3] + db * k + 360) % 360, a[4] + (b[4] - a[4]) * k];
}

/** A view along a path of views at progress k (0..1): a centripetal Catmull-Rom curve through them (no loops, no
 *  overshoot at uneven spacing), each segment taking an equal share of the time; the bearing unwrapped so the curve
 *  never spins the long way round. */
/** `ends`:: a side that carries on a move (the step before or after it) passes through its end at speed (the curve's
 *  phantom point extrapolated), not at rest (the point doubled, as before). */
export function alongPath(views: Cam[], k: number, ends: { start?: boolean; end?: boolean } = {}): Cam {
  if (views.length === 1) return [...views[0]] as Cam;
  // Unwrap the bearings (each within 180 degrees of the one before).
  const v = views.map((c) => [...c] as Cam);
  for (let i = 1; i < v.length; i++) v[i][3] = v[i - 1][3] + (((v[i][3] - v[i - 1][3]) % 360) + 540) % 360 - 180;
  const n = v.length - 1;
  const x = Math.min(n - 1e-9, Math.max(0, k * n));
  const i = Math.floor(x), t = x - i;
  const p1 = v[i], p2 = v[i + 1];
  const ext = (a: Cam, b: Cam) => a.map((x, d) => 2 * x - b[d]) as Cam;
  const p0 = i - 1 >= 0 ? v[i - 1] : ends.start ? ext(p1, p2) : v[0], p3 = i + 2 <= n ? v[i + 2] : ends.end ? ext(p2, p1) : v[n];
  const dist = (a: Cam, b: Cam) => Math.max(1e-6, Math.sqrt(Math.hypot((b[0] - a[0]) * 100, (b[1] - a[1]) * 100, b[2] - a[2])));
  const t0 = 0, t1 = t0 + dist(p0, p1), t2 = t1 + dist(p1, p2), t3 = t2 + dist(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const out = [0, 0, 0, 0, 0] as Cam;
  for (let d = 0; d < 5; d++) {
    const a1 = ((t1 - tt) / (t1 - t0)) * p0[d] + ((tt - t0) / (t1 - t0)) * p1[d];
    const a2 = ((t2 - tt) / (t2 - t1)) * p1[d] + ((tt - t1) / (t2 - t1)) * p2[d];
    const a3 = ((t3 - tt) / (t3 - t2)) * p2[d] + ((tt - t2) / (t3 - t2)) * p3[d];
    const b1 = ((t2 - tt) / (t2 - t0)) * a1 + ((tt - t0) / (t2 - t0)) * a2;
    const b2 = ((t3 - tt) / (t3 - t1)) * a2 + ((tt - t1) / (t3 - t1)) * a3;
    out[d] = ((t2 - tt) / (t2 - t1)) * b1 + ((tt - t1) / (t2 - t1)) * b2;
  }
  out[3] = ((out[3] % 360) + 360) % 360;
  out[4] = Math.min(85, Math.max(0, out[4]));
  return out;
}
