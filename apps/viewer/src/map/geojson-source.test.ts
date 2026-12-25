import { describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { putGeoJson } from './geojson-source';

const empty = { type: 'FeatureCollection' as const, features: [] };

describe('putGeoJson', () => {
  it('adds the source the first time, then only replaces its data', () => {
    const setData = vi.fn();
    const sources = new Map<string, unknown>();
    const m = { getSource: (k: string) => sources.get(k), addSource: vi.fn((k: string) => sources.set(k, { setData })) };
    putGeoJson(m as unknown as MLMap, 'k', empty);
    putGeoJson(m as unknown as MLMap, 'k', empty);
    expect(m.addSource).toHaveBeenCalledTimes(1);
    expect(m.addSource).toHaveBeenCalledWith('k', { type: 'geojson', data: empty });
    expect(setData).toHaveBeenCalledTimes(1);
  });
});
