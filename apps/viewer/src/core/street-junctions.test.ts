import { describe, expect, it } from 'vitest';
import { armSeparation, buildStreetSurface, clipMarkings, densify, findJunctions, inRing, JUNCTION_W, MARK, type SurfaceLine } from './street-surface';

// Junction polygons and markings that stop.
const way = (pts: [number, number][], width = 8, seed = 0.1): SurfaceLine => {
  const coords = densify(pts, 6);
  return { coords, z: coords.map(() => 100), width, footway: 1.75, marks: MARK.centre | MARK.edges, seed };
};
const T = () => [way([[-40, 0], [0, 0], [40, 0]], 8, 0.1), way([[0, 0], [0, -40]], 6, 0.2)];
const CROSS = () => [way([[-40, 0], [0, 0], [40, 0]], 8, 0.1), way([[0, -40], [0, 0], [0, 40]], 8, 0.2)];
const RAMP = () => [way([[-40, 0], [0, 0], [60, 0]], 8, 0.1), way([[0, 0], [60, -12]], 5, 0.3)];
// Two carriageways crossing with no shared vertex (a mapping gap, or ways at different levels).
const NO_NODE = () => [way([[-40, 0], [40, 0]], 8, 0.1), way([[3, -41], [3, 39]], 6, 0.2)];

type Seg = { line: number; a: [number, number]; b: [number, number] };
const marked = (lines: SurfaceLine[]): Seg[] => lines.flatMap((l, li) => l.coords.slice(0, -1).map((a, i) => ({ line: li, a, b: l.coords[i + 1], on: l.marks !== 0 && !l.off?.[i] })).filter((s) => s.on));
const crosses = (p: Seg, q: Seg) => {
  const d = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(q.a, q.b, p.a), d2 = d(q.a, q.b, p.b), d3 = d(p.a, p.b, q.a), d4 = d(p.a, p.b, q.b);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
/** The markings' lines of a segment: the centre and both edge lines (0.3 m in from the edge). */
const paintPoints = (l: SurfaceLine, s: Seg) => {
  const h = l.width / 2 - 0.3, dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], n = Math.hypot(dx, dy), nx = -dy / n, ny = dx / n, out: [number, number][] = [];
  for (let t = 0.05; t < 1; t += 0.1) for (const off of [0, h, -h]) out.push([s.a[0] + dx * t + nx * off, s.a[1] + dy * t + ny * off]);
  return out;
};
const check = (lines: SurfaceLine[]) => {
  const j = findJunctions(lines), c = clipMarkings(lines, j), segs = marked(c);
  for (const s of segs) for (const r of j) for (const [x, y] of paintPoints(c[s.line], s)) expect(inRing(r.ring, x, y)).toBe(false);
  for (const p of segs) for (const q of segs) if (p.line < q.line) expect(crosses(p, q)).toBe(false);
  return { j, c, segs };
};

describe('junctions: plain asphalt where ways meet, markings stop at its edge', () => {
  it('measures where an arm leaves another', () => {
    expect(armSeparation(4, 3, Math.PI / 2)).toBeCloseTo(3); // a T: the side street's half width
    expect(armSeparation(4, 4, Math.PI)).toBe(0); // straight on: never overlapping
    expect(armSeparation(4, 4, 0)).toBe(Infinity); // the same direction
    expect(armSeparation(4, 4, (15 * Math.PI) / 180)).toBeGreaterThan(25); // a shallow ramp: long
  });

  it('a T: one junction around the node, the arms cut just past the other carriageway', () => {
    const lines = T();
    const { j, c, segs } = check(lines);
    expect(j).toHaveLength(1);
    expect(j[0].ramp).toBe(false);
    expect(inRing(j[0].ring, 0, 0)).toBe(true);
    expect(inRing(j[0].ring, 0, -6)).toBe(false); // past the main road's half width + pad (5 m)
    expect(inRing(j[0].ring, 6, 0)).toBe(false); // past the side street's half width + pad (4 m)
    // both ways keep their markings away from the junction
    expect(segs.some((s) => s.line === 0)).toBe(true);
    expect(segs.some((s) => s.line === 1)).toBe(true);
    expect(c.some((l) => l.off?.some(Boolean))).toBe(true);
  });

  it('a cross: one junction, no centre line crosses another', () => {
    const { j } = check(CROSS());
    expect(j).toHaveLength(1);
    expect(j[0].ring.length).toBeGreaterThanOrEqual(4);
  });

  it('a shallow ramp: flagged, its polygon long, so the centre line stops before the split', () => {
    const { j, c } = check(RAMP());
    expect(j).toHaveLength(1);
    expect(j[0].ramp).toBe(true);
    const xs = j[0].ring.map((p) => p[0]);
    expect(Math.max(...xs)).toBeGreaterThan(20);
    // the main road's markings start again further on, after the polygon
    const main = c[0];
    const lastOn = main.coords.findIndex((p, i) => i < main.coords.length - 1 && p[0] > 30 && !main.off?.[i]);
    expect(lastOn).toBeGreaterThan(0);
  });

  it('two carriageways crossing without a shared node: no junction, both lose their markings over the overlap only', () => {
    const lines = NO_NODE();
    const { j, c, segs } = check(lines);
    expect(j).toHaveLength(0);
    for (const s of segs) {
      const other = c[1 - s.line];
      for (const [x, y] of paintPoints(c[s.line], s)) {
        // not over the other carriageway
        if (s.line === 0) expect(Math.abs(x - 3) < other.width / 2 - 1e-6).toBe(false);
        else expect(Math.abs(y) < other.width / 2 - 1e-6).toBe(false);
      }
    }
    expect(segs.filter((s) => s.line === 0).length).toBeGreaterThan(8);
  });

  it('draws the junction last, as plain asphalt (no marks, no footway, the narrow shader width) and counts its cost', () => {
    const lines = T();
    const before = buildStreetSurface(lines);
    const j = findJunctions(lines);
    const after = buildStreetSurface(clipMarkings(lines, j), undefined, j);
    const fan = j[0].ring.length * 3;
    const tail = after.road.line.slice(-fan * 4);
    for (let k = 0; k < fan; k++) { expect(tail[k * 4]).toBeCloseTo(JUNCTION_W, 5); expect(tail[k * 4 + 1]).toBe(0); expect(tail[k * 4 + 2]).toBe(0); }
    // the cost: a few split segments plus the fan (here under 150 vertices for a whole T)
    const extra = after.road.count + after.walk.count - before.road.count - before.walk.count;
    // measured: road 126 -> 162, walk 504 -> 576 vertices (the fan 18)
    expect(extra).toBeGreaterThan(0);
    expect(extra).toBeLessThan(150);
  });

  it('leaves a lone street as it was', () => {
    const l = [way([[-40, 0], [40, 0]])];
    expect(findJunctions(l)).toHaveLength(0);
    expect(clipMarkings(l, [])[0]).toBe(l[0]);
  });
});
