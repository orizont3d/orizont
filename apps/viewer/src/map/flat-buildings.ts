// The basemap's flat building footprints in a step's own color (fx.flatBuildings), without changing the theme (the
// Stereo 70 step keeps the sheet's ink). Every fill layer of the style whose id starts with "building" takes the
// color and opacity; off = the theme's own paint back.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';

const saved = new WeakMap<MLMap, Map<string, [unknown, unknown]>>();

export function setFlatBuildings(m: MLMap, theme: Theme) {
  const look = fxOf(theme).flatBuildings;
  const layers = (m.getStyle()?.layers ?? []).filter((l) => l.type === 'fill' && /^building/.test(l.id));
  let keep = saved.get(m);
  if (!keep) { keep = new Map(); saved.set(m, keep); }
  for (const l of layers) {
    if (!keep.has(l.id)) keep.set(l.id, [m.getPaintProperty(l.id, 'fill-color'), m.getPaintProperty(l.id, 'fill-opacity')]);
    const [c0, o0] = keep.get(l.id)!;
    m.setPaintProperty(l.id, 'fill-color', (look.enabled && look.color ? look.color : c0) as never);
    m.setPaintProperty(l.id, 'fill-opacity', (look.enabled ? look.opacity : o0) as never);
  }
}
