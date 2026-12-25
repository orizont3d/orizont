// The lands that joined in 1918 are washed with the colour of their date, the border each pair shared goes out, the 41
// cities light in the order of the date. A step's `fx.unire` says, per element, a value from 0 to 1 that is either
// fixed or a ramp inside the step (`at` seconds in, `dur` seconds long); the state at a moment is a pure function of
// the clip's clock, so Play and the export draw the same frame. Story mode and reduced motion read the step's END
// state (no clock). The map side is map/unire.ts.
import type { Story } from './stories';

export type Ramp = { from?: number; to: number; at?: number; dur?: number };
/** A number, a ramp, or ramps in sequence (each starts from where the one before ended: a hold is two ramps with a gap). */
export type Val = number | Ramp | Ramp[];
export const REGIONS = ['regat', 'basarabia', 'bucovina', 'transilvania'] as const;
export const LINES = ['regat|basarabia', 'regat|bucovina', 'regat|transilvania', 'bucovina|transilvania', 'basarabia|bucovina'] as const;
export interface UnireSpec {
  enabled: boolean;
  /** The colour wash of each land, 0 (bare sheet) to 1 (its date's colour). */
  tint: Partial<Record<(typeof REGIONS)[number], Val>>;
  /** The dotted ink border two lands shared: 1 drawn, 0 gone. A line not named is drawn. */
  lines: Partial<Record<(typeof LINES)[number], Val>>;
  /** The dotted outer edge of the lands. */
  edges: Val;
  /** How much of the 41 cities is lit, in the order of the date (0 none, 1 all). */
  cities: Val;
  /** Cities shown whatever `cities` says (Alba Iulia, Sibiu, Bucuresti on the journey step). */
  cityIds: string[];
  /** Region names on the map (ids of labels.geojson): an id is there from the step's start, `{id, at}` fades in `at` seconds in. */
  labels: (string | { id: string; at: number })[];
  /** A ring that grows out of Alba Iulia, 0 to 1. */
  pulse: Val;
  /** The paper envelope at Bucuresti, drawn by us, marked illustrative. */
  envelope: Val;
  /** 0: the lands as OpenHistoricalMap draws them (the border of 1920); 1: cut at today's Romanian border, so no colour stays over today's Moldova or Ukraine. */
  today: Val;
  /** The Kingdom before 1918 by date, 0 none, 1 = 1859, 2 = 1878 (with Dobruja; the gained land and the lost south of
   * Bessarabia drawn), 3 = 1913 (with Southern Dobruja); between two numbers the two states cross-fade. */
  era: Val;
  /** The pen's contour of each land, 0 not begun, 1 closed (the contour then dissolves into the colour of its date). */
  outline: Partial<Record<(typeof REGIONS)[number], Val>>;
  /** The ink lines from the seats of the ~130 electoral districts to Alba Iulia: 0 none, 1 all arrived (the lines
   * arrive one after another). */
  delegates: Val;
  /** The district seats as ink points, 0 to 1. */
  seats: Val;
  /** The portal (spec 2, M6): a ring of ink that opens out of Alba Iulia, 0 none, 1 its widest (the map of today comes in as it passes). */
  portal: Val;
  /** The ink line Alba Iulia -> Sibiu -> Bucuresti, drawn progressively: 0 none, 1 whole (illustrative, not the actual route). */
  route: Val;
  /** The overall scale of the wash (the complication step lets the colours fade). */
  fade: Val;
}
export interface UnireState { tint: Record<string, number>; lines: Record<string, number>; edges: number; cities: number; cityIds: string[]; labels: Record<string, number>; pulse: number; envelope: number; fade: number; today: number; era: number; route: number; portal: number; outline: Record<string, number>; delegates: number; seats: number }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** A value at `t` seconds into the step; `before` is where a ramp without `from` starts. */
export function valueAt(v: Val | undefined, t: number, before: number): number {
  if (v === undefined) return before;
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.reduce((now, r) => valueAt(r, t, now), before);
  const from = v.from ?? before, at = v.at ?? 0, dur = v.dur ?? 0;
  return dur > 0 ? from + (v.to - from) * smooth((t - at) / dur) : (t >= at ? v.to : from);
}

/** Each named label's opacity at `t`: 1, or the fade-in (0.4 s) of a label that comes `at` seconds in. */
export function labelOpacity(labels: UnireSpec['labels'], t: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of labels) out[typeof l === 'string' ? l : l.id] = typeof l === 'string' ? 1 : smooth((t - l.at) / 0.4);
  return out;
}

/** The state of a step at `t` seconds in (Infinity = its end). */
export function unireState(spec: Partial<UnireSpec>, t: number): UnireState {
  const tint: Record<string, number> = {}, lines: Record<string, number> = {};
  for (const r of REGIONS) tint[r] = valueAt(spec.tint?.[r], t, 0);
  for (const l of LINES) lines[l] = valueAt(spec.lines?.[l], t, 1);
  const outline: Record<string, number> = {};
  for (const r of REGIONS) outline[r] = valueAt(spec.outline?.[r], t, 0);
  return { outline, delegates: valueAt(spec.delegates, t, 0), seats: valueAt(spec.seats, t, 0), tint, lines, edges: valueAt(spec.edges, t, 1), cities: valueAt(spec.cities, t, 0), cityIds: spec.cityIds ?? [], labels: labelOpacity(spec.labels ?? [], t), pulse: valueAt(spec.pulse, t, 0), envelope: valueAt(spec.envelope, t, 0), fade: valueAt(spec.fade, t, 1), today: valueAt(spec.today, t, 0), era: valueAt(spec.era, t, 0), route: valueAt(spec.route, t, 0), portal: valueAt(spec.portal, t, 0) };
}

