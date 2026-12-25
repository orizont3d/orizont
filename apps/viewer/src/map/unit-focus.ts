// The map's side: the place's neighbourhood outlines (loaded on a chart of neighbourhoods), an invisible fill to
// hover them, a line lighting the one in focus and its name beside it (core/unit-focus.ts).: all of it only
// while such a chart is on screen; dropped, with its handlers, when the last one goes.
import type { Map as MLMap, MapLayerMouseEvent } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { focusUnit } from '../core/unit-focus';

const SRC = 'fx:unit-focus', HIT = 'fx:unit-focus-hit', LINE = 'fx:unit-focus-line', NAME = 'fx:unit-focus-name';
const ready = new WeakMap<MLMap, string>();
const handlers = new WeakMap<MLMap, { move: (e: MapLayerMouseEvent) => void; leave: () => void }>();

/** The outlines, their hover and their name off the map (no chart of neighbourhoods is shown any more). */
export function dropUnits(m: MLMap) {
  const h = handlers.get(m);
  if (h) { m.off('mousemove', HIT, h.move); m.off('mouseleave', HIT, h.leave); handlers.delete(m); }
  if (!m.getStyle()) return;
  for (const id of [NAME, LINE, HIT]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
  ready.delete(m);
}

export async function ensureUnits(m: MLMap, place: Place, color: string) {
  const url = place.sources.subunits?.url;
  if (!url || !m.getStyle() || (ready.get(m) === place.id && m.getSource(SRC))) return;
  ready.set(m, place.id);
  const fc = await fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!fc || !m.getStyle() || ready.get(m) !== place.id) { if (ready.get(m) === place.id) ready.delete(m); return; }
  const keep = place.id;
  dropUnits(m);
  ready.set(m, keep);
  m.addSource(SRC, { type: 'geojson', data: fc });
  m.addLayer({ id: HIT, type: 'fill', source: SRC, paint: { 'fill-color': color, 'fill-opacity': ['case', ['boolean', ['feature-state', 'on'], false], 0.18, 0] } });
  m.addLayer({ id: LINE, type: 'line', source: SRC, filter: ['==', ['get', 'name'], ''], paint: { 'line-color': color, 'line-width': 3 } });
  // The name of the one in focus, so it is clear what the outline is.
  m.addLayer({ id: NAME, type: 'symbol', source: SRC, filter: ['==', ['get', 'name'], ''],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-allow-overlap': true, 'symbol-placement': 'point' },
    paint: { 'text-color': color, 'text-halo-color': 'rgba(0, 0, 0, 0.75)', 'text-halo-width': 1.6 } });
  const h = { move: (e: MapLayerMouseEvent) => focusUnit(String(e.features?.[0]?.properties?.name ?? '') || null), leave: () => focusUnit(null) };
  handlers.set(m, h);
  m.on('mousemove', HIT, h.move);
  m.on('mouseleave', HIT, h.leave);
}

export function showUnit(m: MLMap, name: string | null) {
  if (!m.getLayer(LINE)) return;
  m.setFilter(LINE, ['==', ['get', 'name'], name ?? '']);
  if (m.getLayer(NAME)) m.setFilter(NAME, ['==', ['get', 'name'], name ?? '']);
  m.setPaintProperty(HIT, 'fill-opacity', ['case', ['==', ['get', 'name'], name ?? ''], 0.18, 0]);
}
