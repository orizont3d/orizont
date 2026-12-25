// The motion kit, parts 6 and 7: the callout whose leader line draws itself from a map point to its text, and the
// label that pops in with an overshoot. Both are placed once: the timing only gives opacities, a scale about the
// anchor and the line's drawn share, never an offset, so a label does not travel after it appears.
// Pure: `age` seconds since the element's own start, the look out.
import { clamp01, easeAt, progressAt, settle, type SettleLook } from './ease';

export interface CalloutLook {
  /** Seconds the dot on the place takes to appear. */
  dot: number;
  /** Seconds the leader line takes to draw itself, from the place to the text. */
  draw: number;
  /** Seconds the text takes to fade in, starting when the line arrives. */
  text: number;
}
export const CALLOUT: CalloutLook = { dot: 0.2, draw: 0.5, text: 0.3 };

export interface CalloutFrame { /** the dot's opacity */ dot: number; /** the leader's drawn share, from the place */ line: number; /** the text's opacity */ text: number }

/** A callout `age` seconds after its start: the dot, then the line, then the text. Reduced motion: all there. */
export function calloutAt(age: number, look: Partial<CalloutLook> = {}, reduced = false): CalloutFrame {
  if (reduced) return { dot: 1, line: 1, text: 1 };
  const l = { ...CALLOUT, ...look };
  return {
    dot: easeAt('out', progressAt(age, 0, l.dot)),
    line: easeAt('inOut', progressAt(age, l.dot * 0.5, l.draw)),
    text: easeAt('out', progressAt(age, l.dot * 0.5 + l.draw, l.text)),
  };
}
/** Seconds from a callout's start to its rest. */
export const calloutSeconds = (look: Partial<CalloutLook> = {}) => { const l = { ...CALLOUT, ...look }; return l.dot * 0.5 + l.draw + l.text; };

export interface PopLook extends SettleLook {
  /** Seconds the pop takes. */
  seconds: number;
}
export const POP: PopLook = { seconds: 0.45, overshoot: 0.12, bounces: 1 };

export interface PopFrame { /** the label's size about its anchor (1 = its own size; a little above 1 at the overshoot) */ scale: number; alpha: number }

/** A label `age` seconds after its start: it grows from nothing past its size and settles; its opacity is in place
 *  within the first third. Reduced motion: at its size at once. */
export function popAt(age: number, look: Partial<PopLook> = {}, reduced = false): PopFrame {
  if (reduced) return { scale: 1, alpha: 1 };
  const l = { ...POP, ...look }, x = progressAt(age, 0, l.seconds);
  return { scale: settle(x, l), alpha: clamp01(x * 3) };
}
