// The previs floor grid on the map (core/grid-floor.ts): a line layer under the buildings, redrawn for the view when
// the map comes to rest. Off unless fx.gridFloor is on.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { gridDots, gridLines } from '../core/grid-floor';
import type { Theme } from '../core/types';

const SRC = 'fx:grid-floor', LAYER = 'fx:grid-floor';
const idles = new WeakMap<MLMap, () => void>();

export function setGridFloor(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).gridFloor;
  if (m.getLayer(LAYER)) m.removeLayer(LAYER);
  if (m.getSource(SRC)) m.removeSource(SRC);
  const old = idles.get(m);
  if (old) { m.off('moveend', old); idles.delete(m); }
  if (!look.enabled) return;
  m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  // Under the first 3D building layer, so the blocks stand on it.
  const extr = m.getStyle().layers.find((l) => l.type === 'fill-extrusion')?.id;
  const dots = look.mode === 'dots';
  m.addLayer(dots
    ? { id: LAYER, type: 'circle', source: SRC, paint: { 'circle-color': look.color, 'circle-opacity': look.opacity, 'circle-radius': look.width * 1.2, 'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'map' } }
    : { id: LAYER, type: 'line', source: SRC, paint: { 'line-color': look.color, 'line-opacity': look.opacity, 'line-width': look.width } }, extr ?? before);
  const draw = () => {
    const b = m.getBounds(), box: [number, number, number, number] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const data = dots
      ? { type: 'Feature' as const, geometry: { type: 'MultiPoint' as const, coordinates: gridDots(box, look.spacing) ?? [] }, properties: {} }
      : { type: 'Feature' as const, geometry: { type: 'MultiLineString' as const, coordinates: gridLines(box, look.spacing) ?? [] }, properties: {} };
    (m.getSource(SRC) as GeoJSONSource | undefined)?.setData(data);
  };
  idles.set(m, draw);
  m.on('moveend', draw);
  draw();
}
