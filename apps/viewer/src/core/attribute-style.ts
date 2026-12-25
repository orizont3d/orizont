// Declarative style by attribute: a rule written as data in theme.json - which attribute,
// which colours or sizes - becomes the MapLibre expression, so a species or a height class changes a colour without
// code. A feature with no value takes the rule's `noData` look, never a neighbour's. Pure.
import type { ExpressionSpecification } from 'maplibre-gl';

export type AttributeRule =
  | { attr: string; kind: 'categories'; values: Record<string, string | number>; noData: string | number; other?: string | number }
  | { attr: string; kind: 'steps'; /** [lowerBound, value] ascending; the first bound is the lowest class. */ stops: [number, string | number][]; noData: string | number };

/** Problems with a rule (empty = valid): bounds ascending, at least one entry, an attribute name. */
export function ruleProblems(r: AttributeRule): string[] {
  const p: string[] = [];
  if (!r.attr) p.push('no attribute');
  if (r.kind === 'categories' && Object.keys(r.values).length === 0) p.push('no categories');
  if (r.kind === 'steps') {
    if (r.stops.length === 0) p.push('no stops');
    r.stops.forEach((s, i) => { if (i && s[0] <= r.stops[i - 1][0]) p.push(`stop ${i} not ascending`); });
  }
  return p;
}

/** The MapLibre expression for the rule. Throws on an invalid rule (a broken theme is a build error, not a grey map). */
export function attributeExpression(r: AttributeRule): ExpressionSpecification {
  const bad = ruleProblems(r);
  if (bad.length) throw new Error(`attribute style: ${bad.join(', ')}`);
  const has: ExpressionSpecification = ['has', r.attr];
  if (r.kind === 'categories') {
    const arms = Object.entries(r.values).flatMap(([k, v]) => [k, v]);
    return ['case', ['!', has], r.noData, ['match', ['to-string', ['get', r.attr]], ...arms, r.other ?? r.noData]] as unknown as ExpressionSpecification;
  }
  const [first, ...rest] = r.stops;
  return ['case', ['!', has], r.noData, ['step', ['to-number', ['get', r.attr], -1e308], first[1], ...rest.flatMap(([b, v]) => [b, v])]] as unknown as ExpressionSpecification;
}

/** The same rule evaluated in code (the twin, for a legend or a table): the value for an attribute value. */
export function attributeValue(r: AttributeRule, value: unknown): string | number {
  if (value === null || value === undefined || value === '') return r.noData;
  if (r.kind === 'categories') return r.values[String(value)] ?? r.other ?? r.noData;
  const n = Number(value);
  if (!Number.isFinite(n)) return r.noData;
  let out = r.stops[0][1];
  for (const [b, v] of r.stops) if (n >= b) out = v;
  return out;
}
