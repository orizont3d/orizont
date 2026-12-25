// The GHSL hectare cells rise epoch by epoch, the way Manhattan's buildings rise in their year. The steps are the
// dataset's own epochs (GHS-AGE R2025A: before 1975, then five years each), never single years. Pure timing here, as
// the contour rise and the trees' order: the Play preview and the export hand the step's seconds over frame by frame
// (video-timeline.ts hectareRiseAt), the live map runs its own clock (map/hectare-rise.ts); the GPU layer
// (three/hectare-rise-layer.ts) reads one start time per cell and one uniform.
import type { HectareRiseLook } from './hectare-rise-look';
import type { Lang } from './types';

let current: number | null = null;
let listener: ((s: number) => void) | null = null;
/** Seconds into the step (null: no clip clock is driving it; the map shows the final state or runs its own clock). */
export function setHectareRise(s: number | null) { if (s === current) return; current = s; if (s !== null) listener?.(s); }
export const hectareRiseNow = () => current;
export function onHectareRise(fn: ((s: number) => void) | null) { listener = fn; }

/** Each epoch's own built hectares, from the manifest's cumulative `growth.built_ha_by_epoch` (the step from the epoch
 *  before; a fall adds none). Null without the series. */
export function epochHectares(series: { x: (number | string)[]; values: (number | null)[] } | null | undefined): Map<number, number> | null {
  if (!series || !series.x.length || series.x.length !== series.values.length) return null;
  const out = new Map<number, number>();
  let top = 0;
  series.x.forEach((e, i) => { const v = Math.max(top, Number(series.values[i] ?? 0)); out.set(Number(e), v - top); top = v; });
  return out;
}

/** An epoch's place in the run: when it starts (seconds into the step) and how long it has before the next. Standing
 *  epochs start at -Infinity. */
export interface EpochSlot { epoch: number; start: number; length: number }

/** The run: the epochs shown (up to `upTo`), the ones at or before `from` standing, the others one after the other
 *  from `at` over `seconds`, each for (1 - pace) + pace x its hectares / the mean of the run's epochs, of an even share.
 *  Without the series (or a zero mean) the shares are even. `seconds` 0: everything shown stands. */
export function riseSchedule(look: Pick<HectareRiseLook, 'seconds' | 'at' | 'from' | 'upTo' | 'pace'>, epochs: number[], ha: Map<number, number> | null): EpochSlot[] {
  const shown = [...epochs].sort((a, b) => a - b).filter((e) => !(look.upTo > 0) || e <= look.upTo);
  const runs = look.seconds > 0;
  const standing = (e: number) => !runs || (look.from > 0 && e <= look.from);
  const run = shown.filter((e) => !standing(e));
  const hs = run.map((e) => ha?.get(e));
  const mean = hs.every((h) => typeof h === 'number') && hs.length ? (hs as number[]).reduce((a, b) => a + b, 0) / hs.length : 0;
  const p = Math.min(1, Math.max(0, look.pace));
  const w = run.map((_, i) => (mean > 0 ? (1 - p) + (p * (hs[i] as number)) / mean : 1));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  let t = look.at;
  const timed = new Map(run.map((e, i) => { const length = (look.seconds * w[i]) / sum, slot = { epoch: e, start: t, length }; t += length; return [e, slot]; }));
  return shown.map((e) => timed.get(e) ?? { epoch: e, start: -Infinity, length: 0 });
}

/** The epochs as the look's groups (core/hectare-rise-look.ts `groups`): the group each epoch falls in (the
 *  smallest bound at or after it; past the last bound, the epoch itself), the groups present in order, and their built
 *  hectares summed. No groups: everything as it is. */
