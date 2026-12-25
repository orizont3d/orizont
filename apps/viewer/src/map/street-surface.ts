// The street as a material at street level (core/street-surface.ts, three/street-surface-layer.ts),
// while fx.streetSurface is on. The layer goes just under the basemap street's paint (fx:street:centre:*), so the
// OSM zebras and everything added later are drawn over it; the basemap's lane, edge and centre lines fade out where
// the surface fades in (it draws them itself, box-filtered), and come back with the same opacity when it goes.
import type { ExpressionSpecification, Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { vectorSource } from './streets';

export const streetSurfaceOf = new WeakMap<MLMap, import('../three/street-surface-layer').StreetSurfaceLayer>();
const ID = 'three:street-surface';
const PAINT = /^fx:street:(centre|lane|edge):/;
const kept = new WeakMap<MLMap, Map<string, unknown>>();

/** The basemap paint's opacity with a fade to 0 over the half zoom before `from` (camera-only, set once). */
export function paintUntil(base: unknown, from: number): ExpressionSpecification {
  const f = Math.max(17.6, from);
  // The opacity it reaches at zoom 17 (streetLayers: interpolate 16 -> 0, 17 -> markingOpacity), else a number.
  const top = Array.isArray(base) && base[0] === 'interpolate' ? Number(base[base.length - 1]) : typeof base === 'number' ? base : 0.9;
  return ['interpolate', ['linear'], ['zoom'], 16, 0, 17, top, f - 0.5, top, f, 0] as unknown as ExpressionSpecification;
}

function hidePaint(m: MLMap, from: number) {
  const store = kept.get(m) ?? new Map<string, unknown>();
  for (const l of m.getStyle().layers) {
    if (!PAINT.test(l.id)) continue;
    if (!store.has(l.id)) store.set(l.id, m.getPaintProperty(l.id, 'line-opacity'));
    // Set only when it changes (a paint property set again rebuilds the tiles' buckets).
    const want = paintUntil(store.get(l.id), from);
    if (JSON.stringify(m.getPaintProperty(l.id, 'line-opacity')) !== JSON.stringify(want)) m.setPaintProperty(l.id, 'line-opacity', want);
  }
  kept.set(m, store);
}

function restorePaint(m: MLMap) {
  const store = kept.get(m);
  if (!store) return;
  for (const [id, v] of store) if (m.getLayer(id)) m.setPaintProperty(id, 'line-opacity', v as never);
  kept.delete(m);
}

export async function setStreetSurface(m: MLMap, theme: Theme, fallbackBefore?: string) {
  const look = fxOf(theme).streetSurface;
  const has = streetSurfaceOf.get(m);
  if (!look?.enabled) { if (m.getLayer(ID)) m.removeLayer(ID); streetSurfaceOf.delete(m); restorePaint(m); return; }
  const source = vectorSource(m);
  if (!source) return;
  const before = m.getStyle().layers.find((l) => PAINT.test(l.id))?.id ?? fallbackBefore;
  hidePaint(m, look.fromZoom);
  const max = fxOf(theme).realismMax;
  if (has) { has.setLook(look); has.setMax(max); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const { StreetSurfaceLayer } = await import('../three/street-surface-layer');
  if (streetSurfaceOf.get(m) || !m.getStyle()) return;
  const layer = new StreetSurfaceLayer(source, look);
  layer.setMax(max);
  m.addLayer(layer, before);
  streetSurfaceOf.set(m, layer);
}
