// The SENSE of the flood water along the river, from the file of the pipeline step `flood-flow` (points every 150 m
// inside the official F100 extent, each with the bearing the water would go to, estimated from the slope of the water
// surface). The median angle between that estimate and the river line is 37.6 degrees: the sense is right on 92 % of
// the Somes, the exact angle is rough. So the layer does not draw the angle. It reads, per reach of the river, only
// whether the estimate goes the way OSM draws the river or against it, and puts arrows ON the river line.
//
// What is data and what is drawn:
// - DATA: the points' bearings (modelled, tier A); the river lines as OSM draws them (a waterway is drawn downstream).
// - RULE: a reach is REACH_M of a river line; its estimate is the mean bearing of the points within NEAR_M of it (the
//   file has a point every 150 m; the pipeline's own check read the 30 m cells within 50 m). Within UNCLEAR_DEG of
//   straight across the river the sense is not readable: the reach is "unclear" and gets no arrow.
// - NULL: a reach with no point near it (outside the official extent) has no arrow and no row.
// - DRAWN: where the arrows sit on the reach and how they drift (a sense, not a speed).
// Pure: no DOM, no fetch.
import { FLOW_RP } from './flow-flag';

/** A reach of a river line, m (the pipeline's check uses the same length). */
export const REACH_M = 250;
/** A point counts for a reach when it is this near to it, m (the spacing of the file's points). */
export const NEAR_M = 150;
/** Within this many degrees of straight across the river (90), the sense along it is not readable. */
export const UNCLEAR_DEG = 15;
/** Arrows on a reach are this far apart, m. */
export const ARROW_SPACING_M = 125;
/** How fast the arrows drift along the river, m of ground a second. Drawn, not a speed of the water. */
export const DRIFT_M_S = 12;

const RAD = Math.PI / 180;

export interface FlowPoint { lng: number; lat: number; /** Where the water goes, degrees clockwise from north. */ bearing: number; /** 0..1, relative, not a speed; null when not said. */ magnitude: number | null }
export interface FlowLine { id: string; name: string | null; coords: number[][] }
/** `with`: the estimate goes the way OSM draws the river; `against`: the other way; `unclear`: nearly across it. */
export type Sense = 'with' | 'against' | 'unclear';
export interface Reach {
  way: string;
  name: string | null;
  /** The reach's place on its line, from 0 at the line's first point. */
  index: number;
  /** The reach's own piece of the line, lng / lat, in the line's order. */
  path: [number, number][];
  lengthM: number;
  mid: [number, number];
  /** The bearing of the reach as OSM draws it (first to last point), degrees from north. */
  osmBearing: number;
  /** How many of the file's points are near the reach. */
  points: number;
  sense: Sense;
  /** The angle between the estimate and the reach as drawn, 0..180. */
  angleDeg: number;
  /** The way the arrows point along the reach, degrees from north; null when unclear. */
  bearing: number | null;
}

interface Feature { geometry?: { type?: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null }
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The file's points of the F100 scenario. Anything without a position or a bearing is left out. */
export function readFlow(fc: { features?: Feature[] } | null | undefined): FlowPoint[] {
  const out: FlowPoint[] = [];
  for (const f of fc?.features ?? []) {
    const c = f.geometry?.type === 'Point' ? (f.geometry.coordinates as unknown[]) : null, p = f.properties ?? {};
    if (!c || !num(c[0]) || !num(c[1]) || !num(p.bearing_deg)) continue;
    if (p.rp !== undefined && p.rp !== FLOW_RP) continue;
    out.push({ lng: c[0], lat: c[1], bearing: ((p.bearing_deg % 360) + 360) % 360, magnitude: num(p.magnitude_rel) ? p.magnitude_rel : null });
  }
  return out;
}

/** The river lines of rivers-context.geojson, as drawn (never reversed): rivers only (a stream beside the main river
 *  would read the main river's flood plain), nothing piped. */
export function readFlowRivers(fc: { features?: Feature[] } | null | undefined): FlowLine[] {
  const out: FlowLine[] = [];
  for (const f of fc?.features ?? []) {
    const g = f.geometry, p = f.properties ?? {};
    if (g?.type !== 'LineString' || p.kind !== 'rau' || p.hidden === 1 || p.hidden === true) continue;
    const coords = (g.coordinates as number[][]).filter((c) => Array.isArray(c) && num(c[0]) && num(c[1]));
    if (coords.length > 1) out.push({ id: String(p.id ?? ''), name: typeof p.name === 'string' ? p.name : null, coords });
  }
  return out;
}

type XY = [number, number];
const dist = (a: XY, b: XY) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function toSegment(p: XY, a: XY, b: XY): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Degrees clockwise from north of the vector (east, north). */
export const bearingOf = (east: number, north: number) => ((Math.atan2(east, north) / RAD) % 360 + 360) % 360;

/** The reaches that have an estimate. Metres are local (flat, about the points' mean latitude): fine over a city. */
export function reachesOf(lines: FlowLine[], points: FlowPoint[]): Reach[] {
  if (!points.length) return [];
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const kx = 111320 * Math.cos(lat0 * RAD), ky = 110574;
  const local = (c: number[]): XY => [c[0]! * kx, c[1]! * ky];
  const back = (p: XY): [number, number] => [p[0] / kx, p[1] / ky];
  const pts = points.map((p) => ({ xy: local([p.lng, p.lat]), e: Math.sin(p.bearing * RAD), n: Math.cos(p.bearing * RAD) }));
  const xs = pts.map((p) => p.xy[0]), ys = pts.map((p) => p.xy[1]);
  const box = [Math.min(...xs) - NEAR_M, Math.min(...ys) - NEAR_M, Math.max(...xs) + NEAR_M, Math.max(...ys) + NEAR_M];
  const out: Reach[] = [];
  for (const line of lines) {
    const xy = line.coords.map(local);
    if (!xy.some((p) => p[0] >= box[0]! && p[0] <= box[2]! && p[1] >= box[1]! && p[1] <= box[3]!)) continue;
    const cum = [0];
    for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1]! + dist(xy[i - 1]!, xy[i]!));
    const total = cum[cum.length - 1]!;
    /** The line between two distances along it: the cut ends and the line's own points between them. */
    const piece = (d0: number, d1: number): XY[] => {
      const at = (d: number): XY => {
        for (let i = 1; i < xy.length; i++) if (cum[i]! >= d) { const t = (d - cum[i - 1]!) / ((cum[i]! - cum[i - 1]!) || 1); return [xy[i - 1]![0] + t * (xy[i]![0] - xy[i - 1]![0]), xy[i - 1]![1] + t * (xy[i]![1] - xy[i - 1]![1])]; }
        return xy[xy.length - 1]!;
      };
      const mid = xy.filter((_, i) => cum[i]! > d0 && cum[i]! < d1);
      return [at(d0), ...mid, at(d1)];
    };
    const n = Math.max(1, Math.floor(total / REACH_M));
    for (let i = 0; i < n; i++) {
      const path = piece(i * REACH_M, Math.min(total, (i + 1) * REACH_M));
      const a = path[0]!, b = path[path.length - 1]!, d = dist(a, b);
      if (d === 0) continue;
      const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d;
      let e = 0, nn = 0, k = 0;
      // the reach's chord is what the pipeline's check measures against
      for (const p of pts) if (toSegment(p.xy, a, b) <= NEAR_M) { e += p.e; nn += p.n; k++; }
      if (!k) continue;
      const dot = (e * ux + nn * uy) / (Math.hypot(e, nn) || 1);
      const angleDeg = Math.acos(Math.max(-1, Math.min(1, dot))) / RAD;
      const sense: Sense = Math.abs(angleDeg - 90) <= UNCLEAR_DEG ? 'unclear' : dot > 0 ? 'with' : 'against';
      const osmBearing = bearingOf(ux, uy);
      let len = 0;
      for (let j = 1; j < path.length; j++) len += dist(path[j - 1]!, path[j]!);
      const half = piece(i * REACH_M, i * REACH_M + len / 2);
      out.push({ way: line.id, name: line.name, index: i, path: path.map(back), lengthM: len, mid: back(half[half.length - 1]!), osmBearing, points: k, sense, angleDeg,
        bearing: sense === 'unclear' ? null : sense === 'with' ? osmBearing : (osmBearing + 180) % 360 });
    }
  }
  return out;
}