export function groupEpochs(epochs: number[], ha: Map<number, number> | null, groups: number[] | undefined) {
  const bounds = [...(groups ?? [])].sort((a, b) => a - b);
  const of = (e: number) => bounds.find((b) => b >= e) ?? e;
  if (!bounds.length) return { epochs, ha, of };
  const out = [...new Set(epochs.map(of))].sort((a, b) => a - b);
  let sum: Map<number, number> | null = null;
  if (ha) { sum = new Map(); for (const e of epochs) sum.set(of(e), (sum.get(of(e)) ?? 0) + (ha.get(e) ?? 0)); }
  return { epochs: out, ha: sum, of };
}

/** A number in 0..1 fixed by a cell's id (FNV-1a): its own small delay, the same at every render. */
export function hash01(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h / 4294967296;
}

/** When a cell starts rising, seconds into the step: -Infinity standing, Infinity never (its epoch not shown). Within
 *  its epoch it waits up to `jitter` (less when the epoch is short), so an epoch never pops in on one frame. */
export function cellStart(id: string, epoch: number, schedule: EpochSlot[], look: Pick<HectareRiseLook, 'rise' | 'jitter'> & { grow?: HectareRiseLook['grow'] }, front?: number): number {
  const slot = schedule.find((x) => x.epoch === epoch);
  if (!slot) return Infinity;
  if (slot.start === -Infinity) return -Infinity;
  const room = Math.max(0, slot.length - look.rise);
  // Outward from the built city, the cell's place in its epoch's front (0 first .. 1 last) over the epoch's
  // whole time (its last cells still rising as the next epoch starts: one growth, not steps).
  if ((look.grow === 'front' || look.grow === 'water') && front !== undefined) return slot.start + Math.min(1, Math.max(0, front)) * slot.length;
  return slot.start + hash01(id) * Math.min(Math.max(0, look.jitter), room);
}

/** Each cell's place in its epoch's front, 0..1: the cells of an
 *  epoch ordered by their distance to the nearest cell of an older epoch (a distance transform on the 1 ha grid, in
 *  local metres), the nearest first; ties by the id's hash. An epoch with nothing older (the first) by the hash alone.
 *  Animation only: which cells belong to an epoch never changes. */
export function frontOrder(cells: { id: string; epoch: number; x: number; y: number }[], size = 100): Map<string, number> {
  const out = new Map<string, number>();
  const epochs = [...new Set(cells.map((c) => c.epoch))].sort((a, b) => a - b);
  const grid = new Map<string, { x: number; y: number }[]>();
  const key = (i: number, j: number) => `${i},${j}`;
  const add = (c: { x: number; y: number }) => { const k = key(Math.floor(c.x / size), Math.floor(c.y / size)); let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(c); };
  const nearest = (c: { x: number; y: number }) => {
    if (!grid.size) return Infinity;
    const ci = Math.floor(c.x / size), cj = Math.floor(c.y / size);
    let best = Infinity;
    for (let r = 0; r < 200; r++) {
      // Every grid square in ring r; once a hit is found, one more ring can still hold a nearer one.
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        for (const o of grid.get(key(i, j)) ?? []) best = Math.min(best, Math.hypot(o.x - c.x, o.y - c.y));
      }
      if (best < (r - 1) * size) break;
    }
    return best;
  };
  for (const e of epochs) {
    const own = cells.filter((c) => c.epoch === e);
    const ranked = own.map((c) => ({ c, d: nearest(c), h: hash01(c.id) })).sort((a, b) => (a.d === b.d ? a.h - b.h : a.d - b.d));
    ranked.forEach((r, i) => out.set(r.c.id, ranked.length > 1 ? i / (ranked.length - 1) : 0));
    for (const c of own) add(c);
  }
  return out;
}

/** Each cell's four corner times for a water-like fill, seconds into the step. A
 *  corner shared by several cells (the grid's corners, snapped to `snap` m) takes the earliest start among them, held
 *  between the cell's own epoch start (`floor`: an older or standing neighbour never fills it before its epoch) and the
 *  cell's own start (it is full by then). The shader interpolates them over the cell and fills where the clock has
 *  passed, so the front runs on from one cell into the next instead of one square at a time. Timing only: every cell
 *  ends full, the epoch's surface exactly the data's. */
