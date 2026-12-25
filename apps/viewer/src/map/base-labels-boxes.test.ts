// The map's label
// dimming (map/base-labels.ts) kept the first box opacity it met on a name layer and put it back on every style change.
// A tab that had shown a boxed theme first kept its boxes on the quiet one; a fresh export never showed them.
import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { wireBaseLabels } from './base-labels';
import { labelIconOf, quietSuburb, setSubunitLabels } from './place-labels';

function fakeMap() {
  const layers = new Map<string, { paint: Record<string, unknown>; layout: Record<string, unknown> }>();
  const on: (() => void)[] = [];
  const style = () => on.forEach((f) => f());
  const m = {
    getStyle: () => ({ sources: {}, layers: [...layers.keys()].map((id) => ({ id, type: 'symbol' })) }),
    getLayer: (id: string) => layers.get(id),
    getSource: () => ({ setData: () => {} }),
    addSource: () => {},
    hasImage: () => true,
    addImage: () => {},
    moveLayer: () => {},
    setFilter: () => {},
    setLayerZoomRange: () => {},
    addLayer: (spec: { id: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> }) => { layers.set(spec.id, { paint: { ...spec.paint }, layout: { ...spec.layout } }); style(); },
    getPaintProperty: (id: string, k: string) => layers.get(id)?.paint[k],
    setPaintProperty: (id: string, k: string, v: unknown) => { layers.get(id)!.paint[k] = v; if (!k.endsWith('-transition')) style(); },
    getLayoutProperty: (id: string, k: string) => layers.get(id)?.layout[k],
    setLayoutProperty: (id: string, k: string, v: unknown) => { layers.get(id)!.layout[k] = v; },
    on: (_: string, f: () => void) => { on.push(f); },
  };
  return { m: m as unknown as MLMap, layers, style };
}

const theme = (boxes: boolean): Theme => ({ id: boxes ? 'boxed' : 'quiet', palette: { bg: '#fff', ink: '#111', accent: '#c00' }, fx: { labels: { boxes, color: '#8A8378' } } } as unknown as Theme);
const place = { id: 'p' } as unknown as Place;
const names = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { name: 'Centru', rank: 1 }, geometry: { type: 'Point' as const, coordinates: [23.59, 46.77] } }] };

describe('the neighborhood names keep the box their theme asks for, through every style change', () => {
  it('a tab that showed boxes first shows none on a quiet theme', () => {
    const { m, layers, style } = fakeMap();
    wireBaseLabels(m);
    setSubunitLabels(m, place, theme(true), names);
    style();
    expect(layers.get('fx:subunit')!.paint['icon-opacity']).toBe(0.94);
    setSubunitLabels(m, place, theme(false), names);
    style(); style();
    expect(labelIconOf('fx:subunit')).toBe(0);
    expect(layers.get('fx:subunit')!.paint['icon-opacity']).toBe(0);
  });

  it('the base map suburb names too', () => {
    const { m, layers, style } = fakeMap();
    (m as unknown as { addLayer: (s: unknown) => void }).addLayer({ id: 'fx:suburb', paint: { 'icon-opacity': 0.94 }, layout: {} });
    wireBaseLabels(m);
    style();
    quietSuburb(m, theme(false));
    style();
    expect(layers.get('fx:suburb')!.paint['icon-opacity']).toBe(0);
    quietSuburb(m, theme(true));
    style();
    expect(layers.get('fx:suburb')!.paint['icon-opacity']).toBe(0.94);
  });
});
