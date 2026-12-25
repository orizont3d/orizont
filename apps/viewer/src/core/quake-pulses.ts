// - the size is an AREA with a declared law, the same as the charts' (core/hazard-charts.ts magRadius: the area grows
//   x3.16 per magnitude unit); the original multiplied a radius by the magnitude and made it oscillate. The size never
//   changes in time: the pulse is a halo, not a size.
// - at one place (a cell of CELL_DEG degrees) no more than MAX_FLASHES halos start in a second: the events over the
//   limit still appear at their time, as a dot without a halo (WCAG 2.3.1).
// Under reduced motion: every dot at rest, the last one ringed. Pure: no Date.now, no random number.
import { AREA_PER_MAG, magRadius } from './hazard-charts';
import { wallClock } from './time';
import type { Lang } from './types';

/** [lng, lat, depth km, magnitude, time ms], the event file's `series.global`. */
export type GlobalQuake = [number, number, number, number, number];

export interface QuakePulsesLook {
  enabled: boolean;
  /** The dot's radius at magnitude 4, px on the 1080 px frame (the charts' `r4`). */
  size: number;
  /** Seconds of the step before the first event, and the seconds the 30 days run in. */
  lead: number; run: number;
  /** The halo: seconds up, seconds down, its strength at the top (0-1) and its reach (x the dot's radius). */
  rise: number; fall: number; glow: number; halo: number;
  /** The dot left behind (0-1). */
  rest: number;
  /** Seconds between the last halo of the run going out and the place's own event. */
  gap: number;
  /** The ring of the place's event: its final radius, x the dot's. */
  ring: number;
  /** True: the dots are there from the first frame (a clip may open on this step) and only the halos wait for their
   *  time; false: each dot appears at its time. */
  present: boolean;
  color: string; lastColor: string;
  /** The size legend in the clip's frame. */
  legend: boolean;
  /** True: the place's own event is taken out of the run, shown last and ringed. False: it is left out altogether
   *  (the story shows it later, on its own step and in its own color). */
  own: boolean;
  /** The size is then a glow by magnitude and NOT the area law, and the legend says so. Each point still appears at
   *  its own second. */
  flames: boolean;
  /** Flames on the flat map (no depth to divide by): px of glow per magnitude unit on the 1080 px frame. The default
   *  is the original's at its opening view (200 / (18 - 0.99 x 5.5)). */
  flamePx: number;
  /** The phase between two events in a row, radians; 0 = the original's 0.01 when the list is long enough to cover
   *  a whole turn with it, the golden angle when it is short (flamePhaseStep). */
  flamePhase: number;
  /** A flame's life (rise, peak, settle; not an on/off): at its second
   *  it rises over `rise`, overshoots by `flamePeak` (a share of its size) and settles over `fall`. Then it burns:
   *  `flameSteady` 0 = the original's flicker as it is (the size follows sin, gone for half of each turn), 1 = a
   *  steady glow; between them the flicker's depth (0.75: it breathes between half and the whole of its size). */
  flamePeak: number; flameSteady: number;
  flameAlpha: number; flameOwnAlpha: number;
}
/** The original's numbers (js/main.js, shaders/quake): time = ms x 0.005, the size's 200 / depth, the camera 18 units
 *  from a globe of 5.5 with a field of 45 degrees, the points at 0.99 of the radius, the fragment's alpha 0.1. */
export const FLAME: { speed: number; k: number; cameraZ: number; globe: number; shell: number; fovDeg: number; alpha: number; phase: number } = { /* the original's time is ms x 0.005 (5 a second); slowed by half */ speed: 2.5, k: 200, cameraZ: 18, globe: 5.5, shell: 0.99, fovDeg: 45, alpha: 0.1, phase: 0.01 };
/** The phase step between two events: the look's own; without one the original's 0.01 where `n` events cover a whole
 *  turn with it, else the golden angle, so a short list still flickers out of phase (with 0.01 its 200 events would
 *  blink together). */
export const flamePhaseStep = (n: number, look: Pick<QuakePulsesLook, 'flamePhase'>) => (look.flamePhase > 0 ? look.flamePhase : n * FLAME.phase >= 2 * Math.PI ? FLAME.phase : Math.PI * (3 - Math.sqrt(5)));
/** The original's `aSize` of event `i` at `t` seconds of the clip's clock (main.js: sin(0.01 * i + time)); at rest
 *  (null: reduced motion, outside a clip) the full size, a fixed frame with every event in it. */
export const flameSize = (i: number, t: number | null, step: number) => (t === null ? 1 : Math.sin(step * i + FLAME.speed * t));
/** The second of the look's clock at which the place's own event ("today") appears: after the run and its last
 *  halo, as pulseSchedule places it. The legend's "today" key and the chart's "today" dot wait for it. */
