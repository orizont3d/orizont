// A scatterplot of units (two measures) whose hover and brush are linked to the map. The data side: the points'
// positions on shared scales from zero (so no axis is hidden-truncated), the point nearest a pointer within a hit radius
// (the hover, which the map lights through core/unit-focus.ts), the ids inside a dragged rectangle (the brush), and the
// same by keyboard (arrows step to the next point in x order). A unit missing either measure is not a point and is
// counted. Pure; the SVG draws `points`.
export interface ScatterIn { id: string; name: string; x: number | null; y: number | null }
export interface Point { id: string; name: string; x: number; y: number; /** 0..1 on the common scales. */ px: number; py: number }
export interface Scatter { points: Point[]; xMax: number; yMax: number; missing: number }

export function scatter(rows: ScatterIn[]): Scatter {
  const ok = rows.filter((r): r is ScatterIn & { x: number; y: number } => typeof r.x === 'number' && typeof r.y === 'number' && Number.isFinite(r.x) && Number.isFinite(r.y));
  const xMax = Math.max(0, ...ok.map((r) => r.x)) || 1, yMax = Math.max(0, ...ok.map((r) => r.y)) || 1;
  return { points: ok.map((r) => ({ id: r.id, name: r.name, x: r.x, y: r.y, px: r.x / xMax, py: r.y / yMax })), xMax, yMax, missing: rows.length - ok.length };
}

/** The point nearest to (px, py) in 0..1 space within `radius` (a share of the plot), or null; ties go to the lower id. */
export function nearest(s: Scatter, px: number, py: number, radius = 0.04): Point | null {
  let best: Point | null = null, bd = radius;
  for (const p of s.points) {
    const d = Math.hypot(p.px - px, p.py - py);
    if (d < bd || (d === bd && best && p.id < best.id)) { best = p; bd = d; }
  }
  return best;
}

/** The ids inside the rectangle (corners in any order), sorted. */
export function brush(s: Scatter, a: [number, number], b: [number, number]): string[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  return s.points.filter((p) => p.px >= x0 && p.px <= x1 && p.py >= y0 && p.py <= y1).map((p) => p.id).sort();
}

/** The keyboard: the next (+1) or previous (-1) point in x order from `id` (the first when none is focused), stopping at the ends. */
export function step(s: Scatter, id: string | null, dir: 1 | -1): Point | null {
  const order = [...s.points].sort((p, q) => p.x - q.x || p.id.localeCompare(q.id));
  if (!order.length) return null;
  const i = id === null ? -1 : order.findIndex((p) => p.id === id);
  return order[Math.min(order.length - 1, Math.max(0, i === -1 ? (dir === 1 ? 0 : order.length - 1) : i + dir))];
}