/** The state at `t` seconds into the clip, null on a step without `fx.unire` (the map shows the step's end state). */
export function unireAt(s: Pick<Story, 'steps'>, t: number): UnireState | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { unire?: Partial<UnireSpec> } | undefined)?.unire;
      return f && f.enabled !== false ? unireState(f, Math.max(0, t - start)) : null;
    }
    start += st.duration;
  }
  return null;
}

let current: UnireState | null = null;
let listener: ((s: UnireState | null) => void) | null = null;
export function setUnireClock(s: UnireState | null) { if (s === current) return; current = s; listener?.(s); }
export function onUnireClock(fn: ((s: UnireState | null) => void) | null) { listener = fn; if (fn) fn(current); }

/** Alba Iulia, Sibiu, Bucuresti (cities.geojson): the ink line of the journey, a plain illustration (the real route is not drawn). */
/** The waypoints of the journey: Alba Iulia, Sibiu, down the valley of the Olt by Turnu Rosu and Valcea, over to
 * Pitesti, Bucuresti. A line drawn by hand, not the actual route. */
const WAY: [number, number][] = [[23.56648, 46.06828], [23.82, 45.97], [24.15192, 45.79739], [24.26, 45.69], [24.30, 45.62], [24.29, 45.43], [24.33, 45.25], [24.37, 45.10], [24.58, 44.97], [24.87, 44.86], [25.30, 44.73], [25.72, 44.56], [26.10268, 44.43614]];
/** Catmull-Rom through the waypoints with a small hand sway (a fixed function of the position along: the same curve on every run); 8 samples between two waypoints. */
function drawn(): number[][] {
  const out: number[][] = [], n = WAY.length, at = (i: number) => WAY[Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, t2 = t * t, t3 = t2 * t, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const x = f(p0[0], p1[0], p2[0], p3[0]), y = f(p0[1], p1[1], p2[1], p3[1]), u = (i + t) / (n - 1), sway = (0.05 * Math.sin(u * Math.PI * 5.2 + 0.7) + 0.022 * Math.sin(u * Math.PI * 11.3)) * Math.sin(u * Math.PI);   // broad bends, a little finer wobble: a hand's journey, not a zigzag
      out.push([Math.round((x + sway * 0.8) * 1e5) / 1e5, Math.round((y + sway * 0.6) * 1e5) / 1e5]);
    }
  }
  out.push([WAY[n - 1][0], WAY[n - 1][1]]);
  return out;
}
export const ROUTE = drawn();
/** The point of the journey at progress `r` (0 Alba Iulia, 1 Bucuresti), by the length of the line, as a feature: the sealed act rides the head of the ink line. */
export function along(r: number): [number, number] {
  if (r >= 1) return [ROUTE[ROUTE.length - 1][0], ROUTE[ROUTE.length - 1][1]];
  const segs = ROUTE.slice(1).map((c, i) => Math.hypot((c[0] - ROUTE[i][0]) * Math.cos((46 * Math.PI) / 180), c[1] - ROUTE[i][1])), total = segs.reduce((a, b) => a + b, 0);
  let d = Math.min(1, Math.max(0, r)) * total;
  for (let i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) { const k = Math.min(1, d / segs[i]); return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k]; } d -= segs[i]; }
  return [ROUTE[0][0], ROUTE[0][1]];
}

/** The ink dots of the journey, 48 along the line (`t` 0 to 1): they appear one by one from Alba Iulia, the sealed act
 * on the last one drawn. */
export const ROUTE_DOTS = Array.from({ length: 49 }, (_, k) => ({ t: k / 48, at: along(k / 48), r: 0.9 + 0.22 * Math.sin(k * 0.9) + 0.1 * Math.sin(k * 2.3 + 1) }));   // the size varies a little, as a nib's line

/** What the LEGEND of a step lists: every mark that is on the map at any moment of the step, from the step's start. */
export interface LegendOn { regat: boolean; basarabia: boolean; bucovina: boolean; transilvania: boolean; borders: boolean; seats: boolean; delegates: boolean; alba: boolean; route: boolean; treaty: boolean; today: boolean }
export const LEGEND_ALL: LegendOn = { regat: true, basarabia: true, bucovina: true, transilvania: true, borders: true, seats: true, delegates: true, alba: true, route: true, treaty: true, today: true };
export function legendOn(spec: Partial<UnireSpec>, duration: number): LegendOn {
  const out: LegendOn = { regat: false, basarabia: false, bucovina: false, transilvania: false, borders: false, seats: false, delegates: false, alba: false, route: false, treaty: false, today: false };
  for (let t = 0; t <= duration + 1e-9; t += 0.25) {
    const u = unireState(spec, t);
    if (u.tint.regat > 0.02) out.regat = true; if (u.tint.basarabia > 0.02) out.basarabia = true; if (u.tint.bucovina > 0.02) out.bucovina = true; if (u.tint.transilvania > 0.02) out.transilvania = true;
    if (Math.max(...Object.values(u.lines)) > 0.05) out.borders = true;
    if (u.seats > 0.02) out.seats = true; if (u.delegates > 0.02) out.delegates = true; if (u.cityIds.includes('alba-iulia')) out.alba = true; if (u.route > 0.02) out.route = true;
    if (u.today > 0.02 && u.today <= 0.5) out.treaty = true; if (u.today > 0.5) out.today = true;
  }
  return out;
}
