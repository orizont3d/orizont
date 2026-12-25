import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOff } from '../fx-off';
import { fxOf } from '../../core/fx';
import { fogOf } from './chosen-edges';
import { realWeatherFlags } from './real-weather-flags';
import { latest } from './road-effects';
import { skyFor, sunAt } from '../atmosphere';
import { fogFloor } from './fog-floor';

import { terrainFloor } from '../terrain-floor';

/** Height fog (N16): its own custom layer, under the labels, when the theme's fx.fogHeight is on; the floor from the
 *  lowest ground in view (sampled on a grid when the map has terrain, 0 otherwise). */
export async function setHeightFog(m: MLMap, theme: Theme, before?: string) {
  const fog = fxOff('fog') ? { ...fxOf(theme).fogHeight, enabled: false } : fxOf(theme).fogHeight;
  const has = fogOf.get(m);
  // A look may ask for the fog only when the weather reports it at the clock's hour.
  const real = fog.whenReal ? (await realWeatherFlags(latest(m).place, latest(m).time)).fog === true : true;
  if (!fog.enabled || !real) { if (has && m.getLayer('three:height-fog')) m.removeLayer('three:height-fog'); fogOf.delete(m); return; }
  const sunNow = sunAt(latest(m).place, latest(m).time);
  const colour = skyFor(theme, sunNow).fog;
  // The Sun for the fog lit from behind (fx.fogHeight.glow).
  if (has) { has.setLook(fog, colour); has.setSun(sunNow.azimuth, sunNow.altitude); return; }
  const { HeightFogLayer } = await import('../../three/height-fog-layer');
  if (fogOf.get(m) || !m.getStyle()) return;
  const layer = new HeightFogLayer(fog, colour, () => terrainFloor(m));
  layer.setSun(sunNow.azimuth, sunNow.altitude);
  m.addLayer(layer, before);
  fogOf.set(m, layer);
  fogFloor(m);
}
