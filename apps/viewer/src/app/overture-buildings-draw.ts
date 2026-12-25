// Draws the Overture footprints OpenStreetMap does not have (core/overture-buildings.ts) on a point's map, from map zoom 14, over the
// base map's own OSM buildings. One vector source (our mirror of Overture's file, read by range requests like every PMTiles file) and
// one extrusion layer; nothing is drawn, nor asked, while the layer is not served (`overtureResolution` is then null).
import type { Map as MLMap } from 'maplibre-gl';
import { treaptaLook } from '../core/layer-cascade/resolve';
import type { PlanetResolution } from '../core/layer-cascade/planet';
import { OVERTURE_BUILDINGS_LAYER, OVERTURE_HEIGHT_EXPR, OVERTURE_NOT_OSM_FILTER, OVERTURE_SOURCE_LAYER } from '../core/overture-buildings';

export const OVB = 'loc:overture-buildings';
export type PlanetShown = Extract<PlanetResolution, { source: 'planet' }>;
export const overtureResolution = (layers: PlanetResolution[]): PlanetShown | null => {
  const r = layers.find((x) => x.layer === OVERTURE_BUILDINGS_LAYER);
  return r && r.source === 'planet' ? r : null;
};

export function drawOvertureBuildings(m: MLMap, r: PlanetShown | null): void {
  if (!m.getStyle()) return;
  if (!r) {
    if (m.getLayer(`${OVB}-fill`)) m.removeLayer(`${OVB}-fill`);
    if (m.getSource(OVB)) m.removeSource(OVB);
    return;
  }
  // a new style keeps the source (map/clip-plan.ts carryOwn) and drops the layer: the layer is put back on its own
  if (!m.getSource(OVB)) m.addSource(OVB, { type: 'vector', url: `pmtiles://${r.url}`, attribution: r.citation });
  if (m.getLayer(`${OVB}-fill`)) return;
  m.addLayer({
    id: `${OVB}-fill`, type: 'fill-extrusion', source: OVB, 'source-layer': r.sourceLayer ?? OVERTURE_SOURCE_LAYER, minzoom: r.minzoom ?? 14,
    filter: OVERTURE_NOT_OSM_FILTER as never,
    paint: {
      'fill-extrusion-height': OVERTURE_HEIGHT_EXPR as never,
      // a height known is a warmer grey than the 9 m stand-in, and the step's look (global) is its opacity
      'fill-extrusion-color': ['case', ['any', ['has', 'height'], ['has', 'num_floors']], '#9c8672', '#b3aca4'] as never,
      'fill-extrusion-opacity': treaptaLook(r.treapta).k,
    },
  });
}
