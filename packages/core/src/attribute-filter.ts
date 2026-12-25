// Attribute filters, pure core: no React, no MapLibre. The filter never changes the data, only what is shown.
// Null rule: null, undefined and NaN are counted as missing and never coerced to 0 or ''. A comparison never matches
// a missing value (not even "not equals"); use "is null" / "is not null" to find them. No value is converted across
// types: the text "12" is not the number 12, and a number never equals a boolean.

export type FieldType = 'number' | 'text' | 'boolean' | 'date' | 'mixed' | 'empty';
export type Scalar = string | number | boolean;
export interface FeatureLike { id?: string | number; properties?: Record<string, unknown> | null }

export type Operator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'in' | 'contains' | 'isNull' | 'notNull';
export interface Condition { field: string; op: Operator; value?: Scalar; value2?: Scalar; values?: Scalar[] }
export interface Group { combinator: 'and' | 'or'; items: FilterNode[] }
export type FilterNode = Condition | Group;

export const isGroup = (n: FilterNode): n is Group => (n as Group).items !== undefined;
export const emptyFilter = (): Group => ({ combinator: 'and', items: [] });

// ---- field types ----

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
export function isMissing(v: unknown): boolean { return v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)); }
/** Strict ISO 8601 date or date-time string that is a real calendar date; returns epoch ms or null. */
export function parseDate(v: unknown): number | null {
  if (typeof v !== 'string' || !ISO_DATE.test(v)) return null;
  const t = Date.parse(v.includes('T') || v.length === 10 ? v : v.replace(' ', 'T'));
  if (Number.isNaN(t)) return null;
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d ? t : null;
}
export function valueType(v: unknown): 'number' | 'text' | 'boolean' | 'date' | 'other' | 'missing' {
  if (isMissing(v)) return 'missing';
  if (typeof v === 'number') return Number.isFinite(v) ? 'number' : 'other';
  if (typeof v === 'boolean') return 'boolean';
  if (typeof v === 'string') return parseDate(v) !== null ? 'date' : 'text';
  return 'other';
}
function combineTypes(counts: Record<string, number>): FieldType {
  const kinds = (['number', 'boolean', 'date', 'text'] as const).filter((k) => counts[k] > 0);
  if (counts.other > 0) return 'mixed';
  if (kinds.length === 0) return 'empty';
  if (kinds.length === 1) return kinds[0];
  // dates are text-like: a column with some date-looking and some other strings is plain text
  if (kinds.length === 2 && kinds.includes('date') && kinds.includes('text')) return 'text';
  return 'mixed';
}

// ---- summaries (to build the form) ----

export interface FieldSummary {
  name: string; type: FieldType; total: number; nulls: number; nonNull: number; distinct: number;
  min?: number | string; max?: number | string; // numbers, or ISO strings for dates; absent for other types
  top: { value: Scalar; count: number }[];
}
export function summarizeFields(features: readonly FeatureLike[], topN = 8): FieldSummary[] {
  const acc = new Map<string, { counts: Record<string, number>; nulls: number; freq: Map<Scalar, number>; nums: number[]; dates: { t: number; s: string }[] }>();
  for (const f of features) {
    const props = f.properties ?? {};
    for (const k of Object.keys(props)) if (!acc.has(k)) acc.set(k, { counts: { number: 0, text: 0, boolean: 0, date: 0, other: 0 }, nulls: 0, freq: new Map(), nums: [], dates: [] });
  }
  for (const f of features) {
    const props = f.properties ?? {};
    for (const [k, a] of acc) {
      const v = props[k], t = valueType(v);
      if (t === 'missing') { a.nulls++; continue; }
      a.counts[t]++;
      if (t === 'other') continue;
      a.freq.set(v as Scalar, (a.freq.get(v as Scalar) ?? 0) + 1);
    }
  }
  const out: FieldSummary[] = [];
  for (const [name, a] of acc) {
    const type = combineTypes(a.counts);
    let min: number | string | undefined, max: number | string | undefined;
    if (type === 'number') for (const v of a.freq.keys() as Iterable<number>) { if (min === undefined || v < (min as number)) min = v; if (max === undefined || v > (max as number)) max = v; }
    if (type === 'date') for (const v of a.freq.keys() as Iterable<string>) { const t = parseDate(v)!; if (min === undefined || t < parseDate(min as string)!) min = v; if (max === undefined || t > parseDate(max as string)!) max = v; }
    const top = [...a.freq.entries()].sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0]))).slice(0, topN).map(([value, count]) => ({ value, count }));
    out.push({ name, type, total: features.length, nulls: a.nulls, nonNull: features.length - a.nulls, distinct: a.freq.size, min, max, top });
  }
  return out;
}

