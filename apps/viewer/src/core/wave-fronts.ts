// M1c: the P and S fronts of one earthquake on the map. Each front leaves the hypocenter once; what the map shows is
// where it meets the surface: a ring whose radius at a time is read from the event's travel-time curve (the file's
// `series.traveltime`, km -> P seconds, S seconds: the same rows the chart draws), never from a constant speed.
// Nothing is on the surface before the P front has climbed the depth (17.6 s in this model). Each city marks the P
// arrival, then the S arrival, and shows its seconds between the two (the chart's rounding). The time is the clip's,
// sped up by the look's `speed`, linear (an ease would suggest an acceleration that is not there). A model, labeled as
// one. Under reduced motion and outside a clip: the still state at `stillAt` seconds, every city with its label. Pure.
import { distanceAt, sMinusP } from './hazard-charts';
import type { Lang } from './types';

export interface TravelRow { km: number; p_s: number; s_s: number }
export interface WaveCity { id: string; name: Record<Lang, string>; lng: number; lat: number; epi_km: number; p_s: number; s_s: number;
  /** The local time (HH:MM:SS) the model puts each wave at the city (the file's `p_clock`, `s_clock`). */
  pClock?: string; sClock?: string;
  /** What people reported there (the file's `cdi`, `cdi_n`, `few`), for the city's expanded label. */
  cdi?: number | null; cdiN?: number; few?: boolean }

export interface WaveFrontsLook {
  enabled: boolean;
  /** Real seconds per second of the clip ("time sped up x8"), and the real second the step starts at. */
  speed: number; start: number;
  /** The rings' widths, px on the 1080 px frame (the S ring the thicker), and their strength at the epicenter. */
  pWidth: number; sWidth: number; alpha: number;
  /** Seconds on screen a city's mark stays lit at an arrival. */
  tick: number;
  /** The real second of the still state (reduced motion, the app outside a clip). */
  stillAt: number;
  /** The cities' "S minus P" labels, and a small "N s" clock of the real seconds, in the clip's frame. */
  labels: boolean; clock: boolean;
  /** '' = the charts' wave colors (WAVE_COLORS, the CSS variables --wave-p and --wave-s). */
  pColor: string; sColor: string;
  /** M1d: the distances of propagation on the map: still, dashed rings round the epicenter every RING_KM, each with
   *  its "N km", and each city's label with its own distance from the epicenter (the file's `epi_km`). */
  rings: boolean; cityKm: boolean;
  /** M1d: the travel-time chart's time line follows the same seconds as the rings. */
  chartCursor: boolean;
  /** The surface the S wave has reached, tinted by distance: the bands between the rings
   *  (0-100, 100-200, ... km, geodesic) in the S wave's color, from `bandNear` (the first band's opacity) down to
   *  `bandFar` (the last), each filling in as the S front crosses it and staying. Reduced motion: all at once. */
  bands: boolean; bandNear: number; bandFar: number;
  /** The bands' own legend in the clip (off where the rings' "N km" already say it). */
  bandLegend: boolean;
  /** Seconds of the clip the fronts move for (0 = the whole step); after them the step holds still on the last state. */
  run: number;
  /** As the S front reaches a city (the P front for one
   *  the S front does not reach while the fronts move), that city carries an expanded label with all its facts for
   *  `focusHold` seconds, one city at a time, in the order of the arrivals; the cities nearer than `focusKm` are
   *  left out of the sequence (they are reached almost together). */
  focus: boolean; focusHold: number; focusKm: number;
  /** Only these cities take the focus (their ids, separated by commas); empty: every city from `focusKm` on. */
  focusOnly: string;
}
export const WAVE_FRONTS: WaveFrontsLook = { enabled: false, speed: 8, start: 0, pWidth: 1.6, sWidth: 3.2, alpha: 0.9, tick: 0.4, stillAt: 46, labels: true, clock: false, pColor: '', sColor: '', rings: true, cityKm: true, chartCursor: true, bands: false, bandNear: 0.22, bandFar: 0.05, bandLegend: true, run: 0, focus: false, focusHold: 1.2, focusKm: 100, focusOnly: '' };

