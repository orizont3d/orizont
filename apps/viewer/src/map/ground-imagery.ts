// The orthophoto on the ground (core/ground-imagery.ts) on a map. The source and the layer are added ONCE (the
// source through addSource, so MapLibre's attribution line carries the place's exact credit while it is drawn);
// after that a step, a preset or the hour change only paint (setPaintProperty), never the style. Off: the layer
// is removed and the fills lifted over it go back where they were.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import { GROUND_IMAGERY_LAYER, groundImageryOrder, groundImageryPaint, groundImageryPlan, type GroundImageryLook } from '../core/ground-imagery';
import { addSource } from './style-layers';

/** The fills lifted over the photo, each with the layer it stood before (to put it back). */
const lifted = new WeakMap<MLMap, [string, string | undefined][]>();

export function setGroundImagery(m: MLMap, place: Place, theme: { fx?: unknown }) {
  const g = (fxOf(theme as Theme) as unknown as { groundImagery: GroundImageryLook }).groundImagery;
  const plan = groundImageryPlan(place, g);
  if (!plan) {
    if (m.getLayer(GROUND_IMAGERY_LAYER)) m.removeLayer(GROUND_IMAGERY_LAYER);
    for (const [id, before] of lifted.get(m) ?? []) if (m.getLayer(id)) m.moveLayer(id, before && m.getLayer(before) ? before : undefined);
    lifted.delete(m);
    return;
  }
  const paint = groundImageryPaint(g);
  if (m.getLayer(GROUND_IMAGERY_LAYER)) {
    for (const [k, v] of Object.entries(paint)) if (JSON.stringify(m.getPaintProperty(GROUND_IMAGERY_LAYER, k as never)) !== JSON.stringify(v)) m.setPaintProperty(GROUND_IMAGERY_LAYER, k as never, v as never);
    return;
  }
  addSource(m, place, plan.source);
  if (!m.getSource(plan.key)) return;
  const layers = (m.getStyle()?.layers ?? []) as { id: string; type: string; 'source-layer'?: string }[];
  const { before, lift } = groundImageryOrder(layers);
  m.addLayer({ id: GROUND_IMAGERY_LAYER, type: 'raster', source: plan.key, minzoom: g.minZoom, paint: paint as never }, before);
  const ids = layers.map((l) => l.id), back: [string, string | undefined][] = [];
  for (const id of lift) { back.push([id, ids[ids.indexOf(id) + 1]]); m.moveLayer(id, before); }
  lifted.set(m, back);
}
