import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { FX_FAMILIES } from '../core/fx-families';
import type { Theme } from '../core/types';
import { setWorldRelief, worldReliefOpacity, WORLD_RELIEF, WORLD_RELIEF_SRC } from './world-relief';

function fakeMap(layers: string[] = []) {
  const order = [...layers], sources = new Map<string, unknown>(), made = new Map<string, Record<string, unknown>>(), paint: unknown[][] = [];
  const m = {
    getLayer: (id: string) => (order.includes(id) ? { id } : undefined), getSource: (id: string) => sources.get(id),
    addSource: (id: string, s: unknown) => { sources.set(id, s); }, removeSource: (id: string) => { sources.delete(id); },
    addLayer: (l: { id: string }, before?: string) => { made.set(l.id, l as never); const i = before ? order.indexOf(before) : -1; if (i < 0) order.push(l.id); else order.splice(i, 0, l.id); },
    removeLayer: (id: string) => { order.splice(order.indexOf(id), 1); },
    setPaintProperty: (...a: unknown[]) => { paint.push(a); }, setLayerZoomRange: () => {},
  };
  return { m: m as unknown as MLMap, order, sources, made, paint };
}
const theme = (fx: Record<string, unknown>) => ({ fx }) as unknown as Theme;

describe('the world\'s shaded relief on the map\'s globe', () => {
  it('is off by default, with its family in the panel', () => {
    expect(fxOf(theme({})).worldRelief).toMatchObject({ enabled: false, src: 'data/world/relief-topo.pmtiles', opacity: 1 });
    expect(FX_FAMILIES.some((f) => f.id === 'worldRelief')).toBe(true);
    const { m, order, sources } = fakeMap(['bg', 'labels']);
    setWorldRelief(m, theme({}), 'labels');
    expect(order).toEqual(['bg', 'labels']); expect(sources.size).toBe(0);
  });
  it('fades out with the zoom: in full on the globe, gone before the sheet', () => {
    const look = fxOf(theme({ worldRelief: { enabled: true } })).worldRelief;
    expect(worldReliefOpacity(look)).toEqual(['interpolate', ['linear'], ['zoom'], 3, 1, 5.6, 0]);
    expect(look.fadeFrom).toBeGreaterThan(1.95 + 0.5);
    expect(look.fadeTo).toBeLessThan(5.8);             // the way down ends at 5.8: gone by then
    expect(worldReliefOpacity({ opacity: 2, fadeFrom: 4, fadeTo: 3 })).toEqual(['interpolate', ['linear'], ['zoom'], 4, 1, 4.1, 0]);
  });
  it('is one raster layer from the tile pyramid, under the graticule and the labels, and leaves when the step is over', () => {
    const on = theme({ worldRelief: { enabled: true } });
    const a = fakeMap(['bg', 'hillshade', 'labels']);
    setWorldRelief(a.m, on, 'labels');
    expect(a.order).toEqual(['bg', 'hillshade', WORLD_RELIEF, 'labels']);
    expect(a.sources.get(WORLD_RELIEF_SRC)).toMatchObject({ type: 'raster', tileSize: 512 });
    expect(String((a.sources.get(WORLD_RELIEF_SRC) as { url: string }).url)).toMatch(/^pmtiles:\/\/.*relief-topo\.pmtiles$/);
    expect(a.made.get(WORLD_RELIEF)).toMatchObject({ type: 'raster', maxzoom: 5.6, paint: { 'raster-fade-duration': 0 } });
    setWorldRelief(a.m, on, 'labels'); // again: the same layer, its paint set
    expect(a.order.filter((id) => id === WORLD_RELIEF)).toHaveLength(1); expect(a.paint).toHaveLength(1);
    const b = fakeMap(['bg', 'fx:graticule-cross-lines', 'fx:graticule-lines', 'labels']);
    setWorldRelief(b.m, on, 'labels');
    expect(b.order).toEqual(['bg', WORLD_RELIEF, 'fx:graticule-cross-lines', 'fx:graticule-lines', 'labels']);
    setWorldRelief(a.m, theme({}), 'labels');
    expect(a.order).toEqual(['bg', 'hillshade', 'labels']); expect(a.sources.size).toBe(0);
  });
});