export const ownAt = (look: Pick<QuakePulsesLook, 'lead' | 'run' | 'rise' | 'fall' | 'gap'>) => look.lead + Math.max(0.001, look.run) + Math.max(0, look.rise) + Math.max(0, look.fall) + Math.max(0, look.gap);
/** How far a color's marks are on the map (0-1) at `clock` seconds of the look, for whatever names that color (a
 *  legend's key, a chart): the run's color from its first event (at once when the dots are present from the start),
 *  "today" from its own second. Null clock (reduced motion, outside a clip): all there. */
export function marksShown(clock: number | null, look: Pick<QuakePulsesLook, 'lead' | 'run' | 'rise' | 'fall' | 'gap' | 'present'>): { run: number; today: number; runDone: number } {
  if (clock === null) return { run: 1, today: 1, runDone: 1 };
  const up = (from: number) => smooth((clock - from) / Math.max(0.001, look.rise));
  return { run: look.present ? 1 : up(look.lead), today: up(ownAt(look)), runDone: look.present ? 1 : up(look.lead + Math.max(0.001, look.run)) };
}
export const flameLegendText = (lang: Lang) => (lang === 'ro' ? 'strălucire după magnitudine, nu la scară' : 'glow by magnitude, not to scale');
/** The timeline's one line: what the flames' strength says. */
export const timelineCaption = (lang: Lang) => (lang === 'ro' ? 'mai luminos = mai puternic' : 'brighter = stronger');
export const QUAKE_PULSES: QuakePulsesLook = { enabled: false, size: 2.6, lead: 0.2, run: 2, rise: 0.25, fall: 0.9, glow: 0.35, halo: 3, rest: 1, gap: 0.1, ring: 3, present: true, color: '', lastColor: '', legend: true, own: true, flames: false, flamePx: FLAME.k / (FLAME.cameraZ - FLAME.shell * FLAME.globe), flamePhase: 0, flamePeak: 0, flameSteady: 0, flameAlpha: FLAME.alpha, flameOwnAlpha: FLAME.alpha };

/** The disc of a point at rest is drawn at this share of its alpha over its body and at the whole alpha at its
 *  center (three/spark-points-layer.ts: `0.8 + 0.2 * center`). */
export const DISC_BODY = 0.8;

/** A point at rest as it stands on a ground: additive or plainly blended, at the body of its disc. The color the
 *  contrast is measured on (WCAG 1.4.11, 3:1). */
export function restColor(color: string, rest: number, bg: string, additive: boolean, share = DISC_BODY): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = p(color), b = p(bg), a = Math.min(1, Math.max(0, rest * share));
  return `#${f.map((v, i) => Math.min(255, Math.round(additive ? b[i] + a * v : a * v + (1 - a) * b[i])).toString(16).padStart(2, '0')).join('')}`;
}

export const todayColor = (theme: { palette: { ink: string }; ui?: Record<string, string> }) => theme.ui?.['quake-magnitude'] || '#ff0000';
/** ("why is there yellow here and not the red flame") Last night's event is an earthquake like the
 *  others: the Art red everywhere on the map, told apart by its ring (and by coming last), not by a color of its own.
 *  The charts and the timeline follow: red with a ring. The theme's `quake-today` is no longer used by the marks. */

/** The list a look draws: under flames every event of the 30 days, else the M5+ (`global`), which the area law was made
 *  for. */
export const globalEvents = (series: { global?: GlobalQuake[]; global_all?: GlobalQuake[] } | undefined, look: Pick<QuakePulsesLook, 'flames'>): GlobalQuake[] => (look.flames && series?.global_all?.length ? series.global_all : series?.global ?? []);

/** The events a look runs and the index of the place's own among them: taken out of the list when the look does not
 *  show it (`own` false). */
export function pulseEvents(events: GlobalQuake[], origin: { lon: number; lat: number; time_utc: string } | undefined, look: Pick<QuakePulsesLook, 'own'>): { events: GlobalQuake[]; last: number } {
  const last = lastIndexOf(events, origin);
  if (look.own || last < 0) return { events, last };
  return { events: events.filter((_, i) => i !== last), last: -1 };
}

/** WCAG 2.3.1: at most three flashes in any second. */
export const MAX_FLASHES = 3;
/** "One place" for that count: a cell of this many degrees. */
export const CELL_DEG = 6;

/** The dot's radius (px on the 1080 px frame): the charts' area law, nothing else. */
export const pulseRadius = (mag: number, look: Pick<QuakePulsesLook, 'size'>) => magRadius(mag, look.size);

/** The event of the place in the world list: the one within 0.5 degrees and 60 s of the origin; -1 when the list does
 *  not hold it (then no event is shown last or ringed: nothing is guessed). */
export function lastIndexOf(events: GlobalQuake[], origin: { lon: number; lat: number; time_utc: string } | undefined): number {
  const t = origin ? Date.parse(origin.time_utc) : NaN;
  if (!origin || !Number.isFinite(t)) return -1;
  return events.findIndex((e) => Math.abs(e[0] - origin.lon) < 0.5 && Math.abs(e[1] - origin.lat) < 0.5 && Math.abs(e[4] - t) < 60000);
}

