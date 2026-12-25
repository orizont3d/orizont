// The canal's continuous tube: rounded corners, even rings, frames carried along the tangent.
import { describe, expect, it } from 'vitest';
import { arcLengths, distinct, insideRanges, resample, roundCorners, sweepMesh, tubeFrames, type Pt, type V3 } from './canal-tube';

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a path with a right turn, a left turn, a hairpin and a climb, the metres along it as the fourth number
const raw: V3[] = [[0, 0, 0], [100, 0, 0], [100, 80, 2], [220, 80, 2], [240, 60, 4], [200, 20, 4], [300, 20, 8], [300, -60, 8]];
const ZIG: Pt[] = raw.map((p, i) => [...p, arcLengths(raw)[i]]);

describe('the canal tube', () => {
  it('drops the points that repeat the one before', () => {
    expect(distinct([[0, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, 0]])).toEqual([[0, 0, 0], [1, 0, 0]]);
  });
  it('rounds every corner into an arc tangent to both legs, keeping the ends', () => {
    const r = roundCorners(ZIG, 25);
    expect(r[0]).toEqual(ZIG[0]);
    expect(r[r.length - 1]).toEqual(ZIG[ZIG.length - 1]);
    // no corner left: the direction turns by at most the sampling step (0.2 rad) plus a rounding error between two legs
    for (let i = 1; i < r.length - 1; i++) {
      const a: V3 = [r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1], r[i][2] - r[i - 1][2]], b: V3 = [r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1], r[i + 1][2] - r[i][2]];
      const turn = Math.acos(Math.min(1, dot(a, b) / (Math.hypot(...a) * Math.hypot(...b))));
      expect(turn).toBeLessThan(0.21);
    }
  });
  it('makes a level right-angle corner a quarter circle of the asked radius', () => {
    const arc = roundCorners([[0, 0, 0], [100, 0, 0], [100, 80, 0]], 25).filter((p) => p[0] > 75.001 && p[1] < 24.999 && p[1] > 0.001);
    expect(arc.length).toBeGreaterThan(3);
    for (const p of arc) expect(Math.hypot(p[0] - 75, p[1] - 25)).toBeCloseTo(25, 6);
  });
  it('takes a smaller arc where a leg is short, and leaves a straight joint and a reversal as they are', () => {
    const short = roundCorners([[0, 0, 0], [10, 0, 0], [10, 10, 0]], 100);
    for (const p of short) expect(Math.min(p[0], p[1])).toBeGreaterThanOrEqual(-1e-9);
    expect(short[1][0]).toBeCloseTo(10 - 4.8, 6);
    expect(roundCorners([[0, 0, 0], [5, 0, 0], [10, 0, 0]], 3)).toHaveLength(3);
    expect(roundCorners([[0, 0, 0], [5, 0, 0], [0, 0, 0]], 3)).toHaveLength(3);
  });
  it('carries the metres along the mapped route through the rounding and the resampling, always growing', () => {
    const { points } = resample(roundCorners(ZIG, 25), 3);
    expect(points[0][3]).toBe(0);
    expect(points[points.length - 1][3]).toBeCloseTo(ZIG[ZIG.length - 1][3], 6);
    for (let i = 1; i < points.length; i++) expect(points[i][3]).toBeGreaterThanOrEqual(points[i - 1][3]);
  });
  it('resamples at even steps of arc length, both ends kept', () => {
    const { points, along } = resample(roundCorners(ZIG, 25), 3);
    expect(points[0].slice(0, 3)).toEqual([0, 0, 0]);
    expect(points[points.length - 1].slice(0, 3)).toEqual([300, -60, 8]);
    const step = along[1] - along[0];
    expect(step).toBeLessThanOrEqual(3);
    for (let i = 1; i < points.length; i++) { expect(along[i] - along[i - 1]).toBeCloseTo(step, 9); expect(dist(points[i], points[i - 1])).toBeLessThanOrEqual(step + 1e-9); }
  });
  it('keeps the frames continuous at the bends: unit, square to the tangent, the normal never flips or twists', () => {
    const { points } = resample(roundCorners(ZIG, 25), 3), f = tubeFrames(points);
    expect(f.normals).toHaveLength(points.length);
    for (let i = 0; i < points.length; i++) {
      expect(Math.hypot(...f.normals[i])).toBeCloseTo(1, 9);
      expect(dot(f.normals[i], f.tangents[i])).toBeCloseTo(0, 9);
      expect(dot(f.binormals[i], f.tangents[i])).toBeCloseTo(0, 9);
      expect(dot(f.binormals[i], f.normals[i])).toBeCloseTo(0, 9);
      // the binormal turns with the path in a level bend (by the bend's own angle a ring), the normal hardly at all
      if (i) { expect(dot(f.normals[i], f.normals[i - 1])).toBeGreaterThan(0.995); expect(dot(f.binormals[i], f.binormals[i - 1])).toBeGreaterThan(0.9); }
      // a path near the ground keeps its normal near the vertical all the way: the top of the tube stays its top
      expect(f.normals[i][2]).toBeGreaterThan(0.9);
    }
  });
  it('keeps the frames continuous even on the raw polyline with its sharp corners, and on a path that starts straight up', () => {
    const f = tubeFrames(ZIG);
    for (let i = 1; i < ZIG.length; i++) expect(dot(f.normals[i], f.normals[i - 1])).toBeGreaterThan(0);
    const up = tubeFrames([[0, 0, 0], [0, 0, 10], [0, 5, 20]]);
    for (const n of up.normals) expect(Math.hypot(...n)).toBeCloseTo(1, 9);
  });
  it('sweeps rings of the asked radius around the path, with the share of the length and the flat target', () => {
    const { points, along } = resample(roundCorners(ZIG, 25), 3), f = tubeFrames(points);
    const m = sweepMesh(points, along, f, (i) => (i < 10 ? 2 : 5), 8, 0.5);
    expect(m.ringSize).toBe(9);
    expect(m.positions).toHaveLength(points.length * 9 * 3);
    expect(m.target).toHaveLength(m.positions.length);
    expect(m.indices).toHaveLength((points.length - 1) * 8 * 6);
    expect(Math.max(...m.indices)).toBe(points.length * 9 - 1);
    const at = (ring: number, j: number) => { const k = (ring * 9 + j) * 3; return [m.positions[k], m.positions[k + 1], m.positions[k + 2]]; };
    expect(dist(at(0, 3), points[0])).toBeCloseTo(2, 9);
    expect(dist(at(40, 5), points[40])).toBeCloseTo(5, 9);
    // the seam: the ring's last vertex on its first
    expect(dist(at(40, 8), at(40, 0))).toBeCloseTo(0, 9);
    expect(m.u[0]).toBe(0);
    expect(m.u[m.u.length - 1]).toBe(1);
    for (let i = 9; i < m.u.length; i += 9) expect(m.u[i]).toBeGreaterThan(m.u[i - 9]);
    // the flat target: every vertex of a ring at one height, just over the path, no wider than the tube
    for (let j = 0; j < 9; j++) { const k = (40 * 9 + j) * 3; expect(m.target[k + 2]).toBeCloseTo(points[40][2] + 0.5, 9); expect(Math.hypot(m.target[k] - points[40][0], m.target[k + 1] - points[40][1])).toBeLessThanOrEqual(5 + 1e-9); }
  });
  it('says how much a place along the route is inside a covered stretch, with a soft edge', () => {
    const r: [number, number][] = [[100, 200], [500, 520]];
    expect(insideRanges(150, r, 10)).toBe(1);
    expect(insideRanges(100, r, 10)).toBe(1);
    expect(insideRanges(95, r, 10)).toBeCloseTo(0.5, 9);
    expect(insideRanges(300, r, 10)).toBe(0);
    expect(insideRanges(205, r, 0)).toBe(0);
    expect(insideRanges(50, [[0, Infinity]], 10)).toBe(1);
  });
});
