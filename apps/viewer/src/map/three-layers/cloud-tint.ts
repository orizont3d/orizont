import { type Theme } from '../../core/types';
import { mix, skyFor, type Sun } from '../atmosphere';
import { fxOf } from '../../core/fx';

/** The clouds' colour for the hour: white, tinted by the sky's horizon (grey-blue at night, warm at golden hour). */
export function cloudTint(theme: Theme, sun: Sun): string {
  const base = mix(['#ffffff', skyFor(theme, sun).horizon], [sun.altitude > 0 ? 0.75 : 0.35, sun.altitude > 0 ? 0.25 : 0.65]);
  // Around sunset the clouds are lit from below by the real low sun: pink while it is just above or at the horizon,
  // cool blue once it is a few degrees under; the weight follows the sun's height.
  if (!fxOf(theme).clouds.underlit || sun.altitude > 6 || sun.altitude < -8) return base;
  const k = sun.altitude >= -2 ? 1 - Math.abs(sun.altitude - 2) / 6 : 1 - Math.abs(sun.altitude + 4) / 4;
  return mix([base, sun.altitude >= -2 ? '#f08a9a' : '#5a8ec9'], [1 - 0.7 * Math.max(0, k), 0.7 * Math.max(0, k)]);
}