/** The charts' wave colors (index.css: `.chart { --wave-p; --wave-s }` and its light variant), kept equal by a test. */
export const WAVE_COLORS = { dark: { p: '#39a9ff', s: '#ff6a00' }, light: { p: '#0b5fa5', s: '#a64500' } } as const;

/** Real seconds since the start of the earthquake at `clock` seconds into the look's step. */
export const waveSeconds = (clock: number, look: Pick<WaveFrontsLook, 'speed' | 'start'> & Partial<Pick<WaveFrontsLook, 'run'>>) => look.start + (look.run && look.run > 0 ? Math.min(clock, look.run) : clock) * look.speed;

/** The radius (km on the surface, from the epicenter) of a front at `seconds`: null before it reaches the surface and
 *  past the end of the curve (outside the data nothing is drawn). */
export function frontRadius(curve: TravelRow[], wave: 'p' | 's', seconds: number): number | null {
  if (curve.length < 2) return null;
  return distanceAt(curve.map((r) => r.km), curve.map((r) => (wave === 'p' ? r.p_s : r.s_s)), seconds);
}

/** The second a front first touches the surface (at the epicenter). */
export const surfaceAt = (curve: TravelRow[], wave: 'p' | 's') => (curve.length ? (wave === 'p' ? curve[0].p_s : curve[0].s_s) : null);

/** A ring's strength at a radius: schematic, falling with distance (about 1/r from the hypocenter's depth on), never
 *  under a third, so the ring stays readable at the farthest city. Not a measured amplitude. */
export const frontAlpha = (km: number, look: Pick<WaveFrontsLook, 'alpha'>) => look.alpha * Math.max(1 / 3, 130 / (130 + Math.max(0, km)));

export interface CityState {
  /** The city's mark: nothing yet, the P wave has arrived, the S wave has arrived. */
  phase: 'none' | 'p' | 's';
  /** 1 at an arrival, down to 0 over the look's `tick` (on screen): the mark lit. */
  lit: number;
  /** The label "N s" (S minus P), shown from the S arrival on. */
  label: boolean;
  sp: number;
}

/** A city at `seconds` (real): its arrivals are the file's own (`p_s`, `s_s`), so the mark agrees with the chart. */
export function cityAt(c: Pick<WaveCity, 'p_s' | 's_s'>, seconds: number, look: Pick<WaveFrontsLook, 'tick' | 'speed'>, still = false): CityState {
  const sp = sMinusP(c.p_s, c.s_s);
  if (still) return { phase: 's', lit: 0, label: true, sp };
  const span = Math.max(0.001, look.tick * look.speed);
  const since = seconds >= c.s_s ? seconds - c.s_s : seconds >= c.p_s ? seconds - c.p_s : Infinity;
  return { phase: seconds >= c.s_s ? 's' : seconds >= c.p_s ? 'p' : 'none', lit: Math.max(0, 1 - since / span), label: seconds >= c.s_s, sp };
}

/** The seconds on screen at which a city's two marks light: (arrival - start) / speed. */
export const cityTicks = (c: Pick<WaveCity, 'p_s' | 's_s'>, look: Pick<WaveFrontsLook, 'speed' | 'start'>) => ({ p: (c.p_s - look.start) / look.speed, s: (c.s_s - look.start) / look.speed });

const R_EARTH_KM = 6371.0088, RAD = Math.PI / 180;
/** The point `km` from a place along a bearing (degrees from north, clockwise), on the sphere. */
export function destination(lng: number, lat: number, bearing: number, km: number): [number, number] {
  const d = km / R_EARTH_KM, b = bearing * RAD, p1 = lat * RAD, l1 = lng * RAD;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [l2 / RAD, p2 / RAD];
}

