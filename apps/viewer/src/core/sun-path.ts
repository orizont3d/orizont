// The Sun's path over a place on a given day: every `step` minutes from 00:00 UTC of that day for 24 h, the Sun's
// direction when it is above the horizon, as dome vectors (x east, y up, z south, the frame of the sky dome). With
// the day itself and the two solstices it shows how high the Sun climbs over the city through the year.
import { getPosition } from 'suncalc';

export interface SunPoint { t: Date; alt: number; v: [number, number, number] }

export function sunPath(day: Date, lat: number, lng: number, step = 10): SunPoint[] {
  const start = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
  const out: SunPoint[] = [];
  for (let m = 0; m < 24 * 60; m += step) {
    const t = new Date(start + m * 60000);
    // suncalc 2: degrees; the altitude refraction-corrected, the azimuth clockwise from north.
    const p = getPosition(t, lat, lng);
    if (p.altitude <= 0) continue;
    const alt = (p.altitude * Math.PI) / 180, az = (p.azimuth * Math.PI) / 180;
    const c = Math.cos(alt);
    out.push({ t, alt: p.altitude, v: [Math.sin(az) * c, Math.sin(alt), -Math.cos(az) * c] });
  }
  return out;
}

/** The June and December solstice days of a date's year. */
export const solsticeDays = (d: Date): [Date, Date] => [new Date(Date.UTC(d.getUTCFullYear(), 5, 21)), new Date(Date.UTC(d.getUTCFullYear(), 11, 21))];
