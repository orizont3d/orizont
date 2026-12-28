// One step of a story at a progress p (0 its start, 1 its end), as both ways to follow the story show it: the camera,
// the clock, the year and the elements with their part of the step. The Video feeds p from its time, Story from the
// scroll; past this point nothing knows which one asked, but for `surface`: where the frame is drawn. Pure.
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';
import { cameraAt } from './video-timeline/camera-at';
import { clockAt } from './video-timeline/clock-at';
import { clipYear } from '../ui/clip-overlay/clip-year';
import { clipStepAt, stillsOf } from './step-entry';
import { ELEMENT_IDS, STEP_ELEMENTS, type ElementHome, type ElementId, type ElementType } from './step-elements';
import type { Cam } from './video-timeline/step-at';

export type StepMode = 'video' | 'story';
/** What differs between the two outputs: the mode and the reader's reduced motion. */
export interface StepSurface { mode: StepMode; still?: boolean }
/** An element of the step: where the mode draws it, and its part of the step on p. */
export interface StepElement { id: ElementId; type: ElementType; home: ElementHome | 'frame'; exception?: string; enter: number; out: number }
export interface StepFrame {
  i: number; p: number;
  /** The clip's second this moment is. */ time: number; start: number; duration: number;
  camera: Cam; clock?: string; year?: number; elements: StepElement[];
}

/** The last moment of a step still in it (the next step starts at its end). */
const LAST = 0.001;
export function stepStart(clip: Pick<Story, 'steps'>, i: number): number {
  let t = 0;
  for (let k = 0; k < i && k < clip.steps.length; k++) t += clip.steps[k].duration;
  return t;
}
/** The clip's second at p of step i. */
export function secondOf(clip: Pick<Story, 'steps'>, i: number, p: number): number {
  const d = clip.steps[i]?.duration ?? 0;
  return stepStart(clip, i) + Math.max(0, Math.min(d - LAST, Math.max(0, Math.min(1, p)) * d));
}

const at = (o: unknown, k: string): unknown => (o as Record<string, unknown> | null | undefined)?.[k];
const on = (v: unknown) => v !== undefined && v !== null && v !== false && at(v, 'enabled') !== false;
/** The seconds a value names as its own in the step (`at` or `from`, `to`), as shares of the step. */
function windowOf(v: unknown, d: number): [number, number] {
  const n = (x: unknown, none: number) => (typeof x === 'number' && Number.isFinite(x) && d > 0 ? Math.max(0, Math.min(1, x / d)) : none);
  const enter = n(at(v, 'at') ?? at(v, 'from'), 0), out = n(at(v, 'to'), 1);
  return out > enter ? [enter, out] : [enter, 1];
}

/** The elements step i asks for by its own fields, in the order they are read. */
export function stepElements(clip: Story, i: number, surface: StepSurface): StepElement[] {
  const st = clip.steps[i], out: StepElement[] = [];
  if (!st) return out;
  for (const id of ELEMENT_IDS) {
    const spec = STEP_ELEMENTS[id];
    const v = (spec.fields as readonly string[]).filter((f) => f.startsWith('step.') || f.startsWith('fx.'))
      .map((f) => (f.startsWith('fx.') ? at(st.fx, f.slice(3)) : at(st, f.slice(5)))).find(on);
    if (v === undefined) continue;
    const [enter, leave] = windowOf(v, st.duration);
    out.push({ id, type: spec.type, home: surface.mode === 'video' ? 'frame' : spec.home, ...('exception' in spec && spec.exception ? { exception: spec.exception } : {}), enter, out: leave });
  }
  return out;
}

/** The share of step i after which its camera has arrived (its flight done): where the step stands when it is opened by
 *  its number, not by the scroll through it. */
export function arrivalOf(clip: Pick<Story, 'steps'>, i: number): number {
  const st = clip.steps[i], d = st?.duration ?? 0;
  if (!st || i <= 0 || d <= 0 || st.entry === 'cut' || st.entry === 'dissolve') return 0;
  return Math.min(1, (st.fly ?? Math.min(3, d * 0.6)) / d);
}

/** The step's frame at the clip's second `time` (the Video's way in). */
export function renderAt(clip: Story, time: number, surface: StepSurface, manifest: Manifest | null = null): StepFrame {
  const i = clipStepAt(clip, time), start = stepStart(clip, i), duration = clip.steps[i]?.duration ?? 0, still = !!surface.still;
  return {
    i, p: duration > 0 ? Math.max(0, Math.min(1, (time - start) / duration)) : 0, time, start, duration,
    camera: cameraAt(still ? stillsOf(clip) : clip, time, still), clock: clockAt(clip, time), year: clipYear(clip, time, undefined, manifest).value,
    elements: stepElements(clip, i, surface),
  };
}
/** The step's frame at p of step i (the scroll's way in). */
export const renderStep = (clip: Story, i: number, p: number, surface: StepSurface, manifest: Manifest | null = null): StepFrame => renderAt(clip, secondOf(clip, i, p), surface, manifest);
