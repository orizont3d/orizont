// The ground's natural tones (core/ground-tones.ts) on a map: two fills from the basemap's own vector source (land
// use, then land cover over it) right above the background, the background, the park layers and the hillshade
// recoloured; every recoloured paint remembered and put back when the look is off.
import type { Map as MLMap } from 'maplibre-gl';
import { groundTonesLook, landcoverColour, landuseColour, LANDCOVER_CLASSES } from '../core/ground-tones';

export const GROUND_LANDUSE = 'fx:ground-landuse', GROUND_LANDCOVER = 'fx:ground-landcover';
interface Kept { orig: unknown; set: unknown }
const kept = new WeakMap<MLMap, Map<string, Kept>>();

/** The basemap's vector source: the one its water or park layer draws from. */
function basemapSource(m: MLMap): string | null {
  for (const l of m.getStyle()?.layers ?? []) {
    const s = (l as { source?: string; 'source-layer'?: string }).source, sl = (l as { 'source-layer'?: string })['source-layer'];
    if (s && (sl === 'water' || sl === 'park' || sl === 'landcover' || sl === 'landuse') && m.getSource(s)?.type === 'vector') return s;
  }
  return null;
}

function paint(m: MLMap, id: string, prop: string, value: unknown, store: Map<string, Kept>) {
  if (!m.getLayer(id)) return;
  const key = `${id}|${prop}`, cur = m.getPaintProperty(id, prop as never), k = store.get(key);
  if (!k || JSON.stringify(cur) !== JSON.stringify(k.set)) store.set(key, { orig: cur, set: value });
  else k.set = value;
  m.setPaintProperty(id, prop as never, value as never);
}

export function setGroundTones(m: MLMap, theme: { fx?: unknown }) {
  const g = groundTonesLook(theme);
  const store = kept.get(m) ?? new Map<string, Kept>();
  kept.set(m, store);
  if (!g.enabled) {
    for (const id of [GROUND_LANDCOVER, GROUND_LANDUSE]) if (m.getLayer(id)) m.removeLayer(id);
    for (const [key, k] of store) {
      const [id, prop] = key.split('|');
      if (m.getLayer(id) && JSON.stringify(m.getPaintProperty(id, prop as never)) === JSON.stringify(k.set)) m.setPaintProperty(id, prop as never, k.orig as never);
    }
    store.clear();
    return;
  }
  const layers = m.getStyle()?.layers ?? [];
  const src = basemapSource(m);
  const bg = layers.find((l) => l.type === 'background');
  if (bg) paint(m, bg.id, 'background-color', g.ground, store);
  // Right above the background: under the water, the roads and the buildings.
  const above = layers[layers.findIndex((l) => l.type === 'background') + 1]?.id;
  if (src) {
    if (!m.getLayer(GROUND_LANDUSE)) m.addLayer({ id: GROUND_LANDUSE, type: 'fill', source: src, 'source-layer': 'landuse', paint: { 'fill-color': landuseColour(g) as never, 'fill-opacity': g.opacity, 'fill-antialias': false } }, above);
    else { m.setPaintProperty(GROUND_LANDUSE, 'fill-color', landuseColour(g) as never); m.setPaintProperty(GROUND_LANDUSE, 'fill-opacity', g.opacity); }
    if (!m.getLayer(GROUND_LANDCOVER)) m.addLayer({ id: GROUND_LANDCOVER, type: 'fill', source: src, 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', LANDCOVER_CLASSES]], paint: { 'fill-color': landcoverColour(g) as never, 'fill-opacity': g.opacity, 'fill-antialias': false } }, m.getLayer(GROUND_LANDUSE) ? layers[layers.findIndex((l) => l.id === above)]?.id : above);
    else { m.setPaintProperty(GROUND_LANDCOVER, 'fill-color', landcoverColour(g) as never); m.setPaintProperty(GROUND_LANDCOVER, 'fill-opacity', g.opacity); }
  }
  // The basemap's own land layers (positron's grey fills) take the same tones, so nothing pale shows through.
  for (const l of layers) {
    if (l.type !== 'fill' || l.id.startsWith('fx:') || l.id.startsWith('od:')) continue;
    const sl = (l as { 'source-layer'?: string })['source-layer'];
    if (sl === 'park') paint(m, l.id, 'fill-color', g.park, store);
    else if (sl === 'landcover') paint(m, l.id, 'fill-color', landcoverColour(g), store);
    else if (sl === 'landuse') paint(m, l.id, 'fill-color', landuseColour(g), store);
  }
  for (const l of layers) if (l.type === 'hillshade') {
    if (g.shadow) paint(m, l.id, 'hillshade-shadow-color', g.shadow, store);
    if (g.highlight) paint(m, l.id, 'hillshade-highlight-color', g.highlight, store);
    if (g.accent) paint(m, l.id, 'hillshade-accent-color', g.accent, store);
  }
}