/** The circle of `km` round a place as the flat (Mercator) map shows it, in a layer's local frame (`toLocal`: lng,
 *  lat to metres round the layer's anchor): on that map the circle sits a little north of its center and is larger
 *  than its metres at the anchor, so the ring is fitted through its north and south points. */
export function ringOnMap(toLocal: (lng: number, lat: number) => [number, number], center: [number, number], km: number): { x: number; y: number; r: number } {
  const n = toLocal(...destination(center[0], center[1], 0, km)), s = toLocal(...destination(center[0], center[1], 180, km));
  return { x: (n[0] + s[0]) / 2, y: (n[1] + s[1]) / 2, r: Math.abs(n[1] - s[1]) / 2 };
}

// ---- M1d: the distances of propagation (still rings every 100 km) and the chart's time line ----

/** The distance rings, km on the surface from the epicenter (the travel-time chart's own x ticks). */
export const RING_KM = [100, 200, 300, 400];
/** The side of each ring its "N km" stands on, degrees from north: north-east, where none of the event's cities is. */
export const RING_LABEL_BEARING = 60;

/** The circle of `km` round a place on the sphere, as a closed line of `steps` geodesic points (each exactly `km`
 *  from the center along its own bearing): a ring on the ground, not a circle of pixels, so the map draws it as its
 *  projection shows it. */
export function distanceRing(center: [number, number], km: number, steps = 120): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) out.push(destination(center[0], center[1], (360 * (i % steps)) / steps, km));
  return out;
}

/** The great-circle distance between two places, km (the inverse of `destination`). */
export function surfaceKm(a: [number, number], b: [number, number]): number {
  const p1 = a[1] * RAD, p2 = b[1] * RAD, dl = (b[0] - a[0]) * RAD;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const ringLabel = (km: number) => `${km} km`;

/** The distance bands as map polygons: band `i` between ring `i - 1` (the epicenter for the first) and ring `i`, the
 *  inner ring its hole; `id` i + 1, with its two edges in km. The same rings as the dashed ones. */
export function distanceBands(center: [number, number], kms: number[] = RING_KM) {
  return {
    type: 'FeatureCollection' as const,
    features: kms.map((km, i) => ({ type: 'Feature' as const, id: i + 1,
      geometry: { type: 'Polygon' as const, coordinates: [distanceRing(center, km) as number[][], ...(i > 0 ? [[...distanceRing(center, kms[i - 1])].reverse() as number[][]] : [])] },
      properties: { from: i > 0 ? kms[i - 1] : 0, to: km, i } })),
  };
}
/** A band's own opacity: a sequential tint, the strongest nearest the epicenter, linear down to the farthest. */
export const bandTint = (i: number, n: number, look: Pick<WaveFrontsLook, 'bandNear' | 'bandFar'>) => (n <= 1 ? look.bandNear : look.bandNear + ((look.bandFar - look.bandNear) * i) / (n - 1));
/** How far a band is filled (0-1) with the S front at `km` from the epicenter (null: not at the surface yet): the
 *  share of the band the front has crossed, whole once it is past, and whole at rest (`still`). It never goes back
 *  while the front moves outward. */
export function bandShare(km: number | null, from: number, to: number, still = false): number {
  if (still) return 1;
  if (km === null) return 0;
  return Math.min(1, Math.max(0, (km - from) / Math.max(1e-9, to - from)));
}
export const bandsLegendText = (lang: Lang) => (lang === 'ro' ? 'Distanța față de epicentru' : 'Distance from the epicenter');
/** The bands' legend: one row per band, in the map's order (nearest first), with the band's own tint and its two
 *  edges as written on the rings ("0-100 km"). From the same numbers as the map's polygons. */
export function bandsLegend(look: Pick<WaveFrontsLook, 'bandNear' | 'bandFar'>, kms: number[] = RING_KM): { from: number; to: number; tint: number; label: string }[] {
  return kms.map((to, i) => ({ from: i ? kms[i - 1] : 0, to, tint: bandTint(i, kms.length, look), label: `${i ? kms[i - 1] : 0}-${to} km` }));
}

/** The rings and their labels as map features: one line per distance, one point per label. */
export function distanceRings(center: [number, number], kms: number[] = RING_KM) {
  return {
    type: 'FeatureCollection' as const,
    features: kms.flatMap((km) => [
      { type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: distanceRing(center, km) as number[][] }, properties: { kind: 'ring', km, label: ringLabel(km) } },
      { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: destination(center[0], center[1], RING_LABEL_BEARING, km) as number[] }, properties: { kind: 'label', km, label: ringLabel(km) } },
    ]),
  };
}

