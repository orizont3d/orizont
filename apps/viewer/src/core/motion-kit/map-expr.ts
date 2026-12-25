// The motion kit's MapLibre side, as plain expressions (no map here, so they are tested without a browser):
// the trim as a `line-gradient` over `line-progress` (the source needs `lineMetrics: true`), and a field as one
// `interpolate` expression a whole layer follows (no feature state per feature).
import { fieldStops, type FieldLook, type FieldTiming } from './field';
import { clamp01 } from './ease';
import type { TrimWindow } from './trim';

type Expr = unknown[];
const CLEAR = 'rgba(0, 0, 0, 0)';

/** The `line-gradient` that shows a line only inside the trim window, in `color` (the line's own, never changed). */
export function trimGradient(w: TrimWindow, color: string): Expr | string {
  const s = clamp01(w.start), e = clamp01(w.end);
  if (e - s <= 0) return CLEAR;
  if (s <= 0 && e >= 1) return color;
  const out: Expr = ['step', ['line-progress'], s <= 0 ? color : CLEAR];
  if (s > 0) out.push(s, color);
  if (e < 1) out.push(e, CLEAR);
  return out;
}

/** The field's value 0..1 for the feature being drawn: its distance from a point (meters, MapLibre's `distance`),
 *  or a number among its properties. `rank` has no expression (a tile's features have no order): null. */
export function fieldValueExpr(look: FieldLook & { prop?: string }): Expr | null {
  let v: Expr;
  if (look.by === 'distance' && look.from && look.radius! > 0) v = ['/', ['distance', { type: 'Point', coordinates: look.from }], look.radius];
  else if (look.by === 'value' && look.prop && typeof look.min === 'number' && typeof look.max === 'number' && look.max > look.min) v = ['/', ['-', ['to-number', ['get', look.prop], look.min], look.min], look.max - look.min];
  else return null;
  const f: Expr = ['max', 0, ['min', 1, v]];
  return look.invert ? ['-', 1, f] : f;
}

/** Every feature's progress at `age` as one expression: the field's value looked up in the stops of
 *  core/motion-kit/field.ts fieldStops. Multiply a layer's own height or opacity by it. */
export function fieldProgressExpr(look: FieldLook & { prop?: string }, age: number, timing: Partial<FieldTiming> = {}, reduced = false): Expr | number | null {
  if (reduced) return 1;
  const f = fieldValueExpr(look);
  if (!f) return null;
  const stops = fieldStops(age, timing);
  if (stops.every(([, p]) => p === stops[0][1])) return stops[0][1];
  return ['interpolate', ['linear'], f, ...stops.flat()];
}
