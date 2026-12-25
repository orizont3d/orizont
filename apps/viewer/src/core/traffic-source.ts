import { clockShareCurve } from './clock-curve';
// Where the traffic on the map comes from. 'model' is the hourly model the app always had (three/roads.ts trafficShare
// / trafficFlow: a curve by the hour, the same on every street). 'sumo-pm' and 'sumo-base' are the two exported
// windows of the Cluj-Floresti scenario simulated with Eclipse SUMO (pipeline/sources/ traffic_sumo.py): the vehicles'
// own tracks and the per-edge flow, density and speed, minute by minute. A SCENARIO, NOT A MEASUREMENT. Nothing here
// invents a value: when the scenario's files are missing, or the clock is outside the simulated window, the answer is
// the hourly model, named as such (resolveTraffic).
//
// The clock: the scenario is read at `tau`, seconds since local midnight. In a clip (Play and the export alike) tau is
// a pure function of the story and the clip's second (trafficTauAt), so the same second gives the same cars and the same
// light in both. Pure numbers here; tested.

export type TrafficSource = 'model' | 'sumo-pm' | 'sumo-base';

export const TRAFFIC = {
  /** 'model' = the hourly model, as before (the default: nothing changes until a theme or a story step asks). */
  source: 'model' as TrafficSource,
  /** The scenario's vehicles as objects (the cars' own body and cabin, lights at night), on their simulated tracks. */
  cars: true,
  /** The scenario's edges as ribbons of light, brighter and wider where more cars pass. */
  ribbons: true,
  /** The streets the scenario does not simulate: 'none' = unlit while the scenario is drawn (nothing modelled by the
   *  hour beside it), 'model' = the hourly model's ribbons on them (the simulated streets cut out of those). */
  rest: 'none' as 'none' | 'model',
  /** The most vehicles drawn at once (instances). The afternoon window peaks at 1,231 on the road. */
  max: 1500,
  /** On a step whose clock stands still: simulated seconds per second of clip (1 = the cars drive in real time,
   *  0 = they stand). A step whose clock runs (t to t2) follows that clock instead. */
  run: 1,
  /** On a step whose clock stands, the scenario is read from this many seconds past the step's clock (the minute
   *  stays the clock's; the second chosen is the one whose vehicles the step shows). */
  start: 0,
  headlights: 0,
  /** One pulse of a ring on the asphalt: [lng, lat, the scenario's second it starts at, its seconds, its radius
   *  in metres]; empty = none. Opaque; it marks a place, it carries no value. */
  pulse: [] as number[],
  pulseColor: '#ffffff',
  /** The zoom from which a vehicle has a body (below it, only its point of light). */
  bodyZoom: 15.5,
  /** The zoom from which the vehicles show at all (as points of light). */
  dotZoom: 12.5,
  /** The least size of a vehicle's point of light, CSS pixels. */
  dotPx: 2.4,
  /** The lights' strength by day, 0..1 (1 at night). */
  dayLights: 0.35,
  /** The car-shaped body (three/transit-models.ts sedanGeometry) instead of the two boxes. */
  realistic: false,
  /** The ribbons' light: its colour, its strength, the flow (vehicles per hour, a 5 minute mean) that gives the full
   *  strength, and the least width of the busiest edge on the screen, CSS pixels. */
  color: '#ffd166',
  gain: 1,
  fullFlow: 2400,
  ribbonPx: 3,
  /** The share of the road's own width a ribbon keeps where it is drawn at the road's width (near, at street level): 1
   *  = the whole carriageway of its direction, 0.1 = a thin stripe along its middle, so the asphalt shows beside it.
   *  From far (the ribbon widened for the screen) nothing changes. */
  ribbonShare: 1,
  /** 'load' colours each ribbon by how loaded its street is, in the corridor module's steps (modules/coridor), instead
   *  of the one `color`. The load is the travel time index of the minute, free speed / mean speed (1 = free flow, 2 =
   *  the street takes twice as long), a 5 minute mean weighted by the flow. */
  colorBy: 'one' as 'one' | 'load',
  node: '' as string,
  bundleColor: '#c8207f',
  bundleGlow: '#d75ff5',
  bundleEnd: '#4a1245',
  /** The bundles of the nodes clicked before stay, faded, under the lit one (comma list of node ids); their colour. */
  nodesBefore: '' as string,
  bundlePast: '#3b2f45',
  /** 'organic' = a moderate width, a small glow; 'wide' = the thick bundle with round, smooth edges and a soft halo
   *  following its shape. Both smooth the width along the street. */
  bundleStyle: 'organic' as 'organic' | 'wide',
  restGain: 0.08,
  /** The brightness and width as (flow / fullFlow) ^ gainGamma (0.5 the square root, 1 linear), the narrowest ribbon's
   *  share of ribbonPx (0.35), and a gap in px between an edge's two ways (0: side by side). */
  gainGamma: 0.5, widthFloor: 0.35, gapPx: 0,
  /** The split screen: another window of the scenario ('sumo-base', the morning) on the 'before' side (left, or top in
   *  a tall frame) at the clip's clock + `tauOffset` s; this window on the other side. '' = none. */
  split: { source: '' as '' | 'sumo-pm' | 'sumo-base', tauOffset: 0, ratio: 0.5 },
  /** The load steps: below loadSteps[0] the first colour, at or above loadSteps[i] colour i + 1. */
  loadSteps: [1.25, 1.5, 2],
  // Cyan (flows) -> violet -> magenta -> hot red (jammed), the corridor's order; adjacent classes at least 20.9 apart
  // (CIELAB) under protanopia, 42+ under deutan / tritan; 5.0-12.8:1 on #0b0d14.
  loadColors: ['#2ee6ff', '#7a6cff', '#ff4fd8', '#ff3b1f'],
  /** Light cycles (three/traffic-cycles.ts). Each vehicle of the scenario, on its own track, with the way it drove in
   *  the last `cycleSeconds` simulated seconds behind it as a trail of light: the trail's length is its speed, its
   *  color the load of the street it is on (loadColors / loadSteps). Drawn at every zoom, with or without `cars`; with
   *  `node`, only the vehicles that pass that node. Added light, no alpha on the data. */
  cycles: false,
  /** The trail: simulated seconds of driving behind the vehicle (on a clock that runs 600 times faster, more of them). */
  cycleSeconds: 20,
  /** The trail's width: metres on the ground, never under this many CSS pixels; and its strength. */
  cycleMetres: 1.6,
  cyclePx: 2,
  cycleGain: 1,
  /** The ribbons, the cycles and the vehicles' points come on behind the scan ring of fx.cyberCity.scan (its centre,
   *  radius, width, and its clock on the scenario's time: scan.tau, scan.tauSeconds). Once: before scan.tau the
   *  network is dark, after the ring has landed it is all on. No ring without scan.tau. */
  boot: false,
};
export type TrafficLookFx = typeof TRAFFIC;

