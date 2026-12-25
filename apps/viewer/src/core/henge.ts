// "Manhattanhenge" and its kin: the days the sun sets (or rises) along a street's axis, from the real sun (suncalc)
// and the street's bearing in OSM. The sun's direction is taken when its centre stands on the horizon (the "half
// sun" of the Manhattan custom) on a flat horizon unless one is given; the published Manhattan dates use the real
// skyline across the Hudson, a little higher, so they fall a day or two nearer the solstice.
import { getPosition, getTimes } from 'suncalc';

/** Atmospheric refraction at the horizon, in degrees: the apparent sun stands this much above the geometric one. */
export const HORIZON_REFRACTION = 0.57;

export interface HengeDay { date: string; azimuth: number; at: Date; kind: 'sunset' | 'sunrise' }

const norm = (a: number) => ((a % 360) + 360) % 360;
const diff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

/** The sun's azimuth (degrees from north, clockwise) at the moment its centre stands on a horizon `horizon` degrees
 *  high (0 = flat; a skyline across a river is a little higher), refraction (0.57 degrees) included: found by halving
 *  between solar noon and the end of civil twilight (or its start, for the rising). */
function edgeAzimuth(day: Date, lat: number, lng: number, kind: 'sunset' | 'sunrise', horizon = 0): { az: number; at: Date } | null {
  const t = getTimes(new Date(day.getTime() + 12 * 3600e3), lat, lng);
  const noon = t.solarNoon, far = kind === 'sunset' ? t.dusk : t.dawn;
  if (!(noon instanceof Date) || !(far instanceof Date) || Number.isNaN(far.getTime())) return null;
  const target = horizon - HORIZON_REFRACTION;
  let a = noon.getTime(), b = far.getTime();
  for (let i = 0; i < 30; i++) {
    const mid = (a + b) / 2;
    const above = getPosition(new Date(mid), lat, lng).altitude > target;
    if (above) a = mid; else b = mid;
  }
  const at = new Date((a + b) / 2);
  return { az: norm(getPosition(at, lat, lng).azimuth), at };
}

export interface HengeEdge { date: string; az: number; at: Date }

/** The sun's setting (or rising) azimuth for every day of `year` at one place: computed once, matched to every street. */
export function hengeTable(lat: number, lng: number, year: number, kind: 'sunset' | 'sunrise' = 'sunset', horizon = 0): HengeEdge[] {
  const out: HengeEdge[] = [];
  for (let d = 0; d < 366; d++) {
    const day = new Date(Date.UTC(year, 0, 1 + d));
    if (day.getUTCFullYear() !== year) break;
    const e = edgeAzimuth(day, lat, lng, kind, horizon);
    if (e) out.push({ date: day.toISOString().slice(0, 10), az: e.az, at: e.at });
  }
  return out;
}

/** The days a table's sun lines up with an axis (either way along it) within `tolerance` degrees, the closest of each run. */
export function matchAxis(table: HengeEdge[], bearing: number, kind: 'sunset' | 'sunrise', tolerance = 0.6): HengeDay[] {
  const out: HengeDay[] = [];
  let run: HengeDay | null = null, best = Infinity;
  for (const e of table) {
    const off = Math.min(Math.abs(diff(e.az, bearing)), Math.abs(diff(e.az, bearing + 180)));
    if (off <= tolerance) {
      if (off < best) { best = off; run = { date: e.date, azimuth: e.az, at: e.at, kind }; }
    } else if (run) { out.push(run); run = null; best = Infinity; }
  }
  if (run) out.push(run);
  return out;
}

/** The days of `year` when the sun sets (or rises) within `tolerance` degrees of the street's axis `bearing` (either
 *  way along it), the closest day of each run. */
export function hengeDays(bearing: number, lat: number, lng: number, year: number, kind: 'sunset' | 'sunrise' = 'sunset', tolerance = 0.6, horizon = 0): HengeDay[] {
  return matchAxis(hengeTable(lat, lng, year, kind, horizon), bearing, kind, tolerance);
}