export interface PulseSchedule {
  /** The second of the step each event's pulse starts at, in the events' order. */
  at: number[];
  /** True for an event that appears without a halo (over the flash limit at its place). */
  soft: boolean[];
  last: number;
  /** Real seconds per second of the clip during the run, and the days the run covers. */
  factor: number; days: number;
  /** The second of the step by which everything has come to rest. */
  end: number;
}

/** When every event pulses. The run is linear in real time from the first event to the last (so the factor is one
 *  number); the place's event (`last`) is left out of the run and comes `gap` after the run's last halo has gone. */
export function pulseSchedule(events: GlobalQuake[], last: number, look: Pick<QuakePulsesLook, 'lead' | 'run' | 'rise' | 'fall' | 'gap'>): PulseSchedule {
  const times = events.map((e) => e[4]);
  const t0 = Math.min(...times), t1 = Math.max(...times), span = Math.max(1, t1 - t0);
  const run = Math.max(0.001, look.run), life = Math.max(0, look.rise) + Math.max(0, look.fall);
  const at = events.map((e, i) => (i === last ? look.lead + run + life + Math.max(0, look.gap) : look.lead + ((e[4] - t0) / span) * run));
  const soft = events.map(() => false);
  const flashed = new Map<string, number[]>();
  for (const i of events.map((_, k) => k).filter((k) => k !== last).sort((a, b) => at[a] - at[b] || a - b)) {
    const e = events[i], key = `${Math.floor(e[0] / CELL_DEG)}|${Math.floor(e[1] / CELL_DEG)}`;
    const seen = flashed.get(key) ?? [];
    // a flash is allowed while fewer than MAX_FLASHES halos started at this place in the second before
    if (seen.filter((s) => at[i] - s < 1).length >= MAX_FLASHES) soft[i] = true; else { seen.push(at[i]); flashed.set(key, seen); }
  }
  const lastAt = last >= 0 ? at[last] : look.lead + run;
  return { at, soft, last, factor: events.length ? span / 1000 / run : 0, days: Math.round(span / 86400000), end: lastAt + life };
}

/** The most halos that start at one place in any one second of a schedule (the measure of the limit above). */
export function maxFlashRate(events: GlobalQuake[], s: PulseSchedule): number {
  const by = new Map<string, number[]>();
  events.forEach((e, i) => { if (s.soft[i]) return; const k = `${Math.floor(e[0] / CELL_DEG)}|${Math.floor(e[1] / CELL_DEG)}`; by.set(k, [...(by.get(k) ?? []), s.at[i]]); });
  let most = 0;
  for (const ts of by.values()) { ts.sort((a, b) => a - b); for (let i = 0; i < ts.length; i++) { let n = 0; for (let j = i; j < ts.length && ts[j] - ts[i] < 1; j++) n++; most = Math.max(most, n); } }
  return most;
}

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The halo's strength (0-1) `u` seconds after the event's time: up in `rise`, down in `fall`, once. The same formula
 *  runs in the shader (three/quake-pulses-layer.ts). */
export function haloAt(u: number, look: Pick<QuakePulsesLook, 'rise' | 'fall'>): number {
  if (u <= 0) return 0;
  const rise = Math.max(0.001, look.rise), fall = Math.max(0.001, look.fall);
  return smooth(u / rise) * (1 - smooth((u - rise) / fall));
}

/** The dot itself (0-1): absent before its time, then there for good. */
export const dotAt = (u: number, look: Pick<QuakePulsesLook, 'rise'>) => (u <= 0 ? 0 : smooth(u / Math.max(0.001, look.rise)));

/** The ring of the place's event: its radius (x the dot's) and strength. It grows once and stays. */
export function ringAt(u: number, look: Pick<QuakePulsesLook, 'rise' | 'fall' | 'ring'>): { scale: number; alpha: number } {
  if (u <= 0) return { scale: 1, alpha: 0 };
  const k = smooth(u / Math.max(0.001, look.rise + look.fall));
  return { scale: 1 + (Math.max(1, look.ring) - 1) * k, alpha: smooth(u / Math.max(0.001, look.rise)) };
}

/** The size legend: circles of whole magnitudes from the same function as the dots. */
export function pulseLegend(look: Pick<QuakePulsesLook, 'size'>, mags: number[] = [5, 6, 7]): { mag: number; r: number }[] {
  return mags.map((mag) => ({ mag, r: pulseRadius(mag, look) }));
}

/** The legend's two lines: the area law (the factor from the charts' constant, not typed) and the time's compression
 *  (from the data's span and the look's run, not typed). */
export function pulseLegendText(s: Pick<PulseSchedule, 'days'>, look: Pick<QuakePulsesLook, 'run'>, lang: Lang): { law: string; time: string } {
  const f = AREA_PER_MAG.toFixed(1), run = String(Math.round(look.run * 10) / 10);
  // a span of two years or more is said in years
  const years = s.days >= 730 ? Math.round(s.days / 365.25) : 0;
  return lang === 'ro'
    ? { law: `Aria x${f.replace('.', ',')} pe unitate de magnitudine`, time: `${years ? `${years} de ani` : `${s.days} de zile`} în ${run.replace('.', ',')} s` }
    : { law: `Area x${f} per magnitude unit`, time: `${years ? `${years} years` : `${s.days} days`} in ${run} s` };
}

