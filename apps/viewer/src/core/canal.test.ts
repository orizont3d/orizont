// The canal as one route west to east, its covered stretches, the one a cut line crosses.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canalRoute, crossedPiece, pointAlong, stretch, type CanalFeature } from './canal';
import { resample, roundCorners, sweepMesh, tubeFrames, type Pt } from './canal-tube';
import { toMetres } from './section-block';

const line = (order: number, hidden: boolean, coordinates: number[][]): CanalFeature => ({ geometry: { type: 'LineString', coordinates }, properties: { kind: 'canal', hidden, order } });
// three pieces along a parallel, given out of order: open, covered, open (0.001 degrees of longitude is about 76 m here)
const F: CanalFeature[] = [
  line(2, false, [[23.002, 46.77], [23.003, 46.77]]),
  line(0, false, [[23.0, 46.77], [23.001, 46.77]]),
  line(1, true, [[23.001, 46.77], [23.0015, 46.77], [23.002, 46.77]]),
  { geometry: { type: 'Point', coordinates: [23.0, 46.77] }, properties: { kind: 'intake', z_m: 350 } },
  { geometry: { type: 'Point', coordinates: [23.003, 46.77] }, properties: { kind: 'outfall', z_m: 325 } },
];

describe('the canal route', () => {
  it('joins the pieces in their order, west to east, each joint once', () => {
    const r = canalRoute(F)!;
    expect(r.points.map((p) => p[0])).toEqual([23.0, 23.001, 23.0015, 23.002, 23.003]);
    expect(r.along[0]).toBe(0);
    expect(r.length).toBeCloseTo(3 * 76.24, 0);
    expect(r.hidden).toHaveLength(1);
    expect(r.hidden[0][0]).toBeCloseTo(r.length / 3, 6);
    expect(r.hidden[0][1]).toBeCloseTo((2 * r.length) / 3, 6);
    expect(r.intake).toEqual([23.0, 46.77]);
    expect(r.outfall).toEqual([23.003, 46.77]);
  });
  it('gives no route without a line and no end the file does not mark', () => {
    expect(canalRoute([])).toBeNull();
    expect(canalRoute(F.slice(3))).toBeNull();
    const r = canalRoute(F.slice(0, 3))!;
    expect(r.intake).toBeNull();
    expect(r.outfall).toBeNull();
  });
  it('finds a place and a stretch by the metres along it', () => {
    const r = canalRoute(F)!;
    expect(pointAlong(r, -5)).toEqual([23.0, 46.77]);
    expect(pointAlong(r, r.length / 2)[0]).toBeCloseTo(23.0015, 9);
    expect(pointAlong(r, 1e9)).toEqual([23.003, 46.77]);
    const s = stretch(r, r.hidden[0][0], r.hidden[0][1]);
    expect(s).toHaveLength(3);
    expect(s[0][0]).toBeCloseTo(23.001, 9);
    expect(s[2][0]).toBeCloseTo(23.002, 9);
  });
  it('says which covered stretch a cut line crosses, and none for an open one or a line that stops short', () => {
    const r = canalRoute(F)!;
    expect(crossedPiece(r, [[23.0016, 46.78], [23.0016, 46.76]])).toBe(0);
    expect(crossedPiece(r, [[23.0005, 46.78], [23.0005, 46.76]])).toBe(-1);
    expect(crossedPiece(r, [[23.0016, 46.78], [23.0016, 46.775]])).toBe(-1);
    expect(crossedPiece(r, [[23.0016, 46.78], [23.0016, 46.78]])).toBe(-1);
  });
});

const dir = new URL('../../../../data/cluj-napoca/', import.meta.url);
describe.skipIf(!existsSync(new URL('canal.geojson', dir)) || !existsSync(new URL('manifest.json', dir)))('Canalul Morii as the pipeline wrote it', () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
  it('runs west to east, and its covered stretches are the manifest\'s pieces, in order and in length', () => {
    const r = canalRoute(read('canal.geojson').features)!, stats = read('manifest.json').canal.stats as { total_m: number; piece_m: number[]; pieces: number };
    expect(r.points[0][0]).toBeLessThan(r.points[r.points.length - 1][0]);
    expect(r.intake).toEqual(r.points[0]);
    expect(r.outfall).toEqual(r.points[r.points.length - 1]);
    expect(Math.abs(r.length - stats.total_m) / stats.total_m).toBeLessThan(0.005);
    expect(r.hidden).toHaveLength(stats.pieces);
    r.hidden.forEach(([a, b], i) => expect(Math.abs(b - a - stats.piece_m[i])).toBeLessThan(Math.max(0.5, stats.piece_m[i] * 0.005)));
    // the day's cut line crosses the longest covered stretch, the fourth from the west
    const i = crossedPiece(r, [[23.594, 46.781], [23.594, 46.766]]);
    expect(stats.piece_m[i]).toBe(Math.max(...stats.piece_m));
  });
  it('sweeps into one tube with no kink: the whole route, every frame continuous, the top staying the top', () => {
    const r = canalRoute(read('canal.geojson').features)!;
    const pts: Pt[] = r.points.map((p, i) => [...toMetres(r.points[0], p), 0, r.along[i]]);
    const { points, along } = resample(roundCorners(pts, 70), 4), f = tubeFrames(points);
    expect(Math.abs(along[along.length - 1] - r.length) / r.length).toBeLessThan(0.01);
    for (let i = 1; i < points.length; i++) {
      const a = f.normals[i], b = f.normals[i - 1];
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(0.99);
      expect(a[2]).toBeGreaterThan(0.99);
      // west to east: the metres along the mapped route never go back
      expect(points[i][3]).toBeGreaterThanOrEqual(points[i - 1][3]);
    }
    const m = sweepMesh(points, along, f, () => 20, 10, 0.5);
    expect(m.positions.every(Number.isFinite)).toBe(true);
    expect(m.target.every(Number.isFinite)).toBe(true);
  });
});
