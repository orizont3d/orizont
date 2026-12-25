// The flying cars' layer on the map, added the first time a step switches them on (fx.flyingCars), fed the
// positions of each frame (core/flying-cars.ts), emptied when the step is over. Its code loads only then. The layer
// also reads the light of the moment, from the clock's time (latest(m).time, the export's own clock in a clip): the
// Sun's direction and colour, the sky of the theme at that hour (map/atmosphere.ts skyFor) for the paint's
// reflection, and how lit the cars' lights are (the night weight, half the golden hour).
import type { Map as MLMap } from 'maplibre-gl';
import { carLightsOn, onFlyingCars } from '../core/flying-cars';
import { sunLocal } from '../core/ink';
import { mix, skyFor, smoothstep, sunAt } from './atmosphere';
import { latest } from './three-layers';

/** The light of the moment for the flying cars, or null before the map knows its place. */
export function flyingCarsMoment(m: MLMap): import('../three/flying-cars-layer').FlyingCarsMoment | null {
  const l = latest(m);
  if (!l.place) return null;
  const sun = sunAt(l.place, l.time);
  const sky = l.theme ? skyFor(l.theme, sun) : { sky: '#3d5878', horizon: '#8ea3c6', fog: '#5f7391' };
  return {
    key: `${l.place.id}|${l.time ?? ''}|${l.theme?.id ?? ''}|${sun.altitude.toFixed(2)}`,
    sun: sunLocal(sun.azimuth, sun.altitude),
    // warm and low at the golden hour, white by day, gone below the horizon
    sunColor: mix(['#fff6e8', '#ffb46b'], [sun.day + 0.2, sun.golden]),
    sunK: 0.9 * smoothstep(-1, 6, sun.altitude),
    horizon: sky.horizon, zenith: sky.sky,
    ground: mix(['#2b3038', '#07090d'], [1 - sun.night, sun.night]),
    lit: carLightsOn(sun.night, sun.golden),
  };
}

export function wireFlyingCars(m: MLMap) {
  let layer: import('../three/flying-cars-layer').FlyingCarsLayer | null = null;
  let loading = false;
  onFlyingCars((cars) => {
    if (!m.getStyle()) return;
    if (!cars) { layer?.set([]); return; }
    if (layer && m.getLayer(layer.id)) { layer.set(cars); return; }
    if (loading) return;
    loading = true;
    void import('../three/flying-cars-layer').then(({ FlyingCarsLayer }) => {
      loading = false;
      if (!m.getStyle()) return;
      layer = new FlyingCarsLayer(() => flyingCarsMoment(m));
      if (!m.getLayer(layer.id)) m.addLayer(layer);
      layer.set(cars);
    });
  });
}
