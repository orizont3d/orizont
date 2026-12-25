// A height threshold climbing from the place's lowest cell to its highest, the contours under it drawn, the one at it
// fading in. Pure timing here, as the schematic's morph: the export sets the step's time frame by frame
// (video-timeline.ts riseAt), the live map runs it on its own clock (map/contour-lines.ts). The valley as a sequence
// on that clock (valleyAt): the 3D terrain grows from flat instead of snapping on (`grow` s), the other lines fade
// out (`solo` s) before the contours start (`delay` s), stay out while they draw (`rise` s), and come back once they
// are done.
let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the rising step (null: no clip is driving it; the map shows the final state or runs its own clock). */
export function setRise(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const riseNow = () => current;
export function onRise(fn: ((u: number) => void) | null) { listener = fn; }
/** The threshold at progress k (eased), between the place's lowest and highest height. */
export const riseThreshold = (k: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, k)); const e = 1 - (1 - t) * (1 - t); return from + (to - from) * e; };

export interface ValleyLook { rise: number; delay?: number; solo?: number; grow?: number; /** Seconds at the end of the step before in which everything but the contours and the neighbourhood names fades out (that step carries the same contour look; 0 = the fade at the step's start, `solo`). */ lead?: number; /** Seconds into the drawing when the rest starts fading out (over `solo`). */ outAt?: number; /** Seconds into the drawing when the terrain starts growing (over `grow`): after the map is clean, so the labels' re-placement is not seen. */ growFrom?: number; /** The contours' opacity once the other lines are back (0.7 alone, 0.4 under the lines; 0 = unchanged). */ after?: number; opacity?: number; /** The seconds the other lines take to come back, eased at both ends (0 = `solo`). */ back?: number; /** Seconds the drawn contours stay alone before the lines come back. */ hold?: number }
export interface ValleyState {
  /** The contours' progress 0..1. */
  k: number;
  /** The other lines' opacity factor 0..1 (1 = as they are). */
  others: number;
  /** The 3D terrain's exaggeration factor 0..1 (1 = as the modules ask). */
  terrain: number;
  /** The contours' own opacity factor (1 = their `opacity`; down to after / opacity as the lines come back). */
  self: number;
}
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** The gap between the contours done and the other lines coming back. */
export const BACK_GAP = 0.1;
/** When the other lines start coming back (seconds into the step). */
export const backAt = (v: ValleyLook) => (v.delay ?? 0) + v.rise + BACK_GAP + (v.hold ?? 0);
/** The seconds the whole sequence takes (the live clock runs until then). */
const backFor = (v: ValleyLook) => v.back || v.solo || v.lead || 0;
export const valleyEnd = (v: ValleyLook) => Math.max((v.delay ?? 0) + v.rise, v.solo || v.lead ? backAt(v) + backFor(v) : 0, (v.growFrom ?? 0) + (v.grow ?? 0));

/** The valley at u seconds into its step. */
export function valleyAt(u: number, v: ValleyLook): ValleyState {
  const delay = v.delay ?? 0, solo = v.solo ?? 0, grow = v.grow ?? 0;
  const k = clamp((u - delay) / v.rise);
  const lead = v.lead ?? 0, outAt = v.outAt ?? 0, from = v.growFrom ?? 0;
  const out = lead > 0 ? 1 - smooth((u + lead) / lead) : 1 - smooth((u - outAt) / solo);
  const others = solo > 0 || lead > 0 ? (u < backAt(v) ? out : smooth((u - backAt(v)) / backFor(v))) : 1;
  // The relief rises with the drawing: flat until `growFrom` (and through the step before), eased in over `grow`.
  const terrain = grow > 0 ? (u <= from ? 0 : 1 - (1 - clamp((u - from) / grow)) ** 2) : 1;
  const low = v.after && v.opacity ? Math.min(1, v.after / v.opacity) : 1;
  const self = u >= backAt(v) ? 1 - (1 - low) * others : 1;
  return { k, others, terrain, self };
}

/** The 3D terrain's factor for the theme's valley now: <1 only while a clip drives a step that grows it. */
export function terrainNow(look: (ValleyLook & { to?: number; from?: number }) | undefined): number {
  if (!look || !(look.rise > 0) || !(look.grow! > 0) || current === null) return 1;
  return valleyAt(current, look).terrain;
}

type RiseStep = { duration: number; fx?: unknown };
/**  /: the rise's seconds `into` seconds into step `i`, or null where the step does not rise. Steps in a
 *  row with the same contour look are one valley: the last one draws, the ones before lead into it (negative
 *  seconds: their end is the drawing's start), so the map does not change between them. Shared by the clip's clock
 *  (video-timeline.ts riseAt) and the Story mode's (App). */
export function riseOf(steps: RiseStep[], i: number, into: number): number | null {
  const look = (st: RiseStep | undefined) => (st?.fx as { contourLines?: { rise?: number } } | undefined)?.contourLines;
  if (!look(steps[i])?.rise) return null;
  const same = (a: RiseStep | undefined, b: RiseStep | undefined) => !!a && !!b && JSON.stringify(look(a)) === JSON.stringify(look(b));
  let owner = i, u = into;
  while (same(steps[owner], steps[owner + 1])) { u -= steps[owner].duration; owner++; }
  return Math.min(steps[owner].duration, u >= 0 ? u : Math.max(-60, u));
}
