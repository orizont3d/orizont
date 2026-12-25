// The motion kit on the clip's clock: what a step's `fx.motion` asks for at `t` seconds into the clip. The kit's own
// clock (`age`) starts when the step's camera lands (core/video-timeline landsAt), so a line or a label never starts
// while the map is still flying; negative before that. Pure, and the listener the map registers (the pattern of
// core/building-rise.ts): the clip sets the frame, the map follows.
import type { Story } from '../stories';
import { stepAt } from '../video-timeline/step-at';
import { landsAt } from '../video-timeline/windup-at';
import { motionKitOf, type MotionField, type MotionKitOptions } from './options';
import { fieldProgressExpr } from './map-expr';

export interface MotionKitNow { step: number; /** seconds since the step's camera landed */ age: number; reduced: boolean; kit: MotionKitOptions }

export function motionKitAt(s: Story, t: number, reduced = false): MotionKitNow | null {
  const { i, start } = stepAt(s, t);
  const kit = motionKitOf(s.steps[i]?.fx);
  if (!kit) return null;
  return { step: i, age: t - start - landsAt(s, i), reduced, kit };
}

export interface FieldOnMap { layer: string; property: MotionField['property']; /** the progress every feature's own value is multiplied by */ progress: unknown }

/** The field a map layer follows at this frame; null without one (the layer whole, as its module draws it). */
export function fieldOnMapAt(s: Story, t: number, reduced = false): FieldOnMap | null {
  const now = motionKitAt(s, t, reduced);
  const f = now?.kit.field;
  if (!now || !f?.enabled || !f.layer) return null;
  const progress = fieldProgressExpr(f, now.age, { delay: f.delay, spread: f.spread, seconds: f.seconds, ease: f.overshoot > 0 ? 'settle' : f.ease, settle: { overshoot: f.overshoot } }, reduced);
  if (progress === null || progress === 1) return null;
  return { layer: f.layer, property: f.property, progress };
}

let current: FieldOnMap | null = null, currentKey = 'null';
let listener: ((f: FieldOnMap | null) => void) | null = null;
/** The clip sets the field each frame (null: none); the map listens (map/motion-kit.ts). */
export function setMotionField(f: FieldOnMap | null) { const key = JSON.stringify(f); if (key === currentKey) return; current = f; currentKey = key; listener?.(f); }
export function onMotionField(fn: ((f: FieldOnMap | null) => void) | null) { listener = fn; if (fn) fn(current); }