let clipClock: number | null = null;
/** The clip (Play, the export) hands the look its clock on every frame (hazard-fx-clock.ts stepClockAt), null when it
 *  ends. Outside a clip the layer shows the state at rest. */
export function setQuakeClock(t: number | null) { clipClock = t; }
export const quakeClock = () => clipClock;

/** What the clip's legend needs from the data (the days the run covers): set by the map when the file has come
 *  (map/hazard-fx.ts), null until then, and then no legend is drawn. */
let pulseData: { days: number } | null = null;
export function setPulseData(d: { days: number } | null) { pulseData = d; }
export const pulseDataNow = () => pulseData;
export const ART_RED = '#ff0000';

// ---- the region's own past (fx.quakeHistory): the same sparks, law and one-pulse-each rule on the flat map ----

/** The look of the historic earthquakes of the place: the pulses' own fields, plus the magnitude from which an event
 *  carries its year as a label. */
export interface QuakeHistoryLook extends QuakePulsesLook {
  labelMag: number;
  /** The year labels stand this far from their event (km), each at the end of a leader line, fanned out so that no
   *  two overlap (historyLabelPlaces). */
  labelKm: number;
  /** True: the dashed reference ring of the points file (kind 'reference-ring': 1986, 10 km) is drawn on this step,
   *  round the event that carries its year and magnitude ("1986, M7.2"). Off everywhere else. */
  refRing: boolean;
  /** The time animation of the region step: the sweep of the years stops for `hold` seconds at
   *  each labeled event (so its card can be read; the cursor of the timeline visibly waits there), 0 = no stop. */
  hold: number;
  /** And at last night's event, where the sweep ends: this long the look keeps for it (its dot lit in the chart and on
   *  the timeline, the flame on the map brightened for that moment) before the step's own hold; 0 = none. */
  holdToday: number;
  /** The timeline bar in the clip's frame (the years, a tick per earthquake, the cursor, the year counter); it takes
   *  the legend's place (its ticks are the color key). */
  timeline: boolean;
  /** A small card at each labeled event as it lights (date, magnitude, depth); it fades and leaves the short label. */
  cards: boolean;
}
/** More discreet than the globe's pulses: the same red, additive, a lower and tighter halo. */
export const QUAKE_HISTORY: QuakeHistoryLook = { ...QUAKE_PULSES, size: 2.2, glow: 0.22, halo: 2.2, labelMag: 6.9, labelKm: 62, refRing: false, hold: 0, holdToday: 0, timeline: false, cards: false };

export interface HistoricQuake { lng: number; lat: number; depth: number; mag: number; date: string; year: number }

