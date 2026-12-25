// A clip without the basemap's places of interest; the bubbles keep the labels off them.
import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { blockSize, labelBlock, raiseLabelBlocks, setDeclutter } from './clip-declutter';

function fakeMap(layers: { id: string; type: string; 'source-layer'?: string; layout?: Record<string, unknown> }[]) {
  const images = new Set<string>();
  const m = {
    getStyle: () => ({ layers }),
    getLayoutProperty: (id: string, p: string) => layers.find((l) => l.id === id)?.layout?.[p],
    setLayoutProperty: (id: string, p: string, v: unknown) => { const l = layers.find((x) => x.id === id)!; l.layout = { ...l.layout, [p]: v }; },
    hasImage: (n: string) => images.has(n), addImage: (n: string) => images.add(n),
    getLayer: (id: string) => layers.find((l) => l.id === id), removeLayer: (id: string) => layers.splice(layers.findIndex((l) => l.id === id), 1),
    addLayer: (l: { id: string; type: string }) => layers.push(l),
    moveLayer: (id: string) => { const i = layers.findIndex((l) => l.id === id); layers.push(...layers.splice(i, 1)); },
  };
  return { m: m as unknown as MLMap, layers, images };
}

describe('the clip\'s map without the places of interest', () => {
  it('hides the POI and airport labels and the landmarks while on, gives each its own visibility back after', () => {
    const { m, layers } = fakeMap([
      { id: 'poi_r1', type: 'symbol', 'source-layer': 'poi' }, { id: 'airport', type: 'symbol', 'source-layer': 'aerodrome_label', layout: { visibility: 'none' } },
      { id: 'fx:landmarks', type: 'symbol' }, { id: 'place_suburb', type: 'symbol', 'source-layer': 'place' }, { id: 'od:copaci', type: 'circle' },
    ]);
    setDeclutter(m, true);
    expect(layers.filter((l) => l.layout?.visibility === 'none').map((l) => l.id)).toEqual(['poi_r1', 'airport', 'fx:landmarks']);
    setDeclutter(m, false);
    expect(layers.map((l) => l.layout?.visibility)).toEqual(['visible', 'none', 'visible', undefined, undefined]);
  });
});

describe('the bubbles keep the labels off them', () => {
  it('a marked circle layer gets an invisible twin of its size that takes part in the collision, kept on top', () => {
    const { m, layers } = fakeMap([{ id: 'fx:subunit', type: 'symbol' }]);
    const radius = ['interpolate', ['linear'], ['sqrt', ['get', 'point_count']], 1, 9, 80, 30];
    labelBlock(m, { id: 'od:copaci-group-ring', type: 'circle', source: 'p/trees-groups', 'source-layer': 'trees', maxzoom: 15, filter: ['has', 'point_count'], paint: { 'circle-radius': radius }, metadata: { 'od:block-labels': true } });
    const twin = layers.find((l) => l.id === 'od:copaci-group-ring:block') as unknown as { layout: Record<string, unknown>; paint: Record<string, unknown>; maxzoom: number };
    expect(twin.layout['icon-allow-overlap']).toBe(true);
    expect(twin.layout['icon-ignore-placement']).toBe(false);
    expect(twin.layout['icon-size']).toEqual(['/', ['*', 2, radius], 32]);
    expect(twin.paint['icon-opacity']).toBe(0);
    expect(twin.maxzoom).toBe(15);
    layers.push({ id: 'fx:later-label', type: 'symbol' });
    raiseLabelBlocks(m);
    expect(layers[layers.length - 1].id).toBe('od:copaci-group-ring:block');
  });
  it('a radius by zoom gets the same curve of sizes, the ring and 2 px round it', () => {
    expect(blockSize(['interpolate', ['linear'], ['zoom'], 12, 1.5, 16, 4], 1.2)).toEqual(['interpolate', ['linear'], ['zoom'], 12, (2 * 4.7) / 32, 16, (2 * 7.2) / 32]);
    expect(blockSize(3)).toBe((2 * 5) / 32);
    expect(blockSize(['interpolate', ['linear'], ['zoom'], 12, ['get', 'r'], 16, 4])).toBeNull();
  });
  it('an unmarked layer gets none', () => {
    const { m, layers } = fakeMap([]);
    labelBlock(m, { id: 'od:copaci', type: 'circle', paint: { 'circle-radius': 3 } });
    expect(layers).toEqual([]);
  });
});

