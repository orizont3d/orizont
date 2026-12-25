// The light on the stones, in ONE place. The close-up is lit by the
// scene's real sun: the place's sun at the clip's clock (core/sun.ts sunPlace), its colour and strength by its
// altitude (core/facade-real.ts sunTint, as the facades take it) and the day's share of the sky light (core/light.ts
// dayShare). Whatever unifies the app's lighting later only has to give this function's result: the scene
// (three/closeup-stones.ts) reads nothing else.
import { sunPlace } from './sun';
import { sunTint } from './facade-real';
import { dayShare } from './light';
import type { Place } from './types';

export interface CloseupLight {
  /** The unit vector towards the sun, in metres east / north / up. */
  dir: [number, number, number];
  /** The sun's colour and strength (0 once set), the sky's colour and strength (the fill in the shade). */
  sun: [number, number, number]; sunStrength: number;
  sky: [number, number, number]; skyStrength: number;
  altitude: number; azimuth: number;
}

/** The unit vector towards a sun at `azimuth` (degrees from north, clockwise) and `altitude` (degrees). */
export function sunVector(azimuth: number, altitude: number): [number, number, number] {
  const a = (azimuth * Math.PI) / 180, h = (altitude * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)];
}

/** The light from a sun position (pure). */
export function closeupLightOf(sun: { altitude: number; azimuth: number }): CloseupLight {
  const tint = sunTint(sun.altitude), day = dayShare(sun.altitude);
  return {
    dir: sunVector(sun.azimuth, sun.altitude), sun: tint.color, sunStrength: tint.strength * 1.6,
    sky: [0.78, 0.86, 1.0], skyStrength: 0.12 + 0.43 * day,
    altitude: sun.altitude, azimuth: sun.azimuth,
  };
}

/** The close-up's light for a place at the clip's clock (ISO local, as clockAt gives it). */
export const closeupLight = (place: Place, clock?: string): CloseupLight => closeupLightOf(sunPlace(place, clock));
