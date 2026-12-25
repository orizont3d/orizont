// The map's side of core/green-dots.ts: the green polygons light up as the unit chart's dots land on them. A data-driven paint on each polygon's `rank`
// (the order the dots fly in, pipeline step green-years): full for the first n landed, 0 for the rest, a soft edge of LAND_WINDOW polygons. Paint only (no filter), so no tile is rebuilt.
import type { Map as MLMap } from 'maplibre-gl';
import { LAND_WINDOW, onLanded } from '../core/green-dots';

const BASE: Record<string, { prop: string; base: number }> = { 'od:osm-verde-fill': { prop: 'fill-opacity', base: 0.75 }, 'od:osm-verde-contur': { prop: 'line-opacity', base: 1 } };
export const landedOpacity = (base: number, n: number) => ['*', base, ['min', 1, ['max', 0, ['/', ['-', n, ['get', 'rank']], LAND_WINDOW]]]];
export function wireGreenDots(m: MLMap) {
  // The layers are added a moment after the value is set, so the value is
  // applied again whenever the style changes (a module's layers added): they start hidden, never at their full default.
  let last: number | null = null;
  const apply = () => {
    if (!m.getStyle()) return;
    for (const [id, { prop, base }] of Object.entries(BASE)) {
      if (!m.getLayer(id)) continue;
      const want = last === null ? base : landedOpacity(base, last);
      // No paint transition, or MapLibre's 300 ms slide from the layer's full default
      // to 0 shows them for a moment when the layer is added
      if (JSON.stringify(m.getPaintProperty(id, prop as never)) !== JSON.stringify(want)) { m.setPaintProperty(id, `${prop}-transition` as never, { duration: 0, delay: 0 } as never); m.setPaintProperty(id, prop as never, want as never); }   // no loop: styledata fires on every change
    }
  };
  onLanded((n) => { last = n; apply(); });
  m.on('styledata', apply);
}
