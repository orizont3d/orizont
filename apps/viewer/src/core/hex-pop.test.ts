import { describe, expect, it } from 'vitest';
import { densityClass, hexPop, ringAreaKm2 } from './hex-pop';

const square = (lng: number, lat: number, d: number) => [[lng, lat], [lng + d, lat], [lng + d, lat + d], [lng, lat + d], [lng, lat]];
const cell = (id: string, pop: number, res = 9) => ({ properties: { id, res, pop }, geometry: { type: 'Polygon', coordinates: [square(23.5, 46.7, 0.004)] } });

describe('hex-pop (density on each cell\'s own area)', () => {
  it('a small ring\'s area is the sphere\'s (a 0.004 degree square at 46.7 N ~ 0.136 km2)', () => {
    const a = ringAreaKm2(square(23.5, 46.7, 0.004));
    expect(a).toBeGreaterThan(0.13); expect(a).toBeLessThan(0.14);
  });
  it('cuts at the terciles of the populated cells, skips other sizes, keeps the empty ones at 0', () => {
    const r = hexPop({ features: [cell('a', 10), cell('b', 100), cell('c', 1000), cell('d', 0), cell('e', 5000, 8)] });
    expect(r.stats.r9_cells).toBe(4); expect(r.stats.r9_cells_populated).toBe(3);
    expect(r.cells.d[1]).toBe(0); expect(r.cells.e).toBeUndefined();
    const [b1, b2] = [r.stats.r9_break_1, r.stats.r9_break_2];
    expect(['a', 'b', 'c'].map((k) => densityClass(r.cells[k][1], b1, b2))).toEqual([0, 1, 2]);
    expect(r.stats.r9_max_density).toBe(r.cells.c[1]);
  });
  it('null over wrong: too few populated cells is an error, not a guess', () => {
    expect(() => hexPop({ features: [cell('a', 1)] })).toThrow();
  });
});

describe('clipToConvex (a cell cut by the city line)', () => {
  it('keeps the part of a ring inside a convex window', async () => {
    const { clipToConvex } = await import('./hex-pop');
    const sq = (x0: number, y0: number, d: number) => [[x0, y0], [x0 + d, y0], [x0 + d, y0 + d], [x0, y0 + d], [x0, y0]];
    const c = clipToConvex(sq(0, 0, 2), sq(1, 1, 2));
    const area = Math.abs(c.reduce((a, p, i) => { const q = c[(i + 1) % c.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    expect(area).toBeCloseTo(1, 6);
    expect(clipToConvex(sq(5, 5, 1), sq(0, 0, 1))).toEqual([]);
  });
});

describe('hex-pop: quintiles, classes, the height scale', () => {
  it('cuts five classes at the quintiles, classOfCuts counts the cuts at or under a density', async () => {
    const { hexPop, classOfCuts } = await import('./hex-pop');
    const sq = [[23.5, 46.7], [23.504, 46.7], [23.504, 46.704], [23.5, 46.704], [23.5, 46.7]];
    const fc = { features: Array.from({ length: 10 }, (_, i) => ({ properties: { id: `c${i}`, res: 9, pop: (i + 1) * 100 }, geometry: { type: 'Polygon', coordinates: [sq] } })) };
    const s = hexPop(fc).stats;
    const cuts = [s.r9_q5_break_1, s.r9_q5_break_2, s.r9_q5_break_3, s.r9_q5_break_4];
    expect(cuts.every((c, i) => i === 0 || c > cuts[i - 1])).toBe(true);
    expect(classOfCuts(0, cuts)).toBe(0); expect(classOfCuts(cuts[0], cuts)).toBe(1); expect(classOfCuts(1e9, cuts)).toBe(4);
  });
  it('the densest cell as tall as the highest ground: (723 - 304) x 3 over 25,778 = 48.8 m per 1,000', async () => {
    const { heightPer1000 } = await import('./hex-pop');
    expect(heightPer1000(304, 723, 3, 25778)).toBe(48.8);
    expect(heightPer1000(304, 304, 3, 25778)).toBeNull();
  });
});
