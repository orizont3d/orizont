// The motion kit's options as a story writes them (`fx.motion` on a step, schemas/story.schema.json) and their
// defaults. Everything is off until a story asks: a technique with `enabled: false` (or left out) draws nothing.
import type { Lang } from '../types';
import type { MotionEase, SettleLook } from './ease';
import { FIELD_TIMING, type FieldBy, type LngLat } from './field';
import { TEXT_ANIM, type TextAnimLook } from './text-animator';
import { TRIM } from './trim';
import { CALLOUT, POP } from './callout';
import { WIGGLE } from './noise';

type Text = Record<Lang, string>;

export interface TrimLine {
  /** The line's points, [lng, lat]; a polygon's outline: its ring with `closed`. */
  coords: LngLat[];
  closed?: boolean;
  /** Seconds after the step's camera lands before the line starts, and how long it takes. */
  delay?: number; seconds?: number;
  mode?: 'draw' | 'run'; head?: number; tail?: number;
  ease?: MotionEase;
  /** Width in px at a 1080 px tall frame; a color ('' = the clip's text color). Never a data color changed. */
  width?: number; color?: string;
}
export interface MotionTrim { enabled: boolean; lines: TrimLine[]; seconds: number; ease: MotionEase; width: number; head: number; tail: number; mode: 'draw' | 'run'; /** seconds between the lines' starts */ each: number }

export interface FieldOptions { by: FieldBy; from?: LngLat; radius?: number; min?: number; max?: number; invert?: boolean; /** seconds between the first element's start and the last one's */ spread?: number }

export interface CalloutItem { at: LngLat; text: Text; delay?: number; side?: 'left' | 'right'; rise?: number }
export interface MotionCallouts { enabled: boolean; items: CalloutItem[]; /** seconds between the callouts' starts */ each: number; dot: number; draw: number; text: number }

export interface LabelItem { at: LngLat; text: Text; value?: number }
export interface MotionLabels extends SettleLook { enabled: boolean; items: LabelItem[]; delay: number; seconds: number; /** seconds between two labels' starts when no field orders them */ each: number; field?: FieldOptions }

export interface MotionField extends FieldOptions {
  enabled: boolean;
  /** The map layer the field acts on (a module's layer id, with or without the `od:` prefix). */
  layer: string;
  /** What the field drives: the extrusion's height or the layer's opacity. Never its color. */
  property: 'height' | 'opacity';
  /** `value`: the feature property read (a year, a height). */
  prop?: string;
  delay: number; spread: number; seconds: number; ease: MotionEase; overshoot: number;
}

export interface MotionWiggle { enabled: boolean; /** the place of the ring that breathes */ at?: LngLat; /** its radius in px at a 1080 px tall frame */ radius: number; /** how much of the radius the breath takes (0..1) */ amp: number; freq: number; seed: number; loop: number }

export interface MotionKitOptions {
  text: TextAnimLook;
  trim: MotionTrim;
  callouts: MotionCallouts;
  labels: MotionLabels;
  field: MotionField;
  wiggle: MotionWiggle;
}

/** The defaults: fresh objects on every call (the convention of core/fx/defaults). Everything off. */
export const motionKitDefaults = (): MotionKitOptions => ({
  text: { ...TEXT_ANIM },
  trim: { enabled: false, lines: [], seconds: 2.5, ease: 'inOut', width: 3, head: TRIM.head, tail: TRIM.tail, mode: TRIM.mode, each: 0.4 },
  callouts: { enabled: false, items: [], each: 0.5, ...CALLOUT },
  labels: { enabled: false, items: [], delay: 0, each: 0.12, ...POP },
  field: { enabled: false, layer: '', property: 'height', by: 'distance', radius: 1500, ...FIELD_TIMING, overshoot: 0 },
  wiggle: { enabled: false, radius: 26, amp: 0.18, freq: WIGGLE.freq, seed: WIGGLE.seed, loop: 4 },
});

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A step's `fx.motion` over the defaults, technique by technique. Null when the step asks for none of them. */
export function motionKitOf(fx: unknown): MotionKitOptions | null {
  const m = isObj(fx) && isObj(fx.motion) ? fx.motion : null;
  if (!m) return null;
  const d = motionKitDefaults() as unknown as Record<string, Record<string, unknown>>;
  let any = false;
  for (const k of Object.keys(d)) {
    const own = m[k];
    if (isObj(own)) d[k] = { ...d[k], ...own };
    if (d[k].enabled === true) any = true; else d[k].enabled = false;
  }
  return any ? (d as unknown as MotionKitOptions) : null;
}
