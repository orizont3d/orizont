// The contours drawn outward from the valley's centre: the lines cut into pieces that stay joined, each
// measured from the centre; the disc's edge on the rise's clock; the tile written back and read again unchanged.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { describe, expect, it } from 'vitest';
import { cutLine, encodeTile, metres, radialEdge, radialFade, radialTile, tileToLngLat } from './contour-radial';

const line = Array.from({ length: 101 }, (_, i) => ({ x: i * 10, y: 0 }));

describe('the contours drawn outward from a centre', () => {
  it('cuts a line into pieces of about the length asked, joined end to start, no point lost', () => {
    const p = cutLine(line, 100);
    expect(p.length).toBe(10);
    for (let i = 1; i < p.length; i++) expect(p[i][0]).toEqual(p[i - 1][p[i - 1].length - 1]);
    expect(p[0][0]).toEqual(line[0]);
    expect(p[p.length - 1].at(-1)).toEqual(line.at(-1));
    expect(cutLine(line.slice(0, 3), 1000)).toEqual([line.slice(0, 3)]);
    expect(cutLine([line[0]], 10)).toEqual([]);
  });
  it('places tile points in lng-lat (a known point: the tile corner and Cluj) and measures metres', () => {
    // z0's top-left corner: lng -180, lat ~85.05; the centre: 0, 0.
    expect(tileToLngLat({ x: 0, y: 0 }, 0, 0, 0, 4096)[0]).toBeCloseTo(-180, 9);
    expect(tileToLngLat({ x: 2048, y: 2048 }, 0, 0, 0, 4096)).toEqual([0, 0]);
    // One degree of latitude ~111.2 km; Piata Mihai Viteazu to Piata Unirii ~600 m.
    expect(metres([23.6, 46], [23.6, 47]) / 1000).toBeCloseTo(111.2, 0);
    const d = metres([23.5935, 46.7745], [23.5899, 46.7693]);
    expect(d).toBeGreaterThan(550); expect(d).toBeLessThan(700);
  });
  it('grows the disc on the rise\'s ease, from nothing to past the radius by a whole fade', () => {
    const R = 10000, f = radialFade(R);
    expect(f).toBe(2000);
    expect(radialFade(500)).toBe(300);
    expect(radialEdge(0, R, f)).toBe(0);
    expect(radialEdge(1, R, f)).toBe(R + f);
    expect(radialEdge(2, R, f)).toBe(R + f);
    expect(radialEdge(0.5, R, f)).toBeGreaterThan((R + f) / 2);
  });
  it('writes the tile back: the same layer, pieces carrying the old properties and r, the geometry joined', () => {
    const src = encodeTile([{ name: 'contours', extent: 4096, feats: [{ type: 2, props: { ele: 340, level: 1 }, lines: [line.map((p) => ({ x: p.x * 4, y: 2048 }))] }] }]);
    // Tile z12 around Cluj: x 2316, y 1444 holds 23.5935, 46.7745 (a line across its middle passes within ~5 km).
    const out = radialTile(src, 12, 2316, 1444, [23.5935, 46.7745]);
    const l = new VectorTile(new PbfReader(out)).layers.contours;
    expect(l.extent).toBe(4096);
    expect(l.length).toBeGreaterThan(5);
    const rs: number[] = [];
    let prevEnd: { x: number; y: number } | null = null;
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i);
      expect(f.type).toBe(2);
      expect(f.properties.ele).toBe(340);
      expect(f.properties.level).toBe(1);
      expect(Number.isInteger(f.properties.r)).toBe(true);
      rs.push(f.properties.r as number);
      const g = f.loadGeometry()[0];
      if (prevEnd) expect({ x: g[0].x, y: g[0].y }).toEqual(prevEnd);
      prevEnd = { x: g.at(-1)!.x, y: g.at(-1)!.y };
    }
    expect(new Set(rs).size).toBeGreaterThan(3);
    expect(Math.min(...rs)).toBeLessThan(3000);
    expect(Math.max(...rs)).toBeLessThan(10000);
  });
});