export function waterCorners(cells: { id: string; corners: [number, number][]; start: number; floor: number }[], snap = 20): Map<string, [number, number, number, number]> {
  const key = (p: [number, number]) => `${Math.round(p[0] / snap)},${Math.round(p[1] / snap)}`;
  const first = new Map<string, number>();
  for (const c of cells) for (const p of c.corners) { const k = key(p), t = first.get(k); if (t === undefined || c.start < t) first.set(k, c.start); }
  const out = new Map<string, [number, number, number, number]>();
  for (const c of cells) {
    const t = c.corners.slice(0, 4).map((p) => { const v = first.get(key(p)) ?? c.start; return Number.isFinite(c.start) ? Math.min(c.start, Math.max(c.floor, v)) : c.start; });
    while (t.length < 4) t.push(c.start);
    out.set(c.id, t as [number, number, number, number]);
  }
  return out;
}

/** For each cell, which of its
 *  four sides (south, east, north, west: corners 0-1, 1-2, 2-3, 3-0) lie on the outline of its group's patch, i.e. no
 *  other cell of the same group shares that side (the border with unbuilt land or an older epoch); the inner 1 ha grid
 *  never counts. Corners snapped to `snap` m, as waterCorners. */
export function outerSides(cells: { id: string; corners: [number, number][]; group: number }[], snap = 20): Map<string, [number, number, number, number]> {
  const key = (p: [number, number]) => `${Math.round(p[0] / snap)},${Math.round(p[1] / snap)}`;
  const side = (a: [number, number], b: [number, number]) => { const x = key(a), y = key(b); return x < y ? `${x}|${y}` : `${y}|${x}`; };
  const count = new Map<string, number>();
  for (const c of cells) for (let i = 0; i < 4; i++) { const k = `${c.group}#${side(c.corners[i], c.corners[(i + 1) % 4])}`; count.set(k, (count.get(k) ?? 0) + 1); }
  const out = new Map<string, [number, number, number, number]>();
  for (const c of cells) out.set(c.id, [0, 1, 2, 3].map((i) => ((count.get(`${c.group}#${side(c.corners[i], c.corners[(i + 1) % 4])}`) ?? 0) > 1 ? 0 : 1)) as [number, number, number, number]);
  return out;
}

/** The ease-out of a rise (the shader's own curve). */
export const riseEase = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;

/** How much of its height a cell has `s` seconds into the step (0 not yet, 1 settled). */
export function riseK(s: number, start: number, rise: number): number {
  if (start === -Infinity) return 1;
  if (!Number.isFinite(start)) return 0;
  if (!(rise > 0)) return s >= start ? 1 : 0;
  return riseEase((s - start) / rise);
}

/** The seconds into the step by which every shown cell has settled (0 when nothing runs). */
export function riseEnd(schedule: EpochSlot[], look: Pick<HectareRiseLook, 'rise' | 'jitter'> & { grow?: HectareRiseLook['grow'] }): number {
  let end = 0;
  for (const x of schedule) if (x.start > -Infinity) end = Math.max(end, x.start + (look.grow === 'front' || look.grow === 'water' ? x.length : Math.min(Math.max(0, look.jitter), Math.max(0, x.length - look.rise))) + Math.max(0, look.rise));
  return end;
}

/** The epoch the counter shows `s` seconds into the step: the last one started (the standing ones from the first
 *  frame); undefined before anything stands or starts. */
export function epochNow(s: number, schedule: EpochSlot[]): number | undefined {
  let e: number | undefined;
  for (const x of schedule) if (x.start <= s) e = x.epoch;
  return e;
}

/** The cumulative chart's cursor `s` seconds into the step (a fractional index of the series' x): on the last epoch
 *  settled, moving to the next one as it rises. -1 before anything shows. */
