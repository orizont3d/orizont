import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { jsonOf, trailsOf } from '../json-stores';
import { fxOf } from '../../core/fx';
import { secondsOfDay } from '../../core/trails-look';
import { latest } from './road-effects';
import { placeSeconds } from '../../core/time';

/** The light trails (M4): the recorded tracks of the day on the clock, a custom layer under the fog and the labels,
 *  while a module with the `trails` effect is on. */
export async function setTrails(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const mod = modules.find((x) => x.effect === 'trails');
  const has = trailsOf.get(m);
  if (!mod) { if (has && m.getLayer('three:trails')) m.removeLayer('three:trails'); trailsOf.delete(m); return; }
  const look = fxOf(theme).trails;
  if (has) { has.setLook(look, theme.palette.ramp); if (!m.getLayer('three:trails') && m.getStyle()) m.addLayer(has, before); return; }
  const { TrailsLayer } = await import('../../three/trails-layer');
  if (trailsOf.get(m) || !m.getStyle()) return;
  const layer = new TrailsLayer(place.center as [number, number], Number((place as Place & { airfield?: { elevation_m?: number } }).airfield?.elevation_m ?? 0), look, theme.palette.ramp);
  m.addLayer(layer, before);
  trailsOf.set(m, layer);
  const sec = secondsOfDay(latest(m).time);
  layer.setClock(sec ?? placeSeconds(new Date(), place.timezone));
  // Tracks already loaded for the day shown go straight in.
  const entry = jsonOf.get(m)?.get(`${place.id}/${mod.requires[0]}`);
  if (entry?.shown) { const d = entry.days.get(entry.shown); if (d) layer.setTracks(d.tracks); }
}
