import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { loadCloudSnapshot } from './real-weather-flags';
import { wind10Now } from './wind10-now';
import { latest } from './road-effects';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';

/** Flags in the real wind: while fx.flags is on and the place has its flagpoles, one cloth per pole. */
export const flagsOf = new WeakMap<MLMap, import('../../three/flags-layer').FlagsLayer>();
export async function setFlags(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).flags;
  const has = flagsOf.get(m);
  if (!look.enabled || !place.sources.flagpoles) { if (has && m.getLayer('three:flags')) m.removeLayer('three:flags'); flagsOf.delete(m); return; }
  const color = look.color || theme.palette.accent;
  await loadCloudSnapshot(place);
  if (has) { has.setLook(look, color); has.setWind(wind10Now(place, latest(m).time)); if (!m.getLayer('three:flags')) m.addLayer(has, before); return; }
  const fc = await fetch(sourceUrl(place.sources.flagpoles.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { h: number | null } }[] } | null;
  if (!fc?.features.length || flagsOf.get(m) || !m.getStyle()) return;
  const { FlagsLayer } = await import('../../three/flags-layer');
  const layer = new FlagsLayer(fc.features.map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], h: f.properties.h })), look, color);
  m.addLayer(layer, before);
  layer.setWind(wind10Now(place, latest(m).time));
  flagsOf.set(m, layer);
}
