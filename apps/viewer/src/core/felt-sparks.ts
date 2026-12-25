// One point per reported place (the center of its USGS DYFI cell, the cell's name):
// - the point's AREA is the number of reports (radius = size x sqrt(n)); the legend's circles come from that function.
//   The size never changes in time: the pulse is a halo, not a size (the original oscillated the size itself).
// - the color is the reported intensity (CDI) on the module's own ramp, the same stops as the squares.
// - a place with few reports (the file's `few`) is fainter: an uncertain value, still shown.
// - no point where there are no reports.
// The motion: the points are there from the first frame (it is the clip's cover); each halo pulses once, in the order
// of the distance from the earthquake (the file's `dist_km`), then the points rest with a slow, low breath of the halo
// (a period of 1.8 s or more) that stops after 5 s (WCAG 2.2.2). The epicenter carries the ripple ring, once, and it
// stays. Under reduced motion: the points at rest and the ring. Pure: a frame is a function of the clip's time.
// M1d: on the map the magnitude is shown first, as the Art sparks; what was FELT must not read
// as a magnitude, so it takes a different form (`circles`, the default): flat proportional circles without glow. The
// area is the number of reports (radius = circleSize x sqrt(n), the legend from the same function), the fill is the
// reported intensity on the module's ramp, the outline is thin; a place with few reports is hollow (its outline in
// its color, a faint fill). No pulse, no halo, no breath: one gentle appearance in the order of the distance from
// the earthquake, then still. Under reduced motion: there from the start. The sparks stay as the other form.
import type { Lang } from './types';

export interface FeltPlace { lng: number; lat: number; name: string; cdi: number; n: number; few: boolean; dist: number }

export interface FeltSparksLook {
  enabled: boolean;
  /** The radius of one report, px on the 1080 px frame: a place's radius is size x sqrt(reports). */
  size: number;
  /** Seconds before the first halo, and the seconds the halos take from the nearest place to the farthest. */
  lead: number; run: number;
  /** The halo: seconds up, seconds down, strength at the top (0-1), reach (x the point's radius). */
  rise: number; fall: number; glow: number; halo: number;
  /** The point at rest (0-1) and the share of it a place with few reports keeps. */
  rest: number; few: number;
  /** The breath at rest: its strength (0-1, 0 = none) and period (s, 1.8 or more). */
  breath: number; period: number;
  /** The epicenter's ring: its final radius (px on the 1080 px frame); 0 = none. */
  ring: number;
  /** The places' names on the map (those with enough reports), and the size legend in the clip's frame. */
  labels: boolean; legend: boolean;
  /** The squares of the module hidden while the points are on (they stay the static, accessible form). */
  hideCells: boolean;
  /** M1d: flat proportional circles (no glow, no pulse) in place of the sparks. */
  circles: boolean;
  /** The circles: the radius of one report (px on the 1080 px frame), the seconds one takes to appear, the outline
   *  (px), the fill's opacity with enough reports and with few (hollow). */
  circleSize: number; appear: number; outline: number; fill: number; fewFill: number;
  /** With the circles: last night's event pulses once (a halo in the theme's "today" color at the origin, no dot of
   *  its own: the module's epicenter is the mark that stays) at `todayAt` seconds of the step, before the circles
   *  spread out from it. The cuts that skip the region step show the "today" pulse here. Reduced motion: no pulse. */
  today: boolean; todayAt: number;
  /** The felt map as a still ground behind a later step's card (the story's final cards): `frozen` = every circle
   *  there from the step's first frame (no appearance), `dim` = the share of their opacity kept (1 = as on the felt step). */
  frozen: boolean; dim: number;
  /** Hearts in place of the circles, the same law (a heart's AREA
   *  is the number of reports: the area of the circle it stands for), the same fill and the same hollow form. */
  hearts: boolean;
  /** The hearts' discreet pulse: its strength (0 = none; 1 = the edge's glow about a fifth wider
   *  and brighter at the beat's top) and period (s). A small double beat, each heart on its own phase; the first
   *  beat, as the heart appears, a little stronger. Never under reduced motion, outside a clip or on a frozen map. */
  beat: number; beatPeriod: number;
  /** While the hearts are on the map the night lights under them are dimmed so every heart reads (
   *  small hearts were lost among the city lights): the share of the ground's opacity kept (1 = as it is), eased
   *  in over `GROUND_DIM_S` seconds as the hearts appear and given back when they leave. */
  groundDim: number;
  /** The two end words of the hearts' color row in the legend ("barely felt" ... "light"); off: the hearts alone. */
  shadeWords: boolean;
  /** The cities' labels drawn by the clip's frame (placed once, for the step's wide view: they keep their side and
   *  offset while the camera moves) in place of the map's own symbols. */
  cityLabels: boolean;
  /** A subtle violet flame in each heart (the Art flame's sprites, in the heart's own shade, far below the red
   *  flame's strength): 0 = none, 1 = the look's own strength. Static under reduced motion. */
  flame: number;
}
/** Seconds the ground takes to dim. */
export const GROUND_DIM_S = 0.6;
/** The share of the night ground's opacity at `clock` seconds of the look (null: outside a clip, reduced motion: dimmed). */
export function groundDimAt(clock: number | null, look: Pick<FeltSparksLook, 'groundDim'>): number {
  const k = Math.min(1, Math.max(0, look.groundDim));
  if (clock === null) return k;
  const t = Math.min(1, Math.max(0, clock / GROUND_DIM_S));
  return 1 - (1 - k) * t * t * (3 - 2 * t);
}
export const FELT_SPARKS: FeltSparksLook = { enabled: false, size: 1.5, lead: 0.4, run: 3, rise: 0.25, fall: 0.9, glow: 0.3, halo: 2.4, rest: 0.85, few: 0.38, breath: 0.12, period: 2.4, ring: 22, labels: false, legend: true, hideCells: true, circles: true, circleSize: 2.6, appear: 0.35, outline: 1, fill: 0.9, fewFill: 0.14, today: true, todayAt: 0.1, frozen: false, dim: 1, hearts: false, beat: 0, beatPeriod: 1.6, groundDim: 1, shadeWords: true, cityLabels: false, flame: 0 };

