import { describe, expect, it } from 'vitest';
import { boundaryWanted, outlineOf } from './boundary';
import type { Manifest } from '@orizont3d/data/manifest';

describe('the place outline', () => {
  it('is fetched only when the manifest lists the boundary step', () => {
    expect(boundaryWanted(null)).toBe(null);
    expect(boundaryWanted({ boundary: {} } as unknown as Manifest)).toBe(true);
    expect(boundaryWanted({ peaks: {} } as unknown as Manifest)).toBe(false); // Cheile Aiudului
  });
  it('reads a feature or a bare geometry, and falls back to the place box without rings', () => {
    const ring = [[23, 46], [24, 46], [24, 47], [23, 46]];
    expect(outlineOf({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } }, [0, 0, 1, 1]).bbox).toEqual([23, 46, 24, 47]);
    expect(outlineOf({ type: 'MultiPolygon', coordinates: [[ring]] }, [0, 0, 1, 1]).rings).toHaveLength(1);
    expect(outlineOf({ type: 'Point', coordinates: [0, 0] }, [1, 2, 3, 4])).toEqual({ rings: [], bbox: [1, 2, 3, 4] });
  });
});

describe('the inner glow on the border (finish F2)', async () => {
  const { ringInwardSign } = await import('../map/place-labels');
  const { validateStyleMin } = await import('@maplibre/maplibre-gl-style-spec');
  it('offsets towards the inside whatever the ring winding, as valid MapLibre', () => {
    const ccw: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    expect(ringInwardSign(ccw)).toBe(-1);
    expect(ringInwardSign([...ccw].reverse())).toBe(1);
    const style = { version: 8, sources: { g: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } }, layers: [{ id: 'x', type: 'line', source: 'g', paint: { 'line-offset': ['interpolate', ['linear'], ['zoom'], 9, ['*', ['get', 'sign'], 2], 14, ['*', ['get', 'sign'], 5]], 'line-blur': ['interpolate', ['linear'], ['zoom'], 9, 1, 14, 4] } }] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