// ---- operators per type, validation, parsing the form text ----

export const OPERATORS_BY_TYPE: Record<FieldType, Operator[]> = {
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'in', 'isNull', 'notNull'],
  date: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'isNull', 'notNull'],
  text: ['eq', 'neq', 'contains', 'in', 'isNull', 'notNull'],
  boolean: ['eq', 'neq', 'isNull', 'notNull'],
  mixed: ['eq', 'neq', 'isNull', 'notNull'],
  empty: ['isNull', 'notNull'],
};
export const needsValue = (op: Operator): boolean => op !== 'isNull' && op !== 'notNull';

export type ErrorCode = 'unknownField' | 'badOperator' | 'valueRequired' | 'secondValueRequired' | 'listRequired' | 'wrongType' | 'rangeOrder';

/** Strict text-to-value parsing for a form input of the given field type. A decimal comma is accepted. */
export function parseInput(type: FieldType, text: string): Scalar | null {
  const s = text.trim();
  if (s === '') return null;
  if (type === 'number') {
    const n = /^[-+]?\d+(?:[.,]\d+)?(?:e[-+]?\d+)?$/i.test(s) || /^[-+]?[.,]\d+$/.test(s) ? Number(s.replace(',', '.')) : NaN;
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'boolean') return /^(true|yes|da)$/i.test(s) ? true : /^(false|no|nu)$/i.test(s) ? false : null;
  if (type === 'date') return parseDate(s) !== null ? s : null;
  return text; // text and mixed keep the exact input (spaces included); empty input was rejected above
}

