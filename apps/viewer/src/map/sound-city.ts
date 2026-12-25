// The city that pulses with its sound (core/sound-city.ts, three/sound-city-layer.ts) on a map: added while the
// theme's (or the step's) fx.soundCity.enabled is on and the place has a noise grid, removed otherwise. Standalone
// (no registry entry yet): after the registry split it is wired with one line in map/three-layers/wire-later.ts.
import type { Map as MLMap } from 'maplibre-gl';
import { soundCityLook } from '../core/sound-city';
import type { Place } from '../core/types';

export const SOUND_CITY_LAYER = 'three:sound-city';
const layers = new WeakMap<MLMap, { place: string; layer: import('../three/sound-city-layer').SoundCityLayer }>();

/** The local hour (decimal) of a story time 'YYYY-MM-DDTHH:MM', or null. */
export function hourOfTime(t?: string): number | null {
  return t && t.length >= 16 ? Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60 : null;
}

/** `timeOf` gives the clock's story time (the map's latest time); with none the layer shows 13:00, a day state. */
export async function setSoundCity(m: MLMap, place: Place, theme: { fx?: unknown }, timeOf: () => string | undefined, before?: string) {
  const look = soundCityLook(theme);
  const has = layers.get(m);
  const on = look.enabled && !!place.sources?.noise;
  if (has && (!on || has.place !== place.id)) { if (m.getLayer(SOUND_CITY_LAYER)) m.removeLayer(SOUND_CITY_LAYER); layers.delete(m); }
  if (!on) return;
  const again = layers.get(m);
  if (again) { again.layer.setLook(look); if (!m.getLayer(SOUND_CITY_LAYER)) m.addLayer(again.layer, before); return; }
  const [{ SoundCityLayer }, { loadNoiseGrid }] = await Promise.all([import('../three/sound-city-layer'), import('./noise-volume-data')]);
  const grid = await loadNoiseGrid(place.id);
  if (!grid || layers.get(m) || !m.getStyle()) return;
  const layer = new SoundCityLayer(grid, look, () => hourOfTime(timeOf()) ?? 13, SOUND_CITY_LAYER);
  m.addLayer(layer, before);
  layers.set(m, { place: place.id, layer });
}
