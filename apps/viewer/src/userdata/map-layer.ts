// The layer on the map: one GeoJSON source and the MapLibre layers the geometry needs. The colour is an expression built
// from the style rule; values are never put in a popup (no `setHTML`, no popup at all: the table is the way to read them).
// A minimal `MapLike` so the tests can pass a recorder, and so the module does not import MapView.
import type { ExpressionSpecification } from 'maplibre-gl';
import { config } from './config';
import { colorExpression } from './style-auto';
import type { UserLayer } from './registry';

export interface MapLike {
  addSource(id: string, s: unknown): unknown;
  addLayer(l: unknown, before?: string): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  getLayer(id: string): unknown;
  getSource(id: string): unknown;
  setPaintProperty(layer: string, prop: string, value: unknown): unknown;
  setLayoutProperty(layer: string, prop: string, value: unknown): unknown;
  fitBounds(b: [[number, number], [number, number]], o?: Record<string, unknown>): unknown;
}

export const sourceId = (l: UserLayer) => `user-${l.id}`;
export const layerIds = (l: UserLayer) => ['fill', 'line', 'circle'].map((k) => `${sourceId(l)}-${k}`);

export function mountLayer(map: MapLike, l: UserLayer) {
  const sid = sourceId(l);
  unmountLayer(map, l);
  map.addSource(sid, { type: 'geojson', data: l.data, attribution: 'User-provided data' });
  const color = colorExpression(l.style) as ExpressionSpecification | string;
  const vis = l.visible ? 'visible' : 'none';
  const geoms = (t: string[]) => ['in', ['geometry-type'], ['literal', t]];
  map.addLayer({ id: `${sid}-fill`, type: 'fill', source: sid, filter: geoms(['Polygon', 'MultiPolygon']), layout: { visibility: vis }, paint: { 'fill-color': color, 'fill-opacity': 0.55 } });
  map.addLayer({ id: `${sid}-line`, type: 'line', source: sid, filter: geoms(['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']), layout: { visibility: vis, 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': l.style.rule ? '#222831' : color, 'line-width': l.style.rule ? 1 : 2 } });
  map.addLayer({ id: `${sid}-circle`, type: 'circle', source: sid, filter: geoms(['Point', 'MultiPoint']), layout: { visibility: vis }, paint: { 'circle-color': color, 'circle-radius': 5, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.25, 'circle-opacity': 0.9 } });
  return sid;
}

export function unmountLayer(map: MapLike, l: UserLayer) {
  for (const id of layerIds(l)) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(sourceId(l))) map.removeSource(sourceId(l));
}

export function setVisible(map: MapLike, l: UserLayer, visible: boolean) {
  for (const id of layerIds(l)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
}

/** Re-colour without rebuilding the source (the style column changed). */
export function restyle(map: MapLike, l: UserLayer) {
  const c = colorExpression(l.style);
  for (const [k, prop] of [['fill', 'fill-color'], ['circle', 'circle-color']] as const) { const id = `${sourceId(l)}-${k}`; if (map.getLayer(id)) map.setPaintProperty(id, prop, c); }
  const lid = `${sourceId(l)}-line`;
  if (map.getLayer(lid)) { map.setPaintProperty(lid, 'line-color', l.style.rule ? '#222831' : c); map.setPaintProperty(lid, 'line-width', l.style.rule ? 1 : 2); }
}

/** Fly to the layer; with reduced motion, jump (no animated camera). */
export function zoomTo(map: MapLike, l: UserLayer, reducedMotion: boolean) {
  const b = l.parsed.bbox; if (!b) return;
  const same = b[0] === b[2] && b[1] === b[3];
  const pad = same ? 0.002 : 0;
  map.fitBounds([[b[0] - pad, b[1] - pad], [b[2] + pad, b[3] + pad]], { padding: 48, maxZoom: 17, duration: reducedMotion ? 0 : 800, animate: !reducedMotion });
}
export const defaultColor = config.defaultColor;
