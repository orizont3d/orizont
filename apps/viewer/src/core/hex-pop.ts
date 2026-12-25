// The residents per km2 of each H3 resolution 9 cell on its own area, and the three density classes (terciles of
// the populated cells). Pure: scripts/hex-pop.mts writes it, the board reads it.

/** The GRS80 authalic sphere's radius (km), as d3-areas. */
export const AUTHALIC_R_KM = 6371.0072;

/** A ring's area (km2) on the authalic sphere (lng, lat in degrees; the ring closed or not). */
export function ringAreaKm2(ring: number[][]): number {
  const rad = Math.PI / 180;
  let s = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [l1, p1] = ring[i], [l2, p2] = ring[(i + 1) % ring.length];
    s += (l2 - l1) * rad * (2 + Math.sin(p1 * rad) + Math.sin(p2 * rad));
  }
  return (Math.abs(s) * AUTHALIC_R_KM * AUTHALIC_R_KM) / 2;
}

/** The part of a ring inside a convex polygon (Sutherland-Hodgman; the window convex, the subject any simple ring). */
export function clipToConvex(subject: number[][], win: number[][]): number[][] {
  let out = subject.slice(0, subject.length > 1 && subject[0][0] === subject[subject.length - 1][0] && subject[0][1] === subject[subject.length - 1][1] ? -1 : undefined);
  const w = win[0][0] === win[win.length - 1][0] && win[0][1] === win[win.length - 1][1] ? win.slice(0, -1) : win;
  // The window's turn (counter-clockwise > 0), so "inside" is the left side of each edge.
  let turn = 0;
  for (let i = 0; i < w.length; i += 1) { const [x1, y1] = w[i], [x2, y2] = w[(i + 1) % w.length]; turn += x1 * y2 - x2 * y1; }
  const sgn = turn >= 0 ? 1 : -1;
  for (let i = 0; i < w.length && out.length; i += 1) {
    const [ax, ay] = w[i], [bx, by] = w[(i + 1) % w.length];
    const side = (p: number[]) => sgn * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax));
    const cut = (p: number[], q: number[]) => { const sp = side(p), sq = side(q), t = sp / (sp - sq); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j += 1) {
      const p = inp[j], q = inp[(j + 1) % inp.length], ip = side(p) >= 0, iq = side(q) >= 0;
      if (ip) out.push(p);
      if (ip !== iq) out.push(cut(p, q));
    }
  }
  return out;
}

type Fc = { features: { properties: { id: string; res: number; pop: number }; geometry: { type: string; coordinates: number[][][] } }[] };

/** Per cell: its area and density (residents per km2, rounded; 0 without residents). The stats: the two cuts (nearest
 *  rank on the populated cells' rounded densities: a class is `d < b1`, `d < b2`, else the top). */
/** `limit`: the city's outer rings (lng, lat). The residents are counted inside the city line (park_access_h3.py), so a
 *  cell the line cuts is measured on its part inside the city (the same territory for the count and the area). */
export function hexPop(fc: Fc, limit: number[][][] = []) {
  const cells: Record<string, [number, number]> = {};
  const live: number[] = [];
  let areaSum = 0, n = 0, cut = 0;
  for (const f of fc.features) {
    const p = f.properties;
    if (p.res !== 9 || f.geometry?.type !== 'Polygon') continue;
    const ring = f.geometry.coordinates[0];
    const full = ringAreaKm2(ring);
    let a = full;
    if (limit.length) { const part = limit.reduce((sum, outer) => { const c = clipToConvex(outer, ring); return sum + (c.length >= 3 ? ringAreaKm2(c) : 0); }, 0); if (part > 0 && part < full * 0.999) { a = part; cut += 1; } }
    const d = p.pop > 0 ? Math.round(p.pop / a) : 0;
    cells[p.id] = [Number(a.toFixed(4)), d];
    areaSum += a; n += 1;
    if (p.pop > 0) live.push(d);
  }
  live.sort((x, y) => x - y);
  if (live.length < 3) throw new Error(`hex-pop: ${live.length} populated resolution 9 cells`);
  const q = (k: number) => live[Math.min(live.length - 1, Math.floor(k * live.length))];
  const stats = {
    r9_cells: n,
    r9_cells_populated: live.length,
    r9_area_km2_mean: Number((areaSum / n).toFixed(4)),
    r9_cells_cut_by_limit: cut,
    r9_break_1: q(1 / 3),
    r9_break_2: q(2 / 3),
    r9_min_density: live[0],
    r9_max_density: live[live.length - 1],
    // Five classes on the quintiles.
    r9_q5_break_1: q(1 / 5), r9_q5_break_2: q(2 / 5), r9_q5_break_3: q(3 / 5), r9_q5_break_4: q(4 / 5),
    method: 'residents (GHS-POP, counted inside the city line) / the area of the same territory: the cell\'s own area on the GRS80 authalic sphere, or, for a cell the city line cuts, its part inside the city; terciles and quintiles of the populated cells (nearest rank)',
  };
  return { cells, stats };
}

/** The residents' linear scale, metres drawn per 1,000 residents per km2, from the relief's span (max - min, x the
 *  board's exaggeration) and the densest cell. */
export function heightPer1000(minM: number, maxM: number, exaggeration: number, maxDensity: number): number | null {
  if (![minM, maxM, exaggeration, maxDensity].every(Number.isFinite) || !(maxDensity > 0) || !(maxM > minM)) return null;
  return Number((((maxM - minM) * exaggeration) / maxDensity * 1000).toFixed(1));
}

/** The class of a density against the two cuts: 0 under b1, 1 under b2, 2 from b2 on. */
export const densityClass = (d: number, b1: number, b2: number) => (d < b1 ? 0 : d < b2 ? 1 : 2);
/** The class of a density against ascending cuts: the number of cuts at or under it (0..cuts.length). */
export const classOfCuts = (d: number, cuts: number[]) => cuts.reduce((k, c) => (d >= c ? k + 1 : k), 0);
