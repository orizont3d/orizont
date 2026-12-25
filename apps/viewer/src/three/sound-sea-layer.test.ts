// The sea's rasters from the sparse grid, quiet where no cell, gently smoothed.
import { describe, expect, it } from 'vitest';
import { seaRasters } from './sound-sea-layer';
import { readGrid } from '../core/noise-volume';

describe('the sea of sound surface', () => {
  it('fills the missing cells quiet and smooths a lone loud cell into a hill', () => {
    const rows = new Int16Array([1, 1, 0, 700, -990]);
    const g = readGrid({ origin: [23, 46], kx: 76000, ky: 111320, cell: 25, count: 1 }, rows.buffer);
    const { road, other } = seaRasters(g, 3, 3, 42);
    // The centre keeps most of its level, its neighbours rise a little, the corners least.
    expect(road[4]).toBeGreaterThan(road[1]);
    expect(road[1]).toBeGreaterThan(road[0]);
    expect(road[0]).toBeGreaterThan(42);
    expect(road[4]).toBeLessThan(70);
    expect(other[4]).toBeCloseTo(-99, 6);
  });
});

describe('the fog of sound', () => {
  it('scatters its particles by a fixed hash, the same on every render', async () => {
    const { hash01 } = await import('./sound-fog-layer');
    const a = [0, 1, 2, 3, 1000].map(hash01), b = [0, 1, 2, 3, 1000].map(hash01);
    expect(a).toEqual(b);
    expect(a.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(a).size).toBe(5);
  });
});
