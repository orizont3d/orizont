import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { weatherNow } from './weather-now';

/** The snow on the roofs at the clock's hour, 0..1: 'on' = 1, 'real' = the snapshot's depth over
 *  fx.snow.fullAtM (0 without one: no snow invented), 'off' = 0. */
export function snowAt(theme: Theme, place: Place, t?: string) {
  const s = fxOf(theme).snow;
  if (s.cover === 'on') return 1;
  if (s.cover !== 'real') return 0;
  const depth = weatherNow(place, t)?.snowDepthM ?? 0;
  return Math.max(0, Math.min(1, depth / s.fullAtM));
}
