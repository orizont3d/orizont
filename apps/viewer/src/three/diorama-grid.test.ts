import { describe, expect, it } from 'vitest';
import { discRing, keepInDisc, snapToDisc, localMetres, roundWall, sampleGrid, squareWalls, terrarium, tilesFor, topGrid, worldPixel, type Box } from './diorama-grid';

describe('the diorama terrain grid', () => {
  it('finds the tiles of the gorge at zoom 14 (512 px), matching the ones served', () => {
    const t = tilesFor([23.53, 46.35, 23.66, 46.41], 14);
    expect(t.x0).toBe(9262);
    expect(t.x1).toBeGreaterThan(t.x0);
    expect(t.y1).toBeGreaterThanOrEqual(t.y0);
    const [x, y] = worldPixel(0, 0, 0);
    expect([x, y]).toEqual([256, 256]);
  });
  it('decodes Terrarium heights', () => {
    expect(terrarium(128, 0, 0)).toBe(0);
    expect(terrarium(129, 194, 0)).toBe(450);
  });
  it('samples a grid bilinearly and measures the box in metres', () => {
    // a plane rising 1 m per world pixel to the east
    const g = sampleGrid([0, -0.001, 0.002, 0.001], 3, 2, 14, (px) => px - 4194304); // relative: float32 heights
    expect(g[1] - g[0]).toBeCloseTo(g[2] - g[1], 3);
    expect(g[0]).toBeCloseTo(g[3], 3);
    const [e, n] = localMetres(23.66, 46.41, [23.53, 46.35, 23.66, 46.41]);
    expect(e).toBeGreaterThan(4900);
    expect(e).toBeLessThan(5100);
    expect(n).toBeCloseTo(3317, -1);
  });
  it('keeps the triangles inside the disc and rings the centre', () => {
    // Three triangles: one near the centre, one reaching out of a 10 m disc, one far out.
    const pos = [0, 0, 0, 3, 0, 0, 0, 0, 3, 12, 0, 0, 30, 0, 0, 30, 0, 5];
    expect(keepInDisc(pos, [0, 1, 2, 0, 1, 3, 3, 4, 5], 10)).toEqual([0, 1, 2]);
    const box: [number, number, number, number] = [23, 46, 23.02, 46.02];
    const ring = discRing(box, 500, 8);
    expect(ring).toHaveLength(9);
    expect(ring[8]).toEqual(ring[0]);
    for (const [lng, lat] of ring) expect(Math.hypot(...localMetres(lng, lat, box))).toBeCloseTo(500, 0);
  });
});


describe('the block: top and walls', () => {
  const box: Box = [23.6, 46.4, 23.62, 46.41];
  const cols = 4, rows = 3, flat = new Float32Array(cols * rows).fill(500);
  const y = (h: number) => h - 400;

  it('the top: one vertex per sample at its height, two triangles per cell, no uv without an orthophoto', () => {
    const { pos, uv, idx } = topGrid(box, cols, rows, flat, y, null);
    expect(pos.length).toBe(cols * rows * 3);
    expect(pos[1]).toBe(100);
    expect(idx.length).toBe((cols - 1) * (rows - 1) * 6);
    expect([...uv].every((v) => v === 0)).toBe(true);
  });

  it('square walls: every edge vertex twice (top, floor), around once', () => {
    const { pos } = topGrid(box, cols, rows, flat, y, null);
    const { wallPos, wallIdx } = squareWalls(pos, cols, rows, -50);
    expect(wallPos.length / 3).toBe(2 * (2 * cols + 2 * rows));
    expect(wallPos[4]).toBe(-50);
    expect(wallIdx.length).toBe(6 * (2 * (cols - 1) + 2 * (rows - 1)));
  });

  it('a round wall: a hole in the relief reads as the lowest ground', () => {
    const { wallPos } = roundWall(box, 300, 15, () => NaN, y, 450, -50);
    expect(wallPos.length / 6).toBe(513);
    expect(wallPos[1]).toBe(50);
    expect(wallPos[4]).toBe(-50);
  });
});

describe('the island\'s clean rim', () => {
  it('moves the corners outside the disc onto its circle, with the height there, and keeps the rim\'s triangles', () => {
    // A 3 x 1 strip of two triangles reaching from inside (0) to well outside (10) a disc of 5.
    const pos = new Float32Array([0, 1, 0, 10, 1, 0, 0, 1, 1, 10, 1, 1]);
    const tris = snapToDisc(pos, [0, 1, 2, 1, 3, 2], 5, () => 7);
    expect(tris).toHaveLength(6);
    expect(Math.hypot(pos[3], pos[5])).toBeCloseTo(5, 6);
    expect(pos[4]).toBe(7);
    expect(pos[1]).toBe(1); // the inside corner untouched
    expect(snapToDisc(new Float32Array([10, 0, 0, 11, 0, 0, 10, 0, 1]), [0, 1, 2], 5, () => 0)).toEqual([]);
  });
});
