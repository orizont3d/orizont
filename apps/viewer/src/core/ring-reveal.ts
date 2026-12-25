// The neighbours are the units whose boundary shares a line with the city's (Rook adjacency, computed once for
// every Romanian unit from the ANCPI polygons: data/admin/ uat-neighbours-ro.json); nothing is listed by hand.
// Pure here; map/ring-reveal.ts draws it.
import type { Story } from './stories';

/** `focus` one neighbour alone (the case explained), `lit` the ones
 *  already lit when the step starts, `groups` the others lighting in that many groups (0: one by one), each spreading
 *  from its shared border over `rise` s (the bands, pipeline/admin/ring_study.py); `borders` the shared borders drawn,
 *  their width by length; `gatesAt` s the roads crossing the line (DN, DJ, streets in turn; < 0 none); `seamlessAt` s
 *  the stretches built on both sides pulsing (< 0 none); `dim` the neighbours' fill under the county; `trace` [from, to] s
 *  a marker running along the focus neighbour's shared border (the B approach's plan, top-down);
 *  `buildings` the neighbours' own buildings in 3D beside the city's (with the cladiri-3d module on, in its style). */
export const RING = { enabled: false, city: '', delay: 0.4, stagger: 0.55, rise: 0.6, county: false, countyAt: 0, focus: '', lit: [] as string[], groups: 0, borders: false, gatesAt: -1, seamlessAt: -1, dim: 1, trace: [] as number[], buildings: false };
export type RingLook = typeof RING;
/** The neighbours file: {siruta: [[siruta, border_km], ...]} longest shared border first. */
export type Neighbours = Record<string, [string, number][]>;
/** The units' points: {siruta: [lng, lat, name, county_code, area_km2]}. */
export type UnitPoints = Record<string, [number, number, string, string, number]>;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The ring of `city`: its neighbours ordered clockwise from the north round the city's point (so they light up as a
 *  ring, not by size), with their names, areas and shared border; the county's code. Null when the city is unknown. */
export function ringOf(city: string, nb: Neighbours, pts: UnitPoints): { city: string; county: string; neighbours: { siruta: string; name: string; area: number; border: number; angle: number }[] } | null {
  const c = pts[city]; if (!c || !nb[city]) return null;
  const k = Math.cos((c[1] * Math.PI) / 180);
  const neighbours = nb[city].filter(([s]) => pts[s]).map(([s, border]) => {
    const p = pts[s], angle = (Math.atan2((p[0] - c[0]) * k, p[1] - c[1]) * 180) / Math.PI;
    return { siruta: s, name: p[2], area: p[4], border, angle: (angle + 360) % 360 };
  }).sort((a, b) => a.angle - b.angle);
  return { city, county: c[3], neighbours };
}

/** The step's ring look and the seconds into the step `t` seconds into the clip; null on a step without `fx.ring`. */
export function ringAt(s: Pick<Story, 'steps'>, t: number): { look: RingLook; into: number } | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { ring?: Partial<RingLook> } | undefined)?.ring;
      if (!f?.enabled || !f.city) return null;
      return { look: { ...RING, ...f } as RingLook, into: t - start };
    }
    start += st.duration;
  }
  return null;
}
/** What is lit `into` seconds into the step: the city's opacity, each of the neighbours' (in ring order; `ids` their
 *  codes, for `focus` / `lit`), its linear progress (the spread from the border), the county's, the gates' by class,
 *  the built-up border's pulse. */
