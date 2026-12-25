import { describe, expect, it } from 'vitest';
import { onTileCut, tileUnits } from './tile-cut';

describe('a piece cut by its tile (the seen buildings\' edges)', () => {
  const z = 14, [x, y] = tileUnits(23.59, 46.77, z).map(Math.floor) as [number, number];
  // The tile's west bound in degrees, and a point just inside the buffer past it.
  const west = (x / 2 ** z) * 360 - 180, east = ((x + 1) / 2 ** z) * 360 - 180;
  it('a segment along the tile\'s west clip line is a cut; one across the tile is not', () => {
    expect(onTileCut([west - 1e-5, 46.770], [west - 1e-5, 46.771], z, x, y)).toBe(true);
    expect(onTileCut([west, 46.770], [west, 46.771], z, x, y)).toBe(true);
    expect(onTileCut([east, 46.770], [east, 46.7712], z, x, y)).toBe(true);
    expect(onTileCut([23.5890, 46.770], [23.5895, 46.7705], z, x, y)).toBe(false);
  });
  it('a north-south wall in the middle of the tile is kept', () => {
    const mid = (west + east) / 2;
    expect(onTileCut([mid, 46.770], [mid, 46.7703], z, x, y)).toBe(false);
  });
  it('a segment along the tile\'s south or north clip line is a cut', () => {
    const n = 2 ** z, lat = (yy: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * 180) / Math.PI;
    expect(onTileCut([23.589, lat(y)], [23.5895, lat(y)], z, x, y)).toBe(true);
    expect(onTileCut([23.589, lat(y + 1)], [23.5895, lat(y + 1)], z, x, y)).toBe(true);
    expect(onTileCut([23.589, lat(y + 0.5)], [23.5895, lat(y + 0.5)], z, x, y)).toBe(false);
  });
});