export const MIN_PERIOD = 1.8;
/** WCAG 2.2.2: what moves on its own stops after 5 s. */
export const BREATH_STOP = 5;

/** The places of a DYFI cells file: one per cell with at least one report and a value, at the cell's center. */
export function readFelt(fc: unknown): FeltPlace[] {
  const out: FeltPlace[] = [];
  for (const f of (fc as { features?: { geometry?: { type?: string; coordinates?: number[][][] }; properties?: Record<string, unknown> }[] } | null)?.features ?? []) {
    const p = f.properties ?? {}, ring = f.geometry?.type === 'Polygon' ? f.geometry.coordinates?.[0] : undefined;
    const n = Number(p.n ?? 0), cdi = p.cdi;
    if (!ring || ring.length < 3 || !(n > 0) || typeof cdi !== 'number' || !Number.isFinite(cdi)) continue;
    // the mean of the corners (the closing point, when repeated, left out): the cell is a small near-rectangle
    const pts = ring.length > 3 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
    const lng = pts.reduce((a, c) => a + c[0], 0) / pts.length, lat = pts.reduce((a, c) => a + c[1], 0) / pts.length;
    out.push({ lng, lat, name: typeof p.name === 'string' ? p.name : '', cdi, n, few: !!p.few, dist: typeof p.dist_km === 'number' ? p.dist_km : NaN });
  }
  return out;
}

/** The point's radius (px on the 1080 px frame): the area is the number of reports. */
export const feltRadius = (n: number, look: Pick<FeltSparksLook, 'size'>) => look.size * Math.sqrt(Math.max(0, n));

/** The look's unit radius in its form (the circles have their own, larger: a hollow circle needs room to read). */
export const feltUnit = (look: Pick<FeltSparksLook, 'size'> & Partial<Pick<FeltSparksLook, 'circles' | 'circleSize'>>) => (look.circles && look.circleSize ? look.circleSize : look.size);