/** A city's label on the map: its name and its distance from the epicenter (the file's `epi_km`, whole km), and from
 *  the S arrival on (always under reduced motion) the model's seconds between the two waves:
 *  "Bucharest 143 km · S-P 20 s". */
export function cityLabel(c: Pick<WaveCity, 'name' | 'epi_km'> & Partial<Pick<WaveCity, 'pClock' | 'sClock'>>, st: Pick<CityState, 'label' | 'sp'> & Partial<Pick<CityState, 'phase'>>, lang: Lang): string {
  const base = `${c.name[lang]} ${Math.round(c.epi_km)} km`;
  // Where the file has them, the time each wave reaches the city (the model's, local time):
  // the P time from the P arrival, replaced by the S time at the S arrival ("Bucharest 143 km · S 02:49:41")
  if (c.pClock && c.sClock && st.phase) return st.phase === 's' ? `${base} · S ${c.sClock}` : st.phase === 'p' ? `${base} · P ${c.pClock}` : base;
  return st.label ? `${base} · S-P ${st.sp} s` : base;
}
/** The label without its time: what a crowded city keeps. */
export const cityLabelBare = (c: Pick<WaveCity, 'name' | 'epi_km'>, lang: Lang) => `${c.name[lang]} ${Math.round(c.epi_km)} km`;

/** The travel-time chart's time line (whole real seconds since the start of the earthquake) at `clock` seconds of the
 *  look: the same seconds the rings are drawn at, so the chart and the map move together. Null clock (outside the
 *  step) and reduced motion: the still state's second. */
export function chartCursorAt(clock: number | null, look: Pick<WaveFrontsLook, 'speed' | 'start' | 'stillAt'>, still = false): number {
  return Math.max(0, Math.floor(still || clock === null ? look.stillAt : waveSeconds(clock, look)));
}

/** Every position the time line takes on a step of `duration` seconds (one chart image each), the still one included. */
export function chartCursors(look: Pick<WaveFrontsLook, 'speed' | 'start' | 'stillAt'>, duration: number): number[] {
  const out = new Set<number>([chartCursorAt(null, look, true)]);
  for (let s = chartCursorAt(0, look); s <= chartCursorAt(duration, look); s++) out.add(s);
  return [...out].sort((a, b) => a - b);
}

/** The label of a city and the clock's line, in the clip's language. */
export const spLabel = (sp: number) => `${sp} s`;
export const clockLabel = (seconds: number, lang: Lang) => (lang === 'ro' ? `${Math.floor(seconds)} s de la producere` : `${Math.floor(seconds)} s from the start`);

let clipClock: number | null = null;
/** The clip hands the look its clock on every frame (hazard-fx-clock.ts stepClockAt), null when it ends. */
export function setWaveClock(t: number | null) { const changed = t !== clipClock; clipClock = t; if (changed) for (const fn of waveListeners) fn(t); }
const waveListeners = new Set<(t: number | null) => void>();
/** The bands are a map layer without a render loop of its own: told when the clock changes. */
export function onWaveClock(fn: (t: number | null) => void): () => void { waveListeners.add(fn); return () => { waveListeners.delete(fn); }; }
export const waveClock = () => clipClock;

