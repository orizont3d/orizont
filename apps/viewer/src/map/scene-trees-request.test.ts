import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';

vi.mock('../three/scene-trees-layer', () => ({ SceneTreesLayer: class { id: string; constructor(id: string) { this.id = id; } set() {} } }));
vi.mock('./style-layers', () => ({ addSource: () => {} }));
vi.mock('./quality', () => ({ qualityLevel: () => 0 }));
import { setSceneTrees } from './scene-trees';
import { latestOf } from './three-layers/road-effects';

/** A map that keeps its layers in a set and counts every add. */
function fakeMap() {
  const layers = new Set<string>(), added: string[] = [];
  return {
    layers, added,
    getStyle: () => ({ layers: [] }),
    getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
    addLayer: (l: { id: string }) => { layers.add(l.id); added.push(l.id); },
    removeLayer: (id: string) => { layers.delete(id); },
    getLayoutProperty: () => 'visible',
    setLayoutProperty: () => {},
    getSource: () => undefined,
    on: () => {}, off: () => {},
  };
}

let n = 0;
const placeOf = () => ({ id: 'x', sources: { smells: { kind: 'geojson', url: `test/trees-${++n}.geojson` } } }) as unknown as Place;
const on = { mode: 'light', fx: { sceneTrees: { enabled: true, groups: [{ id: 'flowers', source: 'smells', crown: '#CC79A7' }] } } } as unknown as Theme;
const off = { mode: 'light', fx: {} } as unknown as Theme;
const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [23.6, 46.77] }, properties: {} }] };

function slowFetch() {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  vi.stubGlobal('fetch', vi.fn(() => gate.then(() => ({ ok: true, json: () => Promise.resolve(fc) }))));
  return () => release();
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('setSceneTrees: only the latest request draws', () => {
  it('the map moved on to a step without the trees while the file loaded: nothing is added', async () => {
    const m = fakeMap(), place = placeOf(), release = slowFetch();
    latestOf.set(m as unknown as MLMap, { place, theme: on, modules: [] });
    const call = setSceneTrees(m as unknown as MLMap, place, on);
    // The next step has no trees: its chain does not even call setSceneTrees (no layer yet), only the props change.
    latestOf.set(m as unknown as MLMap, { place, theme: off, modules: [] });
    release();
    await call;
    expect(m.added).toEqual([]);
  });

  it('a newer call while the first is loading: the layer is added once, by the newer', async () => {
    const m = fakeMap(), place = placeOf(), release = slowFetch();
    latestOf.set(m as unknown as MLMap, { place, theme: on, modules: [] });
    const a = setSceneTrees(m as unknown as MLMap, place, on);
    const b = setSceneTrees(m as unknown as MLMap, place, on);
    release();
    await Promise.all([a, b]);
    expect(m.added).toEqual(['three:scene-trees']);
  });

  it('one call alone draws, with or without the map\'s props known', async () => {
    for (const known of [true, false]) {
      const m = fakeMap(), place = placeOf(), release = slowFetch();
      if (known) latestOf.set(m as unknown as MLMap, { place, theme: on, modules: [] });
      const a = setSceneTrees(m as unknown as MLMap, place, on);
      release();
      await a;
      expect(m.added).toEqual(['three:scene-trees']);
    }
  });
});
