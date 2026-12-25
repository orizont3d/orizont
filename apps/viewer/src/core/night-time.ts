// The sky is opened at night: if the clock shows daylight or twilight at a spot, the first moment of real night
// after it (the Sun 18 degrees below the horizon: astronomical night), searched in 10-minute steps over a day. Where
// that never comes (high-latitude summer), the darkest moment of the next 24 hours. Pure, tested.
import { equatorial } from '../three/planets';
import { altitude } from './sky-moment';

const STEP = 10 * 60 * 1000;

export const sunAltitude = (lng: number, lat: number, date: Date) => {
  const s = equatorial('sun', date);
  return altitude(s.ra, s.dec, lng, lat, date);
};

/** `date` itself if it is already night at the spot, else the first night moment after it (or the darkest one). */
export function nightAt(lng: number, lat: number, date: Date, limit = -18): { when: Date; shifted: boolean } {
  if (sunAltitude(lng, lat, date) <= limit) return { when: date, shifted: false };
  let darkest = date, low = Infinity;
  for (let t = date.getTime() + STEP; t <= date.getTime() + 86400000; t += STEP) {
    const d = new Date(t);
    const a = sunAltitude(lng, lat, d);
    if (a <= limit) return { when: d, shifted: true };
    if (a < low) { low = a; darkest = d; }
  }
  return { when: darkest, shifted: true };
}

/** `date` itself if the Sun is at least `minAlt` degrees up at the spot, else the next moment it is (for shadows). */
export function dayAt(lng: number, lat: number, date: Date, minAlt = 20): { when: Date; shifted: boolean } {
  if (sunAltitude(lng, lat, date) >= minAlt) return { when: date, shifted: false };
  let best = date, high = -Infinity;
  for (let t = date.getTime() + STEP; t <= date.getTime() + 86400000; t += STEP) {
    const d = new Date(t);
    const a = sunAltitude(lng, lat, d);
    if (a >= minAlt) return { when: d, shifted: true };
    if (a > high) { high = a; best = d; }
  }
  return { when: best, shifted: true };
}
