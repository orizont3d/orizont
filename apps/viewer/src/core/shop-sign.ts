// Where a shop's sign hangs (finish F21): on the wall of its building nearest to the shop's OSM point, centred on the
// point's projection onto that wall, facing out of the building. Local metres (x east, y north); plain geometry.

/** The sign's place on the footprint `ring` (closed or not) for a shop at `p`: the point on the nearest wall, the
 *  wall's outward normal (a unit vector) and the wall's length; null for a ring of under three points. */
export function signOnWall(ring: [number, number][], p: [number, number]): { x: number; y: number; nx: number; ny: number; wall: number } | null {
  const r = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (r.length < 3) return null;
  // Counter-clockwise rings have their outside on the right of each edge.
  let area = 0;
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  let best: { x: number; y: number; nx: number; ny: number; wall: number; d: number } | null = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len)));
    const x = a[0] + dx * t, y = a[1] + dy * t, d = Math.hypot(p[0] - x, p[1] - y);
    if (!best || d < best.d) best = { x, y, nx: ccw ? dy / len : -dy / len, ny: ccw ? -dx / len : dx / len, wall: len, d };
  }
  return best && { x: best.x, y: best.y, nx: best.nx, ny: best.ny, wall: best.wall };
}
