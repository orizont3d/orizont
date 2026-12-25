// The Three.js layer (three/section-block-layer.ts) only uploads what is computed here. A point is [x, y, z,
// ...extras] in metres; the extras (the metres along the mapped route) ride along and are interpolated, so a ring
// still knows where on the route it is after the rounding and the resampling.
export type Pt = number[];
export type V3 = [number, number, number];

const sub = (a: Pt, b: Pt): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a: Pt, b: Pt, k: number): Pt => a.map((v, i) => v + (b[i] - v) * k);

/** The polyline without the points that repeat the one before (closer than `eps` metres): a leg of no length has no direction. */
export function distinct(points: Pt[], eps = 1e-6): Pt[] {
  const out: Pt[] = [];
  for (const p of points) if (!out.length || len(sub(p, out[out.length - 1])) > eps) out.push(p);
  return out;
}

/** The polyline with every corner rounded into a circular arc of radius `radius`, tangent to both legs (smaller only
 *  where a leg is too short: the arc takes at most 48% of each), sampled every `maxStep` radians at most. A straight
 *  joint and a full reversal (no arc is tangent to both) keep their point. */
export function roundCorners(points: Pt[], radius: number, maxStep = 0.2): Pt[] {
  const pts = distinct(points);
  if (pts.length < 3 || radius <= 0) return pts;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], vin = sub(p, pts[i - 1]), vout = sub(pts[i + 1], p), lin = len(vin), lout = len(vout);
    const dIn = norm(vin), dOut = norm(vout), cos = Math.min(1, Math.max(-1, dot(dIn, dOut))), ang = Math.acos(cos);
    const side: V3 = [dOut[0] - dIn[0] * cos, dOut[1] - dIn[1] * cos, dOut[2] - dIn[2] * cos];
    if (ang < 1e-4 || len(side) < 1e-9) { out.push(p); continue; }
    // the tangent length for this radius, limited by the legs
    const k = Math.min(radius * Math.tan(ang / 2), lin * 0.48, lout * 0.48), R = k / Math.tan(ang / 2);
    const a = lerp(p, pts[i - 1], k / lin), b = lerp(p, pts[i + 1], k / lout);
    // the centre: from the arc's start, perpendicular to the way in, towards the way out
    const n = norm(side), c: V3 = [a[0] + n[0] * R, a[1] + n[1] * R, a[2] + n[2] * R], u: V3 = [-n[0], -n[1], -n[2]];
    const steps = Math.max(1, Math.ceil(ang / maxStep));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, th = t * ang, q = lerp(a, b, t);
      q[0] = c[0] + u[0] * R * Math.cos(th) + dIn[0] * R * Math.sin(th);
      q[1] = c[1] + u[1] * R * Math.cos(th) + dIn[1] * R * Math.sin(th);
      q[2] = c[2] + u[2] * R * Math.cos(th) + dIn[2] * R * Math.sin(th);
      out.push(q);
    }
  }
  out.push(pts[pts.length - 1]);
  return distinct(out);
}

/** Metres along a polyline, cumulative from 0. */
export function arcLengths(points: Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + len(sub(points[i], points[i - 1])));
  return out;
}

/** The polyline resampled at even steps of arc length (`step` metres at most, both ends kept): the rings of the tube
 *  are then evenly spaced, so the pulses keep one speed along it. */
export function resample(points: Pt[], step: number): { points: Pt[]; along: number[] } {
  const pts = distinct(points), s = arcLengths(pts), L = s[s.length - 1];
  if (pts.length < 2 || L <= 0 || step <= 0) return { points: pts, along: s };
  const n = Math.max(1, Math.ceil(L / step)), out: Pt[] = [], along: number[] = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const d = (L * i) / n;
    while (j < s.length - 2 && s[j + 1] < d) j++;
    const seg = s[j + 1] - s[j];
    out.push(lerp(pts[j], pts[j + 1], seg > 0 ? Math.min(1, Math.max(0, (d - s[j]) / seg)) : 0));
    along.push(d);
  }
  return { points: out, along };
}

export interface Frames { tangents: V3[]; normals: V3[]; binormals: V3[] }

/** The frames along the path: the tangent (central difference), and a normal carried from ring to ring by projecting
 *  the last one on the plane across the new tangent (parallel transport), starting from `up`. Unlike a frame built from
 *  the curvature, it does not flip where the path bends the other way and does not twist at a corner. */
export function tubeFrames(points: Pt[], up: V3 = [0, 0, 1]): Frames {
  const n = points.length, tangents: V3[] = [], normals: V3[] = [], binormals: V3[] = [];
  for (let i = 0; i < n; i++) tangents.push(norm(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])));
  const across = (v: V3, t: V3): V3 => { const k = dot(v, t); return [v[0] - t[0] * k, v[1] - t[1] * k, v[2] - t[2] * k]; };
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    let v = across(i === 0 ? up : normals[i - 1], t);
    // a path that starts along `up` (or turns exactly onto the last normal) has no projection: any direction across it will do
    if (len(v) < 1e-6) v = across(Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], t);
    normals.push(norm(v));
    binormals.push(norm(cross(t, normals[i])));
  }
  return { tangents, normals, binormals };
}

export interface TubeMesh {
  positions: number[]; normals: number[]; indices: number[];
  /** Per vertex: the share of the tube's length (0 the first ring, 1 the last). */
  u: number[];
  /** Per vertex: where the tube lies flat (flatTarget). */
  target: number[];
  rings: number; ringSize: number;
}

/** The tube swept along the path: a ring of `radial + 1` vertices (the seam repeated) at every point, of radius
 *  `radius(i)`, around the frame's normal and binormal. `lift`: how far over the path the flat target lies (metres). */
export function sweepMesh(points: Pt[], along: number[], frames: Frames, radius: (i: number) => number, radial = 10, lift = 0): TubeMesh {
  const positions: number[] = [], normals: number[] = [], u: number[] = [], target: number[] = [], indices: number[] = [];
  const L = along[along.length - 1] || 1;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], N = frames.normals[i], B = frames.binormals[i], r = radius(i);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = N[0] * c + B[0] * s, ny = N[1] * c + B[1] * s, nz = N[2] * c + B[2] * s;
      positions.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r);
      normals.push(nx, ny, nz);
      u.push(along[i] / L);
      // the schematic in place: the ring pressed flat on the ground plane through the path (its height dropped), a ribbon as wide as the tube
      target.push(p[0] + nx * r, p[1] + ny * r, p[2] + lift);
    }
  }
  const W = radial + 1;
  for (let i = 0; i < points.length - 1; i++) for (let j = 0; j < radial; j++) { const a = i * W + j, b = a + W; indices.push(a, b, a + 1, b, b + 1, a + 1); }
  return { positions, normals, indices, u, target, rings: points.length, ringSize: W };
}

/** How much a place `d` metres along the route is inside one of the `ranges` (metres from, to): 1 inside, falling
 *  smoothly to 0 over `blend` metres outside, so the tube changes its state over a short stretch, not at a step. */
export function insideRanges(d: number, ranges: [number, number][], blend: number): number {
  let best = 0;
  for (const [a, b] of ranges) {
    const out = d < a ? a - d : d > b ? d - b : 0;
    const x = blend > 0 ? Math.min(1, out / blend) : out > 0 ? 1 : 0, k = 1 - x * x * (3 - 2 * x);
    if (k > best) best = k;
  }
  return best;
}
