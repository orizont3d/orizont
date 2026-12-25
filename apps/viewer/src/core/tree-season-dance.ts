
export type DanceSeason = 'winter' | 'spring' | 'summer' | 'autumn';

/** The uniforms' values, each 0..1. `leaf`: the share of leaf cards kept (1 - the inventory's leafDrop; 0 = bare
 *  branches); `bloom`: the share of blossoms (white / light pink) among the cards; `fresh`: towards the fresh spring
 *  green; `autumn`: towards the yellow / red / rust of autumn, each card turning at its own moment; `snow`: the snow
 *  on the up-facing bark (core/snow-cover.ts, as a depth of `snow` x 5 cm). */
export interface TreeSeasonState { leaf: number; bloom: number; fresh: number; autumn: number; snow: number }

/** A step's ask. `blend`: seconds to come from the previous step's state (default 2); `bloom`, `snow`: the season's
 *  peak (defaults 1 and 0.6); `leafEnd`: the leaves left at the end of autumn (default 0.15). */
export interface SeasonTreesLook { enabled: boolean; season: DanceSeason; blend?: number; bloom?: number; snow?: number; leafEnd?: number }

/** Summer's full trees, what a step without the effect leaves (the uniforms neutral: the trees as on every other day). */
export const SEASON_NEUTRAL: TreeSeasonState = { leaf: 1, bloom: 0, fresh: 0, autumn: 0, snow: 0 };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Hermite smoothstep (0 below a, 1 above b). */
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The season's own state at `u` (0..1) through its step. Pure.
 *  winter: bare, the snow settling on the branches; spring: the leaves come out, the blossoms peak at a third of the
 *  step and fade, the green fresh; summer: full, deep green; autumn: the leaves turn by the middle of the step, then
 *  thin out towards its end. */
export function seasonOwn(look: Pick<SeasonTreesLook, 'season' | 'bloom' | 'snow' | 'leafEnd'>, u: number): TreeSeasonState {
  const x = clamp01(u);
  switch (look.season) {
    case 'winter': return { leaf: 0, bloom: 0, fresh: 0, autumn: 1, snow: (look.snow ?? 0.6) * smooth(0, 0.7, x) };
    case 'spring': {
      const peak = look.bloom ?? 1;
      return { leaf: 0.2 + 0.8 * smooth(0, 0.75, x), bloom: peak * (smooth(0, 0.3, x) - 0.75 * smooth(0.45, 1, x)), fresh: 1 - 0.4 * smooth(0.5, 1, x), autumn: 0, snow: 0 };
    }
    case 'summer': return { leaf: 1, bloom: 0, fresh: 0.25 * (1 - smooth(0, 0.5, x)), autumn: 0, snow: 0 };
    case 'autumn': {
      const end = look.leafEnd ?? 0.15;
      return { leaf: 1 - (1 - end) * smooth(0.45, 1, x), bloom: 0, fresh: 0, autumn: smooth(0, 0.5, x), snow: 0 };
    }
  }
}

/** Two states mixed, w 0..1. */
export const mixSeason = (a: TreeSeasonState, b: TreeSeasonState, w: number): TreeSeasonState => {
  const k = clamp01(w), f = (p: number, q: number) => p + (q - p) * k;
  return { leaf: f(a.leaf, b.leaf), bloom: f(a.bloom, b.bloom), fresh: f(a.fresh, b.fresh), autumn: f(a.autumn, b.autumn), snow: f(a.snow, b.snow) };
};

type Steps = { steps: { duration: number; fx?: unknown }[] };
const lookOf = (st: { fx?: unknown }): SeasonTreesLook | null => {
  const l = (st.fx as { seasonTrees?: SeasonTreesLook } | undefined)?.seasonTrees;
  return l && l.enabled && l.season ? l : null;
};

/** Step i's state `tau` seconds into it (null when the step does not ask for a season). */
function stepState(s: Steps, i: number, tau: number): TreeSeasonState | null {
  const st = s.steps[i], look = lookOf(st);
  if (!look) return null;
  const own = seasonOwn(look, st.duration > 0 ? tau / st.duration : 1);
  const prev = i > 0 ? stepState(s, i - 1, s.steps[i - 1].duration) : null;
  const blend = look.blend ?? 2;
  if (!prev || !(blend > 0)) return own;
  return mixSeason(prev, own, smooth(0, blend, tau));
}

/** The trees' season `t` seconds into the clip; null on a step without fx.seasonTrees (the trees as always). Pure. */
export function treeSeasonAt(s: Steps, t: number): TreeSeasonState | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const d = s.steps[i].duration;
    if (t < start + d || i === s.steps.length - 1) return stepState(s, i, Math.max(0, Math.min(d, t - start)));
    start += d;
  }
  return null;
}

// The clip hands the layer its state on every frame (core/clip-fx.ts, ui/VideoExport.tsx), as the rivers' clock.
let now: TreeSeasonState | null = null;
export function setTreeSeason(s: TreeSeasonState | null) { now = s; }
export const treeSeason = () => now;
