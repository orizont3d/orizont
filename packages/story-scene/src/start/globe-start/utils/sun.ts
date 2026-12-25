import * as THREE from "three";

const DEG2RAD = Math.PI / 180;

/** The start page sets the chosen moment here (null = now). */
let globeMoment: Date | null = null;
export function setGlobeMoment(d: Date | null) { globeMoment = d ?? new Date(); }
/** `fn` run with the Sun of `d` (one still frame of the scene at another moment, the clip's ending),
 *  then the moment as it was; the Sun goes on through computeSunDirection, the one path for both. */
export function withGlobeMoment<T>(d: Date, fn: () => T): T {
  const was = globeMoment;
  globeMoment = d;
  try { return fn(); } finally { globeMoment = was; }
}
/** The moment set by the start page (a fixed date, 21 June 2025 12:00 UTC, when none was set). */
export const getGlobeMoment = () => globeMoment ?? new Date("2025-06-21T12:00:00Z");

function julianDay(date: Date) {
  return date.getTime() / 86400000 + 2440587.5;
}

/**
 * NOAA-based solar position.
 * Writes normalized WORLD-space sun direction into `out` and returns it (zero allocation).
 * If `out` is omitted, allocates and returns a new Vector3 (for one-off callers).
 */
export function computeSunDirection(
  out?: THREE.Vector3,
  date?: Date,
): THREE.Vector3 {
  // The moment from the link (w) when no date is passed; the fixed date otherwise.
  const d = date ?? globeMoment ?? new Date("2025-06-21T12:00:00Z");
  const jd = julianDay(d);
  const T = (jd - 2451545.0) / 36525.0;

  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const C =
    Math.sin(M * DEG2RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * DEG2RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * DEG2RAD) * 0.000289;
  const trueLong = L0 + C;
  const epsilon = 23.439291 - 0.0130042 * T;
  const declination = Math.asin(
    Math.sin(epsilon * DEG2RAD) * Math.sin(trueLong * DEG2RAD),
  );

  const utcHours =
    d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const hourAngle = (utcHours / 24) * Math.PI * 2 - Math.PI;

  const x = Math.cos(declination) * Math.cos(hourAngle);
  const y = Math.sin(declination);
  const z = Math.cos(declination) * Math.sin(hourAngle);

  if (out) {
    out.set(x, y, z).normalize();
    return out;
  }
  return new THREE.Vector3(x, y, z).normalize();
}