function scalarFits(type: FieldType, v: unknown): boolean {
  if (type === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (type === 'boolean') return typeof v === 'boolean';
  if (type === 'date') return parseDate(v) !== null;
  if (type === 'text') return typeof v === 'string';
  if (type === 'mixed') return ['string', 'number', 'boolean'].includes(typeof v);
  return false;
}
function cmp(type: FieldType, a: Scalar, b: Scalar): number {
  if (type === 'date') return parseDate(a)! - parseDate(b)!;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Returns an error code for a condition that cannot be evaluated, or null when it is complete and valid. */
export function validateCondition(c: Condition, fields: readonly FieldSummary[]): ErrorCode | null {
  const f = fields.find((x) => x.name === c.field);
  if (!f) return 'unknownField';
  if (!OPERATORS_BY_TYPE[f.type].includes(c.op)) return 'badOperator';
  if (!needsValue(c.op)) return null;
  if (c.op === 'in') {
    if (!c.values || c.values.length === 0) return 'listRequired';
    return c.values.every((v) => scalarFits(f.type, v)) ? null : 'wrongType';
  }
  if (c.value === undefined || c.value === '') return 'valueRequired';
  if (!scalarFits(f.type, c.value)) return 'wrongType';
  if (c.op === 'between') {
    if (c.value2 === undefined || c.value2 === '') return 'secondValueRequired';
    if (!scalarFits(f.type, c.value2)) return 'wrongType';
    if (cmp(f.type, c.value, c.value2) > 0) return 'rangeOrder';
  }
  return null;
}

/** Drops conditions (and groups) that are invalid, so a half-filled form row never changes the result. */
export function pruneInvalid(node: FilterNode, fields: readonly FieldSummary[]): { filter: Group; errors: { path: number[]; code: ErrorCode }[] } {
  const errors: { path: number[]; code: ErrorCode }[] = [];
  const walk = (g: Group, path: number[]): Group => {
    const items: FilterNode[] = [];
    g.items.forEach((it, i) => {
      if (isGroup(it)) { const sub = walk(it, [...path, i]); if (sub.items.length) items.push(sub); return; }
      const e = validateCondition(it, fields);
      if (e) errors.push({ path: [...path, i], code: e }); else items.push(it);
    });
    return { combinator: g.combinator, items };
  };
  return { filter: walk(isGroup(node) ? node : { combinator: 'and', items: [node] }, []), errors };
}

// ---- evaluation over GeoJSON properties ----

function testCondition(c: Condition, props: Record<string, unknown>): boolean {
  const raw = props[c.field];
  const missing = isMissing(raw);
  if (c.op === 'isNull') return missing;
  if (c.op === 'notNull') return !missing;
  if (missing) return false;
  const kind = valueType(raw);
  if (kind === 'other') return false;
  const value = c.value;
  // a date-looking string compared with a plain text value is compared as text, otherwise as a date
  const asDate = kind === 'date' && typeof value === 'string' && parseDate(value) !== null;
  const same = (a: unknown, b: unknown): boolean => (asDate ? parseDate(a) === parseDate(b) : a === b);
  const typeOk = (v: unknown): boolean => v !== undefined && (typeof raw === 'string' ? typeof v === 'string' : typeof v === typeof raw);
  switch (c.op) {
    case 'eq': return typeOk(value) && same(raw, value);
    case 'neq': return typeOk(value) && !same(raw, value);
    case 'in': return (c.values ?? []).some((v) => typeOk(v) && same(raw, v));
    case 'contains': return typeof raw === 'string' && typeof value === 'string' && value !== '' && raw.toLowerCase().includes(value.toLowerCase());
    default: {
      if (typeof raw === 'boolean' || !typeOk(value)) return false;
      if (kind === 'date' && !asDate) return false;
      const t: FieldType = asDate ? 'date' : typeof raw === 'number' ? 'number' : 'text';
      const lo = cmp(t, raw as Scalar, value as Scalar);
      if (c.op === 'gt') return lo > 0;
      if (c.op === 'gte') return lo >= 0;
      if (c.op === 'lt') return lo < 0;
      if (c.op === 'lte') return lo <= 0;
      return c.value2 !== undefined && typeOk(c.value2) && lo >= 0 && cmp(t, raw as Scalar, c.value2) <= 0; // between, inclusive
    }
  }
}
export function matchesFilter(node: FilterNode, props: Record<string, unknown> | null | undefined): boolean {
  const p = props ?? {};
  if (!isGroup(node)) return testCondition(node, p);
  if (node.items.length === 0) return true; // no conditions = no filter
  return node.combinator === 'and' ? node.items.every((n) => matchesFilter(n, p)) : node.items.some((n) => matchesFilter(n, p));
}
export interface FilterResult { total: number; matched: number; indices: number[] }
/** Evaluates a filter over features; the input array is never modified. */
export function applyFilter(features: readonly FeatureLike[], filter: FilterNode): FilterResult {
  const indices: number[] = [];
  features.forEach((f, i) => { if (matchesFilter(filter, f.properties)) indices.push(i); });
  return { total: features.length, matched: indices.length, indices };
}

// ---- MapLibre expression (vector sources) ----

type Expr = unknown[];
export interface ExpressionResult { expression: Expr | null; unsupported: string[] }
/**
 * Translates a filter to a MapLibre expression with the same null and type rules as matchesFilter. Dates are not
 * translated (vector tiles carry strings of unknown format): they are reported in `unsupported`, and the caller
 * should use idExpression over the evaluated result instead. An empty filter gives expression null (no filter).
 */
export function toMapLibreFilter(node: FilterNode): ExpressionResult {
  const unsupported: string[] = [];
  const conv = (n: FilterNode): Expr | null => {
    if (isGroup(n)) {
      const parts = n.items.map(conv).filter((x): x is Expr => x !== null);
      if (parts.length === 0) return null;
      if (parts.length === 1) return parts[0];
      return [n.combinator === 'and' ? 'all' : 'any', ...parts];
    }
    const get: Expr = ['get', n.field];
    const isT = (t: string): Expr => ['==', ['typeof', get], t];
    const isDate = (v: unknown) => parseDate(v) !== null;
    if (n.op === 'isNull') return ['==', ['typeof', get], 'null'];
    if (n.op === 'notNull') return ['!=', ['typeof', get], 'null'];
    const vals = n.op === 'in' ? (n.values ?? []) : [n.value, ...(n.op === 'between' ? [n.value2] : [])];
    if (vals.some(isDate) && n.op !== 'contains') { unsupported.push(n.field); return null; }
    const tn = (v: unknown) => (typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string');
    const v = n.value as Scalar;
    switch (n.op) {
      case 'eq': return ['all', isT(tn(v)), ['==', get, v]];
      case 'neq': return ['all', isT(tn(v)), ['!=', get, v]];
      case 'gt': case 'gte': case 'lt': case 'lte': {
        if (typeof v === 'boolean') return ['literal', false] as Expr;
        const sym = { gt: '>', gte: '>=', lt: '<', lte: '<=' }[n.op];
        return ['all', isT(tn(v)), [sym, get, v]];
      }
      case 'between': return ['all', isT(tn(v)), ['>=', get, v], ['<=', get, n.value2 as Scalar]];
      case 'in': {
        const vs = n.values ?? [];
        return ['any', ...(['number', 'string', 'boolean'] as const).filter((k) => vs.some((x) => tn(x) === k)).map((k) => ['all', isT(k), ['in', get, ['literal', vs.filter((x) => tn(x) === k)]]])];
      }
      case 'contains': return ['all', isT('string'), ['in', String(v).toLowerCase(), ['downcase', get]]];
    }
  };
  // a dropped (unsupported) condition inside an AND would widen the result, so any unsupported part voids the expression
  const expression = conv(node);
  return unsupported.length ? { expression: null, unsupported } : { expression, unsupported };
}
/** Expression selecting features by an id property, for GeoJSON layers and for unsupported (date) filters. */
export function idExpression(idProperty: string, ids: readonly (string | number)[]): Expr {
  return ids.length === 0 ? ['literal', false] : ['in', ['get', idProperty], ['literal', [...ids]]];
}

// ---- the always-visible text: "Showing N of M where ..." ----

export interface Vocabulary {
  showing: (n: string, m: string) => string; where: string; and: string; or: string; none: string;
  ops: Record<Operator, string>; // for example eq: '=', between: 'between', isNull: 'is empty'
  andWord: string; // joins the two ends of "between"
  format: (n: number) => string;
}
const show = (v: Scalar | undefined, voc: Vocabulary) => (typeof v === 'number' ? voc.format(v) : String(v));
export function describeCondition(c: Condition, voc: Vocabulary): string {
  if (!needsValue(c.op)) return `${c.field} ${voc.ops[c.op]}`;
  if (c.op === 'in') return `${c.field} ${voc.ops.in} ${(c.values ?? []).map((v) => show(v, voc)).join(', ')}`;
  if (c.op === 'between') return `${c.field} ${voc.ops.between} ${show(c.value, voc)} ${voc.andWord} ${show(c.value2, voc)}`;
  return `${c.field} ${voc.ops[c.op]} ${show(c.value, voc)}`;
}
export function describeNode(n: FilterNode, voc: Vocabulary, top = true): string {
  if (!isGroup(n)) return describeCondition(n, voc);
  const parts = n.items.map((i) => describeNode(i, voc, false)).filter(Boolean);
  const text = parts.join(` ${n.combinator === 'and' ? voc.and : voc.or} `);
  return parts.length > 1 && !top ? `(${text})` : text;
}
/** "Showing 12 of 340 where kind = school and students > 500"; with no conditions, "Showing all 340". */
export function describeFilter(filter: FilterNode, matched: number, total: number, voc: Vocabulary): string {
  const body = describeNode(filter, voc);
  const head = voc.showing(voc.format(matched), voc.format(total));
  return body ? `${head} ${voc.where} ${body}` : voc.none.replace('{n}', voc.format(total));
}

// ---- share state (for a URL parameter owned by the integration lane) ----

export function encodeFilter(filter: Group): string { return filter.items.length ? encodeURIComponent(JSON.stringify(filter)) : ''; }
export function decodeFilter(text: string): Group {
  if (!text) return emptyFilter();
  try {
    const walk = (x: unknown, depth: number): FilterNode | null => {
      if (!x || typeof x !== 'object' || depth > 4) return null;
      const o = x as Record<string, unknown>;
      if (Array.isArray(o.items) && (o.combinator === 'and' || o.combinator === 'or')) {
        return { combinator: o.combinator, items: o.items.map((i) => walk(i, depth + 1)).filter((i): i is FilterNode => i !== null) };
      }
      if (typeof o.field !== 'string' || typeof o.op !== 'string' || !(o.op in OPERATORS_ALL)) return null;
      const sc = (v: unknown) => (['string', 'number', 'boolean'].includes(typeof v) ? (v as Scalar) : undefined);
      return { field: o.field, op: o.op as Operator, value: sc(o.value), value2: sc(o.value2), values: Array.isArray(o.values) ? o.values.map(sc).filter((v): v is Scalar => v !== undefined) : undefined };
    };
    const r = walk(JSON.parse(decodeURIComponent(text)), 0);
    return r && isGroup(r) ? r : emptyFilter();
  } catch { return emptyFilter(); }
}
const OPERATORS_ALL: Record<Operator, true> = { eq: true, neq: true, gt: true, gte: true, lt: true, lte: true, between: true, in: true, contains: true, isNull: true, notNull: true };
