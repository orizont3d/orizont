import { type Place, type Theme } from '../../core/types';
import { realPrecip } from '../../core/precip';
import { fxOf } from '../../core/fx';
import { weatherNow } from './weather-now';

/** The precipitation's look at the clock's hour: the theme's, or the real weather's with fx.precip.source 'real'. */
export function precipLookAt(theme: Theme, place: Place, t?: string) {
  return realPrecip(fxOf(theme).precip, fxOf(theme).precip.source === 'real' ? weatherNow(place, t) : null);
}
