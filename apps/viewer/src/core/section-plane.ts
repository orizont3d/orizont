// A vertical cutting plane through the city and the relief: the maths a clippingPlanes + cap layer
// needs, pure. The plane stands on a line between two ground points (metres, x east, y north). `cutIntervals` gives
// where that line passes through a building's footprint (even-odd pairing of the crossings, the standard scanline rule),
// which is exactly the cap to draw on the cut face; `slabY` lowers a floor slab from the street to the metro level.
export type P2 = [number, number];
export interface Plane { a: P2; b: P2; /** Unit direction a to b. */ dir: P2; /** Unit normal (the kept side is positive). */ normal: P2; length: number }

export function sectionPlane(a: P2, b: P2): Plane | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len === 0) return null;
  const dir: P2 = [dx / len, dy / len];
  return { a, b, dir, normal: [-dir[1], dir[0]], length: len };
}

/** Signed distance of a point to the plane (metres): positive on the kept side. */
export const signedDistance = (pl: Plane, p: P2) => (p[0] - pl.a[0]) * pl.normal[0] + (p[1] - pl.a[1]) * pl.normal[1];

/** The stretches of the cutting line (distances along it from `a`, metres) that lie inside the ring. A ring is closed
 *  implicitly; an edge lying on the line is ignored (a grazing touch gives no stretch). */
export function cutIntervals(pl: Plane, ring: P2[]): [number, number][] {
  const hits: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const dp = signedDistance(pl, p), dq = signedDistance(pl, q);
    // Half-open rule (one end counts as above): a vertex on the line is counted once, not twice.
    if ((dp > 0) === (dq > 0) || (dp === 0 && dq === 0)) continue;
    const k = dp / (dp - dq);
    const x = p[0] + (q[0] - p[0]) * k, y = p[1] + (q[1] - p[1]) * k;
    hits.push((x - pl.a[0]) * pl.dir[0] + (y - pl.a[1]) * pl.dir[1]);
  }
  hits.sort((m, n) => m - n);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i + 1] - hits[i] > 1e-9) out.push([hits[i], hits[i + 1]]);
  return out;
}

/** The stretches kept inside [0, length] of the plane's own span. */
export function clipToSpan(pl: Plane, iv: [number, number][]): [number, number][] {
  return iv.map(([s, e]): [number, number] => [Math.max(0, s), Math.min(pl.length, e)]).filter(([s, e]) => e > s);
}

/** The height of a floor slab going down from `from` (street) to `to` (the metro level), eased, t in 0..1 (clamped). */
export function slabY(t: number, from: number, to: number): number {
  const k = Math.min(1, Math.max(0, t)), e = k * k * (3 - 2 * k);
  return from + (to - from) * e;
}