describe('the clip\'s map text', () => {
  it('only the major roads keep their names: an old-style filter converted, then the class kept to the major ones', async () => {
    const { MAJOR_ROADS, majorOnly } = await import('./clip-declutter');
    const spec = await import('@maplibre/maplibre-gl-style-spec');
    const conv = (f: unknown) => (spec.expression.isExpressionFilter(f) ? f : spec.convertFilter(f as never));
    const f = majorOnly(['all', ['==', '$type', 'LineString'], ['in', 'class', 'minor', 'service']], conv) as unknown[];
    expect(f[0]).toBe('all');
    expect(spec.expression.isExpressionFilter(f)).toBe(true);
    expect(f[2]).toEqual(['match', ['get', 'class'], MAJOR_ROADS, true, false]);
    expect(majorOnly(undefined, conv)).toEqual(['match', ['get', 'class'], MAJOR_ROADS, true, false]);
    expect(MAJOR_ROADS).not.toContain('minor');
    // A filter that is valid in a style.
    const errors = spec.validateStyleMin({ version: 8, sources: { s: { type: 'vector', url: 'x' } }, layers: [{ id: 'n', type: 'symbol', source: 's', 'source-layer': 'transportation_name', filter: f as never }] } as never);
    expect(errors).toEqual([]);
  });
  it('the street names come back as they were once the clip ends', async () => {
    const layers = [{ id: 'highway-name-minor', type: 'symbol', 'source-layer': 'transportation_name', filter: ['==', 'class', 'minor'] as unknown }, { id: 'place_suburb', type: 'symbol', 'source-layer': 'place' }];
    const m = {
      getStyle: () => ({ layers }), getLayoutProperty: () => undefined, setLayoutProperty: () => {},
      getLayer: (id: string) => layers.find((l) => l.id === id), getFilter: (id: string) => layers.find((l) => l.id === id)?.filter,
      setFilter: (id: string, f: unknown) => { layers.find((l) => l.id === id)!.filter = f; },
    } as unknown as MLMap;
    // Awaited, not timed (a fixed 50 ms lost to the style spec's import under the full suite's load).
    await setDeclutter(m, true);
    expect(JSON.stringify(layers[0].filter)).toContain('"match"');
    await setDeclutter(m, false);
    expect(layers[0].filter).toEqual(['==', 'class', 'minor']);
  });
  it('a clip that ends before the style spec has loaded keeps its own street names', async () => {
    const layers = [{ id: 'highway-name-minor', type: 'symbol', 'source-layer': 'transportation_name', filter: ['==', 'class', 'minor'] as unknown }];
    const m = {
      getStyle: () => ({ layers }), getLayoutProperty: () => undefined, setLayoutProperty: () => {},
      getLayer: (id: string) => layers.find((l) => l.id === id), getFilter: (id: string) => layers.find((l) => l.id === id)?.filter,
      setFilter: (id: string, f: unknown) => { layers.find((l) => l.id === id)!.filter = f; },
    } as unknown as MLMap;
    const on = setDeclutter(m, true);
    await setDeclutter(m, false);
    await on;
    expect(layers[0].filter).toEqual(['==', 'class', 'minor']);
  });
  it('the cards\' boxes covered by squares, larger where the pitched view draws them smaller, none above the horizon', async () => {
    const { shieldSquares } = await import('./clip-declutter');
    const flat = shieldSquares([{ x: 100, y: 500, w: 400, h: 100 }], 1080, 0);
    expect(flat.length).toBeGreaterThanOrEqual(4);
    // Every point of the box inside a square.
    for (const [x, y] of [[100, 500], [499, 599], [300, 550]]) expect(flat.some((q) => Math.abs(q.x - x) <= q.size / 2 && Math.abs(q.y - y) <= q.size / 2)).toBe(true);
    const near = shieldSquares([{ x: 0, y: 1000, w: 80, h: 80 }], 1080, 60)[0], far = shieldSquares([{ x: 0, y: 100, w: 80, h: 80 }], 1080, 60)[0];
    expect(far.size).toBeGreaterThan(near.size);
    expect(shieldSquares([{ x: 0, y: -2000, w: 80, h: 80 }], 1080, 80)).toEqual([]);
  });
});

