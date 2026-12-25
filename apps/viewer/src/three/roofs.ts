// Roofs from the OSM roof:shape: each shape is a surface over the footprint's smallest rotated rectangle, written as
// the lowest of a few planes (a gable is two, a hip four, a dome the planes that touch it), so one method draws them
// all: the footprint is triangulated, every triangle clipped into the part where each plane is the lowest, and
// lifted to that plane. The walls under the slopes (a gable end) follow the same surface along the outline. Pure
// geometry in local metres, tested; Three.js only for the triangulation.
import { ShapeUtils, Vector2 } from 'three';
import type { Ring } from './walls';
import { drawnRoof, roofShape } from '../core/building-look';

export { drawnRoof };

/** z / rise = a * u + b * v + c, with u along the long side and v across, in metres from the rectangle's centre. */
type Plane = [number, number, number];

export interface Frame { cx: number; cy: number; ux: number; uy: number; L: number; W: number }

/** The smallest rectangle around a ring, turned to one of its edges: centre, long axis, half length and half width. */
export function rectFrame(ring: Ring): Frame {
  let best: Frame | null = null, area = Infinity;
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    const dx = ring[i + 1][0] - ring[i][0], dy = ring[i + 1][1] - ring[i][1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const ux = dx / len, uy = dy / len;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const u = ring[k][0] * ux + ring[k][1] * uy, v = -ring[k][0] * uy + ring[k][1] * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const a = (u1 - u0) * (v1 - v0);
    if (a < area - 1e-9) {
      area = a;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      const long = u1 - u0 >= v1 - v0;
      best = { cx: cu * ux - cv * uy, cy: cu * uy + cv * ux, ux: long ? ux : -uy, uy: long ? uy : ux, L: Math.max(u1 - u0, v1 - v0) / 2, W: Math.min(u1 - u0, v1 - v0) / 2 };
    }
  }
  return best ?? { cx: 0, cy: 0, ux: 1, uy: 0, L: 0, W: 0 };
}

/** Planes along the roof's slope profile `t` (0 at the eave, 1 at the ridge): a single slope, or the steep lower and the
 *  shallow upper slope of a mansard / gambrel (0.6 of the rise in the first quarter). */
function profile(du: number, dv: number, c: number, broken: boolean): Plane[] {
  return broken ? [[du * 2.4, dv * 2.4, c * 2.4], [du * 0.5333, dv * 0.5333, c * 0.5333 + 0.4667]] : [[du, dv, c]];
}

/** The planes of a shape, for a rectangle of half length L and half width W. */
export function planesOf(shape: string, L: number, W: number): Plane[] {
  const w = W || 1, l = L || 1;
  const sides = (broken = false): Plane[] => [...profile(0, -1 / w, 1, broken), ...profile(0, 1 / w, 1, broken)];
  const ends = (c: number, broken = false): Plane[] => [...profile(-1 / w, 0, c, broken), ...profile(1 / w, 0, c, broken)];
  switch (shape) {
    case 'gabled': return sides();
    case 'hipped': return [...sides(), ...ends(l / w)];
    case 'half-hipped': return [...sides(), ...ends(0.5 + l / w)];
    case 'pyramidal': return [[0, -1 / w, 1], [0, 1 / w, 1], [-1 / l, 0, 1], [1 / l, 0, 1]];
    case 'skillion': return [[0, 1 / (2 * w), 0.5]];
    case 'gambrel': return sides(true);
    case 'mansard': return [...sides(true), ...ends(l / w, true)];
    case 'round': {
      // A barrel along the long side: the planes touching sqrt(1 - (v / W)^2).
      return [-0.95, -0.8, -0.6, -0.35, 0, 0.35, 0.6, 0.8, 0.95].map((b0) => { const s = Math.sqrt(1 - b0 * b0); return [0, -b0 / s / w, s + (b0 * b0) / s] as Plane; });
    }
    case 'dome': case 'onion': {
      // Half an ellipsoid over the rectangle: the planes touching it on rings around the top.
      const out: Plane[] = [[0, 0, 1]];
      for (const [r, k] of [[0.35, 8], [0.65, 12], [0.85, 16], [0.96, 20]] as const) {
        for (let i = 0; i < k; i++) {
          const a0 = r * Math.cos((2 * Math.PI * i) / k), b0 = r * Math.sin((2 * Math.PI * i) / k), s = Math.sqrt(1 - r * r);
          out.push([-a0 / s / l, -b0 / s / w, s + (a0 * a0 + b0 * b0) / s]);
        }
      }
      return out;
    }
    default: return [];
  }
}

const at = (p: Plane, u: number, v: number) => p[0] * u + p[1] * v + p[2];

/** A convex polygon cut by the half-plane f(u, v) <= 0 (f linear). */
function clip(poly: [number, number][], f: (u: number, v: number) => number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const fp = f(p[0], p[1]), fq = f(q[0], q[1]);
    if (fp <= 0) out.push(p);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) { const t = fp / (fp - fq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
  }
  return out;
}

// kind 0 = roof, 1 = wall under the slope. uvs, 2 per vertex, in metres on the surface: on a slope, along the eave and
// down the fall line (true length on the slope), so tile rows run with the eave; on a wall, along it and up.
export interface RoofBuffers { positions: number[]; kinds: number[]; uvs: number[] }

/**
 * One roof: `eave` the height (m) the walls stop at, `rise` the roof's own height, over a closed ring in local metres.
 * `frame` is the whole building's rectangle when the ring is only a piece of it (cut by a tile edge); without it, the
 * ring's own. Appends to `out` (triangles, x y z) and gives it back; a shape not drawn appends nothing.
 */
