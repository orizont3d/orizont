
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;

function julianDay(y: number, m: number, d: number) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

/** The declination (degrees) and the equation of time (minutes) at a local fraction of the day. */
export function sunAt(y: number, m: number, d: number, frac: number, tz: number) {
  const T = (julianDay(y, m, d) + frac - tz / 24 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
  const app = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * T));
  const e0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = e0 + 0.00256 * Math.cos(rad(125.04 - 1934.136 * T));
  const dec = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(app))));
  const yv = Math.tan(rad(eps / 2)) ** 2;
  const eot = 4 * deg(yv * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * yv * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * yv * yv * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { dec, eot };
}

/** Solar noon, sunrise and sunset in local minutes since midnight (`tz` hours east of UTC), for `date` (YYYY-MM-DD). */
export function almanac(date: string, lat: number, lng: number, tz: number) {
  const [y, m, d] = date.split('-').map(Number);
  let { eot } = sunAt(y, m, d, 0.5, tz);
  let noon = 720 - 4 * lng - eot + tz * 60;
  const s = sunAt(y, m, d, noon / 1440, tz);
  eot = s.eot;
  noon = 720 - 4 * lng - eot + tz * 60;
  const ha = deg(Math.acos(Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(s.dec))) - Math.tan(rad(lat)) * Math.tan(rad(s.dec))));
  return { noon, sunrise: noon - 4 * ha, sunset: noon + 4 * ha };
}

/** Local minutes as "HH:MM" (rounded to the minute). */
export const hhmm = (mins: number) => { const t = Math.round(mins); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

/** The Sun's elevation over a flat horizon at the day's solar noon (degrees; refraction left out), from the same
 *  declination: 90 - |lat - dec|. Negative in a polar night. */
export function noonElevation(date: string, lat: number, lng: number, tz: number): number {
  const [y, m, d] = date.split('-').map(Number);
  const { noon } = almanacNoon(y, m, d, lng, tz);
  return 90 - Math.abs(lat - sunAt(y, m, d, noon / 1440, tz).dec);
}

function almanacNoon(y: number, m: number, d: number, lng: number, tz: number) {
  let { eot } = sunAt(y, m, d, 0.5, tz);
  let noon = 720 - 4 * lng - eot + tz * 60;
  eot = sunAt(y, m, d, noon / 1440, tz).eot;
  noon = 720 - 4 * lng - eot + tz * 60;
  return { noon };
}
