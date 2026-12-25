// The blades stand on the polygons of a GeoJSON file (the story's `src`), on a jittered grid `spacing` metres apart,
// seeded by the place: the same blades every frame and every render. Off by default. `ao` 0..1 darkens each blade
// towards its foot (Quick_Grass's ambient occlusion by height, `mix(mix(1, 0.25, density), 1, h*h)`, with the lawn
// taken as dense), `backscatter` 0..1 lets a low Sun (under ~15 degrees) shine through the tips in a warm translucent
// gain, strongest on the blades that stand across the light. Both 0 by default (the grass as before); after
// Quick_Grass (MIT), our own code.
export interface GrassLook { enabled: boolean; src: string; spacing: number; height: number; width: number; base: string; tip: string; wind: number; max: number; ao: number; backscatter: number }
export const GRASS: GrassLook = { enabled: false, src: '', spacing: 1.6, height: 2.4, width: 0.5, base: '#2f6b2a', tip: '#a8d77a', wind: 1, max: 40000, ao: 0, backscatter: 0 };

/** The low Sun's share for the blades' backscatter: 1 at the horizon, 0 from 15 degrees up and under the horizon. */
export const lowSunShare = (altitude: number): number => (altitude <= 0 ? 0 : Math.max(0, 1 - altitude / 15));

/** A small integer hash to [0, 1): the same input, the same value (no Math.random: the export renders the same frame). */
export function hash01(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Whether [x, y] is inside the ring (even-odd). */
function inRing(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Inside a polygon (its outer ring, outside its holes). */
export const inPolygon = (x: number, y: number, poly: number[][][]) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h));

/** Distance from [x, y] to the polygon's edges (all rings), metres. */
export function edgeDistance(x: number, y: number, poly: number[][][]): number {
  let d = Infinity;
  for (const ring of poly) for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d;
}

/** No foot closer than this to the outline (m). */
export const BLADE_INSET = 0.45;
/** The kerb along the outline: a light grey band this wide (m), on the lawn's side. */
export const KERB = { width: 0.4, color: '#c9c9c4' };

/** The blades' feet in local metres: a grid `spacing` apart over the polygons' box, each cell's point jittered by the
 *  hash, kept where it falls inside a polygon at least `inset` metres from its outline; at most `max` (thinned evenly
 *  beyond). Each foot carries its room: its distance to the outline, the most its tip may lean (the shader clamps the
 *  lean to it, so no blade reaches the pavement). Pure. */
export function bladeFeet(polys: number[][][][], spacing: number, max: number, inset = 0): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const poly of polys) {
    const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = Math.floor(x0 / spacing); i * spacing <= x1; i++) {
      for (let j = Math.floor(y0 / spacing); j * spacing <= y1; j++) {
        const x = (i + hash01(i, j)) * spacing, y = (j + hash01(j + 7919, i)) * spacing;
        if (!inPolygon(x, y, poly)) continue;
        const room = edgeDistance(x, y, poly);
        if (room >= inset) out.push([x, y, room]);
      }
    }
  }
  if (out.length <= max) return out;
  const step = out.length / max;
  return Array.from({ length: max }, (_, k) => out[Math.floor(k * step)]);
}

/** A blade's horizontal reach from its foot (m): its lean plus half its width, clamped to the foot's room minus a
 *  margin. The shader's twin (grass-layer.ts): the lean is scaled down so lean + width / 2 <= room - 0.05. */
export function bladeReach(lean: number, halfWidth: number, room: number): number {
  return Math.min(lean, Math.max(0, room - 0.05 - halfWidth)) + halfWidth;
}

/** Twice the signed area of a ring (> 0 counter-clockwise). */
const area2 = (r: number[][]) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);

/** The kerb: per edge of every ring a quad `width` metres wide from the outline towards the lawn (the outer ring's
 *  inside, a hole's outside), as four [x, y] corners (the outline's two, then the lawn side's two). Pure. */
export function kerbRibbon(poly: number[][][], width = KERB.width): [number, number][][] {
  const out: [number, number][][] = [];
  poly.forEach((ring, ri) => {
    const ccw = area2(ring) > 0, left = ri === 0 ? ccw : !ccw; // the lawn on the left of the direction of travel?
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1], [bx, by] = ring[i], len = Math.hypot(bx - ax, by - ay);
      if (len < 0.05) continue;
      const s = left ? 1 : -1, nx = (-(by - ay) / len) * s * width, ny = ((bx - ax) / len) * s * width;
      // a little past both ends, so the corners close
      const ex = ((bx - ax) / len) * width * 0.5, ey = ((by - ay) / len) * width * 0.5;
      out.push([[ax - ex, ay - ey], [bx + ex, by + ey], [bx + ex + nx, by + ey + ny], [ax - ex + nx, ay - ey + ny]]);
    }
  });
  return out;
}

/** Sutherland-Hodgman: a ring clipped to the axis box [x0, x1] x [y0, y1] (the open ring, no closing point). */
function clipBox(ring: number[][], x0: number, y0: number, x1: number, y1: number): number[][] {
  let pts = ring.slice(0, -1);
  const edges: [(p: number[]) => boolean, (a: number[], b: number[]) => number[]][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  for (const [inside, cut] of edges) {
    const res: number[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i];
      if (inside(b)) { if (!inside(a)) res.push(cut(a, b)); res.push(b); } else if (inside(a)) res.push(cut(a, b));
    }
    pts = res;
    if (pts.length < 3) return [];
  }
  return pts;
}

/** The lawn's pieces (its edge on the outline, not the 2 m cells' stairs): `step` metre cells over the
 *  polygon; a cell wholly inside is one quad, a cell on the outline is the outer ring clipped to it (Sutherland-Hodgman)
 *  as a polygon to triangulate; a cell in a hole is left out (by its centre). Pure. */
export function lawnCells(poly: number[][][], step: number): { quads: [number, number][]; edges: number[][][] } {
  const quads: [number, number][] = [], edges: number[][][] = [];
  const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]);
  for (let x = Math.floor(Math.min(...xs) / step) * step; x < Math.max(...xs); x += step) {
    for (let y = Math.floor(Math.min(...ys) / step) * step; y < Math.max(...ys); y += step) {
      const corners = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]];
      const inAll = corners.every(([a, b]) => inPolygon(a, b, poly)) && edgeDistance(x + step / 2, y + step / 2, poly) > step * Math.SQRT1_2;
      if (inAll) { quads.push([x, y]); continue; }
      if (poly.slice(1).some((h) => inRing(x + step / 2, y + step / 2, h))) continue;
      const piece = clipBox(poly[0], x, y, x + step, y + step);
      if (piece.length >= 3) edges.push(piece);
    }
  }
  return { quads, edges };
}