/** The export's tag of a source ('pm', 'base'); null for the hourly model. */
export const trafficTag = (source: TrafficSource | string | undefined): 'pm' | 'base' | null => (source === 'sumo-pm' ? 'pm' : source === 'sumo-base' ? 'base' : null);

/** The place's source key of a scenario window (place.json sources: its manifest). */
export const trafficSourceKey = (tag: 'pm' | 'base') => `traffic-${tag}`;

// ---- the quality levels (map/quality.ts: 0 full .. 3 lowest; an export draws at 0) ----

/** The share of the scenario's vehicles drawn at a quality level. */
export const KEEP_BY_LEVEL = [1, 0.6, 0.35, 0.2];
export const keepShare = (level: number) => KEEP_BY_LEVEL[Math.min(KEEP_BY_LEVEL.length - 1, Math.max(0, Math.round(level)))];

// ---- the clock ----

export interface TrafficClipStep { duration: number; t?: string; t2?: string; tSlow?: number; fx?: unknown }
export interface TrafficClip { t?: string; steps: TrafficClipStep[] }

const DAY_S = 86_400;
/** A local clock ('YYYY-MM-DDTHH:MM', seconds optional) as zone-free ms; NaN when it is not one. */
const clockMs = (t: string) => Date.parse(t.length <= 16 ? `${t}:00Z` : `${t}Z`);
/** Seconds since local midnight of a zone-free ms. */
const secondsOfDay = (ms: number) => (((ms / 1000) % DAY_S) + DAY_S) % DAY_S;
// The clip's own clock curve.

/** The scenario's time at the clip's second `t`: on a step whose clock runs (t to t2), that clock, not rounded to the
 *  minute; on a step whose clock stands, the clock plus `run` simulated seconds per second into the step (so the cars
 *  drive; `run` is the step's own fx.trafficScenario.run, 1 without); under reduced motion a standing clock stays where it is.
 *  Undefined when the story carries no clock. */
export function trafficTauAt(s: TrafficClip, t: number, reducedMotion = false): number | undefined {
  if (!s.steps.length) return undefined;
  let start = 0, i = 0;
  for (; i < s.steps.length; i++) {
    if (t < start + s.steps[i].duration || i === s.steps.length - 1) break;
    start += s.steps[i].duration;
  }
  const st = s.steps[i];
  const from = st.t ?? s.t;
  if (!from) return undefined;
  const a = clockMs(from);
  if (!Number.isFinite(a)) return undefined;
  if (st.t2) {
    const b = clockMs(st.t2);
    if (Number.isFinite(b)) return secondsOfDay(a + (b - a) * clockShareCurve((t - start) / Math.max(1e-9, st.duration), st.tSlow, (st as { tCurve?: [number, number][] }).tCurve));
  }
  const sc = (st.fx as { trafficScenario?: { run?: unknown; start?: unknown } } | undefined)?.trafficScenario;
  const own = sc?.run;
  const run = typeof own === 'number' && Number.isFinite(own) ? Math.max(0, own) : TRAFFIC.run;
  const into = reducedMotion ? 0 : Math.min(Math.max(0, t - start), st.duration) * run;
  // The step's own second within the clock's minute (fx.trafficScenario.start).
  const first = typeof sc?.start === 'number' && Number.isFinite(sc.start) ? Math.max(0, sc.start) : TRAFFIC.start;
  return secondsOfDay(a) + first + into;
}

