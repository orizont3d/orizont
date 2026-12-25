// The map side of the Overture footprints (app/overture-buildings-draw.ts): nothing is added while the file is not served, and once
// it is: one vector source from the prod copy, one extrusion layer from map zoom 14, filtered to what the base map does not draw.
import { describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { GLOBAL_REGISTRY, type Registry } from '../core/layer-cascade/resolve';
import { resolvePlanet } from '../core/layer-cascade/planet';
import { OVERTURE_HEIGHT_EXPR, OVERTURE_NOT_OSM_FILTER } from '../core/overture-buildings';
import { drawOvertureBuildings, overtureResolution, OVB } from './overture-buildings-draw';

const served = (): Registry => { const r = structuredClone(GLOBAL_REGISTRY); const e = r.layers['buildings-overture'].planet![0]; e.served = true; delete e.verify; return r; };
function fakeMap() {
  const sources = new Map<string, unknown>(), layers = new Map<string, Record<string, unknown>>();
  const m = {
    getStyle: () => ({}), getSource: (id: string) => sources.get(id), getLayer: (id: string) => layers.get(id),
    addSource: vi.fn((id: string, s: unknown) => { sources.set(id, s); }), addLayer: vi.fn((l: Record<string, unknown>) => { layers.set(l.id as string, l); }),
    removeLayer: vi.fn((id: string) => { layers.delete(id); }), removeSource: vi.fn((id: string) => { sources.delete(id); }),
  };
  return { m: m as unknown as MLMap, raw: m, sources, layers };
}

describe('the Overture footprints on a point\'s map', () => {
  it('not served today: no resolution, nothing added, nothing asked', () => {
    expect(overtureResolution(resolvePlanet())).toBeNull();
    const f = fakeMap();
    drawOvertureBuildings(f.m, null);
    expect(f.raw.addSource).not.toHaveBeenCalled();
  });
  it('served: one source from the prod copy (even in a staging build) and one extrusion layer from zoom 14 with the filter and the height', () => {
    const r = overtureResolution(resolvePlanet({ registry: served(), planetBase: 'https://staging.example.invalid/v1/' }))!;
    expect(r.url).toBe('https://data.maptheclouds.com/v1/_global/overture-buildings-v1/planet.pmtiles');
    const f = fakeMap();
    drawOvertureBuildings(f.m, r);
    expect(f.sources.get(OVB)).toMatchObject({ type: 'vector', url: `pmtiles://${r.url}`, attribution: r.citation });
    const l = f.layers.get(`${OVB}-fill`)!;
    expect(l).toMatchObject({ type: 'fill-extrusion', 'source-layer': 'building', minzoom: 14, filter: OVERTURE_NOT_OSM_FILTER });
    expect((l.paint as Record<string, unknown>)['fill-extrusion-height']).toBe(OVERTURE_HEIGHT_EXPR);
    expect((l.paint as Record<string, unknown>)['fill-extrusion-opacity']).toBeLessThan(1);
    drawOvertureBuildings(f.m, r);
    expect(f.raw.addSource).toHaveBeenCalledTimes(1);
    drawOvertureBuildings(f.m, null);
    expect(f.sources.size + f.layers.size).toBe(0);
  });
});
