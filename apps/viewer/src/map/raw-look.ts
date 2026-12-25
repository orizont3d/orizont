// The raw look of the split export: the same frame with the data alone, flat and grey, next to the finished map.
// The module layers (od:*) take one colour, the base map and the effects (fx:*, three:*) are hidden, the
// background goes dark; `rawLook(m, null)` puts everything back as it was.
import type { Map as MLMap } from 'maplibre-gl';

type Saved = { paint: [string, string, unknown][]; hidden: string[] };
const saved = new WeakMap<MLMap, Saved>();

const COLOR_PROPS: Record<string, string[]> = {
  fill: ['fill-color', 'fill-outline-color'], line: ['line-color'], circle: ['circle-color', 'circle-stroke-color'],
  'fill-extrusion': ['fill-extrusion-color'], symbol: ['text-color', 'icon-color'], heatmap: [], raster: [], hillshade: [], background: ['background-color'],
};

/** On with a colour, off with null. */
export function rawLook(m: MLMap, color: string | null, background = '#101317') {
  const style = m.getStyle();
  if (!style) return;
  const was = saved.get(m);
  if (!color) {
    if (!was) return;
    for (const [id, prop, value] of was.paint) if (m.getLayer(id)) m.setPaintProperty(id, prop as never, value as never);
    for (const id of was.hidden) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'visible');
    saved.delete(m);
    return;
  }
  if (was) return;
  const s: Saved = { paint: [], hidden: [] };
  const set = (id: string, prop: string, value: unknown) => { s.paint.push([id, prop, m.getPaintProperty(id, prop as never)]); m.setPaintProperty(id, prop as never, value as never); };
  // The layer order, not the style's list: it has the custom (Three.js) layers too.
  for (const id of m.getLayersOrder()) {
    const layer = m.getLayer(id);
    if (!layer) continue;
    const l = { id, type: layer.type as string };
    const visible = m.getLayoutProperty(id, 'visibility') !== 'none';
    if (l.type === 'background') { set(l.id, 'background-color', background); continue; }
    if (l.id.startsWith('od:') && l.type !== 'raster' && l.type !== 'hillshade' && l.type !== 'heatmap') {
      for (const p of COLOR_PROPS[l.type] ?? []) set(l.id, p, color);
      if (l.type === 'fill-extrusion') set(l.id, 'fill-extrusion-vertical-gradient', false);
      continue;
    }
    if (visible) { s.hidden.push(l.id); m.setLayoutProperty(l.id, 'visibility', 'none'); }
  }
  saved.set(m, s);
}
