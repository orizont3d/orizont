import { describe, expect, it } from 'vitest';
import { buildEdges, buildWalls, litShare, partyWalls, ringArea, seedOf, type Ring } from './walls';

const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];

describe('walls', () => {
  it('knows the orientation of a ring', () => {
    expect(ringArea(square)).toBe(100);
    expect(ringArea([...square].reverse())).toBe(-100);
  });
  it('makes two triangles per edge, outward, with UVs in metres', () => {
    const w = buildWalls([{ ring: square, height: 12, lit: 12, seed: 0.3 }], 0.5);
    expect(w.count).toBe(4 * 6);
    // first edge runs along y = 0 (south side): pushed to y = -0.5 whichever way the ring turns
    expect(w.positions[1]).toBeCloseTo(-0.5, 6);
    const rev = buildWalls([{ ring: [...square].reverse(), height: 12, lit: 12, seed: 0.3 }], 0.5);
    const ys = Array.from({ length: rev.count }, (_, i) => rev.positions[i * 3 + 1]);
    expect(Math.min(...ys)).toBeCloseTo(-0.5, 6);
    // u runs along the perimeter (40 m), v up to the height
    expect(Math.max(...Array.from({ length: w.count }, (_, i) => w.uvs[i * 2]))).toBeCloseTo(40, 6);
    expect(Math.max(...Array.from({ length: w.count }, (_, i) => w.uvs[i * 2 + 1]))).toBe(12);
    // the south wall faces south, whichever way the ring turns
    expect(w.normals[0] + 0).toBe(0); expect(w.normals[1]).toBe(-1);
    expect(rev.normals[rev.normals.length - 2] + 0).toBe(0); expect(rev.normals[rev.normals.length - 1]).toBe(-1);
  });
  it('lifts the foot of a part to its base, v still the height above the ground', () => {
    const w = buildWalls([{ ring: square, height: 30, lit: 30, seed: 0, base: 12 }], 0);
    const z = Array.from({ length: w.count }, (_, i) => w.positions[i * 3 + 2]);
    expect(Math.min(...z)).toBe(12);
    expect(Math.min(...Array.from({ length: w.count }, (_, i) => w.uvs[i * 2 + 1]))).toBe(12);
  });
  it('skips degenerate rings and tiny edges', () => {
    expect(buildWalls([{ ring: [[0, 0], [0.1, 0], [0, 0]], height: 9, lit: 3, seed: 0 }]).count).toBe(0);
  });
  it('gives stable seeds and a plausible evening', () => {
    expect(seedOf('ov/abc')).toBe(seedOf('ov/abc'));
    expect(seedOf('ov/abc')).not.toBe(seedOf('ov/abd'));
    expect(litShare(20)).toBeGreaterThan(litShare(3));
    expect(litShare(12)).toBeLessThan(0.1);
    for (let h = 0; h < 24; h += 0.5) { expect(litShare(h)).toBeGreaterThanOrEqual(0); expect(litShare(h)).toBeLessThanOrEqual(0.6); }
  });
});

describe('walls on 3D terrain', () => {
  it('lifts the wall by the ground under the building, v still the height above the base', () => {
    const w = buildWalls([{ ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], height: 12, lit: 12, seed: 0.5, ground: 345 }]);
    const z = Array.from({ length: w.count }, (_, i) => w.positions[3 * i + 2]);
    expect(Math.min(...z)).toBeCloseTo(345, 6);
    expect(Math.max(...z)).toBeCloseTo(357, 6);
    const v = Array.from({ length: w.count }, (_, i) => w.uvs[2 * i + 1]);
    expect(Math.min(...v)).toBe(0);
    expect(Math.max(...v)).toBe(12);
  });
  it('lifts the edges the same way, and nothing without a ground', () => {
    const e = buildEdges([{ ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], height: 12, ground: 345 }]);
    const z = Array.from({ length: e.length / 3 }, (_, i) => e[3 * i + 2]);
    expect(Math.min(...z)).toBe(345);
    expect(Math.max(...z)).toBe(357);
    const flat = buildEdges([{ ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], height: 12 }]);
    expect(Math.min(...Array.from({ length: flat.length / 3 }, (_, i) => flat[3 * i + 2]))).toBe(0);
  });
});

