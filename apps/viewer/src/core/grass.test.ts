// The grass's blades stand inside their polygon, the same ones every time, within their budget.
import { describe, expect, it } from 'vitest';
import { BLADE_INSET, bladeFeet, bladeReach, edgeDistance, hash01, inPolygon, KERB, kerbRibbon, lawnCells } from './grass';

const square = [[[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]];
describe('the grass', () => {
  it('blades only inside the polygon, about one per cell, the same twice', () => {
    const a = bladeFeet([square], 2, 1e6), b = bladeFeet([square], 2, 1e6);
    expect(a).toEqual(b);
    expect(a.every(([x, y]) => inPolygon(x, y, square))).toBe(true);
    expect(a.length).toBeGreaterThan(80); expect(a.length).toBeLessThanOrEqual(121);
  });
  it('a hole stays bare; the budget thins evenly', () => {
    const holed = [square[0], [[5, 5], [15, 5], [15, 15], [5, 15], [5, 5]]];
    expect(bladeFeet([holed], 1, 1e6).some(([x, y]) => x > 5 && x < 15 && y > 5 && y < 15)).toBe(false);
    expect(bladeFeet([square], 1, 50)).toHaveLength(50);
  });
  it('the hash in [0, 1) and stable', () => {
    for (let i = 0; i < 100; i++) { const v = hash01(i, i * 3); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); expect(hash01(i, i * 3)).toBe(v); }
  });
  it('every foot at least the inset inside the outline, its room its distance to it', () => {
    const tri = [[[0, 0], [30, 0], [0, 30], [0, 0]]];
    const feet = bladeFeet([tri], 0.8, 1e6, BLADE_INSET);
    expect(BLADE_INSET).toBeGreaterThanOrEqual(0.3);
    expect(feet.length).toBeGreaterThan(200);
    for (const [x, y, room] of feet) { expect(inPolygon(x, y, tri)).toBe(true); expect(room).toBeGreaterThanOrEqual(BLADE_INSET); expect(room).toBeCloseTo(edgeDistance(x, y, tri), 9); }
  });
  it('a blade\'s reach (lean + half width) stays inside its room', () => {
    for (const room of [0.45, 0.8, 2, 5]) for (const lean of [0, 0.3, 1, 2.1]) for (const hw of [0.03, 0.15, 0.3]) {
      const reach = bladeReach(lean, hw, room);
      expect(reach).toBeLessThanOrEqual(Math.max(room - 0.05, hw) + 1e-9);
      if (lean + hw <= room - 0.05) expect(reach).toBeCloseTo(lean + hw, 9);
    }
  });
  it('the kerb is a band KERB.width wide on the lawn side of every edge (outer ring either way round, holes)', () => {
    const ccw = square, cw = [[...square[0]].reverse()];
    for (const poly of [ccw, cw, [square[0], [[5, 5], [15, 5], [15, 15], [5, 15], [5, 5]]]]) {
      const quads = kerbRibbon(poly);
      expect(quads.length).toBe(poly.reduce((a, r) => a + r.length - 1, 0));
      for (const [a, b, c, d] of quads) {
        // the inner side parallel to the outline's, KERB.width away, on the lawn
        const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey);
        expect(Math.abs((c[0] - b[0]) * ey - (c[1] - b[1]) * ex) / l).toBeCloseTo(KERB.width, 9);
        expect(Math.hypot(d[0] - a[0], d[1] - a[1])).toBeCloseTo(KERB.width, 9);
        const mx = (c[0] + d[0]) / 2, my = (c[1] + d[1]) / 2;
        expect(inPolygon(mx, my, poly)).toBe(true);
      }
    }
  });
  it('the lawn ends on the outline: whole cells inside, the edge cells clipped to it', () => {
    const tri = [[[0.3, 0.3], [29.7, 0.3], [0.3, 29.7], [0.3, 0.3]]];
    const { quads, edges } = lawnCells(tri, 2);
    expect(quads.length).toBeGreaterThan(50); expect(edges.length).toBeGreaterThan(10);
    for (const [x, y] of quads) for (const [a, b] of [[x, y], [x + 2, y], [x + 2, y + 2], [x, y + 2]]) expect(inPolygon(a, b, tri)).toBe(true);
    for (const piece of edges) for (const [a, b] of piece) { expect(a + b).toBeLessThanOrEqual(30 + 1e-9); expect(a).toBeGreaterThanOrEqual(0.3 - 1e-9); expect(b).toBeGreaterThanOrEqual(0.3 - 1e-9); }
    // the pieces and the cells cover the triangle's area
    const area = (r: number[][]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const total = quads.length * 4 + edges.reduce((s, p) => s + area(p), 0);
    expect(total).toBeCloseTo((29.4 * 29.4) / 2, 6);
  });
});
