// The new park's layout on the hero car park, illustrative (there is no design for the park):
// - its frame: the footprint's minimum-area rectangle (rotating calipers on the convex hull, the same approach as the
//   rooftop frame in core/facade-real.ts roofFrame, copied here so the two stay independent);
// - the landing pad on its longest edge, a little in, its axis along that edge (the lift's doors slide along it);
// - a few gravel alleys: a gently curving spine along the frame's long axis and cross alleys over it, kept inside;
// - trees lining the alleys every `step` metres on both sides, a few groups in the lawn, clearings left open;
// - no tree on the pad or within `padClear` metres of its centre, none within `buildingClear` metres of a building.
// Pure and seeded (a hash, never Math.random): the same park every render (N7). Local metres east / north of `origin`.
import { hash01 } from './ez-trees';

type Pt = [number, number];
const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** The footprint's minimum-area rectangle: its long axis' angle (rad from east, counter-clockwise, in (-90, 90]),
 *  its centre and its [long, short] sides, in the same units as the points. */
export function minRect(points: Pt[]): { angle: number; centre: Pt; size: [number, number] } {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [], upper: Pt[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  const span = (a: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of hull) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    return { u0, u1, v0, v1 };
  };
  let best = 0, bestArea = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const [x0, y0] = hull[i], [x1, y1] = hull[(i + 1) % hull.length];
    if (Math.hypot(x1 - x0, y1 - y0) < 1e-9) continue;
    const a = Math.atan2(y1 - y0, x1 - x0), b = span(a), area = (b.u1 - b.u0) * (b.v1 - b.v0);
    if (area < bestArea - 1e-9) { bestArea = area; best = a; }
  }
  let b = span(best);
  if (b.v1 - b.v0 > b.u1 - b.u0) { best += Math.PI / 2; b = span(best); }
  while (best > Math.PI / 2) best -= Math.PI;
  while (best <= -Math.PI / 2) best += Math.PI;
  b = span(best);
  const c = Math.cos(best), s = Math.sin(best), u = (b.u0 + b.u1) / 2, v = (b.v0 + b.v1) / 2;
  return { angle: best, centre: [u * c - v * s, u * s + v * c], size: [b.u1 - b.u0, b.v1 - b.v0] };
}

function inRing(x: number, y: number, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (x: number, y: number, poly: Pt[][]) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h));
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
/** Distance from [x, y] to the polygons' edges (m). */
export function edgeDist(x: number, y: number, polys: Pt[][][]): number {
  let d = Infinity;
  for (const poly of polys) for (const ring of poly) for (let i = 1; i < ring.length; i++) d = Math.min(d, segDist(x, y, ring[i - 1][0], ring[i - 1][1], ring[i][0], ring[i][1]));
  return d;
}
/** Distance from [x, y] to the nearest building footprint (0 inside one), metres. */
export function buildingDist(x: number, y: number, blds: Pt[][][]): number {
  let d = Infinity;
  for (const b of blds) { if (inPoly(x, y, b)) return 0; d = Math.min(d, edgeDist(x, y, [b])); }
  return d;
}

/** A local metric frame round `origin` ([lng, lat]): to / from metres east / north. */
export function localOf(origin: Pt) {
  const kx = mLng(origin[1]);
  return { to: (p: Pt): Pt => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * M_LAT], from: (p: Pt): Pt => [origin[0] + p[0] / kx, origin[1] + p[1] / M_LAT] };
}

/** The landing pad on the footprint's longest edge: the edge's middle moved in by `inset` metres (the pad's radius,
 *  its collar and a margin), its axis the edge's direction. `polys` in local metres. */
export function padOnEdge(polys: Pt[][][], inset: number): { at: Pt; angle: number; edge: [Pt, Pt] } {
  let best: [Pt, Pt] | null = null, len = 0;
  for (const poly of polys) { const r = poly[0]; for (let i = 1; i < r.length; i++) { const l = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); if (l > len) { len = l; best = [r[i - 1], r[i]]; } } }
  if (!best) return { at: [0, 0], angle: 0, edge: [[0, 0], [0, 0]] };
  const [a, b] = best, dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  // the normal that points inside
  let nx = -dy, ny = dx;
  if (!polys.some((p) => inPoly(mx + nx, my + ny, p))) { nx = -nx; ny = -ny; }
  let angle = Math.atan2(dy, dx);
  while (angle > Math.PI / 2) angle -= Math.PI;
  while (angle <= -Math.PI / 2) angle += Math.PI;
  return { at: [mx + nx * inset, my + ny * inset], angle, edge: best };
}