export function buildRoof(ring: Ring, eave: number, rise: number, shape: string, out: RoofBuffers = { positions: [], kinds: [], uvs: [] }, frame?: Frame): RoofBuffers {
  if (ring.length < 4 || rise <= 0 || !drawnRoof(shape)) return out;
  const F = frame ?? rectFrame(ring);
  const planes = planesOf(roofShape(shape) ?? shape, F.L, F.W);
  if (!planes.length || F.W < 0.5) return out;
  const toUV = (x: number, y: number): [number, number] => { const dx = x - F.cx, dy = y - F.cy; return [dx * F.ux + dy * F.uy, -dx * F.uy + dy * F.ux]; };
  const toXY = (u: number, v: number): [number, number] => [F.cx + u * F.ux - v * F.uy, F.cy + u * F.uy + v * F.ux];
  const z = (u: number, v: number) => { let m = Infinity; for (const p of planes) m = Math.min(m, at(p, u, v)); return Math.max(0, Math.min(1, m)); };
  const uv = ring.slice(0, -1).map(([x, y]) => toUV(x, y));
  let tris: number[][] = [];
  try { tris = ShapeUtils.triangulateShape(uv.map(([u, v]) => new Vector2(u, v)), []); } catch { tris = []; }
  const push = (u: number, v: number, h: number, kind: number, s: number, t: number) => { const [x, y] = toXY(u, v); out.positions.push(x, y, h); out.kinds.push(kind); out.uvs.push(s, t); };
  for (const t of tris) {
    const tri = t.map((i) => uv[i]);
    for (let i = 0; i < planes.length; i++) {
      // The part of the triangle where plane i is the lowest.
      let poly = tri;
      for (let j = 0; j < planes.length && poly.length >= 3; j++) {
        if (j === i) continue;
        const a = planes[i], b = planes[j];
        poly = clip(poly, (u, v) => at(a, u, v) - at(b, u, v) - 1e-9);
      }
      if (poly.length < 3) continue;
      const h = (u: number, v: number) => eave + rise * Math.max(0, Math.min(1, at(planes[i], u, v)));
      // The slope's own axes: across (along the eave) and down the fall line, stretched to the length on the slope.
      const [ga, gb] = planes[i], g = Math.hypot(ga, gb);
      const st = (u: number, v: number): [number, number] => (g < 1e-9 ? [u, v] : [(-gb * u + ga * v) / g, (-(ga * u + gb * v) / g) * Math.hypot(1, rise * g)]);
      for (let k = 1; k < poly.length - 1; k++) {
        for (const [u, v] of [poly[0], poly[k], poly[k + 1]]) push(u, v, h(u, v), 0, ...st(u, v));
      }
    }
  }
  // The walls under the slopes: each outline edge, split where the lowest plane changes, from the eave up to the roof.
  for (let e = 0; e < uv.length; e++) {
    const [u0, v0] = uv[e], [u1, v1] = uv[(e + 1) % uv.length];
    const ts = [0, 1];
    for (let i = 0; i < planes.length; i++) {
      const fi0 = at(planes[i], u0, v0), fi1 = at(planes[i], u1, v1);
      if ((fi0 > 0) !== (fi1 > 0)) ts.push(fi0 / (fi0 - fi1));
      for (let j = i + 1; j < planes.length; j++) {
        const d0 = fi0 - at(planes[j], u0, v0), d1 = fi1 - at(planes[j], u1, v1);
        if ((d0 > 0) !== (d1 > 0)) ts.push(d0 / (d0 - d1));
      }
    }
    ts.sort((a, b) => a - b);
    const edge = Math.hypot(u1 - u0, v1 - v0);
    for (let k = 0; k < ts.length - 1; k++) {
      const ta = ts[k], tb = ts[k + 1];
      if (tb - ta < 1e-6) continue;
      const ua = u0 + ta * (u1 - u0), va = v0 + ta * (v1 - v0), ub = u0 + tb * (u1 - u0), vb = v0 + tb * (v1 - v0);
      const za = rise * z(ua, va), zb = rise * z(ub, vb);
      if (za < 0.02 && zb < 0.02) continue;
      for (const [u, v, h, t] of [[ua, va, 0, ta], [ub, vb, 0, tb], [ub, vb, zb, tb], [ua, va, 0, ta], [ub, vb, zb, tb], [ua, va, za, ta]]) push(u, v, eave + h, 1, t * edge, eave + h);
    }
  }
  return out;
}

/** A flat roof as a slab just above the extrusion's top (a roof:material to draw on it), uvs in plan metres from the
 *  footprint's rectangle. */
export function flatRoof(ring: Ring, height: number, out: RoofBuffers = { positions: [], kinds: [], uvs: [] }): RoofBuffers {
  if (ring.length < 4) return out;
  const F = rectFrame(ring);
  const pts = ring.slice(0, -1);
  let tris: number[][] = [];
  try { tris = ShapeUtils.triangulateShape(pts.map(([x, y]) => new Vector2(x, y)), []); } catch { tris = []; }
  for (const t of tris) {
    for (const i of t) {
      const [x, y] = pts[i], dx = x - F.cx, dy = y - F.cy;
      out.positions.push(x, y, height + 0.05); out.kinds.push(0); out.uvs.push(dx * F.ux + dy * F.uy, -dx * F.uy + dy * F.ux);
    }
  }
  return out;
}