/** The historic events of a points file (features of kind 'historic' with a magnitude and a date), oldest first. */
export function readHistoric(fc: unknown): HistoricQuake[] {
  const out: HistoricQuake[] = [];
  for (const f of (fc as { features?: { geometry?: { type?: string; coordinates?: number[] }; properties?: Record<string, unknown> }[] } | null)?.features ?? []) {
    const p = f.properties ?? {}, c = f.geometry?.type === 'Point' ? f.geometry.coordinates : undefined;
    if (p.kind !== 'historic' || !c || typeof p.mag !== 'number' || typeof p.date !== 'string' || !Number.isFinite(Date.parse(p.date))) continue;
    out.push({ lng: c[0], lat: c[1], depth: typeof p.depth_km === 'number' ? p.depth_km : NaN, mag: p.mag, date: p.date, year: Number(p.date.slice(0, 4)) });
  }
  return out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

/** The historic events and the place's own event (last) as one list for pulseSchedule; `last` -1 without an origin. */
export function historyEvents(h: HistoricQuake[], origin: { lon: number; lat: number; depth_km: number; mag: number; time_utc: string } | undefined): { events: GlobalQuake[]; last: number } {
  const events: GlobalQuake[] = h.map((e) => [e.lng, e.lat, e.depth, e.mag, Date.parse(e.date)]);
  const t = origin ? Date.parse(origin.time_utc) : NaN;
  if (!origin || !Number.isFinite(t)) return { events, last: -1 };
  events.push([origin.lon, origin.lat, origin.depth_km, origin.mag, t]);
  return { events, last: events.length - 1 };
}

/** The events that carry their year on the map: those at or over the look's `labelMag` (from the data, no typed year). */
export const historyLabels = (h: HistoricQuake[], look: Pick<QuakeHistoryLook, 'labelMag'>) => h.filter((e) => e.mag >= look.labelMag);

export interface YearLabel extends FanPlace { year: number; mag: number }

const KM_PER_DEG = 111.195;
const away = (p: [number, number], km: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [p[0] + (km * Math.sin(a)) / (KM_PER_DEG * Math.cos((p[1] * Math.PI) / 180)), p[1] + (km * Math.cos(a)) / KM_PER_DEG];
};

export interface FanPlace { /** The point. */ from: [number, number]; /** Where the leader starts (clear of the point) and where the label stands. */ start: [number, number]; at: [number, number]; anchor: 'left' | 'right' | 'top' | 'bottom' }

/** Where the labels of points that lie close together stand so that none overlaps another (1977,
 *  1986 and 1990 lie within 40 km and their labels fell on one another): the labels are fanned out round the points'
 *  common center, in the order of the points' own bearings from it and at equal angles (360 / n), each `km` from its
 *  point at the end of a leader line. The text is anchored on the side facing its point, so it grows away from the
 *  others. Geographic places, so the picture is the same at every size of frame; a function of the data alone.
 *  Returned in the order given. */
export function fanOut(points: [number, number][], km: number): FanPlace[] {
  const n = points.length;
  if (!n) return [];
  const cx = points.reduce((a, e) => a + e[0], 0) / n, cy = points.reduce((a, e) => a + e[1], 0) / n, k = Math.cos((cy * Math.PI) / 180);
  const bearing = (e: [number, number]) => { const dx = (e[0] - cx) * k, dy = e[1] - cy; return Math.hypot(dx, dy) < 1e-9 ? 0 : ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360; };
  const order = points.map((e, i) => ({ e, i, b: bearing(e) })).sort((a, b) => a.b - b.b || a.i - b.i);
  // the fan's turn: the mean of what each point's own bearing asks for (a circular mean)
  let sx = 0, sy = 0;
  order.forEach((o, j) => { const d = ((o.b - (j * 360) / n) * Math.PI) / 180; sx += Math.cos(d); sy += Math.sin(d); });
  const base = n === 1 ? 0 : (Math.atan2(sy, sx) * 180) / Math.PI, out = new Array<FanPlace>(n);
  order.forEach((o, j) => {
    const deg = (((base + (j * 360) / n) % 360) + 360) % 360;
    const east = Math.sin((deg * Math.PI) / 180), north = Math.cos((deg * Math.PI) / 180);
    const anchor = Math.abs(east) >= 0.5 ? (east > 0 ? 'left' as const : 'right' as const) : (north > 0 ? 'bottom' as const : 'top' as const);
    out[o.i] = { from: o.e, start: away(o.e, km * 0.3, deg), at: away(o.e, km, deg), anchor };
  });
  return out;
}

/** The year labels of the strongest events, fanned out (fanOut), each with its magnitude so the mark is explained:
 *  "1986, M7.2". */
export function historyLabelPlaces(labeled: HistoricQuake[], km: number): YearLabel[] {
  const places = fanOut(labeled.map((e) => [e.lng, e.lat]), km);
  return labeled.map((e, i) => ({ year: e.year, mag: e.mag, ...places[i] }));
}
export const yearLabelText = (l: Pick<YearLabel, 'year' | 'mag'>, lang: Lang) => `${l.year}, M${lang === 'ro' ? l.mag.toFixed(1).replace('.', ',') : l.mag.toFixed(1)}`;

/** The reference rings of a points file (lines of kind 'reference-ring') that a label explains: only those whose
 *  center is one of the labeled events (the same date), so no ring stands on the map without its "1986, M7.2". */
export function referenceRings(fc: unknown, labeled: Pick<HistoricQuake, 'date'>[]): { type: 'Feature'; geometry: { type: 'LineString'; coordinates: number[][] }; properties: { date: string } }[] {
  const out: ReturnType<typeof referenceRings> = [];
  for (const f of (fc as { features?: { geometry?: { type?: string; coordinates?: number[][] }; properties?: Record<string, unknown> }[] } | null)?.features ?? []) {
    const p = f.properties ?? {}, c = f.geometry?.type === 'LineString' ? f.geometry.coordinates : undefined;
    if (p.kind !== 'reference-ring' || !c || c.length < 3 || typeof p.date !== 'string' || !labeled.some((e) => e.date === p.date)) continue;
    out.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { date: p.date } });
  }
  return out;
}

/** The fanned labels and their leaders as one GeoJSON collection (points with `label` and `anchor`, lines). */
export function fanGeoJson(places: FanPlace[], labels: string[]) {
  return { type: 'FeatureCollection' as const, features: places.flatMap((p, i) => [
    { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: p.at }, properties: { label: labels[i], anchor: p.anchor } },
    { type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: [p.start, p.at] }, properties: {} },
  ]) };
}
/** Below this zoom the leaders are too short on screen for the labels to stand apart: the labels and leaders fade in
 *  over the half level above it (the hand-over to the map is at about zoom 4, so they come with the map). */
export const YEAR_LABELS_FROM_ZOOM = 5;

export function todayLabel(timeUtc: string, lang: Lang, timeZone?: string): string {
  const t = Date.parse(timeUtc);
  if (!Number.isFinite(t)) return '';
  const [y, mo, d] = (timeZone ? wallClock(new Date(t), timeZone).date : new Date(t).toISOString().slice(0, 10)).split('-').map(Number);
  const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ro = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'];
  return lang === 'ro' ? `${d} ${ro[mo - 1]} ${y}` : `${en[mo - 1]} ${d}, ${y}`;
}