export interface AlleyLook {
  /** > 0 lines the footprint's edge with trees
   *  every `step` m, `rim` m inside it, and puts `solitary` single trees in the lawn instead of lining the alleys. */
  rim?: number; solitary?: number;
  /** Trees along an alley, metres apart, and out from its axis (m). */
  step: number; side: number;
  /** Cross alleys over the spine. */
  cross: number;
  /** Groups in the lawn and trees in each. */
  groups: number; perGroup: number;
  /** No tree within this of the pad's centre, of a building, of the footprint's edge (m). */
  padClear: number; buildingClear: number; edgeClear: number;
  seed: number;
}
export const ALLEYS: AlleyLook = { rim: 0, solitary: 0, step: 9, side: 3.5, cross: 3, groups: 4, perGroup: 4, padClear: 14, buildingClear: 3, edgeClear: 2.5, seed: 8 };

/** The alleys as polylines in local metres (each sampled every metre, cut where it leaves the footprint or comes
 *  within `keep` metres of its edge; pieces shorter than 12 m dropped). */
export function alleysIn(polys: Pt[][][], look: Pick<AlleyLook, 'cross' | 'seed'>, keep = 3): Pt[][] {
  const all = polys.flatMap((p) => p[0]);
  if (all.length < 3) return [];
  const f = minRect(all), c = Math.cos(f.angle), s = Math.sin(f.angle), [L, W] = f.size;
  const at = (u: number, v: number): Pt => [f.centre[0] + u * c - v * s, f.centre[1] + u * s + v * c];
  const lines: Pt[][] = [];
  // the spine: along the long axis, a gentle S (a sixth of the width at most)
  const amp = W * (0.08 + 0.06 * hash01(1, 2, look.seed)), ph = hash01(3, 4, look.seed) * Math.PI;
  lines.push(Array.from({ length: Math.ceil(L) + 1 }, (_, i) => { const u = -L / 2 + i; return at(u, amp * Math.sin((u / L) * 2 * Math.PI + ph)); }));
  // the cross alleys: across the axis at even shares of its length, each a little bent and tilted
  for (let k = 0; k < look.cross; k++) {
    const u0 = -L / 2 + (L * (k + 1)) / (look.cross + 1) + (hash01(k, 5, look.seed) - 0.5) * L * 0.08;
    const tilt = (hash01(k, 6, look.seed) - 0.5) * 0.5, bend = (hash01(k, 7, look.seed) - 0.5) * W * 0.25;
    lines.push(Array.from({ length: Math.ceil(W) + 1 }, (_, i) => { const v = -W / 2 + i, q = v / (W / 2); return at(u0 + v * tilt + bend * (1 - q * q), v); }));
  }
  const out: Pt[][] = [];
  for (const line of lines) {
    let cur: Pt[] = [];
    const flush = () => { if (cur.length > 12) out.push(cur); cur = []; };
    for (const p of line) { if (polys.some((q) => inPoly(p[0], p[1], q)) && edgeDist(p[0], p[1], polys) >= keep) cur.push(p); else flush(); }
    flush();
  }
  return out;
}

export interface AlleyTree { x: number; y: number; i: number; j: number }
/** The trees: lining the alleys on both sides every `step` m, then `groups` small groups in the lawn away from the
 *  alleys; none on the pad (`pad`, local metres) within `padClear`, none within `buildingClear` of a building (local
 *  metres), none within `edgeClear` of the footprint's edge, none closer than 0.6 `step` to another. */
