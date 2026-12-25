import { describe, expect, it } from 'vitest';
import { laneLines, offsetLine, strips, turnArrows, zebra, LANE_M, type Marks } from './nav-marks';

const tris = (m: Marks) => m.pos.length / 6;
const area = (m: Marks) => { const a = m.pos; let s = 0; for (let i = 0; i < a.length; i += 6) s += Math.abs((a[i + 2] - a[i]) * (a[i + 5] - a[i + 1]) - (a[i + 4] - a[i]) * (a[i + 3] - a[i + 1])) / 2; return s; };

describe('the painted marks', () => {
  const east: [number, number][] = [[0, 0], [100, 0]];
  it('moves a line to its right, keeping the distance', () => {
    expect(offsetLine(east, 2)).toEqual([[0, -2], [100, -2]]);
    expect(offsetLine([[0, 0], [10, 0], [10, 10]], 1)[1][0]).toBeCloseTo(11, 6);
  });
  it('lays one strip per segment and leaves the dashes (3 m every 9) to the shader', () => {
    const d = strips(east, 0.15, 3, 6);
    expect(tris(d)).toBe(2);
    expect(area(d)).toBeCloseTo(15, 6);
    expect(d.paint.slice(0, 6)).toEqual([0, 9, 1 / 3, 100, 9, 1 / 3]);
    expect(strips(east, 0.15, 0, 0).paint.slice(0, 3)).toEqual([0, 0, 1]);
  });
  it('gives each vertex its side, so the shader can widen the line about its centre', () => {
    const d = strips(east, 0.2, 0, 0);
    for (let i = 0; i < d.pos.length / 2; i++) expect(Math.abs(d.pos[i * 2 + 1] - d.side[i * 2 + 1])).toBeCloseTo(0, 9);
    expect(Math.abs(d.side[1])).toBeCloseTo(0.1, 9);
    expect(zebra(0, 0, 1, 0, 7).side.every((v) => v === 0)).toBe(true);
  });
  it('draws N - 1 lane lines, the centre solid on a two-way road', () => {
    const two = laneLines(east, 2, false), oneway = laneLines(east, 2, true);
    expect(area(two)).toBeCloseTo(15, 6);
    expect(two.paint[2]).toBe(1);
    expect(oneway.paint[2]).toBeCloseTo(1 / 3, 9);
    expect(laneLines(east, 1, false).pos).toEqual([]);
  });
  it('lays a zebra across the road, bars along it', () => {
    const z = zebra(0, 0, 1, 0, 7);
    expect(tris(z) / 2).toBe(7);
    expect(area(z)).toBeCloseTo(7 * 0.5 * 3, 6);
  });
  it('paints an arrow per lane before the end, mirrored when the way runs against the traffic', () => {
    const a = turnArrows(east, 'left|through;right', true).pos;
    const xs = a.filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs)).toBeLessThan(100);
    expect(Math.min(...xs)).toBeGreaterThan(80);
    const r = turnArrows(east, 'through', true, true).pos.filter((_, i) => i % 2 === 0);
    expect(Math.max(...r)).toBeLessThan(20);
    expect(turnArrows([[0, 0], [10, 0]], 'through', true).pos).toEqual([]);
    expect(LANE_M).toBe(3.2);
  });
});
