// The sunrise front. As the clock goes from `from` to `to`, a soft band of warm
// light sweeps the city away from the real Sun (the Sun's azimuth at that day's real sunrise, suncalc), lights the
// ground and the buildings, and settles into a day lift that cools as the Sun climbs. The front's edge crosses the
// view's centre at the real sunrise. With it, on the same clock and with no change of theme: the light on the walls
// going from the night's to the Sun's without a jump, the dawn sky, the cast shadows fading in, and a warm veil over
// the clip's frame (fx.sunWarmth). REAL: the Sun's place, the hour of the sunrise, the direction of the sweep.
// DECORATIVE: the band itself (the real terminator crosses a city in seconds), the tints, the dust and the rays.
// Pure numbers here; map/sunrise-front.ts and map/sunrise-front-layer.ts draw.
import { clockShare, clockShareInverse } from './clock-curve';
import { getPosition, getTimes } from 'suncalc';
import { parseHex } from './color';
import { placeTime, wallClock } from './time';
import { daySky, twilightSky } from './twilight-sky';
import type { Lang, Place } from './types';

export const SUNRISE_FRONT = {
  enabled: false,
  /** The window of the sweep, the place's local time: 'HH:MM' on the clock's date, or 'YYYY-MM-DDTHH:MM'. */
  from: '06:35',
  to: '07:45',
  /** 0 = the sweep follows the clock (its edge at the centre at the real sunrise); over 0 = in a clip, the sweep takes
   *  this many seconds from the moment the clip's clock reaches `from`, whatever the clock's pace. */
  seconds: 0,
  /** Metres from the centre to where the sweep starts and ends (along the Sun's ray). */
  reach: 2600,
  /** The soft edge of the front (m) and the warm crest behind it (m, an exponential tail). */
  width: 900,
  tail: 1800,
  /** The crest's colour and how much of it is added (0..1). */
  warm: '#ffb46b',
  warmStrength: 0.3,
  /** The day lift behind the front: its colour once the Sun stands high, and how much is added (0..1). */
  day: '#c9bfb2',
  dayStrength: 0.13,
  /** The front's centre (lng, lat); none = the map's centre. */
  anchor: null as [number, number] | null,
  /** The map layer the light stays under (the day's data: nothing is added over their colours); '' = under the labels. */
  below: 'od:energie-acoperisuri',
  /** The light on the walls blended from the night's to the Sun's through the dawn (no jump at the horizon). */
  light: true,
  /** The dawn sky: the twilight's colours warming into the real Sun's low sky, without a step at the horizon. */
  sky: true,
  /** The cast shadows (fx.sunShadows) fade in over the first degrees instead of appearing at once. */
  shadowFade: true,
  /** The city's lights (the lit windows, the traffic's streams of light, the lamps) go out with the dawn, whatever the
   *  theme's floor says (a night theme keeps them on at any hour): full under -6 degrees, none from 2. */
  dimLights: true,
  /** Decorative, off: dust in the light, a fan of stylised rays on the ground, a peach to pale blue sky. */
  dust: false,
  rays: false,
  solarpunk: false,
};
export type SunriseFrontLook = typeof SUNRISE_FRONT;

export function sunriseFrontLook(theme?: { fx?: unknown }): SunriseFrontLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.sunriseFront;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...SUNRISE_FRONT, ...(over as Partial<SunriseFrontLook>) } : { ...SUNRISE_FRONT };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pad = (n: number) => String(n).padStart(2, '0');

/** A local clock ('YYYY-MM-DDTHH:MM', seconds allowed) as milliseconds with no zone: only differences are used. */
export const clockMs = (iso: string): number => Date.parse(`${iso.length === 16 ? `${iso}:00` : iso}Z`);

/** 'HH:MM' on the date of `clock`, or a full local time, as zone-free milliseconds. */
export const onClockDate = (hm: string, clock: string): number => clockMs(hm.length <= 5 ? `${clock.slice(0, 10)}T${hm}` : hm);