export function alleyTrees(polys: Pt[][][], alleys: Pt[][], look: AlleyLook, pad: Pt | null, blds: Pt[][][] = []): AlleyTree[] {
  const out: AlleyTree[] = [];
  const minGap = look.step * 0.6;
  if (look.rim && look.rim > 0) return rimTrees(polys, alleys, look, pad, blds);
  const ok = (x: number, y: number) =>
    polys.some((q) => inPoly(x, y, q)) && edgeDist(x, y, polys) >= look.edgeClear &&
    (!pad || Math.hypot(x - pad[0], y - pad[1]) >= look.padClear) &&
    buildingDist(x, y, blds) >= look.buildingClear &&
    !out.some((t) => Math.hypot(t.x - x, t.y - y) < minGap) &&
    !alleys.some((l) => l.some((p) => Math.hypot(p[0] - x, p[1] - y) < look.side * 0.6));
  alleys.forEach((line, li) => {
    for (let d = look.step / 2, k = 0; d < line.length - 1; d += look.step, k++) {
      const i = Math.floor(d), a = line[i], b = line[Math.min(i + 1, line.length - 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      for (const sg of [1, -1]) {
        const j = (hash01(li, k * 2 + (sg > 0 ? 1 : 0), look.seed) - 0.5) * 1.2;
        const x = a[0] + nx * sg * (look.side + j * 0.4) + (dx / l) * j, y = a[1] + ny * sg * (look.side + j * 0.4) + (dy / l) * j;
        if (ok(x, y)) out.push({ x, y, i: li * 1000 + k, j: sg > 0 ? 1 : 0 });
      }
    }
  });
  // the groups: seeded centres in the lawn, at least 10 m from an alley, trees in a loose cluster round each
  const all = polys.flatMap((p) => p[0]), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let made = 0;
  for (let g = 0; g < 200 && made < look.groups; g++) {
    const cx = x0 + (x1 - x0) * hash01(g, 11, look.seed), cy = y0 + (y1 - y0) * hash01(g, 13, look.seed);
    if (!polys.some((q) => inPoly(cx, cy, q)) || edgeDist(cx, cy, polys) < 8) continue;
    if (alleys.some((l) => l.some((p) => Math.hypot(p[0] - cx, p[1] - cy) < 10))) continue;
    if (pad && Math.hypot(cx - pad[0], cy - pad[1]) < look.padClear + 8) continue;
    let n = 0;
    for (let t = 0; t < look.perGroup * 3 && n < look.perGroup; t++) {
      const a = hash01(g, 20 + t, look.seed) * Math.PI * 2, r = 2.5 + 4 * hash01(g, 40 + t, look.seed);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (ok(x, y)) { out.push({ x, y, i: 90000 + g, j: t }); n++; }
    }
    if (n) made++;
  }
  return out;
}

/** The edge layout (look.rim): a row along each outer ring `rim` m inside, every `step` m, then `solitary` single trees in
 *  the lawn, 15 m apart at least, 8 m from the edge, 5 m from the alleys; the pad, building and edge clearances kept. */
export function rimTrees(polys: Pt[][][], alleys: Pt[][], look: AlleyLook, pad: Pt | null, blds: Pt[][][] = []): AlleyTree[] {
  const out: AlleyTree[] = [], rim = look.rim ?? 4;
  const clear = (x: number, y: number, gap: number) =>
    polys.some((q) => inPoly(x, y, q)) && edgeDist(x, y, polys) >= Math.min(look.edgeClear, rim * 0.8) &&
    (!pad || Math.hypot(x - pad[0], y - pad[1]) >= look.padClear) && buildingDist(x, y, blds) >= look.buildingClear &&
    !out.some((t) => Math.hypot(t.x - x, t.y - y) < gap) && !alleys.some((l) => l.some((p) => Math.hypot(p[0] - x, p[1] - y) < 2.5));
  polys.forEach((poly, pi) => {
    const ring = poly[0], n = ring.length;
    const cx = ring.reduce((a, p) => a + p[0], 0) / n, cy = ring.reduce((a, p) => a + p[1], 0) / n;
    let carry = look.step / 2, k = 0;
    for (let i = 0; i < n - 1; i++) {
      const a = ring[i], b = ring[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l < 0.01) continue;
      let nx = -dy / l, ny = dx / l;
      if ((a[0] + nx - cx) ** 2 + (a[1] + ny - cy) ** 2 > (a[0] - nx - cx) ** 2 + (a[1] - ny - cy) ** 2) { nx = -nx; ny = -ny; } // inward
      for (let d = carry; d < l; d += look.step, k++) {
        const x = a[0] + (dx / l) * d + nx * rim, y = a[1] + (dy / l) * d + ny * rim;
        if (clear(x, y, look.step * 0.6)) out.push({ x, y, i: 70000 + pi * 1000 + k, j: 0 });
      }
      carry = (carry - l) % look.step; if (carry < 0) carry += look.step;
    }
  });
  const all = polys.flatMap((p) => p[0]), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let made = 0;
  for (let g = 0; g < 400 && made < (look.solitary ?? 0); g++) {
    const x = x0 + (x1 - x0) * hash01(g, 17, look.seed), y = y0 + (y1 - y0) * hash01(g, 19, look.seed);
    if (edgeDist(x, y, polys) < 8 || alleys.some((l) => l.some((p) => Math.hypot(p[0] - x, p[1] - y) < 5))) continue;
    if (!clear(x, y, 15)) continue;
    out.push({ x, y, i: 80000 + g, j: 1 }); made++;
  }
  return out;
}
