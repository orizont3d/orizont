// Features from the finest tiles only: a coarse parent drops out where a finer child is loaded, nowhere else.
import { describe, expect, it } from 'vitest';
import { finestTiles, linesOf, polygonsOf } from './tiles';

describe('finestTiles', () => {
  it('drops a parent tile covered by a loaded child, keeps a lone coarse tile and every child', () => {
    const f = [
      { id: 'parent', _z: 13, _x: 10, _y: 20 },
      { id: 'child', _z: 14, _x: 20, _y: 40 },
      { id: 'child2', _z: 14, _x: 21, _y: 41 },
      { id: 'far', _z: 12, _x: 3, _y: 3 },
      { id: 'grandparent', _z: 12, _x: 5, _y: 10 },
    ];
    expect(finestTiles(f).map((x) => x.id)).toEqual(['child', 'child2', 'far']);
  });
  it('keeps everything when the features carry no tile (GeoJSON)', () => {
    const g: { id: string; _z?: number }[] = [{ id: 'a' }, { id: 'b' }];
    expect(finestTiles(g)).toBe(g);
  });
});
const ring = [[0, 0], [1, 0], [1, 1], [0, 0]];
const line = [[0, 0], [1, 1]];

describe('geometry parts', () => {
  it('a polygon is one, a multipolygon its parts, a line none', () => {
    expect(polygonsOf({ type: 'Polygon', coordinates: [ring] })).toEqual([[ring]]);
    expect(polygonsOf({ type: 'MultiPolygon', coordinates: [[ring], [ring]] })).toHaveLength(2);
    expect(polygonsOf({ type: 'LineString', coordinates: line })).toEqual([]);
  });

  it('a line is one, a multiline its parts, a point none', () => {
    expect(linesOf({ type: 'LineString', coordinates: line })).toEqual([line]);
    expect(linesOf({ type: 'MultiLineString', coordinates: [line, line, line] })).toHaveLength(3);
    expect(linesOf({ type: 'Point', coordinates: [0, 0] })).toEqual([]);
  });
});
