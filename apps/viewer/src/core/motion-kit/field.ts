// The motion kit, part 3: `field`. One rule acts on many features by a value each one has: its distance from a
// point, its rank, or a number in its data (a year, a height). The field is a datum, never a decoration: it gives
// every feature a value 0..1 that then drives a stagger, an opacity or a height (never a color).
// Pure; the distance is on the ground, in meters (the same flat approximation as core/route-draw.ts).
import { clamp01, easeAt, progressAt, type MotionEase, type SettleLook } from './ease';

const M = 111320;
export type LngLat = [number, number];

/** Meters between two places (flat approximation, good at a city's size). */
export function metersBetween(a: LngLat, b: LngLat): number {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * k * M, (a[1] - b[1]) * M);
}

export type FieldBy = 'distance' | 'rank' | 'value';
export interface FieldLook {
  by: FieldBy;
  /** `distance`: the point the field spreads from. */
  from?: LngLat;
  /** `distance`: meters where the field reaches 1 (0 = the farthest feature). */
  radius?: number;
  /** `value`: the numbers where the field is 0 and 1 (left out: the smallest and the largest of the features). */
  min?: number; max?: number;
  /** True: the field runs the other way (the farthest, the last, the largest first). */
  invert?: boolean;
}

export interface FieldItem { at?: LngLat; value?: number | null }

/** Every item's place in the field, 0..1. A value the data does not have stays null (null over wrong): the caller
 *  shows such a feature in its end state. Monotonic: a larger distance, rank or value never gives a smaller number
 *  (the other way round under `invert`). */
export function fieldValues(items: FieldItem[], look: FieldLook): (number | null)[] {
  const raw: (number | null)[] = items.map((it, i) => {
    if (look.by === 'rank') return i;
    if (look.by === 'distance') return it.at && look.from ? metersBetween(it.at, look.from) : null;
    return typeof it.value === 'number' && Number.isFinite(it.value) ? it.value : null;
  });
  const known = raw.filter((v): v is number => v !== null);
  if (!known.length) return raw.map(() => null);
  const lo = look.by === 'value' ? look.min ?? Math.min(...known) : 0;
  const hi = look.by === 'value' ? look.max ?? Math.max(...known) : look.by === 'distance' && look.radius! > 0 ? look.radius! : Math.max(...known);
  const span = hi - lo;
  return raw.map((v) => {
    if (v === null) return null;
    const f = span > 0 ? clamp01((v - lo) / span) : 0;
    return look.invert ? 1 - f : f;
  });
}

export interface FieldTiming {
  /** Seconds before the first feature starts. */
  delay: number;
  /** Seconds between the first feature's start and the last one's. */
  spread: number;
  /** Seconds each feature takes. */
  seconds: number;
  ease: MotionEase;
  settle?: Partial<SettleLook>;
}
export const FIELD_TIMING: FieldTiming = { delay: 0, spread: 2, seconds: 0.8, ease: 'out' };

/** A feature's eased progress at `age` seconds: field value f (0..1) starts f * spread seconds after the delay.
 *  Null (not in the data) and reduced motion: the end state, 1. */
export function fieldProgress(age: number, f: number | null, timing: Partial<FieldTiming> = {}, reduced = false): number {
  if (reduced || f === null) return 1;
  const t = { ...FIELD_TIMING, ...timing };
  return easeAt(t.ease, progressAt(age, t.delay + clamp01(f) * Math.max(0, t.spread), t.seconds), t.settle);
}

/** The same for many features at once, written into `out` (one number per feature: a Three.js instance attribute or
 *  a canvas loop reads it). */
export function fieldProgressInto(out: Float32Array | number[], values: (number | null)[], age: number, timing: Partial<FieldTiming> = {}, reduced = false) {
  for (let i = 0; i < values.length; i++) out[i] = fieldProgress(age, values[i], timing, reduced);
  return out;
}

/** The field as a few stops (field value, progress) at `age`: what a MapLibre `interpolate` expression takes, so a
 *  whole layer follows the field without a feature state per feature (core/motion-kit/map-expr.ts). */
export function fieldStops(age: number, timing: Partial<FieldTiming> = {}, reduced = false, n = 16): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => [i / n, fieldProgress(age, i / n, timing, reduced)] as [number, number]);
}

/** How long the field takes from its first feature's start to its last one's rest. */
export const fieldSeconds = (timing: Partial<FieldTiming> = {}) => { const t = { ...FIELD_TIMING, ...timing }; return t.delay + t.spread + t.seconds; };
