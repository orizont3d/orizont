// The motion kit, part 1: easing for elements (not only the camera) and `settle`, an overshoot that damps out.
// The curves of core/ease.ts are reused as they are (EASE, cubicBezier); `settle` is added here: a damped cosine,
// our own formula, 1 - exp(-r w x) cos(w x) with w = (bounces + 1/2) pi, so it starts at 0, ends at exactly 1 and its
// first peak is `overshoot` above the target. Pure: x in, value out, nothing read from a clock.
import { EASE, cubicBezier } from '../ease';

export const clamp01 = (x: number) => (x > 0 ? (x < 1 ? x : 1) : 0);

export interface SettleLook {
  /** How far past the target the first peak goes, as a share of the move (0 = no overshoot, a plain ease out). */
  overshoot: number;
  /** How many times the value crosses the target before it rests (1 = one overshoot, then back). */
  bounces: number;
}
// No overshoot unless it is asked for; `settle` alone is an ease out.
export const SETTLE: SettleLook = { overshoot: 0, bounces: 1 };

/** Overshoot with damping: 0 at x = 0, exactly 1 at x = 1, at most 1 + overshoot in between, every swing smaller
 *  than the one before it. */
export function settle(x: number, look: Partial<SettleLook> = {}): number {
  const t = clamp01(x);
  if (t === 0 || t === 1) return t;
  const overshoot = Math.max(0, Math.min(0.9, look.overshoot ?? SETTLE.overshoot));
  if (overshoot < 1e-4) return EASE.out(t);
  const w = (Math.max(1, Math.round(look.bounces ?? SETTLE.bounces)) + 0.5) * Math.PI;
  return 1 - Math.exp(-dampingOf(overshoot) * w * t) * Math.cos(w * t);
}

/** The damping (as a share of the swing's frequency) whose first peak is exactly `overshoot`: the peak of
 *  exp(-r a) cos(a) past the target is exp(-r (pi - atan r)) / sqrt(1 + r^2), falling as r grows; found by bisection. */
const dampings = new Map<number, number>();
function dampingOf(overshoot: number): number {
  let r = dampings.get(overshoot);
  if (r !== undefined) return r;
  let lo = 0, hi = 20;
  for (let i = 0; i < 48; i++) {
    r = (lo + hi) / 2;
    if (Math.exp(-r * (Math.PI - Math.atan(r))) / Math.sqrt(1 + r * r) > overshoot) lo = r; else hi = r;
  }
  r = (lo + hi) / 2;
  if (dampings.size < 256) dampings.set(overshoot, r);
  return r;
}

/** The largest distance from the target `settle` can still have at x (its envelope): never grows with x. */
export function settleEnvelope(x: number, look: Partial<SettleLook> = {}): number {
  const overshoot = Math.max(1e-4, Math.min(0.9, look.overshoot ?? SETTLE.overshoot));
  const w = (Math.max(1, Math.round(look.bounces ?? SETTLE.bounces)) + 0.5) * Math.PI;
  return Math.exp(-dampingOf(overshoot) * w * clamp01(x));
}

/** Anticipation: `settle` run backwards, a small step away from the target before the move leaves. */
export const anticipate = (x: number, look: Partial<SettleLook> = {}) => 1 - settle(1 - x, look);

/** `spring`: a critically damped spring from rest to the target (1 - (1 + w x) e^(-w x), rescaled so it ends at exactly 1):
 *  no overshoot, ever, with `overshoot` 0 (the default); with an overshoot asked for, an underdamped one (`settle`'s
 *  damped cosine). Starts at rest (slope 0), monotone. Pure: x in, value out. */
export const SPRING_W = 7;
const springRaw = (x: number) => 1 - (1 + SPRING_W * x) * Math.exp(-SPRING_W * x);
export function spring(x: number, look: Partial<SettleLook> = {}): number {
  const t = clamp01(x);
  if (t === 0 || t === 1) return t;
  if ((look.overshoot ?? 0) >= 1e-4) return settle(t, look);
  return springRaw(t) / springRaw(1);
}

export type MotionEase = keyof typeof EASE | 'settle' | 'spring' | 'anticipate';
export const MOTION_EASES: MotionEase[] = ['linear', 'in', 'out', 'inOut', 'camera', 'cruise', 'settle', 'spring', 'anticipate'];

/** A named curve at x (clamped to 0..1). An unknown name is the plain ease out. */
export function easeAt(name: MotionEase | undefined, x: number, look: Partial<SettleLook> = {}): number {
  const t = clamp01(x);
  if (name === 'settle') return settle(t, look);
  if (name === 'spring') return spring(t, look);
  if (name === 'anticipate') return anticipate(t, look);
  return (EASE[name as keyof typeof EASE] ?? EASE.out)(t);
}

/** A story's own curve, the four numbers of a CSS cubic-bezier (the y values may leave 0..1). */
export const bezierEase = (p: [number, number, number, number]) => cubicBezier(p[0], p[1], p[2], p[3]);

/** The progress 0..1 of something that starts `delay` seconds into its clock and lasts `seconds`. */
export const progressAt = (age: number, delay: number, seconds: number) => (seconds > 0 ? clamp01((age - delay) / seconds) : age >= delay ? 1 : 0);
