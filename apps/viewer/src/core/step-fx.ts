// The map effects a story step settles on, as Play and Story read them (core/step-view.ts). The viewer holds no effect
// clock of its own: an extension registers one. Without one, a step settles with no clip effect and the base map's own
// labels as they are.
import type { Lang } from './types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';

export interface StepFxContext { lang: Lang; manifest: Manifest | null; reducedMotion: boolean }
/** The effects' values at `time` seconds into a clip; the viewer reads only the base map's hidden labels from it. */
export type StepFx = { baseHide?: string[]; baseLabels?: number | null } & Record<string, unknown>;
export type StepFxClock = (clip: Story, time: number, ctx: StepFxContext) => StepFx;

let clock: StepFxClock | null = null;

/** Set (or clear, with null) the effect clock the steps settle on. */
export function registerStepFx(fn: StepFxClock | null): void { clock = fn; }

/** The registered clock's effects at `time`, or null when none is registered. */
export function stepFxAt(clip: Story, time: number, ctx: StepFxContext): StepFx | null { return clock ? clock(clip, time, ctx) : null; }

/** Seconds into the clip where step `i` of the story (its own index, `clip: false` steps counted out) settles: just
 *  before its end; null for a step the clip leaves out. */
export function settleTime(story: Story, i: number): number | null {
  const st = story.steps[i];
  if (!st || st.clip === false) return null;
  const start = story.steps.slice(0, i).reduce((a, s) => a + (s.clip === false ? 0 : s.duration), 0);
  return start + Math.max(0, st.duration - 1e-3);
}