/** What the clip's frame needs (the cities, the curve, the epicenter): set by the map when the event file has come
 *  (map/hazard-fx.ts), read by the overlay's drawing; null until then, and then nothing is drawn. */
export interface WaveData { center: [number, number]; curve: TravelRow[]; cities: WaveCity[]; /** The S wave's color on the map, and the distance bands' (their legend in the clip). */ sColor?: string; bandColor?: string }
let data: WaveData | null = null;
export function setWaveData(d: WaveData | null) { data = d; }
export const waveData = () => data;

export const waveFrontsNote = (lang: Lang) => (lang === 'ro'
  ? 'Inelele arată unde ajunge fiecare undă la suprafață, într-un model (timpii din aceeași curbă ca graficul). Timp accelerat; nu este o avertizare și nu arată mișcarea solului.'
  : 'The rings show where each wave reaches the surface, in a model (the times from the same curve as the chart). Time sped up; not a warning and not the motion of the ground.');

// -- the cities' labels without overlaps ("Brasov 67 km · S-P 15 s" fell on Focsani's) ----
export interface LabelBox { x: number; y: number; w: number; h: number }
export interface LabelAsk { /** The point, px. */ px: number; py: number; /** The label's own height where it is not one line (a block of lines). */ h?: number; /** The full text and a shorter one (the name and distance, without the seconds), each with its width, px. */ texts: { text: string; w: number }[] }
export interface LabelPlace { text: string; box: LabelBox; /** True: the label stands away from its point, at the end of a leader line. */ leader: boolean }
const hits = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Where each label stands so that none overlaps another, a point's mark or an obstacle (the epicenter's marks, the
 *  rings' own labels): the labels are taken in the order given (the first keeps the best place); each tries, with its
 *  full text and then with its shorter one, over its point, under it, to its right and left, then the same four at
 *  the end of a leader (`reach` px away). A label that fits nowhere is left out (null): no overlap is ever drawn.
 *  `h` is the text's height, `gap` the distance from the point, px. Pure. */
export function placeLabels(asks: LabelAsk[], obstacles: LabelBox[], h: number, gap: number, reach: number, frame?: LabelBox): (LabelPlace | null)[] {
  const marks = asks.map((a) => ({ x: a.px - gap * 0.6, y: a.py - gap * 0.6, w: gap * 1.2, h: gap * 1.2 }));
  const taken: LabelBox[] = [...obstacles];
  return asks.map((a, i) => {
    for (const leader of [false, true]) for (const t of a.texts) {
      const d = leader ? reach : gap;
      const H = a.h ?? h;
      // a block (a place taller than one line: a label that expands) keeps its FIRST line by the point and grows down
      // from it (placed over its city, a block's first line stood a block's height away from it)
      const spots: LabelBox[] = a.h !== undefined && a.h > h ? [
        { x: a.px - t.w / 2, y: a.py + d, w: t.w, h: H }, { x: a.px + d, y: a.py - h / 2, w: t.w, h: H }, { x: a.px - d - t.w, y: a.py - h / 2, w: t.w, h: H },
        ...(leader ? [{ x: a.px + d * 0.7, y: a.py + d * 0.7, w: t.w, h: H }, { x: a.px - d * 0.7 - t.w, y: a.py + d * 0.7, w: t.w, h: H }] : []),
      ] : [
        // (`sideFirst`: a point near the foot of its band, the text box under it: beside it before over or under it)
        ...((a as { sideFirst?: boolean }).sideFirst ? [{ x: a.px + d, y: a.py - H / 2, w: t.w, h: H }, { x: a.px - d - t.w, y: a.py - H / 2, w: t.w, h: H }] : []),
        { x: a.px - t.w / 2, y: a.py - d - H, w: t.w, h: H }, { x: a.px - t.w / 2, y: a.py + d, w: t.w, h: H },
        { x: a.px + d, y: a.py - H / 2, w: t.w, h: H }, { x: a.px - d - t.w, y: a.py - H / 2, w: t.w, h: H },
        ...(leader ? [{ x: a.px + d * 0.7, y: a.py - d * 0.7 - H, w: t.w, h: H }, { x: a.px - d * 0.7 - t.w, y: a.py - d * 0.7 - H, w: t.w, h: H }, { x: a.px + d * 0.7, y: a.py + d * 0.7, w: t.w, h: H }, { x: a.px - d * 0.7 - t.w, y: a.py + d * 0.7, w: t.w, h: H }] : []),
      ];
      for (const box of spots) {
        if (frame && (box.x < frame.x || box.y < frame.y || box.x + box.w > frame.x + frame.w || box.y + box.h > frame.y + frame.h)) continue;
        // another city's mark may not be under the label's own line; a block's later lines (its expanded form, there
        // for a moment) may pass over a mark
        const line = a.h !== undefined && a.h > h ? { ...box, h } : box;
        if (taken.some((o) => hits(o, box)) || marks.some((mk, k) => k !== i && hits(mk, line))) continue;
        // among the other labels a block holds its own line; where its expanded form opens over a neighbour, the
        // neighbour steps back for that moment (the frame fades it)
        taken.push(line);
        return { text: t.text, box, leader };
      }
    }
    return null;
  });
}