export interface FlowArrow { lng: number; lat: number; /** The way the arrow points, degrees from north: along the river line. */ bearing: number; sense: 'with' | 'against' }

/** The arrows on the reaches at time `t` (seconds): ARROW_SPACING_M apart, each pointing along the river line where it
 *  sits, in the reach's sense; they drift that way with time. `reduced` (the visitor asked for less motion): the
 *  arrows of t = 0, whatever the time. Unclear reaches have none. */
export function arrowsAt(reaches: Reach[], t: number, reduced: boolean): FlowArrow[] {
  const out: FlowArrow[] = [];
  const shift = reduced || !Number.isFinite(t) ? 0 : (t * DRIFT_M_S) % ARROW_SPACING_M;
  for (const r of reaches) {
    if (r.sense === 'unclear') continue;
    const latK = Math.cos(r.mid[1] * RAD) * 111320;
    const seg: { a: [number, number]; b: [number, number]; from: number; len: number }[] = [];
    let total = 0;
    for (let j = 1; j < r.path.length; j++) {
      const a = r.path[j - 1]!, b = r.path[j]!, len = Math.hypot((b[0] - a[0]) * latK, (b[1] - a[1]) * 110574);
      if (len > 0) { seg.push({ a, b, from: total, len }); total += len; }
    }
    if (!total) continue;
    // measured downstream of the estimate: from the line's start when `with`, from its end when `against`
    for (let along = ARROW_SPACING_M / 2 + shift - ARROW_SPACING_M; along < total; along += ARROW_SPACING_M) {
      if (along < 0) continue;
      const at = r.sense === 'with' ? along : total - along;
      const s = seg.find((x) => at <= x.from + x.len) ?? seg[seg.length - 1]!;
      const k = Math.max(0, Math.min(1, (at - s.from) / s.len));
      const along0 = bearingOf((s.b[0] - s.a[0]) * latK, (s.b[1] - s.a[1]) * 110574);
      out.push({ lng: s.a[0] + k * (s.b[0] - s.a[0]), lat: s.a[1] + k * (s.b[1] - s.a[1]), bearing: r.sense === 'with' ? along0 : (along0 + 180) % 360, sense: r.sense });
      if (out.length > 5000) return out;
    }
  }
  return out;
}

const SECTORS = {
  en: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  ro: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-vest', 'vest', 'nord-vest'],
} as const;
/** A bearing as one of eight words: the precision the estimate has. */
export const sectorWord = (bearing: number, lang: 'en' | 'ro'): string => SECTORS[lang][Math.round((((bearing % 360) + 360) % 360) / 45) % 8]!;

export interface FlowSummary { reaches: number; withOsm: number; against: number; unclear: number }
export function summaryOf(reaches: Reach[]): FlowSummary {
  const n = (s: Sense) => reaches.filter((r) => r.sense === s).length;
  return { reaches: reaches.length, withOsm: n('with'), against: n('against'), unclear: n('unclear') };
}
