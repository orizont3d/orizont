// The graticule on the map, from the globe down to the city, so the morph's lines go on after it dissolves: 15 deg on
// the globe, 5 deg and 1 deg regionally, 10' and 5' at the city (core/graticule-levels.ts), each level fading in with
// the zoom, the coarse lines kept a little thicker. Over the relief, under the labels and the buildings; no labels (no
// figures on the screen). On when fx.mapGraticule is on.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { GRATICULE_LEVELS, graticuleCrosses, graticuleLines } from '../core/graticule-levels';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:graticule', LINES = 'fx:graticule-lines', CROSS_SRC = 'fx:graticule-crosses', CROSSES = 'fx:graticule-cross-lines';

export function setGraticule(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).mapGraticule;
  if (!look.enabled) { for (const id of [LINES, CROSSES]) if (m.getLayer(id)) m.removeLayer(id); for (const id of [SRC, CROSS_SRC]) if (m.getSource(id)) m.removeSource(id); return; }
  const [lng, lat] = place.center;
  // The 10' and 5' box wide enough for the horizon
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: graticuleLines([lng - 6, lat - 4, lng + 6, lat + 4]) as never });
  const ink = look.color || theme.palette.ink;
  // On the step where Stereo 70 is the one full grid, the graticule only as crosses
  if (!m.getSource(CROSS_SRC)) m.addSource(CROSS_SRC, { type: 'geojson', data: graticuleCrosses([lng - 2, lat - 1.5, lng + 2, lat + 1.5]) as never });
  if (!m.getLayer(CROSSES)) m.addLayer({ id: CROSSES, type: 'line', source: CROSS_SRC, minzoom: 9, layout: { 'line-cap': 'butt' }, paint: { 'line-color': ink, 'line-width': look.widths[0], 'line-opacity': 0 } }, before);
  m.setPaintProperty(CROSSES, 'line-color', ink);
  m.setPaintProperty(CROSSES, 'line-opacity', look.crosses ? look.opacity : 0);
  // each level's opacity by the zoom: the coarsest always there, the others fading in over their window
  const opacity: unknown[] = ['interpolate', ['linear'], ['zoom']];
  const stops = [0, 3.4, 4.4, 5.8, 6.8, 8.8, 9.8, 10.8, 11.8, 22];
  for (const z of stops) {
    const byLevel = GRATICULE_LEVELS.map((l) => (l.fade === null ? 1 : Math.max(0, Math.min(1, (z - l.fade[0]) / (l.fade[1] - l.fade[0])))));
    opacity.push(z, ['*', look.opacity, ['match', ['get', 'level'], 0, byLevel[0], 1, byLevel[1], 2, byLevel[2], 3, byLevel[3], byLevel[4]]]);
  }
  const width = ['match', ['get', 'level'], 0, look.widths[0], 1, look.widths[1], 2, look.widths[2], 3, look.widths[3], look.widths[4]];
  const lineOpacity = look.crosses ? 0 : opacity;
  if (m.getLayer(LINES)) {
    m.setPaintProperty(LINES, 'line-color', ink); m.setPaintProperty(LINES, 'line-opacity', lineOpacity as never); m.setPaintProperty(LINES, 'line-width', width as never);
    return;
  }
  m.addLayer({ id: LINES, type: 'line', source: SRC, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ink, 'line-opacity': lineOpacity as never, 'line-width': width as never } }, before);
}