// ---- the region step's time animation: the sweep of the years, with a stop at each labeled event ----

export interface HistoryTimeline extends PulseSchedule {
  /** The first and last instant of the sweep (ms), and the stops: the second each begins at and its instant. */
  t0: number; t1: number; stops: { at: number; ms: number }[];
  /** The second the sweep reaches its end (the last instant), and the second of the place's own event (null without). */
  sweepEnd: number; todayAt: number | null;
}

/** pulseSchedule with the stops: linear in real time between them (one factor), every event at the second the sweep
 *  reaches its date, the place's own event after the sweep and its last flame's life. With `hold` 0: pulseSchedule. */
export function historyTimeline(events: GlobalQuake[], last: number, look: Pick<QuakeHistoryLook, 'lead' | 'run' | 'rise' | 'fall' | 'gap' | 'hold' | 'labelMag'> & Partial<Pick<QuakeHistoryLook, 'holdToday'>>): HistoryTimeline {
  const base = pulseSchedule(events, last, look), hold = Math.max(0, look.hold), run = Math.max(0.001, look.run), life = Math.max(0, look.rise) + Math.max(0, look.fall);
  const times = events.map((e) => e[4]), t0 = events.length ? Math.min(...times) : 0, t1 = events.length ? Math.max(...times) : 0;
  const big = hold > 0 ? events.map((e, i) => ({ i, ms: e[4], mag: e[3] })).filter((e) => e.i !== last && e.mag >= look.labelMag).sort((a, b) => a.ms - b.ms) : [];
  const at = events.map((e, i) => (i === last ? look.lead + run + big.length * hold + life + Math.max(0, look.gap) : base.at[i] + hold * big.filter((b) => b.ms < e[4]).length));
  const stops = big.map((b) => ({ at: at[b.i], ms: b.ms })), sweepEnd = look.lead + run + big.length * hold;
  return { ...base, at, t0, t1, stops, sweepEnd, todayAt: last >= 0 ? at[last] : null, end: (last >= 0 ? at[last] + Math.max(0, look.holdToday ?? 0) : sweepEnd) + life };
}

/** The instant (ms) the sweep stands at, `clock` seconds into the look: t0 before it starts, held at each stop, t1
 *  from its end on. Null clock (reduced motion, outside a clip): the end. */
export function sweepAt(tl: Pick<HistoryTimeline, 't0' | 't1' | 'stops' | 'sweepEnd'>, clock: number | null, look: Pick<QuakeHistoryLook, 'lead' | 'run' | 'hold'>): number {
  if (clock === null || clock >= tl.sweepEnd) return tl.t1;
  const run = Math.max(0.001, look.run), hold = Math.max(0, look.hold), span = Math.max(1, tl.t1 - tl.t0);
  let held = 0;
  for (const s of tl.stops) { if (clock < s.at) break; if (clock < s.at + hold) return s.ms; held += hold; }
  return Math.min(tl.t1, Math.max(tl.t0, tl.t0 + ((clock - look.lead - held) / run) * span));
}

/** A labeled event's card: its strength (0-1) `clock` seconds into the look: in as the event lights, there for the
 *  stop (1.2 s without stops), then out, leaving the short label. Never under reduced motion or outside a clip. */
export function cardAt(clock: number | null, at: number, look: Pick<QuakeHistoryLook, 'hold'>): number {
  if (clock === null) return 0;
  const len = look.hold > 0 ? look.hold : 1.2, u = clock - at;
  return smooth(u / 0.15) * (1 - smooth((u - (len - 0.2)) / 0.2));
}

/** The flame of last night's event brightened as the sweep reaches it (0-1): up in a quarter of a second at its own
 *  second, then down over the look's `holdToday`. Null clock (reduced motion): 0, the final state is the flame itself. */
export function todayFlash(clock: number | null, todayAt: number | null, look: Pick<QuakeHistoryLook, 'holdToday'>): number {
  if (clock === null || todayAt === null || !(look.holdToday > 0)) return 0;
  const u = clock - todayAt;
  return smooth(u / 0.25) * (1 - smooth((u - 0.25) / look.holdToday));
}

/** A card's lines: the date on the place's calendar day (the file's date), the magnitude (with its type only where the
 *  data has one) and the depth. From the data, nothing typed. */
export function cardLines(e: Pick<HistoricQuake, 'date' | 'mag' | 'depth'> & { magType?: string }, lang: Lang): string[] {
  const num = (v: number, d: number) => (lang === 'ro' ? v.toFixed(d).replace('.', ',') : v.toFixed(d));
  const out = [todayLabel(`${e.date.slice(0, 10)}T12:00:00Z`, lang), `${e.magType ? `${e.magType} ` : 'M'}${num(e.mag, 1)}`];
  if (Number.isFinite(e.depth)) out.push(lang === 'ro' ? `${num(e.depth, 0)} km adâncime` : `${num(e.depth, 0)} km deep`);
  return out;
}