/** A circle's radius (px on the 1080 px frame): the same law, area = reports. */
export const feltCircleRadius = (n: number, look: Pick<FeltSparksLook, 'circleSize'>) => look.circleSize * Math.sqrt(Math.max(0, n));

/** The shades of the ramp that are on the map now (the class of each place: the nearest of the ramp's stops), lowest
 *  first, with the ramp's own colors: the legend names only these. Set by the map with the hearts. */
let shades: { i: number; color: string }[] = [];
export function setFeltShades(s: { i: number; color: string }[]) { shades = s; }
export const feltShadesNow = () => shades;
/** The classes of a list of reported intensities on a ramp of `stops`: the index of the nearest stop, each once, ascending. */
export const feltClasses = (cdis: number[], stops: number[]): number[] => [...new Set(cdis.map((v) => stops.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(stops[best] - v) ? i : best), 0)))].sort((a, b) => a - b);
/** What each class of the felt ramp (CDI 1 to 5 and up) means in words. */
export const feltShadeWord = (i: number, lang: Lang) => (lang === 'ro'
  ? ['abia simțit', 'slab', 'slab, clar în interior', 'ușor', 'moderat și peste']
  : ['barely felt', 'weak', 'weak, clearly indoors', 'light', 'moderate and up'])[Math.min(4, Math.max(0, i))];

/** The felt step's cities as the clip's frame labels them: the place, the name and what was reported there in words
 *  (the module's own wording), and the larger hearts (their place and radius, px on the 1080 px frame) no label may
 *  cover. Set by the map with the hearts; null without them. */
export interface FeltCity { lng: number; lat: number; name: Record<Lang, string>; detail: Record<Lang, string> }
let feltCities: { cities: FeltCity[]; hearts: { lng: number; lat: number; r: number }[] } | null = null;
/** The least reports a city needs to carry its name on the felt step. */
export const FELT_LABEL_MIN = 5;
/** A city's count of reports, as its label's second line ("19 raportări", "20 de raportări" / "19 reports"). */
export const feltReports = (n: number, lang: 'ro' | 'en') => (lang === 'ro' ? (n === 1 ? '1 raportare' : `${n} ${n % 100 === 0 || n % 100 >= 20 ? 'de ' : ''}raportări`) : n === 1 ? '1 report' : `${n} reports`);
export function setFeltCities(c: typeof feltCities) { feltCities = c; }
export const feltCitiesNow = () => feltCities;

/** Where a point of the frame falls in the step's WIDE view (the frame's center kept): the camera closer by `dz`
 *  zoom levels shows everything 2^dz times farther from the center. A label placed in that view fits in every
 *  closer one, so it is placed there, once. */
export const toWide = (p: [number, number], center: [number, number], dz: number): [number, number] => { const k = Math.pow(2, -dz); return [center[0] + (p[0] - center[0]) * k, center[1] + (p[1] - center[1]) * k]; };

/** A heart's own phase (0-1) from its index: the golden ratio's steps, so no two neighbors in the list beat together. */
export const beatPhase = (i: number) => (i * 0.6180339887) % 1;
/** The beat (0-1 and a little over at the first) of heart `i`, `u` seconds after it appeared: a small double beat
 *  ("lub-dub": a bump, then a lower one) once a period, on the heart's own phase, and one stronger bump as it
 *  appears. 0 before it appears, and for a null clock (reduced motion, outside a clip). Pure. */
export function heartBeat(u: number | null, i: number, look: Pick<FeltSparksLook, 'beatPeriod'>): number {
  if (u === null || u < 0) return 0;
  const bump = (x: number, at: number, w: number) => Math.exp(-(((x - at) / w) ** 2));
  const x = (u / Math.max(1, look.beatPeriod) + beatPhase(i)) % 1;
  return Math.min(1.5, bump(x, 0.1, 0.05) + 0.55 * bump(x, 0.3, 0.06) + 1.4 * bump(u, 0.12, 0.09));
}

/** The shade the legend's hearts are drawn in (the ramp's middle), set by the map with the hearts; null: the text's color. */
let legendColor: string | null = null;
export function setFeltLegendColor(c: string | null) { legendColor = c; }
export const feltLegendColorNow = () => legendColor;