export function ringAlphas(look: RingLook, into: number, count: number, ids: string[] = []): { city: number; neighbours: number[]; progress: number[]; county: number; gates: { DN: number; DJ: number; street: number }; seamless: number } {
  const lit = new Set(look.lit ?? []);
  const rest = ids.length ? ids.map((id, i) => (lit.has(id) || (look.focus && id !== look.focus) ? -1 : i)).filter((i) => i >= 0) : Array.from({ length: count }, (_, i) => i);
  const groups = Math.max(0, Math.round(look.groups ?? 0));
  const start = (i: number) => { const r = rest.indexOf(i); if (r < 0) return null; return look.delay + (groups ? Math.floor((r * groups) / Math.max(1, rest.length)) : r) * look.stagger; };
  const progress = Array.from({ length: count }, (_, i) => {
    if (ids[i] && lit.has(ids[i])) return 1;
    const t0 = start(i); return t0 === null ? 0 : Math.min(1, Math.max(0, (into - t0) / look.rise));
  });
  const g = (k: number) => (look.gatesAt >= 0 ? smooth((into - look.gatesAt - k * 0.7) / 0.5) : 0);
  const sa = look.seamlessAt >= 0 ? smooth((into - look.seamlessAt) / 0.5) : 0;
  return { city: 1, neighbours: progress.map(smooth), progress, county: look.county ? smooth((into - look.countyAt) / look.rise) : 0,
    gates: { DN: g(0), DJ: g(1), street: g(2) }, seamless: sa * (0.6 + 0.4 * Math.cos((2 * Math.PI * Math.max(0, into - look.seamlessAt)) / 1.4)) };
}
/** A neighbour's spread from its shared border: the border first (the first fifth of the progress), then its bands
 *  outward, band `k` of `n`. */
export const borderAlpha = (p: number) => smooth(p / 0.2);
export const bandAlpha = (p: number, k: number, n: number) => smooth(((p - 0.1) / 0.9) * (n + 1) - k);
/** The second the last neighbour is fully lit, after the step's start. */
export const ringLitBy = (look: Pick<RingLook, 'delay' | 'stagger' | 'rise'>, count: number) => look.delay + Math.max(0, count - 1) * look.stagger + look.rise;

let current: ReturnType<typeof ringAt> = null;
let listener: ((r: ReturnType<typeof ringAt>) => void) | null = null;
export function setRing(r: ReturnType<typeof ringAt>) { const key = JSON.stringify(r); if (key === JSON.stringify(current)) return; current = r; listener?.(r); }
export function onRing(fn: ((r: ReturnType<typeof ringAt>) => void) | null) { listener = fn; if (fn) fn(current); }
/** The ring as it is now (the map, once its data has come, draws it again: a still frame never updates by itself). */
export const ringNow = () => current;
/** The neighbour whose card is highlighted in the cards' chart (ui/clip-overlay.ts), lit on the map
 *  at the same moment; null when no card is. */
let card: string | null = null;
export function setRingCard(siruta: string | null) { if (siruta === card) return; card = siruta; listener?.(current); }
export const ringCard = () => card;

/** The point `share` (0..1) of the way along a line (or the longest part of a multi-line), by length on a local plane. */
export function alongLine(lines: number[][][], share: number): [number, number] | null {
  const line = lines.reduce<number[][]>((best, l) => (l.length > best.length ? l : best), []);
  if (line.length < 2) return null;
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const seg = line.slice(1).map((p, i) => Math.hypot((p[0] - line[i][0]) * k, p[1] - line[i][1]));
  let left = Math.min(1, Math.max(0, share)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) { const t = seg[i] ? Math.min(1, left / seg[i]) : 0; return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]; }
    left -= seg[i];
  }
  return null;
}
export const traceShare = (look: Pick<RingLook, 'trace'>, into: number) => (look.trace?.length === 2 ? Math.min(1, Math.max(0, (into - look.trace[0]) / Math.max(0.01, look.trace[1] - look.trace[0]))) : null);
/** The line (or the longest part) from its start to `share` of its length, the marker's point last: the trace behind it. */
export function lineUpTo(lines: number[][][], share: number): number[][] | null {
  const line = lines.reduce<number[][]>((best, l) => (l.length > best.length ? l : best), []);
  if (line.length < 2) return null;
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const seg = line.slice(1).map((p, i) => Math.hypot((p[0] - line[i][0]) * k, p[1] - line[i][1]));
  let left = Math.min(1, Math.max(0, share)) * seg.reduce((a, b) => a + b, 0);
  const out = [line[0]];
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) { const t = seg[i] ? left / seg[i] : 0; out.push([line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]); return out; }
    left -= seg[i]; out.push(line[i + 1]);
  }
  return out;
}
