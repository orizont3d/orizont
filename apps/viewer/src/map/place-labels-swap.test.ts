// At a step or theme
// change the neighborhood label layers are removed and added again (MapView's look effect). MapLibre keeps a layer's
// birth paint as the prior of any paint set later and runs the style transition (300 ms) from it, so a layer born boxed
// and quieted right after showed the boxes on the first frames. The fake map below keeps that rule and records the calls.
import { describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { addSuburbBoxes, setSubunitLabels, suburbPaint } from './place-labels';

type Layer = { id: string; birth: Record<string, unknown>; paint: Record<string, unknown>; layout: Record<string, unknown> };

/** A map that records every call and, at each `render`, what the frame shows: a paint changed after birth without a
 *  zero transition shows its birth value on that frame (MapLibre 6.13 TransitioningPropertyValue). */
function fakeMap() {
  const layers = new Map<string, Layer>();
  const order: string[] = [];
  const calls: string[] = [];
  const fading = new Map<string, Set<string>>();
  const m = {
    getStyle: () => ({ sources: { openmaptiles: { type: 'vector' } }, layers: order.map((id) => ({ id, type: 'symbol' })) }),
    getLayer: (id: string) => layers.get(id),
    getSource: () => undefined,
    addSource: (id: string) => calls.push(`addSource ${id}`),
    hasImage: () => true,
    setFilter: () => {},
    moveLayer: (id: string) => calls.push(`moveLayer ${id}`),
    setLayerZoomRange: () => {},
    removeLayer: (id: string) => { calls.push(`removeLayer ${id}`); layers.delete(id); order.splice(order.indexOf(id), 1); fading.delete(id); },
    addLayer: (spec: { id: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> }) => {
      calls.push(`addLayer ${spec.id}`);
      layers.set(spec.id, { id: spec.id, birth: { ...spec.paint }, paint: { ...spec.paint }, layout: { ...spec.layout } });
      order.push(spec.id);
    },
    setPaintProperty: (id: string, k: string, v: unknown) => {
      const l = layers.get(id)!;
      if (JSON.stringify(l.paint[k]) === JSON.stringify(v)) return;
      calls.push(`setPaintProperty ${id} ${k}`);
      l.paint[k] = v;
      const t = l.paint[`${k}-transition`] as { duration?: number; delay?: number } | undefined;
      if (!(t && !t.duration && !t.delay)) { if (!fading.has(id)) fading.set(id, new Set()); fading.get(id)!.add(k); }
    },
    setLayoutProperty: (id: string, k: string, v: unknown) => { calls.push(`setLayoutProperty ${id} ${k} ${String(v)}`); layers.get(id)!.layout[k] = v; },
    /** The first frame: each layer as drawn (a fading paint at its prior, the birth value). */
    render: () => {
      calls.push('render');
      const out: Record<string, { visible: boolean; paint: Record<string, unknown> }> = {};
      for (const l of layers.values()) {
        const paint = { ...l.paint };
        for (const k of fading.get(l.id) ?? []) paint[k] = l.birth[k];
        out[l.id] = { visible: l.layout.visibility !== 'none', paint };
      }
      return out;
    },
  };
  return { m: m as unknown as MLMap & { render: typeof m.render }, calls };
}

const theme = (id: string, bg: string, labels: Record<string, unknown> = {}) => ({
  id, mode: 'light', palette: { bg, ink: '#161616', accent: '#D55E00' }, ui: { 'text-primary': '#161616' },
  fx: { labels: { size: 11, letterSpacing: 0.12, boxes: false, color: '#8A8378', ...labels } },
}) as unknown as Theme;
const manga = theme('manga', '#F6F1E7');
const iarna = (names: boolean) => theme('manga-iarna', '#EDF0F0', { names });
const place = { id: 'cluj' } as unknown as Place;
const names: FeatureCollection = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Gheorgheni', value: '', rank: 1 }, geometry: { type: 'Point', coordinates: [23.62, 46.77] } }] };

/** MapView's look effect at a step change: the label layers go and come back in the new look. */
function stepChange(m: MLMap, t: Theme, labels?: FeatureCollection) {
  for (const id of ['fx:suburb', 'fx:subunit']) if (m.getLayer(id)) m.removeLayer(id);
  addSuburbBoxes(m, t);
  setSubunitLabels(m, place, t, labels);
}

// The quiet names at 70 %, a thin white halo on a light theme
const quiet = { 'text-color': '#8A8378', 'icon-opacity': 0, 'text-halo-width': 1, 'text-opacity': 0.7 };

describe('the quiet neighborhood names at a theme change', () => {
  it('are born quiet: no boxed or dark paint on the first frame after the change (s9 manga-iarna -> s10 manga)', () => {
    const { m, calls } = fakeMap();
    stepChange(m, iarna(false));
    m.render();
    stepChange(m, manga);
    const at = calls.length;
    const frame = m.render();
    // no frame between the new layer and its look: nothing but the render after the change
    expect(calls.slice(calls.lastIndexOf('addLayer fx:suburb'), at)).not.toContain('render');
    expect(frame['fx:suburb'].paint).toMatchObject({ ...quiet, 'text-halo-color': '#ffffff' });
  });

  it('the place names (fx:subunit) too, with the thin white halo', () => {
    const { m } = fakeMap();
    stepChange(m, iarna(false), names);
    m.render();
    stepChange(m, manga, names);
    const frame = m.render();
    expect(frame['fx:subunit'].visible).toBe(true);
    expect(frame['fx:subunit'].paint).toMatchObject({ ...quiet, 'text-halo-color': '#ffffff' });
    expect(frame['fx:suburb'].visible).toBe(false);
  });

  it('a step with names off has them hidden from its first frame (the season steps)', () => {
    const { m } = fakeMap();
    stepChange(m, manga, names);
    m.render();
    stepChange(m, iarna(false), names);
    const frame = m.render();
    expect(frame['fx:suburb'].visible).toBe(false);
    expect(frame['fx:subunit']?.visible ?? false).toBe(false); // not added at all, or hidden
  });

  it('an in-place theme change (no re-creation) repaints the labels with no transition', () => {
    const { m } = fakeMap();
    stepChange(m, manga, names);
    m.render();
    setSubunitLabels(m, place, iarna(true), names);
    const frame = m.render();
    expect(frame['fx:suburb'].paint['text-halo-color']).toBe('#ffffff');
    expect(frame['fx:subunit'].paint['text-halo-color']).toBe('#ffffff');
  });

  it('a boxed theme keeps its boxes (the default look unchanged)', () => {
    const boxed = theme('civic', '#FFFFFF', { boxes: true, color: '' });
    expect(suburbPaint(boxed)).toMatchObject({ 'icon-opacity': 0.94, 'text-color': '#161616', 'text-halo-width': 0 });
  });
});