export const HEART: [number, number][] = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 48; i++) { const t = (i / 48) * 2 * Math.PI; pts.push([16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]); }
  const ys = pts.map((p) => p[1]), mid = (Math.min(...ys) + Math.max(...ys)) / 2;
  const out = pts.map(([x, y]) => [x, y - mid] as [number, number]);
  out.push([...out[0]] as [number, number]);
  return out;
})();
/** The area of that outline (the shoelace formula), in its own units. */
export const HEART_AREA = Math.abs(HEART.slice(0, -1).reduce((a, p, i) => a + p[0] * HEART[i + 1][1] - HEART[i + 1][0] * p[1], 0)) / 2;
/** The factor that gives the outline the AREA of a circle of radius `r`: the law stays the area. */
export const heartScale = (r: number) => r * Math.sqrt(Math.PI / HEART_AREA);
/** A heart with the area of a circle of `r` units round (cx, cy), y up (`up` 1) or down (-1, a canvas). */
export const heartPoints = (cx: number, cy: number, r: number, up: 1 | -1 = 1): [number, number][] => { const k = heartScale(r); return HEART.map(([x, y]) => [cx + k * x, cy + up * k * y] as [number, number]); };

/** How a circle is drawn: filled with enough reports, with a thin keyline in the ground's color (so two circles that
 *  touch stay two); hollow with few (a faint fill, the outline in its own color). */
export function feltCircleStyle(few: boolean, look: Pick<FeltSparksLook, 'fill' | 'fewFill' | 'outline'>): { hollow: boolean; fill: number; stroke: 'value' | 'ground'; strokeAlpha: number; width: number } {
  return few ? { hollow: true, fill: look.fewFill, stroke: 'value', strokeAlpha: 0.95, width: look.outline * 1.3 } : { hollow: false, fill: look.fill, stroke: 'ground', strokeAlpha: 0.9, width: look.outline };
}

/** The order the circles are drawn in: the largest first, so a small place stays visible over a large one beside it. */
export const feltDrawOrder = (places: Pick<FeltPlace, 'n'>[]) => places.map((_, i) => i).sort((a, b) => places[b].n - places[a].n || a - b);

/** When each circle starts to appear: nearest the earthquake first, linear in the distance over the look's `run`. */
export const feltAppearAt = (places: Pick<FeltPlace, 'dist'>[], look: Pick<FeltSparksLook, 'lead' | 'run' | 'rise' | 'fall' | 'period'>) => feltSchedule(places, look).at;

/** A circle's presence (0-1) at `clock` seconds of the look: 0 before its second, up once over `appear`, then 1 for
 *  good (it never pulses). Outside a clip (null) and under reduced motion: 1. */
export function circleShown(clock: number | null, at: number, look: Pick<FeltSparksLook, 'appear'>, still = false): number {
  if (clock === null || still) return 1;
  const t = Math.min(1, Math.max(0, (clock - at) / Math.max(0.001, look.appear)));
  return t * t * (3 - 2 * t);
}

/** The second by which the one pulse of last night's event is over. */
export const todayPulseEnd = (look: Pick<FeltSparksLook, 'todayAt' | 'rise' | 'fall'>) => Math.max(0, look.todayAt) + Math.max(0, look.rise) + Math.max(0, look.fall);

/** The second by which every circle is there and nothing moves any more. */
export const circlesEnd = (look: Pick<FeltSparksLook, 'lead' | 'run' | 'appear'>) => look.lead + look.run + look.appear;

/** The point's strength at rest: full with enough reports, the look's `few` share with few. */
export const feltAlpha = (few: boolean, look: Pick<FeltSparksLook, 'rest' | 'few'>) => look.rest * (few ? look.few : 1);

/** The color of a reported intensity: linear between the ramp's stops, held at its ends (as the squares' expression). */
export function feltColor(cdi: number, ramp: string[], stops: number[]): [number, number, number] {
  const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  if (cdi <= stops[0]) return rgb(ramp[0]);
  for (let i = 1; i < stops.length; i++) if (cdi <= stops[i]) {
    const a = rgb(ramp[i - 1]), b = rgb(ramp[i]), f = (cdi - stops[i - 1]) / (stops[i] - stops[i - 1]);
    return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];
  }
  return rgb(ramp[ramp.length - 1]);
}