/** The sweep's window for the date of `clock` (zone-free ms); `to` never before `from`. */
export function frontWindow(look: Pick<SunriseFrontLook, 'from' | 'to'>, clock: string): { from: number; to: number } {
  const from = onClockDate(look.from, clock), to = onClockDate(look.to, clock);
  return { from, to: Math.max(to, from + 60000) };
}

export interface Sunrise {
  /** The instant of the sunrise (the Sun's upper limb on the horizon, refraction included: suncalc's `sunrise`). */
  instant: Date;
  /** The place's local time, 'HH:MM:SS', and the same as zone-free ms (clockMs). */
  local: string; ms: number;
  /** The Sun's azimuth at that instant, degrees from north, clockwise. */
  azimuth: number;
}

/** The real sunrise at the place on the date of `clock` (the place's local date); null on a day without one. */
export function sunriseOf(place: Pick<Place, 'center' | 'timezone'>, clock: string): Sunrise | null {
  const noon = placeTime(`${clock.slice(0, 10)}T12:00`, place.timezone);
  const at = getTimes(noon, place.center[1], place.center[0]).sunrise;
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) return null;
  const w = wallClock(at, place.timezone), s = at.getUTCSeconds();
  const local = `${pad(w.hours)}:${pad(w.minutes)}:${pad(s)}`;
  const az = getPosition(at, place.center[1], place.center[0]).azimuth;
  return { instant: at, local, ms: clockMs(`${w.date}T${local}`) + at.getUTCMilliseconds(), azimuth: ((az % 360) + 360) % 360 };
}

/** The Sun at a zone-free local clock (ms): degrees above the horizon and from north, clockwise. */
export function sunAtMs(place: Pick<Place, 'center' | 'timezone'>, ms: number): { altitude: number; azimuth: number } {
  const minute = new Date(Math.floor(ms / 60000) * 60000).toISOString().slice(0, 16);
  const p = getPosition(new Date(placeTime(minute, place.timezone).getTime() + (ms % 60000)), place.center[1], place.center[0]);
  return { altitude: p.altitude, azimuth: ((p.azimuth % 360) + 360) % 360 };
}

/** The sweep's share of time, 0..1: the clock through the window. Reduced motion: no sweep, 0 before `from`, then 1. */
export function frontProgress(win: { from: number; to: number }, clock: number, reduced = false): number {
  if (reduced) return clock >= win.from ? 1 : 0;
  return clamp01((clock - win.from) / (win.to - win.from));
}

/** The exponent that puts the front's edge on the centre at the sunrise: p ^ gamma is 0.5 when p is the sunrise's share
 *  of the window; 1 (a plain sweep) when the sunrise is not well inside it. Kept within 0.5..2.5 (no rush, no stall). */
export function sweepGamma(win: { from: number; to: number }, sunrise: number | null): number {
  if (sunrise === null) return 1;
  const k = (sunrise - win.from) / (win.to - win.from);
  if (!(k > 0.05 && k < 0.95)) return 1;
  return Math.min(2.5, Math.max(0.5, Math.log(0.5) / Math.log(k)));
}

/** The front's edge (metres from the centre along its travel, -reach .. +reach) at the time share `p`. */
export const frontPosition = (p: number, gamma: number, reach: number): number => -reach + 2 * reach * Math.pow(clamp01(p), gamma);

/** The unit vector the front travels along (east, north): away from the Sun at `azimuth` (degrees from north). */
export function travelDir(azimuth: number): [number, number] {
  const a = (azimuth * Math.PI) / 180;
  return [-Math.sin(a), -Math.cos(a)];
}

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const c = parseHex(hex) ?? [0, 0, 0]; return [c[0] / 255, c[1] / 255, c[2] / 255]; };
const lerp3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface FrontState {
  /** The time share of the sweep (0..1) and the edge's place (m from the centre along `dir`). */
  p: number; position: number;
  /** The travel's direction (east, north) and the Sun's azimuth it comes from (at the real sunrise). */
  dir: [number, number]; azimuth: number;
  /** The Sun now (degrees). */
  altitude: number;
  /** 0..1: everything lit at the sweep's end (the ground beyond `reach` too), the crest gone. */
  all: number;
  /** What the layer adds (linear 0..1 per channel): the crest's colour times its strength, the day lift's. */
  warm: RGB; lift: RGB;
  width: number; tail: number;
}

