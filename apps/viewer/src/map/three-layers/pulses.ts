import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { PROFILE, sourceInProfile } from '../../core/profile';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { clockSeconds } from './clock-seconds';
import { latest } from './road-effects';

/** Pulses on the real departures: while fx.pulses is on and the place has a timetable (departures.json). */
export const pulsesOf = new WeakMap<MLMap, import('../../three/pulses-layer').PulsesLayer>();
export async function setPulses(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).pulses;
  const has = pulsesOf.get(m);
  // The timetable is MTA data (level B): on the PUBLIC profile only.
  if (!look.enabled || !place.sources.departures || !sourceInProfile(place, 'departures', PROFILE)) { if (has && m.getLayer('three:pulses')) m.removeLayer('three:pulses'); pulsesOf.delete(m); return; }
  const color = look.color || theme.ui?.['accent-graphic'] || theme.palette.accent;
  if (has) { has.setLook(look, color); if (!m.getLayer('three:pulses')) m.addLayer(has, before); return; }
  const data = await fetch(sourceUrl(place.sources.departures.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null) as import('../../core/pulses').Departures | null;
  if (!data?.stations.length || pulsesOf.get(m) || !m.getStyle()) return;
  const { PulsesLayer } = await import('../../three/pulses-layer');
  const layer = new PulsesLayer(data, look, color);
  m.addLayer(layer, before);
  layer.setClock(clockSeconds(place, latest(m).time));
  pulsesOf.set(m, layer);
}
