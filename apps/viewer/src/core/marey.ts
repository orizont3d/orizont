// A Marey diagram of one line (time across, distance along the line up): every trip is a line, its slope is its speed,
// a flat piece is a stop, the gap between two lines at a stop is the headway, and a bunch of lines leaning together is a
// convoy. This is the pure core: the position of every vehicle by time and by distance, from the stop times of a GTFS
// feed (the trips of ONE direction of ONE route, already chosen by the caller). It draws nothing and reads no file.
//
// Null over wrong: a stop time the feed leaves empty is interpolated only BETWEEN two timed stops (what the GTFS
// specification says for untimed stops), never beyond them; a trip whose times go backwards, or with fewer than two
// usable stops, gives no line; a time outside a trip's service has no position. Distances are those the caller gives
// (shape_dist_traveled, or `cumulativeMetres` over the stops' coordinates, a straight-line lower bound that the
// diagram's note must say is not the street's length).
import type { Lang } from './types';

export interface MareyStop { id: string; name: string; /** metres from the first stop along the line */ distM: number }
export interface StopTime { stopId: string; /** seconds after midnight of the service day (GTFS allows 24h or more); null = not given */ arrival: number | null; departure: number | null }
export interface MareyTrip { id: string; times: StopTime[] }
export interface ProfilePoint { t: number; d: number }
export interface TripProfile { id: string; points: ProfilePoint[] }

/** "HH:MM:SS" (or "H:MM:SS", hours may pass 24) to seconds; null for an empty or malformed value. */
export function parseGtfsTime(s: string | null | undefined): number | null {
  const m = /^\s*(\d{1,3}):([0-5]\d):([0-5]\d)\s*$/.exec(s ?? '');
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null;
}

/** Seconds as "HH:MM" (past 24 h it keeps counting: 25:10, as the feed says it). */
export const clockText = (sec: number): string => `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`;

/** Metres from the first point along a chain of [lng, lat] points (haversine on a 6371 km sphere). */
export function cumulativeMetres(pts: [number, number][]): number[] {
  const R = 6371008.8, rad = Math.PI / 180;
  const out = [0];
  for (let i = 1; i < pts.length; i++) {
    const [lo1, la1] = pts[i - 1], [lo2, la2] = pts[i];
    const a = Math.sin(((la2 - la1) * rad) / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(((lo2 - lo1) * rad) / 2) ** 2;
    out.push(out[i - 1] + 2 * R * Math.asin(Math.min(1, Math.sqrt(a))));
  }
  return out;
}

/** The trip as a polyline of (time, distance): arrival and departure at each stop (a flat piece for the dwell). Null when
 *  the trip does not run through two of the line's stops, or its times are not in order. */
export function tripProfile(trip: MareyTrip, stops: MareyStop[]): TripProfile | null {
  const dist = new Map(stops.map((s) => [s.id, s.distM]));
  const rows = trip.times.filter((r) => dist.has(r.stopId));
  if (rows.length < 2) return null;
  // One time per stop and side: a missing arrival takes the departure (and the other way round) of the same stop.
  const arr = rows.map((r) => r.arrival ?? r.departure);
  const dep = rows.map((r) => r.departure ?? r.arrival);
  // Interpolate the stops with no time at all, between the timed ones only, by distance.
  const d = rows.map((r) => dist.get(r.stopId)!);
  const timed = arr.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  if (timed.length < 2) return null;
  for (let k = 0; k < timed.length - 1; k++) {
    const a = timed[k], b = timed[k + 1];
    for (let i = a + 1; i < b; i++) {
      const span = d[b] - d[a];
      if (!(span > 0)) return null;
      const t = dep[a]! + ((arr[b]! - dep[a]!) * (d[i] - d[a])) / span;
      arr[i] = dep[i] = t;
    }
  }
  const lo = timed[0], hi = timed[timed.length - 1];
  const points: ProfilePoint[] = [];
  for (let i = lo; i <= hi; i++) {
    const a = arr[i]!, e = dep[i]!;
    if (e < a) return null;
    points.push({ t: a, d: d[i] });
    if (e > a) points.push({ t: e, d: d[i] });
  }
  for (let i = 1; i < points.length; i++) if (points[i].t < points[i - 1].t || points[i].d < points[i - 1].d) return null;
  return { id: trip.id, points };
}

/** The distance along the line at time `t`; null before the first stop or after the last one (not in service). */
export function positionAt(p: TripProfile, t: number): number | null {
  const pts = p.points;
  if (!pts.length || t < pts[0].t || t > pts[pts.length - 1].t) return null;
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].t) {
      const a = pts[i - 1], b = pts[i];
      return b.t === a.t ? b.d : a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t);
    }
  }
  return pts[pts.length - 1].d;
}

/** The time at which the trip reaches distance `d` (the first time, at a stop it is the arrival); null outside its run. */
export function timeAtDistance(p: TripProfile, d: number): number | null {
  const pts = p.points;
  if (!pts.length || d < pts[0].d || d > pts[pts.length - 1].d) return null;
  for (let i = 1; i < pts.length; i++) {
    if (d <= pts[i].d) {
      const a = pts[i - 1], b = pts[i];
      return b.d === a.d ? a.t : a.t + ((b.t - a.t) * (d - a.d)) / (b.d - a.d);
    }
  }
  return pts[pts.length - 1].t;
}