// The region step follows the Art globe: its time animation may start only when the scene has handed over to the map
// (the timeline ran while the globe still covered the map's flames). The hand-over's end depends on
// the camera's path and the map's size, so the clip publishes the window the animation has (seconds of the step: from
// the hand-over's end to a little before the step's end) and the look's clock is fitted to it: it waits for `from`,
// and runs faster (one factor) when what is left is shorter than the animation. Null: the clock as it is.
let historyWindow: { from: number; until: number } | null = null;
export function setHistoryWindow(w: { from: number; until: number } | null) { historyWindow = w; }
/** The look's clock from the step's (stepClockAt): null stays null. */
export function historyFit(raw: number | null): number | null {
  if (raw === null || !historyWindow) return raw;
  const x = raw - historyWindow.from;
  if (x <= 0) return 0;
  // it starts where its window starts (after the camera has landed) and runs at its written speed; faster only where
  // the step is too short for it
  const need = historyData?.timeline?.end ?? 0, room = historyWindow.until - historyWindow.from;
  return x * (need > room && room > 0.5 ? need / room : 1);
}
/** The slowest the fitted clock runs (a share of the written speed). */
export const FIT_SLOWEST = 2 / 3;
/** How far the step's chart card and timeline have come in (0-1) at the look's (fitted) clock: over CARD_IN seconds
 *  from the start of its window (the hand-over's fade), before the sweep starts at the look's `lead`. */
export const CARD_IN = 0.5;
export const cardIn = (clock: number | null) => (clock === null ? 1 : Math.min(1, Math.max(0, clock / CARD_IN)));

// -- last night's event as a living flame ("like a pimple" as one steady spark) ----
export interface FlameSprite { dx: number; dy: number; size: number; phase: number; /** How far it wanders, px on the 1080 px frame. */ drift: number; /** 0 the red body, 1 the hot core (near white). */ hot: number; alpha: number }
/** (one round spark, even pulsing, still reads as a circle) Nine sprites: a small hot core, the red body
 *  round it, and three tongues that wander farther and higher, so the outline keeps changing shape. Each wanders on
 *  its own two frequencies with a bias upward (flameDrift; the same formula runs in the shaders). */
export const FLAME_CLUSTER: FlameSprite[] = [
  { dx: 0, dy: 0, size: 0.5, phase: 0.4, drift: 1.5, hot: 1, alpha: 0.7 }, { dx: 0.004, dy: 0.003, size: 0.7, phase: 2.9, drift: 2.5, hot: 0.7, alpha: 0.55 },
  { dx: 0, dy: 0, size: 1.35, phase: 0, drift: 4, hot: 0, alpha: 0.45 }, { dx: 0.012, dy: 0.006, size: 1.15, phase: 1.3, drift: 6, hot: 0, alpha: 0.45 },
  { dx: -0.012, dy: 0.008, size: 1.2, phase: 2.6, drift: 6, hot: 0, alpha: 0.45 }, { dx: 0.003, dy: -0.008, size: 1.0, phase: 3.9, drift: 5, hot: 0, alpha: 0.45 },
  { dx: 0.008, dy: 0.014, size: 0.8, phase: 5.2, drift: 10, hot: 0.15, alpha: 0.4 }, { dx: -0.007, dy: 0.016, size: 0.75, phase: 0.9, drift: 11, hot: 0.15, alpha: 0.4 }, { dx: 0, dy: 0.02, size: 0.65, phase: 4.4, drift: 12, hot: 0.25, alpha: 0.4 },
];
/** A sprite's wander at `t` seconds, as shares of its `drift` ([right, up]): two frequencies of its own from its
 *  phase, and a bias upward (a flame rises). At t = 0 (the still frame) it has its place too. */
export function flameDrift(phase: number, t: number): [number, number] {
  const f1 = 2.1 + 1.7 * (phase * 0.37 - Math.floor(phase * 0.37)), f2 = 2.9 + 1.9 * (phase * 0.53 - Math.floor(phase * 0.53));
  return [Math.sin(t * f1 + phase * 1.7) * 0.8, 0.55 + 0.6 * Math.sin(t * f2 + phase * 2.3)];
}
/** A sprite's color: the flame's own red toward a near white at the hot core. */
export const flameColor = (red: [number, number, number], hot: number): [number, number, number] => [red[0] + (1 - red[0]) * hot, red[1] + (0.9 - red[1]) * hot, red[2] + (0.8 - red[2]) * hot];
/** How deep each sprite's flicker goes (0 = the original's sin as it is; 0.3: it never goes out altogether). */
/** And how fine the cluster is (a fine living flame, not a blob): the share of the sprites' sizes and of
 *  their wander that is drawn, and of their alpha. */
export const FLAME_CLUSTER_LOOK = { alpha: 0.8, steady: 0.55, scale: 0.6 };
/** The clip's own seconds for that flame's flicker (set by the clip's frame on every frame; null outside a clip: a
 *  steady flame), and where the event is marked now with its color (for the soft ripple the frame draws once). */
