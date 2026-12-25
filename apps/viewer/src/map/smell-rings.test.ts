import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';

vi.mock('./three-layers', () => ({ wind10Now: () => null }));
import { setSmellRings } from './smell-rings';

/** A map that keeps its sources and layers in sets: enough for the rings. */
function fakeMap() {
  const sources = new Map<string, unknown>(), layers = new Set<string>();
  return {
    sources, layers,
    getStyle: () => ({ layers: [] }),
    getSource: (id: string) => (sources.has(id) ? { setData: (d: unknown) => sources.set(id, d) } : undefined),
    addSource: (id: string, s: { data: unknown }) => { sources.set(id, s.data); },
    removeSource: (id: string) => { sources.delete(id); },
    getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
    addLayer: (l: { id: string }) => { layers.add(l.id); },
    removeLayer: (id: string) => { layers.delete(id); },
  };
}

const fc = { type: 'FeatureCollection', features: [
  { type: 'Feature', geometry: { type: 'Point', coordinates: [23.6, 46.77] }, properties: { family: 'flowers', intensity: 2, how: 'observed', months: [4] } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [23.61, 46.77] }, properties: { family: 'bread', intensity: 2, how: 'observed' } },
] };
const theme = { mode: 'light' } as unknown as Theme;
let n = 0;
const placeOf = () => ({ id: 'x', sources: { smells: { url: `test/smells-${++n}.geojson` } } }) as unknown as Place;

function slowFetch() {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  vi.stubGlobal('fetch', vi.fn(() => gate.then(() => ({ ok: true, json: () => Promise.resolve(fc) }))));
  return () => release();
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('setSmellRings: an older call in flight', () => {
  it('an off while the sources load: the rings never come back', async () => {
    const m = fakeMap(), place = placeOf(), release = slowFetch();
    const on = setSmellRings(m as unknown as MLMap, place, theme, true, '2026-04-20T10:00', true);
    await setSmellRings(m as unknown as MLMap, place, theme, false, '2026-04-20T10:00', false);
    release();
    await on;
    expect(m.layers.size).toBe(0);
    expect(m.sources.size).toBe(0);
  });

  it('a clock tick in flight when the step turns the rings off draws nothing, not even the other families', async () => {
    const m = fakeMap(), place = placeOf(), release = slowFetch();
    // The step's chain on (recorded flowers only), then the clock's tick, then the next step's off.
    const first = setSmellRings(m as unknown as MLMap, place, theme, true, '2026-04-20T10:00', true);
    const tick = setSmellRings(m as unknown as MLMap, place, theme, true, '2026-04-20T10:01');
    await setSmellRings(m as unknown as MLMap, place, theme, false, '2026-04-20T10:01', false);
    release();
    await Promise.all([first, tick]);
    expect(m.layers.size).toBe(0);
    expect(m.sources.size).toBe(0);
  });

  it('two on calls: the latest draws (one alone still draws as before)', async () => {
    const m = fakeMap(), place = placeOf(), release = slowFetch();
    const a = setSmellRings(m as unknown as MLMap, place, theme, true, '2026-04-20T10:00', true);
    const b = setSmellRings(m as unknown as MLMap, place, theme, true, '2026-04-20T10:01');
    release();
    await Promise.all([a, b]);
    expect([...m.layers].sort()).toEqual(['fx:smell-rings-fill', 'fx:smell-rings-line']);
    const data = m.sources.get('fx:smell-rings') as { features: { properties: { family: string } }[] };
    // The recorded-only rule set by the step stays for the tick: only the observed flowers.
    expect(new Set(data.features.map((f) => f.properties.family))).toEqual(new Set(['flowers']));
  });
});
