// One dot per space, on a centred grid, coloured by where OSM has the car park.
import { describe, expect, it } from 'vitest';
import { spaceGrid, spaceKind } from './space-dots';

describe('the spaces as dots', () => {
  it('draws one dot per space on a grid centred on the car park', () => {
    const g = spaceGrid(93, 9);
    expect(g).toHaveLength(93);
    const cx = g.reduce((a, p) => a + p[0], 0) / g.length;
    expect(Math.abs(cx)).toBeLessThan(9);
    expect(new Set(g.map((p) => p.join(','))).size).toBe(93);
    expect(spaceGrid(0, 9)).toEqual([]);
  });
  it('colours by what OSM has', () => {
    expect(spaceKind({ in_osm: true, ground: true })).toBe('ground');
    expect(spaceKind({ in_osm: true, ground: false })).toBe('off');
    expect(spaceKind({ in_osm: false, ground: null })).toBe('missing');
  });
});
