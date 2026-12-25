//  ("pressed" streets): over the aerial photo, the basemap's streets as if pressed into it, a
// faint white edge up-left and a faint dark one down-right (no fill, the photo stays the picture), and the
// administrative boundaries as a white line on a soft shadow. On while the "From the air" layer is; removed with it.
import type { Map as MLMap } from 'maplibre-gl';
import { vectorSource } from './streets';

const LIGHT = 'fx:pressed-light', DARK = 'fx:pressed-dark', EDGE = 'fx:pressed-boundary', SHADE = 'fx:pressed-boundary-shade';
const ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'];

export function setPressedStreets(m: MLMap, before?: string) {
  const on = !!m.getLayer('od:ortofoto');
  const source = vectorSource(m);
  if (!on || !source) { for (const id of [LIGHT, DARK, EDGE, SHADE]) if (m.getLayer(id)) m.removeLayer(id); return; }
  if (m.getLayer(DARK)) return;
  const roads = ['all', ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false], ['match', ['get', 'class'], ROADS, true, false]] as never;
  const width = ['interpolate', ['exponential', 1.5], ['zoom'], 12, 0.6, 16, 3, 19, 10] as never;
  m.addLayer({ id: DARK, type: 'line', source, 'source-layer': 'transportation', minzoom: 12, filter: roads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#000000', 'line-opacity': 0.3, 'line-width': width, 'line-translate': [0.8, 0.8] } }, before);
  m.addLayer({ id: LIGHT, type: 'line', source, 'source-layer': 'transportation', minzoom: 12, filter: roads, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 0.25, 'line-width': width, 'line-translate': [-0.8, -0.8] } }, before);
  const admin = ['all', ['<=', ['to-number', ['get', 'admin_level'], 99], 8], ['!=', ['get', 'maritime'], 1]] as never;
  m.addLayer({ id: SHADE, type: 'line', source, 'source-layer': 'boundary', filter: admin, paint: { 'line-color': '#000000', 'line-opacity': 0.35, 'line-width': 3, 'line-blur': 2, 'line-translate': [1, 1] } }, before);
  m.addLayer({ id: EDGE, type: 'line', source, 'source-layer': 'boundary', filter: admin, paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': 1.2 } }, before);
}
