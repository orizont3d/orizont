// A step's plan (map/step-plan.ts) run on a map whose style may still be loading. With the style in, every action
// runs now. While it loads (a new basemap, the first load), the map's own 'style.load' handler (MapView) draws the
// module layers and the effects with the latest theme; the modules' rebuild waits for the style by itself; in
// 'state' every other action is checked once the style is in: should the look then drawn not be the latest one
// (`drawn` against `wanted`), the look is drawn again. Never dropped, never drawn twice.
import type { RebuildMode } from './rebuild-mode';
import type { StepAction } from './step-plan';

export interface StepRun {
  styleIn: () => boolean;
  /** Runs `fn` at the style's next load; returns its undo. */
  onLoad: (fn: () => void) => () => void;
  /** The look the module layers were last drawn with (step-plan.ts drawnKeyOf), null before any. */
  drawn: () => string | null;
  /** The look wanted now (the latest theme's drawnKeyOf). */
  wanted: () => string;
  /** The module list differs from the one drawn before this pass. */
  modulesChanged: boolean;
  act: Record<StepAction, () => void>;
}

/** Runs the plan; returns the undo of a check left waiting for the style (null when none). */
export function runStepPlan(plan: readonly StepAction[], mode: RebuildMode, r: StepRun): (() => void) | null {
  if (!plan.length) return null;
  if (r.styleIn()) { for (const a of plan) r.act[a](); return null; }
  if (plan.includes('modules') || (mode === 'state' && r.modulesChanged)) { r.act.modules(); return null; }
  if (mode === 'legacy') return null;
  return r.onLoad(() => { if (r.drawn() !== r.wanted()) r.act.look(); });
}
