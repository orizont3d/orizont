import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { cloudLookAt } from './real-weather-flags';
import { latest } from './road-effects';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** The sensors as fireflies in the real wind (the clouds' snapshot: direction to, m/s), from the air source. */
export const firefliesOf = new WeakMap<MLMap, import('../../three/fireflies-layer').FirefliesLayer>();
export async function setFireflies(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).fireflies;
  const has = firefliesOf.get(m);
  // The generic fireflies over green areas (map/fireflies-green.ts), the sensors' ones off meanwhile.
  if (look.enabled && look.over === 'green') { if (has && m.getLayer('three:fireflies')) m.removeLayer('three:fireflies'); firefliesOf.delete(m); return import('../fireflies-green').then((x) => x.setGreenFireflies(m, theme, before)); }
  if (m.getLayer('three:fireflies-green')) void import('../fireflies-green').then((x) => x.dropGreenFireflies(m));
  if (!look.enabled || !place.sources.air) { if (has && m.getLayer('three:fireflies')) m.removeLayer('three:fireflies'); firefliesOf.delete(m); return; }
  const c = cloudLookAt(theme, place, latest(m).time); const w = (c.wind * Math.PI) / 180;
  const wind: [number, number] = [Math.sin(w) * c.drift, Math.cos(w) * c.drift];
  if (has) { has.setLook(look, wind); if (!m.getLayer('three:fireflies')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.air.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { pm25?: number | null } }[] } | null;
  if (!fc?.features.length || firefliesOf.get(m) || !m.getStyle()) return;
  const { FirefliesLayer } = await import('../../three/fireflies-layer');
  const layer = new FirefliesLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], pm25: f.properties.pm25 ?? null })), { ...look, color: look.color || theme.ui?.life || '' }, wind);
  m.addLayer(layer, before);
  firefliesOf.set(m, layer);
}
