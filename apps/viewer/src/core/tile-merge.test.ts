import { describe, expect, it } from 'vitest';
import { clipRingToTile, fromTileUnits, mergePieces, stitchRings, type CutRing, type Pt } from './tile-merge';
import { tileUnits } from './tile-cut';
import { buildingFrame } from './facade-real';

// Local metres around the rectangle (an equirectangular frame is enough at a building's size).
const lat0 = 46.77, mx = 111320 * Math.cos((lat0 * Math.PI) / 180), my = 110540;
const z = 14, [tx, ty] = tileUnits(23.59, lat0, z).map(Math.floor) as [number, number];
const west = fromTileUnits(tx + 1, ty, z)[0]; // the bound between tile tx and tx + 1
const north = fromTileUnits(tx, ty + 1, z)[1]; // the bound between tile ty and ty + 1 (ty + 1 to the south)
const toLocal = ([lng, lat]: Pt): Pt => [(lng - west) * mx, (lat - north) * my];
const toLngLat = ([x, y]: Pt): Pt => [west + x / mx, north + y / my];
const area = (r: Pt[]) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };
const rect = (cx: number, cy: number, l: number, w: number, deg: number): Pt[] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c] as Pt);
  return [...pts, pts[0]];
};
// The pieces as the tiles give them: each tile's piece reaches past its bound by the buffer, cut there.
const piece = (ring: Pt[], x: number, y: number): CutRing => {
  const { ring: r, cut } = clipRingToTile(ring.map(toLngLat), z, x, y);
  return { ring: r.map(toLocal), cut };
};

describe('a building cut by tile edges, put back together', () => {
  it('a rectangle split by a tile border: two pieces, the border edges flagged, then one prism with no wall on it', () => {
    const r = rect(0, 30, 60, 16, 0); // across the east-west bound at x = 0
    const a = piece(r, tx, ty), b = piece(r, tx + 1, ty);
    expect(a.cut.filter(Boolean)).toHaveLength(1);
    expect(b.cut.filter(Boolean)).toHaveLength(1);
    expect(Math.abs(area(a.ring)) + Math.abs(area(b.ring))).toBeCloseTo(60 * 16, 0); // no overlap
    const merged = mergePieces([[a], [b]]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toHaveLength(1);
    const ring = merged[0][0].ring;
    expect(ring).toHaveLength(5); // four walls: the cut points on the long walls gone, one along-wall coordinate
    expect(merged[0][0].cut.some(Boolean)).toBe(false);
    for (const [x] of ring.slice(0, -1)) expect(Math.abs(Math.abs(x) - 30)).toBeLessThan(1e-6); // no wall at x = 0
    expect(area(ring)).toBeCloseTo(60 * 16, 0);
  });

  it('a rectangle rotated 20 degrees, cut by two tile borders: one ring, one roof frame for every piece', () => {
    const r = rect(5, -5, 90, 40, 20); // across x = 0 and y = 0: four tiles
    const pieces = [piece(r, tx, ty), piece(r, tx + 1, ty), piece(r, tx, ty + 1), piece(r, tx + 1, ty + 1)].filter((p) => p.ring.length >= 4);
    expect(pieces.length).toBe(4);
    const merged = mergePieces(pieces.map((p) => [p]));
    expect(merged).toHaveLength(1);
    expect(merged[0][0].ring).toHaveLength(5);
    const f = buildingFrame([merged[0][0].ring]);
    expect((f.angle * 180) / Math.PI).toBeCloseTo(20, 4);
    expect(f.size[0]).toBeCloseTo(90, 3);
    expect(f.size[1]).toBeCloseTo(40, 3);
    // And from the pieces as they are (when they would not stitch): the same angle.
    expect((buildingFrame(pieces.map((p) => p.ring), pieces.map((p) => p.cut)).angle * 180) / Math.PI).toBeCloseTo(20, 4);
  });

  it('a building wholly inside its tile comes back untouched; a missing piece keeps the pieces, cuts flagged', () => {
    const r = rect(-200, 200, 20, 10, 0);
    const p = piece(r, tx, ty);
    expect(p.cut.some(Boolean)).toBe(false);
    expect(mergePieces([[p]])).toEqual([[p]]);
    const half = piece(rect(0, 30, 60, 16, 0), tx, ty);
    expect(stitchRings([half])).toBeNull();
    expect(mergePieces([[half]])[0][0].cut.some(Boolean)).toBe(true);
  });

  it('a courtyard block cut through its courtyard: one outer ring and its hole', () => {
    const outer = rect(0, 35, 80, 60, 0), hole = rect(0, 35, 40, 20, 0).reverse();
    const at = (x: number) => { const o = piece(outer, x, ty), h = piece(hole, x, ty); return [o, h]; };
    const merged = mergePieces([at(tx), at(tx + 1)]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toHaveLength(2);
    expect(area(merged[0][0].ring)).toBeCloseTo(80 * 60, 0);
    expect(area(merged[0][1].ring)).toBeCloseTo(-40 * 20, 0);
  });
});
