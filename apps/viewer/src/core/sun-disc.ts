// The Sun's disc as the eye would see it from the camera: a direction, not a place. The direction is the computed
// sun's (suncalc, the same position core/henge.ts takes the alignment dates from) at the clock's moment, raised by
// the refraction core/henge.ts uses, over a flat horizon. The disc has the Sun's mean apparent diameter and is drawn
// at infinity along that direction (three/sun-disc-layer.ts), so it keeps its true size in the camera's field of view
// whatever the zoom. The part of the disc under the horizon is not drawn.
import { getPosition } from 'suncalc';
import { HORIZON_REFRACTION } from './henge';
import { placeTime } from './time';

/** The Sun's mean apparent diameter, in degrees (31.9 arc minutes). */
export const SUN_DIAMETER = 0.53;

export interface SunDiscLook { enabled: boolean; color: string }
export const SUN_DISC: SunDiscLook = { enabled: false, color: '#ffefc2' };

export interface SunDiscAt {
  /** Degrees from north, clockwise. */
  azimuth: number;
  /** The apparent altitude of the disc's center, top and bottom, in degrees over a flat horizon (refraction included). */
  altitude: number; top: number; bottom: number;
  /** False once the disc's top is under the horizon: nothing is drawn. */
  visible: boolean;
}

/** The disc at an instant, seen from a place. The refraction is the constant core/henge.ts uses at the horizon, so the
 *  disc's center stands on the horizon at the very moment the alignment dates were computed for; higher in the sky the
 *  real refraction is smaller, and the disc is drawn up to a third of a degree too high there. */
export function sunDiscAt(instant: Date, lat: number, lng: number): SunDiscAt {
  const p = getPosition(instant, lat, lng);
  const altitude = p.altitude + HORIZON_REFRACTION, r = SUN_DIAMETER / 2;
  return { azimuth: ((p.azimuth % 360) + 360) % 360, altitude, top: altitude + r, bottom: altitude - r, visible: altitude + r > 0 };
}

/** The disc at a story's local clock ("2027-05-24T20:15") in the place's time zone. */
export const sunDiscAtClock = (clock: string, lat: number, lng: number, timeZone: string): SunDiscAt => sunDiscAt(placeTime(clock, timeZone), lat, lng);

const R = Math.PI / 180;
type V3 = [number, number, number];
/** A direction in the sky as a unit vector in the map's local frame (x east, y north, z up). */
export function skyDirection(azimuth: number, altitude: number): V3 {
  const c = Math.cos(altitude * R);
  return [Math.sin(azimuth * R) * c, Math.cos(azimuth * R) * c, Math.sin(altitude * R)];
}

/** The four corners of the square around the disc, as directions (not unit): bottom left, bottom right, top right, top
 *  left, as seen facing the Sun. Each side spans the disc's `diameter` at the center; z < 0 is under the horizon. */
export function discCorners(azimuth: number, altitude: number, diameter = SUN_DIAMETER): [V3, V3, V3, V3] {
  const d = skyDirection(azimuth, altitude), k = Math.tan((diameter / 2) * R);
  const right: V3 = [Math.cos(azimuth * R), -Math.sin(azimuth * R), 0];
  const up: V3 = [-Math.sin(azimuth * R) * Math.sin(altitude * R), -Math.cos(azimuth * R) * Math.sin(altitude * R), Math.cos(altitude * R)];
  const at = (sx: number, sy: number): V3 => [d[0] + k * (sx * right[0] + sy * up[0]), d[1] + k * (sx * right[1] + sy * up[1]), d[2] + k * (sx * right[2] + sy * up[2])];
  return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
}

/** The angle between two directions, in degrees. */
export function angleBetween(a: V3, b: V3): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], la = Math.hypot(...a), lb = Math.hypot(...b);
  return Math.acos(Math.max(-1, Math.min(1, dot / (la * lb)))) / R;
}
