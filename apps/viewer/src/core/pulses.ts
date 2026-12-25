// Pulses on the real departures: every
// time a train leaves a station in the timetable (a weekday of the static GTFS), a ring of light spreads from it and
// fades. Time runs from the clock's hour, faster than real (`speed`, said in the notes), so the rhythm of the network
// shows: busy stations pulse often, quiet ones rarely, the night thins out. Only stations and times from the feed.

export const PULSES = {
  enabled: false,
  /** How much faster than real the departures run from the clock's hour (30 = a minute every 2 s). */
  speed: 30,
  /** How long a pulse lives, timetable seconds, and how far it spreads, metres (x the size). */
  life: 50,
  radius: 90,
  size: 1,
  /** Colour ('' = the theme's accent). */
  color: '',
};
export type PulsesLook = typeof PULSES;

export interface Departures { day: string; feed: string; stations: { id: string; name: string; at: [number, number]; d: number[] }[] }

/** The delta-encoded seconds of a station, back to sorted seconds after midnight. */
export function undelta(d: number[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const x of d) { t += x; out.push(t); }
  return out;
}

/** Seconds since the last departure at or before `t` (seconds after midnight), across midnight; Infinity with none. */
export function sinceLast(times: number[], t: number): number {
  if (!times.length) return Infinity;
  let lo = 0, hi = times.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; }
  return lo > 0 ? t - times[lo - 1] : t + 86400 - times[times.length - 1];
}
