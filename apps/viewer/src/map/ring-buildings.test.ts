// The neighbours' buildings were never added, because the code looked for
// the city's layer as 'cladiri-3d' while the module puts it in the style as 'od:cladiri-3d'. On a fake style: the city's
// layer under its real id, the ring's layers added under it with its paint, shown on the step and hidden after; the
// city's unknown heights out of its main layer while their modelled ones stand, given back after; and the same again
// after a module change rebuilds the city's layers.
import { describe, expect, it } from 'vitest';
import { BORDERS_ID, CITY_BUILDINGS, RING_FLAT, ringBuildings } from './ring-reveal';
import { BUILDING_LAYERS } from './building-pick';

function fakeMap() {
  const layers: { id: string; source?: string; filter?: unknown; paint: Record<string, unknown>; visibility: string; before?: string }[] = [];
  const sources = new Set<string>();
  const get = (id: string) => layers.find((l) => l.id === id);
  return {
    layers, sources,
    getLayer: (id: string) => get(id),
    getSource: (id: string) => (sources.has(id) ? {} : undefined),
    addSource: (id: string) => { sources.add(id); },
    addLayer: (l: { id: string; source: string; filter?: unknown; paint: Record<string, unknown> }, before?: string) => { const at = before ? layers.findIndex((x) => x.id === before) : -1; layers.splice(at >= 0 ? at : layers.length, 0, { ...l, visibility: 'visible', before }); },
    removeLayer: (id: string) => { layers.splice(layers.findIndex((l) => l.id === id), 1); },
    getLayersOrder: () => layers.map((l) => l.id),
    moveLayer: (id: string, before: string) => { const i = layers.findIndex((l) => l.id === id); const [l] = layers.splice(i, 1); layers.splice(layers.findIndex((x) => x.id === before), 0, l); },
    getPaintProperty: (id: string, k: string) => get(id)?.paint[k],
    getLayoutProperty: (id: string) => get(id)?.visibility,
    setLayoutProperty: (id: string, _k: string, v: string) => { get(id)!.visibility = v; },
    getFilter: (id: string) => get(id)?.filter,
    setFilter: (id: string, f: unknown) => { get(id)!.filter = f ?? undefined; },
  };
}
const place = { sources: { 'ring-buildings': { kind: 'pmtiles', url: 'data/cluj-napoca/ring-buildings.pmtiles' }, 'ring-city-modelled': { kind: 'pmtiles', url: 'data/cluj-napoca/ring-city-modelled.pmtiles' } } } as never;
const cityLayer = () => ({ id: CITY_BUILDINGS, source: 'cluj-napoca/buildings', paint: { 'fill-extrusion-height': ['coalesce', ['get', 'h'], 9], 'fill-extrusion-color': '#334' } });

describe('the neighbours’ buildings beside the city’s', () => {
  it('the city’s layer by the id the module gives it', () => {
    expect(BUILDING_LAYERS).toContain(CITY_BUILDINGS);
  });
  it('added under the city’s layer with its paint, shown on the step, hidden after; the city’s unknown heights given back', () => {
    const m = fakeMap();
    ringBuildings(m as never, place, true, (u) => u);
    expect(m.layers).toHaveLength(0); // no city buildings yet (the module comes a frame later): nothing
    m.addLayer(cityLayer());
    ringBuildings(m as never, place, true, (u) => u);
    const ring = m.getLayer('fx:ring-buildings')!, mod = m.getLayer('fx:ring-city-modelled')!;
    expect(ring.before).toBe(CITY_BUILDINGS); expect(ring.paint['fill-extrusion-height']).toEqual(cityLayer().paint['fill-extrusion-height']);
    expect(ring.visibility).toBe('visible'); expect(mod.visibility).toBe('visible');
    expect(m.sources.has('ring-buildings')).toBe(true); expect(m.sources.has('ring-city-modelled')).toBe(true);
    expect(m.getFilter(CITY_BUILDINGS)).toEqual(['!=', ['get', 'h'], null]);
    ringBuildings(m as never, place, false, (u) => u);
    expect(m.getLayer('fx:ring-buildings')!.visibility).toBe('none');
    expect(m.getFilter(CITY_BUILDINGS)).toBeUndefined();
  });
  it('after a module change rebuilds the city’s layers, the ring’s are there again on the step', () => {
    const m = fakeMap();
    m.addLayer(cityLayer());
    ringBuildings(m as never, place, true, (u) => u);
    m.removeLayer(CITY_BUILDINGS); m.addLayer(cityLayer()); // the module's layers removed and added again
    ringBuildings(m as never, place, true, (u) => u);
    expect(m.getLayer('fx:ring-buildings')!.visibility).toBe('visible');
    expect(m.sources.has('ring-buildings')).toBe(true);
    // the rebuilt city layer narrowed again (no unknown height drawn twice)
    expect(m.getFilter(CITY_BUILDINGS)).toEqual(['!=', ['get', 'h'], null]);
  });
});

