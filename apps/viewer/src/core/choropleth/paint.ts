// The MapLibre paint expressions of a choropleth. The numeric value of each polygon travels as a feature property
// (`VALUE_PROP`, absent or null for "no data"), so the style never needs the table: a step over the class edges, behind a
// guard that sends anything that is not a number to the "no data" color. Plain JSON arrays (no map or library needed).
import type { Legend } from './legend';
import { outlineFor } from './ramps';

export const VALUE_PROP = 'cv';
export type Expression = unknown[];

export function fillExpression(legend: Legend, prop: string = VALUE_PROP): Expression | string {
  const cs = legend.classes;
  if (cs.length === 1) return ['case', ['==', ['typeof', ['get', prop]], 'number'], cs[0].color, legend.noData.color];
  const step: Expression = ['step', ['get', prop], cs[0].color];
  for (let i = 1; i < cs.length; i++) step.push(cs[i].from, cs[i].color);
  return ['case', ['==', ['typeof', ['get', prop]], 'number'], step, legend.noData.color];
}

/** The outline: dark on a light fill, white on a dark one, so every fill keeps 3:1 against its line. */
export function outlineExpression(legend: Legend, prop: string = VALUE_PROP): Expression | string {
  const cs = legend.classes;
  const nd = outlineFor(legend.noData.color).outline;
  const mine = (c: { color: string }) => outlineFor(c.color).outline;
  if (cs.length === 1) return ['case', ['==', ['typeof', ['get', prop]], 'number'], mine(cs[0]), nd];
  const step: Expression = ['step', ['get', prop], mine(cs[0])];
  for (let i = 1; i < cs.length; i++) step.push(cs[i].from, mine(cs[i]));
  return ['case', ['==', ['typeof', ['get', prop]], 'number'], step, nd];
}

/** Evaluates `fillExpression` for one value without MapLibre (used by tests and by the table's swatches). */
export function colorOf(legend: Legend, value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return legend.noData.color;
  let c = legend.classes[0].color;
  for (let i = 1; i < legend.classes.length; i++) if (value >= legend.classes[i].from) c = legend.classes[i].color;
  return c;
}