export interface FeltSchedule { at: number[]; /** The second the last halo has gone: the breath starts here. */ end: number; /** The second the breath stops. */ stop: number; ringAt: number }

/** When each place's halo starts: linear in its distance from the earthquake, nearest first; a place without a
 *  distance pulses with the first. The ring of the epicenter starts with the first halo. */
export function feltSchedule(places: Pick<FeltPlace, 'dist'>[], look: Pick<FeltSparksLook, 'lead' | 'run' | 'rise' | 'fall' | 'period'>): FeltSchedule {
  const ds = places.map((p) => p.dist).filter(Number.isFinite);
  const d0 = ds.length ? Math.min(...ds) : 0, span = Math.max(1e-9, (ds.length ? Math.max(...ds) : 0) - d0);
  const at = places.map((p) => look.lead + (Number.isFinite(p.dist) ? ((p.dist - d0) / span) * look.run : 0));
  const end = look.lead + look.run + Math.max(0, look.rise) + Math.max(0, look.fall), period = Math.max(MIN_PERIOD, look.period);
  // whole breaths only, so it stops at rest
  return { at, end, stop: end + Math.max(1, Math.floor(BREATH_STOP / period)) * period, ringAt: look.lead };
}

/** The breath of the halo at `t` seconds of the look's clock (0 to the look's `breath`): none before the halos have
 *  gone, none after the stop; a raised cosine, so it starts and ends at rest. The same formula runs in the shader. */
export function breathAt(t: number, s: Pick<FeltSchedule, 'end' | 'stop'>, look: Pick<FeltSparksLook, 'breath' | 'period'>): number {
  if (t <= s.end || t >= s.stop) return 0;
  return look.breath * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - s.end)) / Math.max(MIN_PERIOD, look.period)));
}

/** The size legend: circles for round numbers of reports, from the same function as the points. */
export function feltLegend(look: Pick<FeltSparksLook, 'size'> & Partial<Pick<FeltSparksLook, 'circles' | 'circleSize'>>, counts: number[] = [1, 10, 100]): { n: number; r: number }[] {
  return counts.map((n) => ({ n, r: feltUnit(look) * Math.sqrt(n) }));
}
export const feltLegendText = (lang: Lang, circles = false, hearts = false) => (lang === 'ro'
  ? { law: 'Aria = numărul de raportări', few: circles && hearts ? 'doar contur: sub 5 raportări' : circles ? 'cerc gol: sub 5 raportări' : 'mai pal: sub 5 raportări', caveat: 'Raportat de oameni, nu măsurat' }
  : { law: 'Area = number of reports', few: circles && hearts ? 'outline only: fewer than 5 reports' : circles ? 'hollow: fewer than 5 reports' : 'fainter: fewer than 5 reports', caveat: 'Reported by people, not measured' });

let clipClock: number | null = null;
/** The clip hands the look its clock on every frame (hazard-fx-clock.ts stepClockAt), null when it ends. */
export function setFeltClock(t: number | null) { const changed = t !== clipClock; clipClock = t; if (changed) for (const fn of clockListeners) fn(t); }
export const feltClock = () => clipClock;
/** The circles are a map layer of their own (no render loop to read the clock in): they are told when it changes. */
const clockListeners = new Set<(t: number | null) => void>();
export function onFeltClock(fn: (t: number | null) => void): () => void { clockListeners.add(fn); return () => { clockListeners.delete(fn); }; }

export const feltSparksNote = (lang: Lang) => (lang === 'ro'
  ? 'Un punct pentru fiecare loc cu raportări (USGS DYFI): aria este numărul de raportări, culoarea este intensitatea raportată (CDI). Pulsul marchează ordinea distanței față de cutremur, nu o măsurătoare.'
  : 'One point per place with reports (USGS DYFI): the area is the number of reports, the color the reported intensity (CDI). The pulse marks the order of distance from the earthquake, not a measurement.');