describe('edges', () => {
  it('draws a vertical edge and a roof edge per corner', () => {
    const e = buildEdges([{ ring: square, height: 12 }]);
    expect(e.length).toBe(4 * 2 * 6);
    expect(Array.from(e.slice(0, 6))).toEqual([0, 0, 0, 0, 0, 12]);
  });
});

describe('buildWalls edges', () => {
  it('gives each wall its own frame from its first corner, with its length, index and pier', () => {
    const ring: Ring = [[0, 0], [10, 0], [10, 4], [0, 4], [0, 0]];
    const w = buildWalls([{ ring, height: 9, lit: 9, seed: 0.5, pier: 0.6 }]);
    const at = (v: number) => Array.from(w.edges.slice(v * 4, v * 4 + 4));
    expect(at(0)).toEqual([0, 10, 0, expect.closeTo(0.6, 6)]);
    expect(at(1)).toEqual([10, 10, 0, expect.closeTo(0.6, 6)]);
    // the second wall starts again at its own corner
    expect(at(6)).toEqual([0, 4, 1, expect.closeTo(0.6, 6)]);
    expect(at(7)[0]).toBe(4);
    // the uvs still run around the ring, for the material patterns
    expect(w.uvs[6 * 2]).toBe(10);
  });
  it('has no pier when none is given', () => {
    const w = buildWalls([{ ring: [[0, 0], [5, 0], [5, 5], [0, 0]], height: 3, lit: 3, seed: 0 }]);
    expect(w.edges[3]).toBe(0);
    expect(w.edges.length).toBe(w.count * 4);
  });
});

describe('partyWalls', () => {
  it('finds the wall two terraced houses share, and only that one', () => {
    const a: Ring = [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]];
    const b: Ring = [[10.1, 0], [20, 0], [20, 8], [10.1, 8], [10.1, 0]]; // 10 cm off, as OSM often is
    const [pa, pb] = partyWalls([a, b]);
    expect([...pa]).toEqual([1]);
    expect([...pb]).toEqual([3]);
  });
  it('keeps the windows of a wall that only touches the neighbour at a corner or along a part', () => {
    const a: Ring = [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]];
    const corner: Ring = [[10, 8], [18, 8], [18, 16], [10, 16], [10, 8]];
    const short: Ring = [[10, 0], [16, 0], [16, 2], [10, 2], [10, 0]]; // along 2 m of a's 8 m wall
    const [pa] = partyWalls([a, corner, short]);
    expect(pa.size).toBe(0);
  });
  it('marks the shared wall blind in the wall buffers', () => {
    const a: Ring = [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]];
    const w = buildWalls([{ ring: a, height: 9, lit: 9, seed: 0, pier: 0.6, party: new Set([1]) }]);
    expect(w.edges[6 * 4 + 3]).toBe(-1);
    expect(w.edges[3]).toBeCloseTo(0.6, 6);
  });
});

describe('no outline or wall along a tile cut', () => {
  // A piece cut by its tile's east bound: the edge 1 (x = 10) is the cut.
  const ring: [number, number][] = [[0, 0], [10, 0], [10, 5], [0, 5], [0, 0]];
  const cut = [false, true, false, false];
  it('the cut edge has no roof line and its two ends no corner line', () => {
    expect(buildEdges([{ ring, height: 10 }]).length / 6).toBe(8);
    expect(buildEdges([{ ring, height: 10, cut }]).length / 6).toBe(3 + 2); // 3 roof lines, corners at (0,0) and (0,5)
  });
  it('the cut gets no wall', () => {
    expect(buildWalls([{ ring, height: 10, lit: 10, seed: 1, cut }]).count).toBe(3 * 6);
  });
});