let clipTau: number | null = null;
export const setTrafficClock = (tau: number | null | undefined) => { clipTau = tau ?? null; };
export const trafficClock = () => clipTau;

/** The scenario's time a layer reads this frame. In a clip: the clip's (above). Outside one: the page's hour, running
 *  on from when it was set (`sinceHour` seconds of the animation clock, times `run`). Standing still (reduced motion,
 *  not an export): the page's hour alone, so the frame is a fixed one. */
export function trafficTauNow(o: { clip: number | null; hour: number; sinceHour: number; run: number; still: boolean }): number {
  if (o.still) return o.hour * 3600;
  if (o.clip !== null) return o.clip;
  return o.hour * 3600 + Math.max(0, o.sinceHour) * o.run;
}

// ---- what is drawn, and why ----

export interface TrafficWindow { t0: number; t1: number }
export interface TrafficDrawn {
  /** What the map draws now. */
  drawn: TrafficSource;
  /** Why it is the hourly model although a scenario was asked for; undefined otherwise. */
  fallback?: 'not loaded' | 'load failed' | 'outside the simulated window';
}

/** What the map draws for the source asked: the scenario only when its files are loaded and `tau` is inside its
 *  window; otherwise the hourly model, with the reason. */
export function resolveTraffic(asked: TrafficSource | string | undefined, data: 'loaded' | 'loading' | 'failed' | 'none', win: TrafficWindow | null, tau: number): TrafficDrawn {
  if (!trafficTag(asked)) return { drawn: 'model' };
  if (data === 'failed') return { drawn: 'model', fallback: 'load failed' };
  if (data !== 'loaded' || !win) return { drawn: 'model', fallback: 'not loaded' };
  if (!(tau >= win.t0 && tau <= win.t1)) return { drawn: 'model', fallback: 'outside the simulated window' };
  return { drawn: asked as TrafficSource };
}

// ---- the state on a map, shared by the layers that draw traffic ----

export interface TrafficOnMap extends TrafficDrawn {
  /** The source asked for (the theme's or the step's fx.trafficScenario.source). */
  asked: TrafficSource;
  /** The look's `cars`, `ribbons` and `rest` (what the scenario draws, and what happens beside it). */
  cars: boolean; ribbons: boolean; rest: 'none' | 'model';
  /** The scenario's edges (lon / lat centre lines), for the hourly ribbons to cut themselves out of (rest 'model'). */
  edges?: [number, number][][];
  /** The scenario's own label and level, from its manifest (for the legend and the source line). */
  label?: { ro: string; en: string }; level?: { ro: string; en: string };
  /** Vehicles drawn in the last frame, and the scenario's time of that frame. */
  vehicles?: number; tau?: number;
}

const onMap = new WeakMap<object, TrafficOnMap>();
const versions = new WeakMap<object, number>();
export const trafficOn = (m: object | undefined): TrafficOnMap | undefined => (m ? onMap.get(m) : undefined);
/** Sets the state; the version moves only when what the other layers read changes (what is drawn, beside what). */
export function setTrafficOn(m: object, s: TrafficOnMap | null): void {
  const was = onMap.get(m);
  if (s) onMap.set(m, s); else onMap.delete(m);
  if ((was?.drawn ?? 'model') !== (s?.drawn ?? 'model') || was?.rest !== s?.rest || was?.ribbons !== s?.ribbons || was?.cars !== s?.cars || was?.edges !== s?.edges) versions.set(m, (versions.get(m) ?? 0) + 1);
}
export const trafficVersion = (m: object | undefined): number => (m ? versions.get(m) ?? 0 : 0);

/** Whether the scenario draws its own vehicles on the map now (the hourly model's cars then stand down). */
export const scenarioCarsOn = (m: object | undefined): boolean => { const s = trafficOn(m); return !!s && s.drawn !== 'model' && s.cars; };
/** Whether the hourly model's ribbons are left out now: the scenario is drawn and the streets beside it stay unlit. */
export const hourlyBandsHidden = (m: object | undefined): boolean => { const s = trafficOn(m); return !!s && s.drawn !== 'model' && s.rest === 'none'; };
/** The edges the hourly ribbons cut out of themselves now (the scenario draws those streets), or null. */
export const hourlyBandsCut = (m: object | undefined): [number, number][][] | null => { const s = trafficOn(m); return s && s.drawn !== 'model' && s.rest === 'model' && s.ribbons && s.edges ? s.edges : null; };
