// The sky seen from the ground: the stars, the Moon and the planets on the dome above a place at a moment, and
// how many of them the place's night light lets through. Frame: x = east, y = up (zenith), z = south (the camera
// looks at -z to face north). Pure, tested.
import { gmst } from './globe-math';

export type V3 = [number, number, number];
const RAD = Math.PI / 180;

/** Local sidereal time in degrees. */
export const lst = (date: Date, lng: number) => (((gmst(date) + lng) % 360) + 360) % 360;

/** Unit vector on the dome of a sky position (RA in hours, Dec in degrees) seen from latitude `lat` at sidereal time `lstDeg`. */
export function horizon(raHours: number, decDeg: number, lstDeg: number, latDeg: number): V3 {
  const H = (lstDeg - raHours * 15) * RAD, d = decDeg * RAD, phi = latDeg * RAD;
  // In the frame of the meridian: x' towards the meridian on the equator, y' towards the east, z' the celestial pole.
  const xp = Math.cos(d) * Math.cos(H), yp = -Math.cos(d) * Math.sin(H), zp = Math.sin(d);
  const up = xp * Math.cos(phi) + zp * Math.sin(phi);
  const north = -xp * Math.sin(phi) + zp * Math.cos(phi);
  return [yp, up, -north];
}

/** Altitude (degrees) of a dome vector. */
export const altitudeOf = (v: V3) => Math.asin(Math.max(-1, Math.min(1, v[1]))) / RAD;

/** Naked-eye limiting magnitude from the relative night glow (0 dark .. 1 city centre) of the Black Marble image: about
 *  6.4 in the darkest countryside, 3 in a city centre. An estimate, as the glow is relative. */
export function limitingMagnitude(glow: number | null): number {
  if (glow === null || Number.isNaN(glow)) return 5.5;
  const g = Math.max(0, Math.min(1, (glow - 0.04) / 0.5));
  return Math.round((6.4 - 3.4 * Math.sqrt(g)) * 10) / 10;
}

/** Stars fainter than the limit fade out; near the horizon the air dims them (about a magnitude at 10 degrees). */
export function visibleMagnitude(mag: number, altDeg: number): number {
  if (altDeg <= 0) return Infinity;
  const airmass = 1 / (Math.sin(altDeg * RAD) + 0.50572 * Math.pow(altDeg + 6.07995, -1.6364));
  return mag + 0.2 * (airmass - 1);
}