/** Km/h on each leg between two stops (the slope of the line); null when the leg has no time or no length. */
export function legSpeeds(p: TripProfile): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 1; i < p.points.length; i++) {
    const a = p.points[i - 1], b = p.points[i];
    if (b.d === a.d) continue; // a dwell is not a leg
    out.push(b.t > a.t ? ((b.d - a.d) / (b.t - a.t)) * 3.6 : null);
  }
  return out;
}

export interface TripFacts { id: string; start: number; end: number; runSeconds: number; /** km/h over the whole run including dwells (commercial speed) */ averageKmh: number | null }

export function tripFacts(p: TripProfile): TripFacts {
  const a = p.points[0], b = p.points[p.points.length - 1];
  const run = b.t - a.t;
  return { id: p.id, start: a.t, end: b.t, runSeconds: run, averageKmh: run > 0 && b.d > a.d ? ((b.d - a.d) / run) * 3.6 : null };
}

/** Gaps in seconds between the successive departures of the trips at one stop (sorted by time); empty for fewer than two. */
export function headwaysAt(trips: MareyTrip[], stopId: string): number[] {
  const ts = trips.map((t) => t.times.find((r) => r.stopId === stopId)).map((r) => r?.departure ?? r?.arrival ?? null).filter((v): v is number => v !== null).sort((a, b) => a - b);
  return ts.slice(1).map((t, i) => t - ts[i]);
}

export interface MareyDiagram {
  /** time range shown, seconds; distance range shown, metres */
  t0: number; t1: number; d0: number; d1: number;
  /** one horizontal guide per stop, y 0..1 from the first stop up */
  stops: { id: string; name: string; y: number }[];
  /** one line per trip, x and y in 0..1 */
  lines: { id: string; points: { x: number; y: number }[] }[];
  /** trips left out, with why (no two stops, times out of order) */
  skipped: { id: string; why: 'too-few-stops' | 'times-out-of-order' }[];
}

/** The diagram's geometry from the line's stops and its trips, scaled to the unit square. Null when no trip has a line. */
export function mareyDiagram(stops: MareyStop[], trips: MareyTrip[]): MareyDiagram | null {
  const sorted = [...stops].sort((a, b) => a.distM - b.distM);
  const profiles: TripProfile[] = [];
  const skipped: MareyDiagram['skipped'] = [];
  for (const tr of trips) {
    const p = tripProfile(tr, sorted);
    if (p) profiles.push(p);
    else skipped.push({ id: tr.id, why: tr.times.filter((r) => sorted.some((s) => s.id === r.stopId)).length < 2 ? 'too-few-stops' : 'times-out-of-order' });
  }
  if (!profiles.length) return null;
  const t0 = Math.min(...profiles.map((p) => p.points[0].t)), t1 = Math.max(...profiles.map((p) => p.points[p.points.length - 1].t));
  const d0 = sorted[0].distM, d1 = sorted[sorted.length - 1].distM;
  const x = (t: number) => (t1 > t0 ? (t - t0) / (t1 - t0) : 0), y = (d: number) => (d1 > d0 ? (d - d0) / (d1 - d0) : 0);
  return {
    t0, t1, d0, d1,
    stops: sorted.map((s) => ({ id: s.id, name: s.name, y: y(s.distM) })),
    lines: profiles.map((p) => ({ id: p.id, points: p.points.map((q) => ({ x: x(q.t), y: y(q.d) })) })),
    skipped,
  };
}

/** The text alternative: one sentence of what the diagram shows, then every trip (start, end, minutes, average speed). */
export function mareyText(stops: MareyStop[], trips: MareyTrip[], lang: Lang, lineName = ''): string {
  const sorted = [...stops].sort((a, b) => a.distM - b.distM);
  const facts = trips.map((t) => tripProfile(t, sorted)).filter((p): p is TripProfile => !!p).map(tripFacts).sort((a, b) => a.start - b.start);
  if (!facts.length || sorted.length < 2) return lang === 'ro' ? 'Nicio cursă cu ore complete pentru diagrama liniei.' : 'No trip with complete times for the line\'s diagram.';
  const km = ((sorted[sorted.length - 1].distM - sorted[0].distM) / 1000).toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: 1 });
  const head = lang === 'ro'
    ? `${lineName ? lineName + ': ' : ''}${facts.length} ${facts.length === 1 ? 'cursă' : 'curse'} între ${sorted[0].name} și ${sorted[sorted.length - 1].name}, ${km} km (în linie dreaptă între stații), de la ${clockText(facts[0].start)} la ${clockText(Math.max(...facts.map((f) => f.end)))}.`
    : `${lineName ? lineName + ': ' : ''}${facts.length} ${facts.length === 1 ? 'trip' : 'trips'} between ${sorted[0].name} and ${sorted[sorted.length - 1].name}, ${km} km (straight line between stops), from ${clockText(facts[0].start)} to ${clockText(Math.max(...facts.map((f) => f.end)))}.`;
  const rows = facts.map((f) => {
    const min = Math.round(f.runSeconds / 60), v = f.averageKmh === null ? null : Math.round(f.averageKmh);
    return `${clockText(f.start)}: ${min} min${v === null ? '' : `, ${v} km/h`}`;
  });
  return `${head} ${rows.join('; ')}.`;
}