// 
// labels 'nothing' takes every label layer off, ours too, the country border kept.
import { quietMap as quiet6 } from './clip-declutter';
describe('the quiet map with labels: nothing', () => {
  it('hides the basemap\'s, our own and the landmarks\' labels', () => {
    const layers = [{ id: 'place_label', type: 'symbol', 'source-layer': 'place' }, { id: 'od:subunits-label', type: 'symbol' }, { id: 'fx:veduta-labels', type: 'symbol' }, { id: 'fx:country-border', type: 'symbol' }, { id: 'water', type: 'fill', 'source-layer': 'water' }];
    const vis: Record<string, string> = {};
    const m = { getStyle: () => ({ layers }), getLayer: () => true, getLayoutProperty: () => 'visible', setLayoutProperty: (id: string, _: string, v: string) => { vis[id] = v; }, getPaintProperty: () => 1, setPaintProperty: () => undefined } as never;
    quiet6(m, { labels: 'nothing' }, (x) => x);
    expect(vis).toEqual({ place_label: 'none', 'od:subunits-label': 'none', 'fx:veduta-labels': 'none' });
  });
});

// 13:36 ("the 3D blocks, which I said I do not want to see"): extrusions false hides every
// fill-extrusion layer, the buildings module's and ours, the fills and lines untouched.
describe('the quiet map with extrusions: false', () => {
  it('hides every fill-extrusion layer', () => {
    const layers = [{ id: 'buildings-3d', type: 'fill-extrusion', 'source-layer': 'buildings' }, { id: 'od:maquettes', type: 'fill-extrusion' }, { id: 'water', type: 'fill', 'source-layer': 'water' }, { id: 'roads', type: 'line', 'source-layer': 'transportation' }];
    const vis: Record<string, string> = {}, paint: Record<string, unknown> = {};
    const m = { getStyle: () => ({ layers }), getLayer: () => true, getLayoutProperty: () => 'visible', setLayoutProperty: (id: string, _: string, v: string) => { vis[id] = v; }, getPaintProperty: () => 1, setPaintProperty: (id: string, p: string, v: unknown) => { paint[`${id}.${p}`] = v; } } as never;
    quiet6(m, { extrusions: false }, (x) => x);
    // By opacity, not visibility: the buildings' source keeps loading its tiles (today's drawing reads them).
    expect(vis).toEqual({}); expect(paint).toEqual({ 'buildings-3d.fill-extrusion-opacity': 0, 'od:maquettes.fill-extrusion-opacity': 0 });
  });
});

// The ground's cap is an even pick over every feature, never
// the first N in the tiles' order (south first, north never).
import { evenPick, GROUND_CAP } from './view-queries';
describe('the ground cap', () => {
  it('keeps the north when the list overflows', () => {
    const roads = [...Array.from({ length: 5000 }, (_, i) => ({ y: 'south', i })), ...Array.from({ length: 5000 }, (_, i) => ({ y: 'north', i }))];
    const kept = evenPick(roads, 4000);
    expect(kept.filter((r) => r.y === 'north').length).toBe(2000); // the old rule (first 4,000) kept none
    expect(GROUND_CAP.roads).toBeGreaterThanOrEqual(20000);
  });
});