// -- one city at a time: the compact label, the sequence of the expanded ones, their lines ----
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** A city's compact label at `seconds` of the model: its name alone until a front reaches it; from the P arrival the
 *  P wave's clock time (coming in over 0.3 s of the clip); from the S arrival "S" and its time (`bright`: 1 at that
 *  moment, down to 0 in 0.4 s of the clip: a soft brightening, no flash). At rest (`still`) the S time. A city
 *  without clock times in the file keeps the older label's detail. */
/** A city's one label on the waves step: its name and the clock time the S wave reaches it (the model's), unchanged once shown. */
export const waveCityLabel = (name: string, sClock: string) => `${name} · ${sClock}`;
export function cityCompact(c: Pick<WaveCity, 'name' | 'epi_km' | 'p_s' | 's_s'> & Partial<Pick<WaveCity, 'pClock' | 'sClock'>>, seconds: number, look: Pick<WaveFrontsLook, 'tick' | 'speed'>, lang: Lang, still = false): { name: string; detail: string; shown: number; bright: number } {
  const name = c.name[lang], st = cityAt(c, seconds, look, still);
  if (!c.pClock || !c.sClock) return { name, detail: st.label ? ` · S-P ${st.sp} s` : '', shown: 1, bright: 0 };
  if (st.phase === 's') return { name, detail: ` · S ${c.sClock}`, shown: 1, bright: still ? 0 : Math.max(0, 1 - (seconds - c.s_s) / Math.max(0.001, 0.4 * look.speed)) };
  if (st.phase === 'p') return { name, detail: ` · ${c.pClock}`, shown: ease((seconds - c.p_s) / Math.max(0.001, 0.3 * look.speed)), bright: 0 };
  return { name, detail: '', shown: 0, bright: 0 };
}

export interface CityFocus { id: string; from: number; to: number }
/** The sequence of the expanded labels, in seconds of the look's clock: each city from `focusKm` on, in the order
 *  the S front reaches it (a city only the P front reaches while the fronts move comes when they stop; a city neither
 *  reaches is left out), each for `focusHold` seconds and never two at once (a city waits for the one before it). */
