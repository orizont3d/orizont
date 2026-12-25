
export interface WatercolourLook {
  enabled: boolean;
  /** The painting's seed (with the place's id): the same seed paints the same marks. */
  seed: string;
  /** Seconds while the paper comes over the map, before the first pass. */
  delay: number;
  /** Seconds of each pass, in order: ink, values, washes, details (the demo's 1.4, 1.1, 1.6, 1.1). */
  passes: [number, number, number, number];
  /** The ragged front (share of the timing field) and, behind the washes' front, the wet band and its darkening. */
  rag: number;
  wetBand: number;
  wetAlpha: number;
  /** Where the painting starts from, share of the frame. */
  cx: number;
  cy: number;
  /** The painting dissolves into the paper outside its boundary (false: it fills the frame). */
  dissolve: boolean;
  /** The boundary when none is given: a circle of this radius, share of the frame's shorter half side. */
  radius: number;
  /** The boundary as [lng, lat] points (a park, a quarter); none: the circle. */
  boundary: [number, number][] | null;
  /** The boundary drawn in dashed ink with a warm band inside (the demo's lot). */
  outline: boolean;
  /** The paper's opacity over the map (1: the map is gone under it). */
  sheet: number;
  /** Caps for a dense view (an even pick, never the first N). */
  maxBuildings: number;
  maxTrees: number;
}

export const WATERCOLOUR: WatercolourLook = {
  enabled: false, seed: 'pen-and-paper', delay: 0.6, passes: [1.4, 1.1, 1.6, 1.1], rag: 0.08, wetBand: 0.05, wetAlpha: 0.55,
  cx: 0.5, cy: 0.5, dissolve: true, radius: 0.8, boundary: null, outline: false, sheet: 1, maxBuildings: 4000, maxTrees: 4000,
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The look from a resolved fx object (fx.watercolour over the defaults; nothing there: off). */
export function watercolourOf(fx: unknown): WatercolourLook {
  const d = isObj(fx) && isObj(fx.watercolour) ? fx.watercolour : {};
  const W = WATERCOLOUR;
  const passes = Array.isArray(d.passes) && d.passes.length === 4 && d.passes.every((p) => typeof p === 'number' && p >= 0) ? (d.passes as WatercolourLook['passes']) : W.passes;
  const boundary = Array.isArray(d.boundary) && d.boundary.length >= 3 && d.boundary.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number')) ? (d.boundary as [number, number][]) : null;
  return {
    enabled: d.enabled === true,
    seed: typeof d.seed === 'string' && d.seed ? d.seed : W.seed,
    delay: Math.max(0, num(d.delay, W.delay)),
    passes,
    rag: Math.max(0.005, num(d.rag, W.rag)),
    wetBand: Math.max(0, num(d.wetBand, W.wetBand)),
    wetAlpha: num(d.wetAlpha, W.wetAlpha),
    cx: num(d.cx, W.cx),
    cy: num(d.cy, W.cy),
    dissolve: d.dissolve !== false,
    radius: Math.max(0.05, num(d.radius, W.radius)),
    boundary,
    outline: d.outline === true,
    sheet: Math.min(1, Math.max(0, num(d.sheet, W.sheet))),
    maxBuildings: Math.max(0, Math.round(num(d.maxBuildings, W.maxBuildings))),
    maxTrees: Math.max(0, Math.round(num(d.maxTrees, W.maxTrees))),
  };
}

/** Seconds from the look's start to the finished painting. */
export const watercolourLength = (look: WatercolourLook) => look.delay + look.passes.reduce((a, b) => a + b, 0);

/** The build-up at `t` seconds from the look's start, a pure function of t: the paper's opacity over the map
 *  (rising over `delay`) and each pass's progress 0..1, one after the other, eased as in the demo. Infinity, or
 *  reduced motion, is the finished painting. */
export function buildUpAt(look: WatercolourLook, t: number): { paper: number; progress: [number, number, number, number]; eased: [number, number, number, number]; active: number } {
  if (t === Infinity) return { paper: look.sheet, progress: [1, 1, 1, 1], eased: [1, 1, 1, 1], active: -1 };
  const x = Math.max(0, Math.min(1, look.delay > 0 ? t / look.delay : 1));
  const paper = look.sheet * x * x * (3 - 2 * x);
  let acc = look.delay;
  const progress = look.passes.map((s) => {
    // (a hair of slack, so the sum of the seconds lands every pass on 1 despite the floating point)
    const p = s > 0 ? Math.max(0, Math.min(1, (t - acc) / s + 1e-9)) : t >= acc ? 1 : 0;
    acc += s;
    return p;
  }) as [number, number, number, number];
  const eased = progress.map((p) => (p >= 1 ? 1 : 1 - Math.pow(1 - p, 1.6))) as [number, number, number, number];
  return { paper, progress, eased, active: progress.findIndex((p) => p < 1) };
}

