// The step state the blocks render from. Story = Play: the blocks never read a step's raw fields themselves; they
// take the step as resolved once for Play and Story alike. `BlockStepState` is the part of that resolved view the
// blocks use (index, camera, map layers and clock, title and body), shaped so the resolver of the Story = Play work
// (`resolveStepView` in core/step-view.ts, its StepView) can be passed in as is. Until that lands, `basicResolve`
// reads the same functions Play reads (core/step-state stepCamera, core/stories stepName / stepBody).
import type { Lang } from '../types';
import type { Story } from '../stories';
import { stepBody, stepName } from '../stories';
import { stepCamera } from '../step-state';
import type { Cam } from './model';

export interface BlockStepState {
  index: number;
  camera: Cam;
  map: { modules: string[]; t?: string };
  texts: { title: string; body: string };
}
export type StepResolver = (story: Story, i: number, opts: { lang: Lang; reducedMotion?: boolean }) => BlockStepState;

export const basicResolve: StepResolver = (story, i, { lang }) => {
  const st = story.steps[i];
  const c = stepCamera(story, i);
  return {
    index: i,
    camera: [c.lng, c.lat, c.zoom, c.bearing, c.pitch],
    map: { modules: [...(st.modules ?? story.modules ?? [])], ...((st.t ?? story.t) ? { t: st.t ?? story.t } : {}) },
    texts: { title: stepName(st, lang), body: stepBody(st, lang) },
  };
};

/** The resolved states of the given steps (0-based; out of range left out), through one resolver. */
export function resolveSteps(story: Story, indices: readonly number[], lang: Lang, resolve: StepResolver = basicResolve, reducedMotion = false): BlockStepState[] {
  return indices.filter((i) => i >= 0 && i < story.steps.length).map((i) => resolve(story, i, { lang, reducedMotion }));
}
