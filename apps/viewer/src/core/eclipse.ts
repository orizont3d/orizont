// Solar eclipses from the place: the Moon's and the Sun's apparent discs from suncalc (the Moon with its parallax,
// so topocentric), their overlap as the share of the Sun hidden. Checked against 2 Aug 2027 over Cluj (partial,
// maximum ~12:25 local, magnitude 0.551): this gives 12:28 and 0.552. The light of the map dims with it.
import { getMoonPosition, getPosition } from 'suncalc';

const R = Math.PI / 180;
const MOON_KM = 1737.4, EARTH_KM = 6378.14;

/** The Sun's apparent radius in degrees on a date (the Earth's orbit: 0.2624 in July to 0.2710 in January). */
export function sunRadius(t: Date): number {
  const doy = (t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000;
  return 0.26656 / (1 - 0.01671 * Math.cos(2 * Math.PI * (doy - 3) / 365.25));
}

/** The share of a disc of radius `rs` hidden by a disc of radius `rm` whose centre is `d` away (same units). */
export function obscuration(d: number, rs: number, rm: number): number {
  if (d >= rs + rm) return 0;
  if (d <= Math.abs(rm - rs)) return rm >= rs ? 1 : (rm * rm) / (rs * rs);
  const a = rs * rs * Math.acos((d * d + rs * rs - rm * rm) / (2 * d * rs));
  const b = rm * rm * Math.acos((d * d + rm * rm - rs * rs) / (2 * d * rm));
  const c = 0.5 * Math.sqrt((-d + rs + rm) * (d + rs - rm) * (d - rs + rm) * (d + rs + rm));
  return Math.min(1, (a + b - c) / (Math.PI * rs * rs));
}

export interface EclipseNow {
  /** Share of the Sun's disc hidden, 0..1. */
  obscured: number;
  /** The Moon's diameter over the Sun's covered: the eclipse's magnitude (0 when none). */
  magnitude: number;
  /** The Moon's centre from the Sun's, in Sun radii: x to the east along the horizon, y up. */
  dx: number; dy: number;
  /** The Moon's radius in Sun radii. */
  moon: number;
  sunAltitude: number;
}

export function eclipseAt(t: Date, lat: number, lng: number): EclipseNow {
  const s = getPosition(t, lat, lng), m = getMoonPosition(t, lat, lng);
  const d = Math.acos(Math.min(1, Math.sin(s.altitude * R) * Math.sin(m.altitude * R) + Math.cos(s.altitude * R) * Math.cos(m.altitude * R) * Math.cos((s.azimuth - m.azimuth) * R))) / R;
  const rs = sunRadius(t);
  // The Moon seen from the place, not the Earth's centre: nearer by about the Earth's radius times sin(altitude).
  const rm = Math.asin(MOON_KM / (m.distance - EARTH_KM * Math.sin(Math.max(0, m.altitude) * R))) / R;
  const daz = ((((m.azimuth - s.azimuth) % 360) + 540) % 360) - 180;
  const up = s.altitude > -1;
  return {
    obscured: up ? obscuration(d, rs, rm) : 0,
    magnitude: up && d < rs + rm ? (rs + rm - d) / (2 * rs) : 0,
    dx: (daz * Math.cos(s.altitude * R)) / rs, dy: (m.altitude - s.altitude) / rs, moon: rm / rs, sunAltitude: s.altitude,
  };
}

export interface EclipseDay { start: Date; max: Date; end: Date; obscured: number; magnitude: number }

/** The eclipse seen from the place on a UTC day (the Sun up), to the minute; null without one. */
export function eclipseOfDay(day: Date, lat: number, lng: number): EclipseDay | null {
  const t0 = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
  // A coarse pass first: the Moon is more than 10 degrees from the Sun on any day without an eclipse.
  let near = false;
  for (let h = 0; h < 24 && !near; h++) {
    const t = new Date(t0 + h * 3600000);
    const s = getPosition(t, lat, lng), m = getMoonPosition(t, lat, lng);
    if (Math.abs(s.altitude - m.altitude) < 15 && Math.abs(((((s.azimuth - m.azimuth) % 360) + 540) % 360) - 180) < 20) near = true;
  }
  if (!near) return null;
  let best: EclipseDay | null = null, start: Date | null = null, end: Date | null = null;
  for (let min = 0; min < 1440; min++) {
    const t = new Date(t0 + min * 60000);
    const e = eclipseAt(t, lat, lng);
    if (e.obscured <= 0) continue;
    start ??= t;
    end = t;
    if (!best || e.obscured > best.obscured) best = { start: t, max: t, end: t, obscured: e.obscured, magnitude: e.magnitude };
  }
  return best && start && end ? { ...best, start, end } : null;
}

/** The next eclipse seen from the place from `from`, looking `days` ahead (days near a new moon only). */
export function nextEclipse(from: Date, lat: number, lng: number, days = 1500): EclipseDay | null {
  for (let i = 0; i < days; i++) {
    const day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i));
    const e = eclipseOfDay(day, lat, lng);
    if (e && e.end.getTime() >= from.getTime()) return e;
  }
  return null;
}