/** The front at a local clock (zone-free ms; `p` given = the clip's own share of the sweep). Null: off, or the sweep
 *  has not begun (nothing to draw). */
export function frontState(look: SunriseFrontLook, place: Pick<Place, 'center' | 'timezone'>, clock: number, opts: { reduced?: boolean; p?: number } = {}): FrontState | null {
  if (!look.enabled || !Number.isFinite(clock)) return null;
  const iso = new Date(clock).toISOString().slice(0, 16);
  const win = frontWindow(look, iso);
  const rise = sunriseOf(place, iso);
  const p = opts.reduced ? frontProgress(win, clock, true) : opts.p !== undefined ? clamp01(opts.p) : frontProgress(win, clock);
  if (p <= 0) return null;
  const sun = sunAtMs(place, clock);
  const azimuth = rise?.azimuth ?? sun.azimuth;
  const all = smooth(0.9, 1, p);
  // the lift is the crest's warm colour while the Sun is on the horizon, the day's once it stands 12 degrees up
  const lift = lerp3(rgb(look.warm), rgb(look.day), smooth(2, 12, sun.altitude));
  const k = look.warmStrength * (1 - all);
  const w = rgb(look.warm);
  return {
    p, position: frontPosition(p, sweepGamma(win, rise?.ms ?? null), look.reach), dir: travelDir(azimuth), azimuth, altitude: sun.altitude, all,
    warm: [w[0] * k, w[1] * k, w[2] * k], lift: [lift[0] * look.dayStrength, lift[1] * look.dayStrength, lift[2] * look.dayStrength],
    width: Math.max(1, look.width), tail: Math.max(1, look.tail),
  };
}

/** What the layer adds at a ground point `s` metres along the travel from the centre (the shader's twin, tested):
 *  `lit` 0..1 behind the front's soft edge, `crest` the warm tail just behind it. */
export function frontAt(state: Pick<FrontState, 'position' | 'width' | 'tail' | 'all'>, s: number): { lit: number; crest: number } {
  const d = state.position - s;
  const edge = smooth(-state.width / 2, state.width / 2, d);
  return { lit: Math.max(edge, state.all), crest: edge * Math.exp(-Math.max(d, 0) / state.tail) };
}

// ---------------------------------------------------------------------------------------------------------------
// The light on the walls through the dawn.

export interface LightSpec { position: [number, number, number]; intensity: number; color: string }

/** The Sun's altitude from which the light is the app's own day light (the real Sun's direction), and the depth at
 *  which the blend from the night's light starts. */
export const DAWN_LIGHT = { from: -6, real: 1.5 };

