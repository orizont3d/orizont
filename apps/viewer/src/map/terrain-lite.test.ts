// A step or a theme can build the relief from a coarser DEM, a
// second source of the same tiles at a lower max zoom; none asked, the place's own.
import { describe, expect, it } from 'vitest';
import { terrainSourceOf } from './style-layers';

const place = { id: 'cluj-napoca', sources: { terrain: { kind: 'raster-dem', url: 'https://x/{z}/{x}/{y}.png', credit: 'terrain' } }, credits: { terrain: { text: 'Terrain' } } } as never;
function fakeMap() { const added: Record<string, { maxzoom: number }> = {}; return { m: { getSource: (k: string) => added[k], addSource: (k: string, s: { maxzoom: number }) => { added[k] = s; } } as never, added }; }

describe('the relief from a coarser DEM', () => {
  it('none asked, or not coarser than the source: the same tiles on a 3D source of its own (never the hillshade\'s)', () => {
    const f = fakeMap();
    expect(terrainSourceOf(f.m, place, 0)).toBe('cluj-napoca/terrain-3d');
    expect(terrainSourceOf(f.m, place, 15)).toBe('cluj-napoca/terrain-3d');
    expect(Object.keys(f.added)).toEqual(['cluj-napoca/terrain-3d']);
  });
  it('asked: its own source at that max zoom, added once', () => {
    const f = fakeMap();
    expect(terrainSourceOf(f.m, place, 11)).toBe('cluj-napoca/terrain-z11');
    expect(terrainSourceOf(f.m, place, 11)).toBe('cluj-napoca/terrain-z11');
    expect(Object.keys(f.added)).toEqual(['cluj-napoca/terrain-z11']);
    expect(f.added['cluj-napoca/terrain-z11'].maxzoom).toBe(11);
  });
});