let todayClock: number | null = null;
export function setTodayClock(t: number | null) { todayClock = t; }
export const todayClockNow = () => todayClock;
let todayMark: { at: [number, number]; color: string } | null = null;
export function setTodayMark(m: { at: [number, number]; color: string } | null) { todayMark = m; }
export const todayMarkNow = () => todayMark;
/** `t`: the clip's seconds since the event is on the map; before it, nothing. Null (reduced motion): one still, faint
 *  halo. As shares of the final radius; the frame draws them blurred, without an edge. Pure. */
export function flameWaves(t: number | null, look: Pick<FlameWavesLook, 'wavePeriod' | 'waveAlpha'> = FLAME_WAVES): { inner: number; outer: number; alpha: number; s: number }[] {
  if (t === null) return [{ inner: 0, outer: 0.5, alpha: look.waveAlpha * 0.5, s: 0.35 }];
  if (t < 0) return [];
  const fract = (x: number) => x - Math.floor(x), period = Math.max(1, look.wavePeriod);
  // slow: a wave takes the period, the second one joins half a period later, so one or two are in view;
  // each starts from nothing and ends in nothing. A period of 1 s or more: far under three flashes a second.
  return [0, 0.5].filter((ph) => ph === 0 || t >= period / 2).map((ph) => { const s = fract(t / period + ph); return { inner: 0.4 + s * 0.6, outer: 0.5 + s * 0.5, alpha: look.waveAlpha * (1 - s) * Math.min(1, s * 8), s }; });
}
export interface FlameWavesLook { waveAlpha: number; waveWidth: number; wavePeriod: number; waveFrom: number; waveTo: number }
export const FLAME_WAVES: FlameWavesLook = { waveAlpha: 0.4, waveWidth: 1.5, wavePeriod: 3, waveFrom: 36, waveTo: 84 };
/** Where a wave is drawn at its share `s` of the way: from the least radius outward (never in the center). */
export const waveRadius = (s: number, look: Pick<FlameWavesLook, 'waveFrom' | 'waveTo'> = FLAME_WAVES) => look.waveFrom + (Math.max(look.waveFrom, look.waveTo) - look.waveFrom) * Math.min(1, Math.max(0, s));
export const WAVE_RADII = { from: FLAME_WAVES.waveFrom, to: FLAME_WAVES.waveTo };
/** Seconds one wave takes from the flame to the full radius. */
export const WAVE_PERIOD = FLAME_WAVES.wavePeriod;

let historyClock: number | null = null;
const historyListeners = new Set<(t: number | null) => void>();
/** The map's labels are layers without a render loop of their own: they are told when the clock changes. */
export function onHistoryClock(fn: (t: number | null) => void): () => void { historyListeners.add(fn); return () => { historyListeners.delete(fn); }; }
/** The clip hands in the step's clock (stepClockAt); the look's own is that clock fitted to the hand-over (historyFit). */
export function setHistoryClock(raw: number | null) { const t = historyFit(raw), changed = t !== historyClock; historyClock = t; if (changed) for (const fn of historyListeners) fn(t); }
export const historyClockNow = () => historyClock;
/** What the clip's legend needs: the days of the run, and the two colors with the time of the place's event (the
 *  legend's key: the earlier ones, and "today" under its date). */
export interface HistoryData { days: number; color?: string; /** The softer reds of the chart and the timeline (the map's flames stay the brightest). */ chartColor?: string; chartToday?: string; today?: { color: string; timeUtc: string; at?: [number, number]; mag?: number };
  /** The time animation: the sweep, the instants of the historic events (ms, with `big` for the labeled ones), and the
   *  labeled events' cards (where their label stands on the map, the side it is anchored on, their lines' data). */
  timeline?: HistoryTimeline; ticks?: { ms: number; mag: number; big: boolean; at: number }[];
  cards?: { at: number; place: [number, number]; anchor: FanPlace['anchor']; event: HistoricQuake }[] }
let historyData: HistoryData | null = null;
export function setHistoryData(d: HistoryData | null) { historyData = d; }
/** The theme of the step now on a map (the last chain of looks started on it). The looks are applied in chains that
 *  are not serialized: a chain of the step before, still running, must not take the marks of the step now off the map
 *  (the region step without its timeline and year labels). */
const fxThemeOf = new WeakMap<object, object>();
export function noteFxTheme(map: object, theme: object) { fxThemeOf.set(map, theme); }
export const staleFxTheme = (map: object, theme: object) => { const now = fxThemeOf.get(map); return !!now && now !== theme; };
export const historyDataNow = () => historyData;

export const quakePulsesNote = (lang: Lang) => (lang === 'ro'
  ? 'Fiecare cutremur apare o singură dată, la momentul lui; mărimea este o arie (x3,2 pe unitate de magnitudine). Cutremurul din Vrancea este arătat ultimul, separat.'
  : 'Each earthquake appears once, at its own time; the size is an area (x3.2 per magnitude unit). The Vrancea earthquake is shown last, on its own.');
