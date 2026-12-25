// Two precision layers for the Story and the app (steps out of the clip), from the pipeline step stereo70-precision
// (PROJ): the circle where Stereo 70 has no scale error (k = 1, about 200 km round its center; inside the plane draws
// a little small, outside a little large) and the residual of the web map turned to the grid at 1 to 10 km from the
// city, each arrow drawn x100 (the step's text says so). No figures on the map: they are in the step's text, from the
// manifest.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';

const CIRCLE_SRC = 'fx:s70-k1', CIRCLE = 'fx:s70-k1-line', ORIGIN = 'fx:s70-k1-origin', ERR_SRC = 'fx:s70-err', ERR = 'fx:s70-err-lines', ERR_AT = 'fx:s70-err-points';
const SIENNA = '#a0522d';

export function setStereo70Precision(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).stereo70Precision, ink = theme.palette.ink;
  const drop = (layers: string[], src: string) => { for (const id of layers) if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(src)) m.removeSource(src); };
  if (!look.circle) drop([CIRCLE, ORIGIN], CIRCLE_SRC);
  else if (!m.getSource(CIRCLE_SRC)) {
    m.addSource(CIRCLE_SRC, { type: 'geojson', data: dataUrl(`data/${place.id}/stereo70-k1-circle.geojson`) });
    m.addLayer({ id: CIRCLE, type: 'line', source: CIRCLE_SRC, filter: ['==', ['get', 'kind'], 'k1'], paint: { 'line-color': SIENNA, 'line-width': 1.6, 'line-dasharray': [4, 3] } }, before);
    m.addLayer({ id: ORIGIN, type: 'circle', source: CIRCLE_SRC, filter: ['==', ['get', 'kind'], 'origin'], paint: { 'circle-radius': 4, 'circle-color': ink, 'circle-stroke-color': theme.palette.bg, 'circle-stroke-width': 1.5 } }, before);
  }
  if (!look.errors) drop([ERR, ERR_AT], ERR_SRC);
  else if (!m.getSource(ERR_SRC)) {
    m.addSource(ERR_SRC, { type: 'geojson', data: dataUrl(`data/${place.id}/stereo70-web-error.geojson`) });
    m.addLayer({ id: ERR, type: 'line', source: ERR_SRC, layout: { 'line-cap': 'round' }, paint: { 'line-color': SIENNA, 'line-width': 2 } }, before);
    m.addLayer({ id: ERR_AT, type: 'circle', source: ERR_SRC, paint: { 'circle-radius': 2.5, 'circle-color': ink } }, before);
  }
}
