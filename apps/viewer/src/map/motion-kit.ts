// The motion kit on the map (core/motion-kit): a field driving one layer's height or opacity on the clip's clock
// (`fx.motion.field`). The layer's own value is kept and multiplied by every feature's progress in the field (one
// expression for the whole layer, no feature state); when the field ends, or the step has none, the layer gets its
// own value back. Its color is never read nor set. The pattern of map/building-rise.ts.
import type { Map as MLMap } from 'maplibre-gl';
import { onMotionField, type FieldOnMap } from '../core/motion-kit/at';
import { trimGradient } from '../core/motion-kit/map-expr';
import type { TrimWindow } from '../core/motion-kit/trim';

/** The paint property a field drives on a layer of this type; null where MapLibre has none per feature (an
 *  extrusion's opacity is one number for the layer). */
export function fieldPaintProp(type: string, property: FieldOnMap['property']): string | null {
  if (property === 'height') return type === 'fill-extrusion' ? 'fill-extrusion-height' : null;
  return type === 'fill' ? 'fill-opacity' : type === 'line' ? 'line-opacity' : type === 'circle' ? 'circle-opacity' : null;
}

/** The layer's own value times the progress. A value that follows the zoom cannot be multiplied (MapLibre wants the
 *  zoom at the top of an expression): null, the layer is left alone. */
export function fieldPaint(own: unknown, progress: unknown, property: FieldOnMap['property']): unknown {
  if (own === undefined || own === null) return property === 'opacity' ? progress : null;
  if (JSON.stringify(own).includes('"zoom"')) return null;
  return ['*', property === 'height' ? ['max', 0.001, progress] : progress, own];
}

/** What the field needs of a map (MapLibre's Map has it). */
export interface FieldMap { getStyle(): unknown; getLayer(id: string): { type: string } | undefined; getPaintProperty(id: string, prop: string): unknown; setPaintProperty(id: string, prop: string, value: unknown): unknown }
const kept = new WeakMap<object, { id: string; prop: string; own: unknown }>();

/** Sets (or, with null, takes off) the field on the map. */
export function applyMotionField(m: FieldMap, f: FieldOnMap | null) {
  if (!m.getStyle()) return;
  const was = kept.get(m);
  const id = f ? [`od:${f.layer}`, f.layer].find((x) => m.getLayer(x)) : undefined;
  const prop = f && id ? fieldPaintProp(m.getLayer(id)!.type, f.property) : null;
  if (was && (was.id !== id || was.prop !== prop)) {
    if (m.getLayer(was.id)) m.setPaintProperty(was.id, was.prop, was.own);
    kept.delete(m);
  }
  if (!f || !id || !prop) return;
  let base = kept.get(m);
  if (!base) { base = { id, prop, own: m.getPaintProperty(id, prop) }; kept.set(m, base); }
  const value = fieldPaint(base.own, f.progress, f.property);
  if (value !== null) m.setPaintProperty(id, prop, value);
}

/** Registers the map: the clip sets the field frame by frame (core/motion-kit/at.ts setMotionField). */
export function wireMotionKit(m: MLMap) { onMotionField((f) => applyMotionField(m as unknown as FieldMap, f)); }

/** A line layer of the map drawing itself: its `line-gradient` shows only the trim window, in the line's own color.
 *  The layer's source must be GeoJSON with `lineMetrics: true`. */
export function applyTrimToLayer(m: Pick<FieldMap, 'getLayer' | 'setPaintProperty'>, layerId: string, w: TrimWindow, color: string) {
  if (m.getLayer(layerId)) m.setPaintProperty(layerId, 'line-gradient', trimGradient(w, color));
}
