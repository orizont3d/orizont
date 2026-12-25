import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** Real sensors as translucent spheres: while fx.sensorSpheres is on and the place has its air sensors. */
export const sensorsOf = new WeakMap<MLMap, import('../../three/sensor-spheres-layer').SensorSpheresLayer>();
export async function setSensorSpheres(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).sensorSpheres;
  const has = sensorsOf.get(m);
  if (!look.enabled || !place.sources.air) { if (has && m.getLayer('three:sensor-spheres')) m.removeLayer('three:sensor-spheres'); sensorsOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:sensor-spheres')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.air.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { pm25?: number | null } }[] } | null;
  if (!fc?.features.length || sensorsOf.get(m) || !m.getStyle()) return;
  const { SensorSpheresLayer } = await import('../../three/sensor-spheres-layer');
  const layer = new SensorSpheresLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], pm25: f.properties.pm25 ?? null })), look);
  m.addLayer(layer, before);
  sensorsOf.set(m, layer);
}