export function chartCursor(s: number, schedule: EpochSlot[], x: (number | string)[], rise: number): number {
  const e = epochNow(s, schedule);
  if (e === undefined) return -1;
  const i = x.map(Number).indexOf(e);
  if (i < 0) return -1;
  const slot = schedule.find((y) => y.epoch === e)!;
  if (slot.start === -Infinity || i === 0) return i;
  return i - 1 + riseK(s, slot.start, rise);
}

/** A column's height: all the same, or with `byAge` the oldest epoch the tallest and the newest 1 - byAge of it. */
export function columnHeight(epoch: number, epochs: number[], look: Pick<HectareRiseLook, 'height' | 'byAge'>): number {
  const sorted = [...epochs].sort((a, b) => a - b), i = Math.max(0, sorted.indexOf(epoch)), n = sorted.length;
  const age = n > 1 ? i / (n - 1) : 0;
  return look.height * (1 - Math.min(1, Math.max(0, look.byAge)) * age);
}

/** The colour of an epoch, read from the flat cells' own `fill-color` (modules/crestere: ['step', ['get', 'epoch'],
 *  c0, e1, c1, ...]), so the columns are the static map's colours; null for any other paint. */
export function stepColour(paint: unknown, epoch: number): string | null {
  if (!Array.isArray(paint) || paint[0] !== 'step' || typeof paint[2] !== 'string') return null;
  let c = paint[2] as string;
  for (let i = 3; i + 1 < paint.length; i += 2) if (typeof paint[i] === 'number' && epoch >= (paint[i] as number) && typeof paint[i + 1] === 'string') c = paint[i + 1] as string;
  return c;
}

/** A cell's four corners (south-west, south-east, north-east, north-west) from every vertex of its pieces in local
 *  metres: a tile edge cuts a cell in two, so the pieces of one id are put back together. The GHSL cell is a square of
 *  the Mollweide grid, a little slanted on the map: its extremes along the two diagonals are its corners. */
export function cellCorners(points: [number, number][]): [number, number][] | null {
  if (points.length < 3) return null;
  let sw = points[0], ne = points[0], se = points[0], nw = points[0];
  for (const p of points) {
    if (p[0] + p[1] < sw[0] + sw[1]) sw = p;
    if (p[0] + p[1] > ne[0] + ne[1]) ne = p;
    if (p[0] - p[1] > se[0] - se[1]) se = p;
    if (p[0] - p[1] < nw[0] - nw[1]) nw = p;
  }
  return [sw, se, ne, nw];
}

/** An epoch as the dataset defines it, never a single year: the first "before 1975", the others from the epoch before
 *  ("1975-1980"). */
export function epochRange(epoch: number, epochs: number[], lang: Lang): string {
  const prev = epochs.filter((e) => e < epoch).sort((a, b) => b - a)[0];
  if (prev === undefined) return lang === 'ro' ? `înainte de ${epoch}` : `before ${epoch}`;
  return `${prev}-${epoch}`;
}

/** The run's clock `s` seconds into the step, before its start inside the look's `cut`
 *  window (only the standing epochs), else as is. The map's columns and the clip's epoch counter both read it. */
export const cutClock = (s: number, cut: number[] | undefined) => (cut?.length === 2 && s >= cut[0] && s < cut[1] ? -1e3 : s);

/** The columns' height factor `s` seconds into the step (core/hectare-rise-look.ts lift, sink, sinkEnd). */
export function liftAt(s: number, look: { lift?: number; sink?: number; sinkEnd?: number }): number {
  const lift = look.lift ?? 1, sink = look.sink ?? 0;
  if (!(sink > 0)) return lift;
  const t = Math.min(1, Math.max(0, (s - ((look.sinkEnd ?? 0) - sink)) / sink));
  return lift * (1 - t * t * (3 - 2 * t));
}

