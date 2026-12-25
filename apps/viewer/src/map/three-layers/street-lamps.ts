import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { discFromFx, discKey, inDisc } from '../../core/disc-clip';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';

/** Street lamps from OSM: while fx.streetLamps is on and the place has its mapped lamps. */
const builtDisc = new WeakMap<MLMap, string>();
export const lampsOf = new WeakMap<MLMap, import('../../three/street-lamps-layer').StreetLampsLayer>();
export async function setStreetLamps(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).streetLamps;
  const disc = discFromFx(fxOf(theme));
  if (lampsOf.get(m) && builtDisc.get(m) !== discKey(disc)) { if (m.getLayer('three:street-lamps')) m.removeLayer('three:street-lamps'); lampsOf.delete(m); }
  const has = lampsOf.get(m);
  const uniform = look.source === 'uniform';
  const drawn = look.points?.length ? look.points.filter(([lng, lat]) => inDisc(disc, lng, lat)).map(([lng, lat]) => ({ lng, lat, family: 'arm' as const, light: null })) : null;
  if (!look.enabled || (!place.sources.lamps && !uniform && !drawn)) { if (has && m.getLayer('three:street-lamps')) m.removeLayer('three:street-lamps'); lampsOf.delete(m); return; }
  const fallback = fxOf(theme).lightColor || (theme.ui?.sun ?? '#ffd166');
  if (has) { has.neutral = !!fxOf(theme).lightColor; if (drawn) has.setLamps(drawn); has.setLook(look, fallback); if (!m.getLayer('three:street-lamps')) m.addLayer(has, before); return; }
  const fc = uniform || drawn ? { features: [] as never[] } : await fetch(sourceUrl(place.sources.lamps!.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { features: { geometry: { coordinates: [number, number] }; properties: { family: import('../../core/street-lamps').LampFamily; light: import('../../core/street-lamps').LampLight } }[] } | null;
  if ((!fc?.features.length && !uniform && !drawn) || !fc || lampsOf.get(m) || !m.getStyle()) return;
  const { StreetLampsLayer } = await import('../../three/street-lamps-layer');
  builtDisc.set(m, discKey(disc));
  const layer = new StreetLampsLayer(fc.features.filter((f) => inDisc(disc, f.geometry.coordinates[0], f.geometry.coordinates[1])).map((f) => ({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], family: f.properties.family, light: f.properties.light })), look, fallback, place.id === 'manhattan' || place.id === 'bristol' ? 'cobra' : 'flat');
  if (drawn) layer.setLamps(drawn);
  layer.neutral = !!fxOf(theme).lightColor;
  m.addLayer(layer, before);
  lampsOf.set(m, layer);
  layer.setNight(sunAt(place, latest(m).time).night);
}
