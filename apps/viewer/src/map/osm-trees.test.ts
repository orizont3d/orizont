import { describe, expect, it } from 'vitest';
import { placeNearest } from './osm-trees';

describe('a few realistic trees at the OSM positions (B12.4)', () => {
  it('the nearest ones within the radius, at most max, at their own positions, no doubles', () => {
    const c: [number, number] = [23.5736, 46.7857];
    const pts: [number, number][] = [[23.5737, 46.7857], [23.5737, 46.7857], [23.5740, 46.7858], [23.60, 46.80]];
    const t = placeNearest(pts, c, 10, 150, 4, [9, 14]);
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ lng: 23.5737, lat: 46.7857 });
    expect(t.every((x) => x.h >= 9 && x.h <= 14)).toBe(true);
    expect(placeNearest(pts, c, 1, 150, 4, [9, 14])).toHaveLength(1);
  });
});
