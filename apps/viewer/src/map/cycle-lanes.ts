// The cycle lanes OpenStreetMap maps on the
// carriageway (pipeline/sources/cyclelanes_osm.py, one line per side with its offset in metres), painted green from
// zoom 16 (fx.cycleLanes), on the road under the buildings. Only what is mapped.
import type { ExpressionSpecification, Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { addSource } from './style-layers';

const ID = 'fx:cycle-lanes';

/** Metres to pixels at the zoom, for a lane `lat` degrees north (512 px tiles). Pure. */
export const pxPerMetre = (zoom: number, lat: number) => (512 * 2 ** zoom) / (40075016.686 * Math.cos((lat * Math.PI) / 180));

/** The layer (pure): the line's offset and width in metres turned to pixels along the zoom. */
export function cycleLaneLayer(source: string, color: string, lat: number, widthM = 1.5) {
  const k16 = pxPerMetre(16, lat), k22 = pxPerMetre(22, lat);
  const metres = (m: unknown, k: number) => ['*', m, k];
  return {
    id: ID, type: 'line' as const, source, minzoom: 16,
    layout: { 'line-cap': 'butt' as const },
    paint: {
      'line-color': color, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 16, 0, 16.5, 0.85] as unknown as ExpressionSpecification,
      'line-width': ['interpolate', ['exponential', 2], ['zoom'], 16, widthM * k16, 22, widthM * k22] as unknown as ExpressionSpecification,
      'line-offset': ['interpolate', ['exponential', 2], ['zoom'], 16, metres(['get', 'offset'], k16), 22, metres(['get', 'offset'], k22)] as unknown as ExpressionSpecification,
    },
  };
}

export function setCycleLanes(m: MLMap, place: Place, theme: Theme) {
  const look = fxOf(theme).cycleLanes;
  if (m.getLayer(ID)) m.removeLayer(ID);
  const src = place.sources.cyclelanes;
  if (!look.enabled || !src) return;
  addSource(m, place, 'cyclelanes');
  const firstSymbol = m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  if (!m.getSource(`${place.id}/cyclelanes`)) return;
  m.addLayer(cycleLaneLayer(`${place.id}/cyclelanes`, look.color, place.center[1]) as never, firstSymbol);
}