describe("the ring's flat layers under the buildings", () => {
  it('every fill and line of the ring before the ring\u2019s buildings, the names after', () => {
    const m = fakeMap();
    // as in the style: the city's buildings under the ring's layers (the ring's were added on top, the module's under the labels)
    m.addLayer(cityLayer());
    for (const id of RING_FLAT) m.addLayer({ id, source: 'x', paint: {} });
    m.addLayer({ id: 'fx:ring-names', source: 'x', paint: {} });
    ringBuildings(m as never, place, true, (u) => u);
    const at = (id: string) => m.layers.findIndex((l) => l.id === id);
    for (const id of RING_FLAT) expect(at(id), id).toBeLessThan(at('fx:ring-buildings'));
    expect(at('fx:ring-names')).toBeGreaterThan(at('fx:ring-buildings'));
  });
});

describe("the style's real order", () => {
  it('the noapte theme\u2019s kerbs and sidewalks inserted before the city\u2019s buildings after the ring\u2019s: the ring moved back right under the buildings, the borders above the kerbs', () => {
    const m = fakeMap();
    for (const id of ['road-primary', 'road-minor', 'bridge-primary']) m.addLayer({ id, source: 'openmaptiles', paint: {} });
    m.addLayer(cityLayer());
    for (const id of RING_FLAT) m.addLayer({ id, source: 'x', paint: {} });
    m.addLayer({ id: 'fx:ring-names', source: 'x', paint: {} });
    ringBuildings(m as never, place, true, (u) => u);
    // the theme applied again: kerbs and sidewalks (map/kerbs.ts) before od:cladiri-3d, after the ring's layers
    m.addLayer({ id: 'fx:sidewalks', source: 'b', paint: {} }, CITY_BUILDINGS); m.addLayer({ id: 'fx:kerbs', source: 'b', paint: {} }, CITY_BUILDINGS);
    ringBuildings(m as never, place, true, (u) => u);
    const at = (id: string) => m.layers.findIndex((l) => l.id === id);
    for (const k of ['fx:kerbs', 'fx:sidewalks', 'road-primary', 'bridge-primary']) { expect(at(k), k).toBeLessThan(at(BORDERS_ID)); expect(at(k), k).toBeLessThan(at('fx:ring-buildings')); }
    expect(at(BORDERS_ID)).toBeLessThan(at('fx:ring-buildings')); expect(at('fx:ring-buildings')).toBeLessThan(at(CITY_BUILDINGS));
  });
  it('the ring\u2019s buildings in the colour of the city\u2019s unknown heights (most of its buildings), not its ramp', () => {
    const m = fakeMap();
    m.addLayer({ id: CITY_BUILDINGS, source: 'c', paint: { 'fill-extrusion-color': ['case', ['==', ['get', 'h'], null], '#3d5560', ['interpolate', ['linear'], ['get', 'h'], 3, '#1f6f8b', 60, '#7fd4ff']] } });
    ringBuildings(m as never, place, true, (u) => u);
    expect(m.getLayer('fx:ring-buildings')!.paint['fill-extrusion-color']).toBe('#3d5560');
    expect(m.getLayer('fx:ring-city-modelled')!.paint['fill-extrusion-color']).toBe('#3d5560');
  });
});
