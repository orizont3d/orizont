// The Sun on one date at a place: sunrise, sunset, solar noon, the day's length, the noon elevation and a noon
// shadow, every one DERIVED with the NOAA Solar Calculator formulas, never typed. New here: `sunDaySolar` (a point
// with no known time zone: local mean solar time, never a guessed zone) and `polarAt` (why a date has no sunrise).
import { almanac, noonElevation, sunAt } from './noaa';
import { placeTime } from './time';

/** The height whose noon shadow the story measures (a four-storey block). */
export const SKY_BUILDING_M = 10;

/** Hours east of UTC of a zone on a local date (DST included), from Intl through core/time.ts. */
export function zoneHours(date: string, timeZone: string): number {
  return (Date.parse(`${date}T12:00Z`) - placeTime(`${date}T12:00`, timeZone).getTime()) / 3600000;
}

export interface SunDay { date: string; sunrise: number; sunset: number; noon: number; length: number; elevation: number; shadow: number }

function dayAt(date: string, lng: number, lat: number, tz: number): SunDay | null {
  const a = almanac(date, lat, lng, tz);
  if (![a.sunrise, a.sunset, a.noon].every(Number.isFinite) || a.sunrise < 0 || a.sunset >= 1440) return null;
  const elevation = noonElevation(date, lat, lng, tz);
  return { date, sunrise: a.sunrise, sunset: a.sunset, noon: a.noon, length: a.sunset - a.sunrise, elevation, shadow: SKY_BUILDING_M / Math.tan((elevation * Math.PI) / 180) };
}

/** The Sun on one local date at the place: minutes since local midnight, the noon elevation (degrees) and the noon
 *  shadow of a SKY_BUILDING_M building (metres). null in a polar day or night (the almanac has no sunrise). */
export function sunDay(date: string, lng: number, lat: number, timeZone: string): SunDay | null {
  return dayAt(date, lng, lat, zoneHours(date, timeZone));
}

/** The same day in LOCAL MEAN SOLAR TIME (the clock of the point's own meridian: longitude / 15 hours east of UTC), for
 *  a point whose time zone is not known. No zone is guessed: the minutes are solar, and the text must say so. Solar
 *  noon then falls within the equation of time (about a quarter of an hour) of 12:00. null in a polar day or night. */
export function sunDaySolar(date: string, lng: number, lat: number): SunDay | null {
  return dayAt(date, lng, lat, lng / 15);
}

/** Why a date has no sunrise at a latitude: the Sun stays up ('day') or down ('night') all day; null when it rises
 *  and sets. The almanac's own horizon (the Sun's centre 0.833 degrees under a flat horizon). */
export function polarAt(date: string, lat: number): 'day' | 'night' | null {
  const [y, m, d] = date.split('-').map(Number), r = Math.PI / 180;
  const { dec } = sunAt(y, m, d, 0.5, 0);
  const cosH = Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec * r)) - Math.tan(lat * r) * Math.tan(dec * r);
  return cosH > 1 ? 'night' : cosH < -1 ? 'day' : null;
}