export const hexMix = (a: string, b: string, t: number) => {
  const x = parseHex(a) ?? [0, 0, 0], y = parseHex(b) ?? [0, 0, 0];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** The light between the night's and the low Sun's (the app's own, at DAWN_LIGHT.real degrees), `altitude` degrees:
 *  the night's under -6, the day's from 1.5 (then the caller keeps the app's own light). The azimuth turns the short
 *  way round. */
export function dawnLight(altitude: number, night: LightSpec, low: LightSpec): LightSpec {
  const w = smooth(DAWN_LIGHT.from, DAWN_LIGHT.real, altitude);
  const turn = ((low.position[1] - night.position[1] + 540) % 360) - 180;
  const mixN = (a: number, b: number) => a + (b - a) * w;
  return {
    position: [mixN(night.position[0], low.position[0]), (night.position[1] + turn * w + 360) % 360, mixN(night.position[2], low.position[2])],
    intensity: mixN(night.intensity, low.intensity), color: hexMix(night.color, low.color, w),
  };
}

/** How lit the city's lights are through the dawn (1 at night, 0 by day), with no floor from the theme. */
export const dawnNight = (altitude: number): number => 1 - smooth(-6, 2, altitude);

/** How dark the cast shadows are, as a share of their own opacity: none at `minAltitude`, full 2.5 degrees over it. */
export const shadowFade = (altitude: number, minAltitude: number): number => smooth(minAltitude, minAltitude + 2.5, altitude);

// ---------------------------------------------------------------------------------------------------------------
// The dawn sky.

/** The decorative sky's ends (peach at the horizon, a pale blue overhead). */
export const SOLARPUNK = { horizon: '#ffd3b0', zenith: '#a9d4ee', fog: '#f3d9c6' };

/** The sky through the dawn, `altitude` degrees: the twilight's colours (core/twilight-sky.ts) warming into the low
 *  Sun's sky (the horizon first, from 8 degrees under; the zenith from 4), the real Sun's day sky from the horizon up;
 *  no step at 0. `golden`: how far the warm horizon climbs (1 at the horizon, 0 from 12 degrees and under -6).
 *  `solarpunk`: the day side drawn towards a peach and pale blue gradient (decorative). */
export function dawnSky(altitude: number, solarpunk = false): { horizon: string; zenith: string; fog: string; golden: number } {
  let out: { horizon: string; zenith: string; fog: string };
  if (altitude >= 0) out = daySky(altitude);
  else {
    const tw = twilightSky(altitude)!, d0 = daySky(0);
    const wh = smooth(-8, 0, altitude), wz = smooth(-4, 0, altitude);
    out = { horizon: hexMix(tw.horizon, d0.horizon, wh), zenith: hexMix(tw.zenith, d0.zenith, wz), fog: hexMix(tw.horizon, d0.fog, wh) };
  }
  if (solarpunk) {
    const k = smooth(-2, 6, altitude);
    out = { horizon: hexMix(out.horizon, SOLARPUNK.horizon, k), zenith: hexMix(out.zenith, SOLARPUNK.zenith, k), fog: hexMix(out.fog, SOLARPUNK.fog, k) };
  }
  return { ...out, golden: altitude < 0 ? smooth(-6, 0, altitude) : 1 - smooth(4, 12, altitude) };
}

/** How much of the dawn sky stands over the theme's own night sky: none under -10 degrees (the night steps keep the
 *  theme's sky as it is), all of it from -5. */
export const dawnShare = (altitude: number): number => smooth(-10, -5, altitude);

// ---------------------------------------------------------------------------------------------------------------
// The warm veil over the clip's frame (fx.sunWarmth): a white balance that follows the Sun at the clip's clock.

export const SUN_WARMTH = {
  enabled: false,
  /** The veil's colour (the grade's warm overlay, core/grade.ts warmthOverlay) and its opacity at the sunrise. */
  color: '#ff9a3c',
  max: 0.07,
  /** The Sun's altitude (degrees) where the veil starts and where it is full. */
  from: -4,
  full: 1,
  /** Over `easeAbove` degrees the veil eases, down to `keep` of `max` 15 degrees higher (the day stays a little warm). */
  easeAbove: 8,
  keep: 0.5,
};
export type SunWarmthLook = typeof SUN_WARMTH;

/** The veil's opacity for the Sun `altitude` degrees over the horizon. */
export function sunWarmthAlpha(altitude: number, look: SunWarmthLook): number {
  if (!look.enabled || look.max <= 0) return 0;
  return look.max * smooth(look.from, look.full, altitude) * (1 - (1 - look.keep) * smooth(look.easeAbove, look.easeAbove + 15, altitude));
}

/** The veil at a clip clock ('YYYY-MM-DDTHH:MM'), from a step's fx: its colour and opacity, or nothing. */
export function sunWarmthAt(fx: unknown, place: Pick<Place, 'center' | 'timezone'> | undefined, clock: string | undefined): { color: string; alpha: number } | undefined {
  const over = (fx as Record<string, unknown> | undefined)?.sunWarmth as Partial<SunWarmthLook> | undefined;
  if (!over?.enabled || !place || !clock) return undefined;
  const look = { ...SUN_WARMTH, ...over };
  return { color: look.color, alpha: sunWarmthAlpha(sunAtMs(place, clockMs(clock)).altitude, look) };
}

// ---------------------------------------------------------------------------------------------------------------
// A step's small note in the clip's frame (fx.frameNote): one line, bottom right over the source row.

export const FRAME_NOTE = { en: '', ro: '' };

/** The step's note in the clip's language ('' = none). */
export function frameNoteOf(fx: unknown, lang: Lang): string {
  const n = (fx as Record<string, unknown> | undefined)?.frameNote as Partial<Record<Lang, string>> | undefined;
  return typeof n?.[lang] === 'string' ? n[lang]! : '';
}

// ---------------------------------------------------------------------------------------------------------------
// The clip's own clock, to the frame (the map's clock moves a minute at a time: a sweep on it alone would step).

interface ClipStep { duration: number; t?: string; t2?: string; tSlow?: number; fx?: Record<string, unknown> }
interface ClipStory { t?: string; steps: ClipStep[] }

const stepOf = (s: ClipStory, t: number) => {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    if (t < start + s.steps[i].duration || i === s.steps.length - 1) return { i, start };
    start += s.steps[i].duration;
  }
  return { i: 0, start: 0 };
};

/** The clip's local clock at `t` seconds (zone-free ms), not rounded to the minute (core/video-timeline.ts clockAt is). */
export function clipClockMs(s: ClipStory, t: number): number | undefined {
  if (!s.steps.length) return undefined;
  const { i, start } = stepOf(s, t), st = s.steps[i];
  const from = st.t ?? s.t;
  if (!from) return undefined;
  if (!st.t2) return clockMs(from);
  const a = clockMs(from), b = clockMs(st.t2);
  return a + (b - a) * clockShare((t - start) / st.duration, st.tSlow);
}

/** The clip's second at which its clock first reaches `ms`; null if it never does. */
export function clipTimeOfClock(s: ClipStory, ms: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    const from = st.t ?? s.t;
    if (from) {
      const a = clockMs(from), b = st.t2 ? clockMs(st.t2) : a;
      if (a >= ms) return start;
      if (b >= ms) return start + st.duration * clockShareInverse((ms - a) / (b - a), st.tSlow);
    }
    start += st.duration;
  }
  return null;
}

export interface SunriseClip { /** The clip's clock at this frame (zone-free ms). */ clock: number; /** The sweep's share of time, 0..1. */ p: number }

/** The sweep at `t` seconds of a clip, from the step's fx.sunriseFront: on the clip's clock, or over `seconds` from the
 *  moment that clock reaches `from`. Null on a step without the front, or without a clock. Reduced motion: no sweep. */
export function sunriseClipAt(s: ClipStory, t: number, reduced = false): SunriseClip | null {
  if (!s.steps.length) return null;
  const st = s.steps[stepOf(s, t).i];
  const over = st.fx?.sunriseFront as Partial<SunriseFrontLook> | undefined;
  const clock = clipClockMs(s, t);
  if (!over?.enabled || clock === undefined) return null;
  const look = { ...SUNRISE_FRONT, ...over };
  const win = frontWindow(look, new Date(clock).toISOString().slice(0, 16));
  if (reduced) return { clock, p: frontProgress(win, clock, true) };
  if (look.seconds > 0) {
    const t0 = clipTimeOfClock(s, win.from);
    return { clock, p: t0 === null ? 0 : clamp01((t - t0) / look.seconds) };
  }
  return { clock, p: frontProgress(win, clock) };
}

let current: SunriseClip | null = null;
let listener: ((c: SunriseClip | null) => void) | null = null;
/** Set by the clip's frame (ui/clip-overlay.ts) in Play and in the export; null off the steps that have the front. */
export function setSunriseClip(c: SunriseClip | null) {
  if (c === current || (c && current && c.clock === current.clock && c.p === current.p)) return;
  current = c; listener?.(c);
}
export const sunriseClip = (): SunriseClip | null => current;
export function onSunriseClip(fn: ((c: SunriseClip | null) => void) | null) { listener = fn; }

/** The share of the sweep the map draws: the clip's own (to the frame; reduced motion already in it) while its clock
 *  stands within 90 s of the map's, else the map's clock alone (a minute at a time: the app outside a clip, the
 *  tuning panel). */
export function sweepShare(mapClock: string, clip: SunriseClip | null): { clock: number; p?: number } {
  const ms = clockMs(mapClock);
  return clip && Math.abs(clip.clock - ms) <= 90000 ? { clock: clip.clock, p: clip.p } : { clock: ms };
}
