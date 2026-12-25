// The unit chart that turns into the map. Every green object mapped in Cluj-Napoca is
// ONE dot: it settles in the column of the year it first carried a green tag, on the master year clock (the counter's), and once 2026 is reached each dot flies from its
// column to the centroid of its object on the map, where it turns into the polygon. Pure here (layout, timeline, positions); ui/clip-overlay/green-dots-draw.ts draws the
// dots, map/green-dots.ts lights the polygons as they land (the bus below). The dots come from the manifest (`green.year_dots`: [year, lng, lat, 0 Cluj-Napoca / 1 neighbour]).
import type { Story } from './stories';
import type { Lang } from './types';

export interface UnitDotsSpec { /** the manifest key of the dots, `layer.key` */ dots: string; /** a note on the column of `year` (a manifest key `layer.key`), shown from the second the column is whole to the end of the step */ note?: { year: string; text: Record<Lang, string> }; /** which UAT flag draws (0 = the clip's own city); default 0 */ uat?: number }
export interface Dot { year: number; lng: number; lat: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** Seconds: the pause after the last year, the flight of one dot, the window the starts are spread over (total flight = GAP + SPREAD + FLIGHT after the run), the fall of a dot into its column, a dot's dissolve on landing. */
export const GAP = 0.8,   // One motion at a time: the dots leave 1.2 s after the camera lands (was 0.2)
  FLIGHT = 1.3, SPREAD = 0.95, FALL = 0.25, DISSOLVE = 0.18, PANEL_FADE = 0.4, PANEL_OUT = 0.6, READ_AFTER = 4, REST_DIM = 0.6;
const smoothK = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** The share the dots resting in their columns keep while their copies fly (REST_DIM during the flights, 1 before and after). */
export const restShare = (u: number, t: { start: number[]; land: number[] }) => 1 - (1 - REST_DIM) * smoothK((u - t.start[0]) / 0.3) * (1 - smoothK((u - t.land[t.land.length - 1]) / 0.3));
/** The polygons' soft edge: a polygon is full once this many dots have landed after it. */
export const LAND_WINDOW = 12;

const statsOf = (manifest: unknown, layer: string) => (manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.[layer]?.stats;

/** The dots of the spec, in the manifest's order (by year, then id); [] when the key is unread (null over wrong). */
export function dotsOf(manifest: unknown, spec: UnitDotsSpec): Dot[] {
  const [layer, key] = spec.dots.split('.');
  const raw = statsOf(manifest, layer)?.[key];
  if (!Array.isArray(raw)) return [];
  const flag = spec.uat ?? 0;
  return (raw as number[][]).filter((r) => r[3] === flag && [r[0], r[1], r[2]].every(Number.isFinite)).map((r) => ({ year: r[0], lng: r[1], lat: r[2] }));
}

export interface Plot { years: number[]; box: Rect; colW: number; across: number; pitch: number; r: number }
/** The plot: one column per year, the dots of a year stacked in rows `across` wide from the bottom; `across` the fewest that lets the tallest column fit the box. */
export function plotOf(dots: Dot[], box: Rect): Plot {
  const y0 = Math.min(...dots.map((d) => d.year)), y1 = Math.max(...dots.map((d) => d.year));
  const years = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
  const per = new Map<number, number>(); for (const d of dots) per.set(d.year, (per.get(d.year) ?? 0) + 1);
  const tallest = Math.max(1, ...per.values()), colW = box.w / years.length;
  let across = 1, pitch = colW * 0.9;
  for (across = 1; across < 40; across++) { pitch = (colW * 0.9) / across; if (Math.ceil(tallest / across) * pitch <= box.h) break; }
  return { years, box, colW, across, pitch, r: pitch * 0.46 };
}
/** Where each dot rests in its column (frame pixels), in the dots' order. */
export function columnSpots(dots: Dot[], plot: Plot): [number, number][] {
  const seen = new Map<number, number>(), y0 = plot.years[0];
  return dots.map((d) => {
    const k = seen.get(d.year) ?? 0; seen.set(d.year, k + 1);
    const col = d.year - y0, row = Math.floor(k / plot.across), c = k % plot.across;
    return [plot.box.x + col * plot.colW + plot.colW * 0.05 + (c + 0.5) * plot.pitch, plot.box.y + plot.box.h - (row + 0.5) * plot.pitch];
  });
}

export interface Times { settle: number[]; start: number[]; land: number[]; runEnd: number; end: number }
/** The clock of each dot, in seconds of the step. A dot of year Y settles within the second of the counter that leads to Y (the counter shows Y when the year's dots are all in);
 *  the flights start after the last year, one after the other over SPREAD, each lasting FLIGHT. */
export function timesOf(dots: Dot[], yearsPerSecond: number): Times {
  const y0 = Math.min(...dots.map((d) => d.year)), y1 = Math.max(...dots.map((d) => d.year)), n = dots.length;
  const count = new Map<number, number>(); for (const d of dots) count.set(d.year, (count.get(d.year) ?? 0) + 1);
  const seen = new Map<number, number>(), step = 1 / yearsPerSecond;
  const settle = dots.map((d) => { const k = seen.get(d.year) ?? 0; seen.set(d.year, k + 1); const tY = Math.max(FALL + 0.05, (d.year - y0) * step); return tY - step + step * ((k + 1) / count.get(d.year)!); });
  const runEnd = (y1 - y0) * step, f0 = runEnd + GAP;
  const start = dots.map((_, i) => f0 + (n > 1 ? SPREAD * (i / (n - 1)) : 0)), land = start.map((s) => s + FLIGHT);
  return { settle, start, land, runEnd, end: f0 + SPREAD + FLIGHT };
}

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export interface DotNow { x: number; y: number; r: number; alpha: number; flying: boolean }
/** One dot at second `u` of the step: null before it falls, resting in its column, flying on a curve (control point above the middle, ease in-out), dissolving on the map (alpha to 0), null after.
 *  `to` is the object's centroid in frame pixels; null (off the view) = the dot dissolves in its column at the moment of landing. */
export function dotAt(u: number, t: { settle: number; start: number; land: number }, from: [number, number], to: [number, number] | null, r: number): DotNow | null {
  if (u < t.settle - FALL) return null;
  if (u < t.settle) { const k = ease((u - (t.settle - FALL)) / FALL); return { x: from[0], y: from[1] - (1 - k) * r * 6, r, alpha: k, flying: false }; }
  if (u < t.start) return { x: from[0], y: from[1], r, alpha: 1, flying: false };
  const end = to ?? from;
  if (u < t.land) {
    const k = ease((u - t.start) / (t.land - t.start)), dist = Math.hypot(end[0] - from[0], end[1] - from[1]);
    const c: [number, number] = [(from[0] + end[0]) / 2, Math.min(from[1], end[1]) - dist * 0.22];
    const a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, d = k * k;
    return { x: a * from[0] + b * c[0] + d * end[0], y: a * from[1] + b * c[1] + d * end[1], r: r * (1 + 0.5 * Math.sin(Math.PI * k)), alpha: 1, flying: true };
  }
  const a = 1 - (u - t.land) / DISSOLVE;
  return a > 0 ? { x: end[0], y: end[1], r, alpha: a, flying: false } : null;
}

/** The dots on a step: the spec, the step's second `u`, its pace. null on a step without `unitDots`. */
export function unitDotsOf(clip: Pick<Story, 'steps'>, time: number): { spec: UnitDotsSpec; u: number; yearsPerSecond: number } | null {
  let start = 0;
  for (const st of clip.steps) {
    if (st.clip === false) continue;
    if (time < start + st.duration || st === clip.steps[clip.steps.length - 1]) {
      const spec = (st as { unitDots?: UnitDotsSpec }).unitDots;
      if (!spec) return null;
      return { spec, u: time - start, yearsPerSecond: (st.fx as { reveal?: { yearsPerSecond?: number } } | undefined)?.reveal?.yearsPerSecond ?? 8 };
    }
    start += st.duration;
  }
  return null;
}

function nextHasDots(clip: Pick<Story, 'steps'>, time: number): boolean {
  let start = 0; const steps = clip.steps.filter((st) => st.clip !== false);
  for (let i = 0; i < steps.length; i++) { if (time < start + steps[i].duration) return !!(steps[i + 1] as { unitDots?: unknown } | undefined)?.unitDots; start += steps[i].duration; }
  return false;
}
/** How many dots have landed at `time` (the polygons of the first n are on the map); null on a step without dots, and under reduced motion the whole count. */
export function landedAt(clip: Pick<Story, 'steps'>, time: number, manifest: unknown, reducedMotion = false): number | null {
  const s = unitDotsOf(clip, time);
  // On the step before a step with dots, the polygons are already held at 0, so the
  // layers added at the step change never show at their full default for a frame
  if (!s) return nextHasDots(clip, time) ? 0 : null;
  const dots = dotsOf(manifest, s.spec);
  if (!dots.length) return null;
  if (reducedMotion) return dots.length;
  const { land } = timesOf(dots, s.yearsPerSecond);
  let n = 0; for (const l of land) if (s.u >= l) n++;
  return n;
}

let current: number | null = null;
let listener: ((n: number | null) => void) | null = null;
export function setLanded(n: number | null) { if (n === current) return; current = n; listener?.(n); }
export function onLanded(fn: ((n: number | null) => void) | null) { listener = fn; if (fn) fn(current); }
