import { type Theme } from '../../core/types';
import { smoothstep } from '../atmosphere';

/** How lit the city's lights are (windows, car lights, lamps): from the sun, but never under the theme's floor (the
 *  night theme keeps them on at any hour, so a dark map never shows dark cars). */
export function nightLights(theme: Theme, sun: { altitude: number }) {
  return Math.max(1 - smoothstep(-6, 2, sun.altitude), Math.min(1, Math.max(0, theme.lights?.floor ?? 0)));
}
