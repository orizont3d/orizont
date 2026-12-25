// The real light of the "evening in fog" look on the map (core/beacon.ts): a glow and a bright core at the source,
// and on water the reflection streak toward the camera, redrawn as the camera moves. Off unless fx.beacon is on and
// the place records a light.
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { streak } from '../core/beacon';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:beacon', LINE = 'fx:beacon-streak';
const IDS = ['fx:beacon-streak', 'fx:beacon-glow', 'fx:beacon-core'];
const movers = new WeakMap<MLMap, () => void>();

/** Where the camera stands on the ground (lng, lat): behind the view's centre, against its bearing, farther the more
 *  it is tilted; none from straight above (the reflection is then under the light). */
function cameraGround(m: MLMap): [number, number] | null {
  const pitch = (m.getPitch() * Math.PI) / 180;
  if (pitch < 0.05) return null;
  const c = m.getCenter(), h = m.getCanvas().clientHeight || 800;
  const mpp = (40075016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom());
  const d = mpp * h * 1.5 * Math.sin(pitch), br = (m.getBearing() * Math.PI) / 180;
  return [c.lng - (Math.sin(br) * d) / (111320 * Math.cos((c.lat * Math.PI) / 180)), c.lat - (Math.cos(br) * d) / 111320];
}

export function setBeacon(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).beacon;
  const b = place.beacon;
  for (const id of IDS) if (m.getLayer(id)) m.removeLayer(id);
  for (const s of [SRC, LINE]) if (m.getSource(s)) m.removeSource(s);
  const old = movers.get(m);
  if (old) { m.off('move', old); movers.delete(m); }
  if (!look.enabled || !b) return;
  m.addSource(SRC, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: b.at }, properties: {} } });
  m.addSource(LINE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, lineMetrics: true });
  if (b.onWater && look.reflect) {
    m.addLayer({ id: 'fx:beacon-streak', type: 'line', source: LINE, layout: { 'line-cap': 'round' },
      paint: { 'line-width': look.size * 0.9, 'line-blur': look.size * 0.6, 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, b.color, 1, 'rgba(0,0,0,0)'] as never, 'line-opacity': look.opacity * 0.7 } }, before);
  }
  m.addLayer({ id: 'fx:beacon-glow', type: 'circle', source: SRC, paint: { 'circle-color': b.color, 'circle-radius': look.size * 3, 'circle-blur': 1, 'circle-opacity': look.opacity * 0.45, 'circle-pitch-alignment': 'viewport' } }, before);
  m.addLayer({ id: 'fx:beacon-core', type: 'circle', source: SRC, paint: { 'circle-color': '#fff3e0', 'circle-radius': Math.max(2, look.size * 0.35), 'circle-blur': 0.3, 'circle-opacity': look.opacity, 'circle-pitch-alignment': 'viewport' } }, before);
  if (!(b.onWater && look.reflect)) return;
  const move = () => {
    const pos = cameraGround(m);
    const line = pos ? streak(b.at, pos, look.length) : null;
    (m.getSource(LINE) as GeoJSONSource | undefined)?.setData(line ? { type: 'Feature', geometry: { type: 'LineString', coordinates: line }, properties: {} } : { type: 'FeatureCollection', features: [] });
  };
  movers.set(m, move);
  m.on('move', move);
  move();
}
