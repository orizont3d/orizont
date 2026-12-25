import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { loadCloudSnapshot } from './real-weather-flags';
import { wind10Now } from './wind10-now';
import { latest } from './road-effects';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** Smoke in the real wind: while fx.chimneys is on and the place has its chimneys, puffs over each. */
export const smokeOf = new WeakMap<MLMap, import('../../three/smoke-layer').SmokeLayer>();
export async function setSmoke(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).chimneys;
  const has = smokeOf.get(m);
  if (!look.enabled || !place.sources.chimneys) { if (has && m.getLayer('three:smoke')) m.removeLayer('three:smoke'); smokeOf.delete(m); return; }
  await loadCloudSnapshot(place);
  if (has) { has.setLook(look); has.setWind(wind10Now(place, latest(m).time)); if (!m.getLayer('three:smoke')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.chimneys.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { h: number | null } }[] } | null;
  if (!fc?.features.length || smokeOf.get(m) || !m.getStyle()) return;
  const { SmokeLayer } = await import('../../three/smoke-layer');
  const layer = new SmokeLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], h: f.properties.h })), look);
  m.addLayer(layer, before);
  layer.setWind(wind10Now(place, latest(m).time));
  smokeOf.set(m, layer);
}
