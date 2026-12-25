// Globe space, MapLibre's convention: the planet is a unit sphere, x = sin(lng) cos(lat), y = sin(lat),
// z = cos(lng) cos(lat). Pure functions, tested; no Three.js here.

import { equatorial } from './planets';

/** Unit vector of a longitude / latitude in degrees. */
export function toUnitSphere(lng: number, lat: number): [number, number, number] {
  const l = (lng * Math.PI) / 180, p = (lat * Math.PI) / 180;
  return [Math.sin(l) * Math.cos(p), Math.sin(p), Math.cos(l) * Math.cos(p)];
}

/** Where the sun is overhead at an instant (degrees): the Sun's geocentric position from the JPL elements (planets.ts)
 *  placed over the Earth by sidereal time, so the equation of time and the true declination are in. */
export function subsolarPoint(date: Date): { lng: number; lat: number } {
  const sun = equatorial('sun', date);
  return skyToEarth(sun.ra, sun.dec, date);
}

/** The camera's position in globe space, from the inverse of the matrix that projects the unit sphere to clip space:
 *  two rays through the view volume (centre and a corner, near plane to far plane) meet at the eye. Works whatever
 *  the near / far planes or the depth convention of the matrix. `inverse` is column-major. */
export function cameraFromMatrix(inverse: ArrayLike<number>): [number, number, number] {
  const un = (x: number, y: number, z: number): [number, number, number] => {
    const e = inverse;
    const X = e[0] * x + e[4] * y + e[8] * z + e[12];
    const Y = e[1] * x + e[5] * y + e[9] * z + e[13];
    const Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    const W = e[3] * x + e[7] * y + e[11] * z + e[15];
    return [X / W, Y / W, Z / W];
  };
  const a0 = un(0, 0, -0.5), a1 = un(0, 0, 0.5);
  const b0 = un(0.8, 0.8, -0.5), b1 = un(0.8, 0.8, 0.5);
  const sub = (p: number[], q: number[]) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const u = sub(a1, a0), v = sub(b1, b0), w = sub(a0, b0);
  const A = dot(u, u), B = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w);
  const den = A * C - B * B;
  const s = Math.abs(den) < 1e-18 ? 0 : (B * E - C * D) / den;
  const t = Math.abs(den) < 1e-18 ? 0 : (A * E - B * D) / den;
  const p = [a0[0] + s * u[0], a0[1] + s * u[1], a0[2] + s * u[2]];
  const q = [b0[0] + t * v[0], b0[1] + t * v[1], b0[2] + t * v[2]];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
}

const RAD = Math.PI / 180;
/** Days since J2000.0. */
const daysJ2000 = (date: Date) => date.getTime() / 86400000 - 10957.5;

/** Greenwich mean sidereal time, degrees: how far the sky has turned over Greenwich. */
export function gmst(date: Date): number {
  return (((280.46061837 + 360.98564736629 * daysJ2000(date)) % 360) + 360) % 360;
}

/** Where a star of right ascension (hours) and declination (degrees) stands over the Earth now: the longitude and
 *  latitude of the point that has it at the zenith. The sky turns, the stars do not. */
export function skyToEarth(raHours: number, decDeg: number, date: Date): { lng: number; lat: number } {
  const lng = ((raHours * 15 - gmst(date) + 540) % 360) - 180;
  return { lng, lat: decDeg };
}

/** The Moon's geocentric right ascension (hours) and declination (degrees), low precision (about a degree), the same
 *  series suncalc uses; enough to place it in the sky of the start screen. */
export function moonEquatorial(date: Date): { ra: number; dec: number } {
  const d = daysJ2000(date);
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const lon = L + RAD * 6.289 * Math.sin(M);
  const lat = RAD * 5.128 * Math.sin(F);
  const e = RAD * 23.4397;
  const ra = Math.atan2(Math.sin(lon) * Math.cos(e) - Math.tan(lat) * Math.sin(e), Math.cos(lon));
  const dec = Math.asin(Math.sin(lat) * Math.cos(e) + Math.cos(lat) * Math.sin(e) * Math.sin(lon));
  return { ra: (((ra / RAD) / 15) % 24 + 24) % 24, dec: dec / RAD };
}
