import { describe, expect, it } from 'vitest';
import { buildLamps, buildRibbons, laneLayout, lampPoints, ROAD_METRES, roadWidth, trafficFlow, trafficShare } from './roads';

describe('road ribbons', () => {
  it('makes a strip of the road width with u along and v across', () => {
    const r = buildRibbons([{ coords: [[0, 0], [100, 0]], width: 10, seed: 0.2 }]);
    expect(r.count).toBe(6);
    const ys = Array.from({ length: 6 }, (_, i) => r.positions[i * 3 + 1]);
    expect(Math.max(...ys)).toBe(5);
    expect(Math.min(...ys)).toBe(-5);
    const us = Array.from({ length: 6 }, (_, i) => r.uvs[i * 2]);
    expect(Math.max(...us)).toBe(100);
    expect(new Set(Array.from({ length: 6 }, (_, i) => r.uvs[i * 2 + 1]))).toEqual(new Set([1, -1]));
    expect(Array.from(r.widths)).toEqual([10, 10, 10, 10, 10, 10]);
  });
  it('carries the distance across segments and skips tiny ones', () => {
    const r = buildRibbons([{ coords: [[0, 0], [30, 0], [30, 0.1], [30, 40]], width: 6, seed: 0 }]);
    expect(r.count).toBe(12);
    // the skipped 0.1 m segment does not count, which is fine for lights moving along
    expect(Math.max(...Array.from({ length: 12 }, (_, i) => r.uvs[i * 2]))).toBeCloseTo(70, 0);
  });
});

describe('lane layout', () => {
  it('fits every lane and its 1.8 m car inside the asphalt of each road class, lanes at least 2.75 m', () => {
    for (const w of Object.keys(ROAD_METRES).map(roadWidth).filter(Boolean)) { // service lanes carry no traffic
      const { count, width, first } = laneLayout(w / 2);
      expect(0.5 + count * width).toBeCloseTo(w / 2, 6);
      expect(first + (count - 1) * width + 0.9).toBeLessThanOrEqual(w / 2);
      if (w / 2 - 0.5 >= 2.75) expect(width).toBeGreaterThanOrEqual(2.75);
    }
    expect(laneLayout(6)).toEqual({ count: 2, width: 2.75, first: 1.875 });
    expect(laneLayout(2.75).count).toBe(1);
  });
});

describe('traffic model', () => {
  it('peaks at the rush hours and is quiet at night', () => {
    expect(trafficShare(8)).toBeGreaterThan(trafficShare(11));
    expect(trafficShare(17.5)).toBeGreaterThan(trafficShare(21));
    expect(trafficShare(3)).toBeLessThan(0.1);
    expect(roadWidth('primary')).toBe(12);
    expect(roadWidth('path')).toBe(0);
  });
});

describe('traffic flow', () => {
  it('is free and sparse when quiet, slow and dense at the peak', () => {
    const quiet = trafficFlow(trafficShare(3)), peak = trafficFlow(trafficShare(17.5));
    expect(quiet).toEqual({ pace: 1, slot: 18 });
    expect(peak.pace).toBeLessThan(0.35);
    expect(peak.slot).toBeLessThan(10);
    expect(peak.slot).toBeGreaterThan(4.4);
    expect(trafficFlow(trafficShare(11)).pace).toBeGreaterThan(peak.pace);
  });
});

describe('street lamps', () => {
  it('puts one lamp every spacing beside a narrow road, alternating sides', () => {
    const pts = lampPoints([{ coords: [[0, 0], [100, 0]], width: 6, seed: 0 }], 30);
    expect(pts.map((p) => p.x)).toEqual([0, 30, 60, 90]);
    expect(pts.map((p) => Math.sign(p.y))).toEqual([1, -1, 1, -1]);
    expect(Math.abs(pts[0].y)).toBeCloseTo(4.5);
  });
  it('lights both sides of a wide road and keeps the spacing across segments', () => {
    const pts = lampPoints([{ coords: [[0, 0], [20, 0], [20, 40]], width: 12, seed: 0 }], 30);
    expect(pts).toHaveLength(6); // at 0, 30 and 60 m, both sides
    expect(pts[2].y).toBeCloseTo(10);
    expect(Math.abs(pts[2].x - 20)).toBeCloseTo(7.5);
    expect(pts.every((p) => p.seed >= 0 && p.seed < 1)).toBe(true);
  });
  it('stops at the cap and builds a pool and a head per lamp', () => {
    expect(lampPoints([{ coords: [[0, 0], [10000, 0]], width: 6, seed: 0.5 }], 30, 50)).toHaveLength(50);
    const b = buildLamps([{ x: 0, y: 0, seed: 0.3 }]);
    expect(b.positions.length).toBe(12 * 3);
    expect(Array.from(b.kinds)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect(b.positions[6 * 3 + 2]).toBe(8);
  });
});

describe('roads on 3D terrain', () => {
  it('puts the ribbon and the lamps on the ground heights of the line, 0.4 m and the lamp heights over it', () => {
    const line = { coords: [[0, 0], [100, 0]] as [number, number][], width: 7, seed: 0.3, z: [300, 310] };
    const r = buildRibbons([line]);
    const z = Array.from({ length: r.count }, (_, i) => r.positions[3 * i + 2]);
    expect(Math.min(...z)).toBeCloseTo(300.4, 3);
    expect(Math.max(...z)).toBeCloseTo(310.4, 3);
    const pts = lampPoints([line], 30);
    expect(pts.length).toBeGreaterThan(0);
    for (const p of pts) { expect(p.z).toBeGreaterThanOrEqual(300); expect(p.z).toBeLessThanOrEqual(310); expect(p.z).toBeCloseTo(300 + (p.x / 100) * 10, 5); }
    const l = buildLamps(pts, 14, 1.4, 8);
    const lz = Array.from({ length: l.positions.length / 3 }, (_, i) => l.positions[3 * i + 2]);
    expect(Math.min(...lz)).toBeGreaterThanOrEqual(300.3);
    expect(Math.max(...lz)).toBeLessThanOrEqual(318);
    const flat = buildRibbons([{ ...line, z: undefined }]);
    expect(flat.positions[2]).toBeCloseTo(0.4, 3);
  });
});