export function focusSchedule(cities: Pick<WaveCity, 'id' | 'epi_km' | 'p_s' | 's_s'>[], look: Pick<WaveFrontsLook, 'speed' | 'start' | 'run' | 'focusHold' | 'focusKm' | 'focusOnly'>): CityFocus[] {
  const end = look.run > 0 ? look.start + look.run * look.speed : Infinity;
  const ids = (look.focusOnly ?? '').split(',').map((x) => x.trim()).filter(Boolean), only = ids.length ? ids : null;
  const due = cities.filter((c) => (only ? only.includes(c.id) : c.epi_km >= look.focusKm)).map((c) => ({ id: c.id, at: c.s_s <= end ? c.s_s : c.p_s <= end ? end : NaN })).filter((c) => Number.isFinite(c.at)).sort((a, b) => a.at - b.at);
  const out: CityFocus[] = [];
  for (const c of due) { const from = Math.max((c.at - look.start) / Math.max(0.001, look.speed), out.length ? out[out.length - 1].to : 0, 0); out.push({ id: c.id, from, to: from + Math.max(0.3, look.focusHold) }); }
  return out;
}
/** The city in focus at `clock` seconds of the look and how far its expanded label is there (0-1: in and out over a
 *  fifth of a second); null between two, before the first, after the last and at rest (null clock). */
export function focusAt(schedule: CityFocus[], clock: number | null): { id: string; alpha: number } | null {
  if (clock === null) return null;
  const f = schedule.find((x) => clock >= x.from && clock < x.to);
  return f ? { id: f.id, alpha: ease((clock - f.from) / 0.2) * (1 - ease((clock - (f.to - 0.2)) / 0.2)) } : null;
}

/** The reported intensity as the USGS scale words it (CDI rounded: I not felt, II-III weak, IV light, V moderate, VI strong, VII or more very strong). */
export function intensityWord(cdi: number, lang: Lang): string {
  const k = Math.round(cdi), i = k <= 1 ? 0 : k <= 3 ? 1 : k === 4 ? 2 : k === 5 ? 3 : k === 6 ? 4 : 5;
  return (lang === 'ro' ? ['nesimțit', 'slab', 'ușor', 'moderat', 'puternic', 'foarte puternic'] : ['not felt', 'weak', 'light', 'moderate', 'strong', 'very strong'])[i];
}
/** The expanded label's lines: the name; both waves' clock times (the model's); the distance and the seconds between
 *  the waves; and, only where at least 5 people reported, what was felt (the word of the scale, the value, the reports). */
export function focusLines(c: Pick<WaveCity, 'name' | 'epi_km' | 'p_s' | 's_s'> & Partial<Pick<WaveCity, 'pClock' | 'sClock' | 'cdi' | 'cdiN' | 'few'>>, lang: Lang): string[] {
  const sp = sMinusP(c.p_s, c.s_s), km = Math.round(c.epi_km), out = [c.name[lang]];
  if (c.pClock && c.sClock) out.push(`P ${c.pClock} · S ${c.sClock}`);
  out.push(lang === 'ro' ? `${km} km de la epicentru · ${sp} s între unde` : `${km} km from the epicenter · ${sp} s between waves`);
  if (typeof c.cdi === 'number' && (c.cdiN ?? 0) >= 5 && !c.few) {
    // The word of the scale only, no "CDI" value on screen
    out.push(lang === 'ro' ? `simțit: ${intensityWord(c.cdi, lang)}, ${c.cdiN} raportări` : `felt: ${intensityWord(c.cdi, lang)}, ${c.cdiN} reports`);
  }
  return out;
}

/** Where a text of `textW` px starts inside the place kept for its label (`box`, which may be wider than the text: it
 *  is kept for the label's longest text and for its expanded form): at the side of the place that FACES the point
 *  (a short text at the far end of a wide place read as a label 300 px from its city). A place left
 *  of the point: the text ends at the place's right edge; right of it, or over or under it: it starts where the place
 *  does, or is centered on the point when the place spans it. */
export function textStartIn(box: LabelBox, pointX: number, textW: number, pad = 0): number {
  if (box.x + box.w <= pointX) return box.x + box.w - pad - textW;
  if (box.x >= pointX) return box.x + pad;
  return Math.min(box.x + box.w - pad - textW, Math.max(box.x + pad, pointX - textW / 2));
}
