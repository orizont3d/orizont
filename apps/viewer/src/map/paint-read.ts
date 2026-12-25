// A layer's live paint read without a throw. MapLibre throws for a paint property its layer's type does not have
// (`getPaintProperty('od:copaci', 'fill-extrusion-color')` on a circle layer: "this._values[e] is undefined"), and the
// clip legend's check asked every colour property of every type, so the throw ended the clip's preparation and nothing
// of the overlay was drawn. Every reader the clip cards get (ui/ClipPreview.tsx, map/exporter.ts) goes through this
// one.
import type { Map as MLMap } from 'maplibre-gl';

type PaintMap = Pick<MLMap, 'getLayer' | 'getPaintProperty'>;

/** The paint properties' prefixes of the layer types whose properties all start with their type (a symbol layer's are
 *  `icon-*` and `text-*`). `fill-*` excludes `fill-extrusion-*`. */
const PREFIX: Record<string, (prop: string) => boolean> = {
  fill: (p) => p.startsWith('fill-') && !p.startsWith('fill-extrusion-'),
  'fill-extrusion': (p) => p.startsWith('fill-extrusion-'),
  line: (p) => p.startsWith('line-'),
  circle: (p) => p.startsWith('circle-'),
  heatmap: (p) => p.startsWith('heatmap-'),
  raster: (p) => p.startsWith('raster-'),
  hillshade: (p) => p.startsWith('hillshade-'),
  background: (p) => p.startsWith('background-'),
  'color-relief': (p) => p.startsWith('color-relief-'),
  symbol: (p) => p.startsWith('icon-') || p.startsWith('text-'),
};

/** Whether `prop` can be a paint property of a layer of `type` (unknown types: yes, MapLibre decides). */
export function paintFits(type: string, prop: string): boolean {
  const fits = PREFIX[type];
  return fits ? fits(prop.replace(/-transition$/, '')) : true;
}

const warned = new Set<string>();
function warn(id: string, prop: string, why: unknown) {
  if (!import.meta.env.DEV) return;
  const key = `${id}|${prop}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`paint read skipped: ${id} ${prop}`, why);
}

/** The live value of a layer's paint property, or undefined: no such layer, a property of another layer type, or any
 *  throw from MapLibre. Never throws. */
export function readPaint(m: PaintMap, id: string, prop: string): unknown {
  let layer: { type: string } | undefined;
  try { layer = m.getLayer(id) as { type: string } | undefined; } catch (e) { warn(id, prop, e); return undefined; }
  if (!layer) return undefined;
  if (!paintFits(layer.type, prop)) { warn(id, prop, `not a ${layer.type} property`); return undefined; }
  try { return m.getPaintProperty(id, prop as never); } catch (e) { warn(id, prop, e); return undefined; }
}

/** The clip cards' reader of a map's live paint (ui/clip-overlay/clip-cards.ts `paint`). */
export const paintReader = (m: PaintMap) => (id: string, prop: string) => readPaint(m, id, prop);
