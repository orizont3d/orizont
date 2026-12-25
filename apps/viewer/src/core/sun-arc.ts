// The Sun's path over the map: the day's arc on a dome of `radius` metres around the place's centre, in the map's
// local frame (x east, y north, z up), with a disc at every full hour of the place's clock and, on an eclipse day, a
// string of small discs through the eclipse showing the Sun's phases (Bogachev's eclipse strip). The day comes from
// the clock; the June and December solstices as faint arcs beside it.
import { sunPath, solsticeDays } from './sun-path';
import { placeTime, wallClock } from './time';
import { eclipseAt, eclipseOfDay } from './eclipse';
import { getPosition } from 'suncalc';

export interface SunArcLook { enabled: boolean; radius: number; solstices: boolean; /** Minutes between the phase discs of an eclipse. */ phaseStep: number }
export const SUN_ARC: SunArcLook = { enabled: false, radius: 900, solstices: true, phaseStep: 10 };

export interface ArcDisc {
  at: [number, number, number];
  /** "07", "12": the local hour, or '' for a phase disc. */
  label: string;
  /** The Moon over the disc, in Sun radii (x east, y up), or null without an eclipse. */
  moon: { dx: number; dy: number; r: number; obscured: number } | null;
  kind: 'hour' | 'phase' | 'now';
}

const R = Math.PI / 180;
/** A Sun direction (altitude, azimuth in degrees) to the local frame at `radius` metres. */
export function domePoint(altitude: number, azimuth: number, radius: number): [number, number, number] {
  const c = Math.cos(altitude * R);
  return [Math.sin(azimuth * R) * c * radius, Math.cos(azimuth * R) * c * radius, Math.sin(altitude * R) * radius];
}

const toLocal = (v: [number, number, number], radius: number): [number, number, number] => [v[0] * radius, -v[2] * radius, v[1] * radius];

/** The arcs (the day's, then the solstices') as point lists, above the horizon only. */
export function sunArcs(dayIso: string, lat: number, lng: number, timeZone: string, look: SunArcLook): { day: [number, number, number][]; solstices: [number, number, number][][] } {
  const noon = placeTime(`${dayIso}T12:00`, timeZone);
  const day = sunPath(noon, lat, lng, 5).map((p) => toLocal(p.v, look.radius));
  const solstices = look.solstices ? solsticeDays(noon).map((d) => sunPath(d, lat, lng, 5).map((p) => toLocal(p.v, look.radius))) : [];
  return { day, solstices };
}

const moonOf = (t: Date, lat: number, lng: number) => {
  const e = eclipseAt(t, lat, lng);
  return e.obscured > 0 ? { dx: e.dx, dy: e.dy, r: e.moon, obscured: e.obscured } : null;
};

/** The discs: every full hour with the Sun up, the eclipse's phases, and the Sun at the clock's moment. */
export function sunDiscs(clock: string, lat: number, lng: number, timeZone: string, look: SunArcLook): ArcDisc[] {
  const dayIso = clock.slice(0, 10);
  const out: ArcDisc[] = [];
  for (let h = 0; h < 24; h++) {
    const hh = String(h).padStart(2, '0');
    const t = placeTime(`${dayIso}T${hh}:00`, timeZone);
    const p = getPosition(t, lat, lng);
    if (p.altitude <= 0) continue;
    out.push({ at: domePoint(p.altitude, p.azimuth, look.radius), label: hh, moon: moonOf(t, lat, lng), kind: 'hour' });
  }
  const ecl = eclipseOfDay(placeTime(`${dayIso}T12:00`, timeZone), lat, lng);
  if (ecl && wallClock(ecl.max, timeZone).date === dayIso) {
    for (let t = ecl.start.getTime(); t <= ecl.end.getTime(); t += look.phaseStep * 60000) {
      const d = new Date(t), p = getPosition(d, lat, lng);
      out.push({ at: domePoint(p.altitude, p.azimuth, look.radius), label: '', moon: moonOf(d, lat, lng), kind: 'phase' });
    }
  }
  const now = placeTime(clock, timeZone), p = getPosition(now, lat, lng);
  if (p.altitude > 0) out.push({ at: domePoint(p.altitude, p.azimuth, look.radius), label: '', moon: moonOf(now, lat, lng), kind: 'now' });
  return out;
}
