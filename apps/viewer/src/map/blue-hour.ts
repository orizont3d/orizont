// The blue hour on the map (core/blue-hour.ts): the buildings' parts above the height that still sees the sun, drawn
// again in the warm light over the city's own extrusion (base = that height, top = the building's), recomputed with
// the clock. Off unless fx.blueHour is on.
import type { Map as MLMap } from 'maplibre-gl';
import { sunlitAbove } from '../core/blue-hour';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';

const LAYER = 'fx:blue-hour';

/** `drawnByVolumes`: the realistic facade (three/volumes-layer.ts) lights the tops itself; this extrusion
 *  would fight it on the same surface, so it is not drawn then. */
export function setBlueHour(m: MLMap, place: Place, theme: Theme, altitudeDeg: number, drawnByVolumes = false) {
  const look = fxOf(theme).blueHour;
  const source = `${place.id}/buildings`;
  const above = look.enabled && !drawnByVolumes ? sunlitAbove(altitudeDeg, look.maxDepth) : null;
  if (above === null || above === 0 || !m.getSource(source)) { if (m.getLayer(LAYER)) m.removeLayer(LAYER); return; }
  const filter = ['>', ['coalesce', ['get', 'h'], 0], above] as never;
  if (!m.getLayer(LAYER)) {
    m.addLayer({ id: LAYER, type: 'fill-extrusion', source, 'source-layer': 'buildings', filter,
      paint: { 'fill-extrusion-color': look.color, 'fill-extrusion-base': above, 'fill-extrusion-height': ['+', ['get', 'h'], 0.3] as never, 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false } },
      // Under the lit windows when they are there (an extrusion drawn over them hides them: they write no depth).
      m.getLayer('three:city') ? 'three:city' : undefined);
  } else {
    m.setFilter(LAYER, filter);
    m.setPaintProperty(LAYER, 'fill-extrusion-base', above);
    m.setPaintProperty(LAYER, 'fill-extrusion-color', look.color);
  }
}
