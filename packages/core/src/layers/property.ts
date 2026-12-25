// One property control for every visual value: FIXED, BY ZOOM, or BY DATA (a field and a scale). The same type in the
// layer inspector, the style editor and the effects panel; here it is compiled into MapLibre expressions. (three.js
// uniforms take `fixed` and `zoom` through `valueAtZoom`.)
//
// Pure, no imports with code: the classification (equal / quantile / Jenks) lives with the choropleth tool and is passed in
// as `breaks`, so this file can sit in the main bundle without pulling an adopted tool in.

export type ClassMethod = 'equal' | 'quantile' | 'jenks' | 'stddev' | 'manual';

/** How a field's values become a visual value. */
export type Scale =
  /** Text values -> colors (or sizes) one per value; values not listed take `other`. */
  | { kind: 'categories'; map: Record<string, string | number>; other: string | number }
  /** Numbers -> classes; `breaks` are the class edges (k + 1, increasing; the last edge may equal the one before it: a
   *  last class of a single value, which skewed data gives), `range` one output per class. */
  | { kind: 'classes'; method: ClassMethod; classes: number; ramp?: string; breaks: number[]; range: (string | number)[]; noData: string | number }
  /** Numbers -> a continuous output between two ends (sizes, widths, opacity). */
  | { kind: 'linear'; domain: [number, number]; range: [number, number] };

export type PropertyValue<T extends string | number = string | number> =
  | { mode: 'fixed'; value: T }
  | { mode: 'zoom'; stops: [number, T][] }
  | { mode: 'data'; field: string; scale: Scale };

export const fixed = <T extends string | number>(value: T): PropertyValue<T> => ({ mode: 'fixed', value });

type Expr = unknown;

/** The MapLibre value of a property: a constant, an `interpolate` on zoom, a `match` / `step` / `interpolate` on a field. */
export function toMapLibre(p: PropertyValue): Expr {
  if (p.mode === 'fixed') return p.value;
  if (p.mode === 'zoom') {
    const stops = [...p.stops].sort((a, b) => a[0] - b[0]);
    if (stops.length === 0) return null;
    if (stops.length === 1) return stops[0][1];
    return typeof stops[0][1] === 'number' ? ['interpolate', ['linear'], ['zoom'], ...stops.flat()] : ['step', ['zoom'], stops[0][1], ...stops.slice(1).flat()];
  }
  const s = p.scale;
  if (s.kind === 'categories') {
    const pairs = Object.entries(s.map).flat();
    return pairs.length ? ['match', ['to-string', ['get', p.field]], ...pairs, s.other] : s.other;
  }
  if (s.kind === 'linear') {
    const [d0, d1] = s.domain;
    if (!(d1 > d0)) return s.range[0];
    return ['interpolate', ['linear'], ['to-number', ['get', p.field], d0], d0, s.range[0], d1, s.range[1]];
  }
  // classes: below the first edge or missing = no data; class i covers [edge i, edge i+1)
  const inner = s.breaks.slice(1, -1);
  if (s.range.length !== s.breaks.length - 1 || !s.range.length) return s.noData;
  const step: Expr[] = ['step', ['to-number', ['get', p.field]], s.range[0]];
  inner.forEach((b, i) => step.push(b, s.range[i + 1]));
  return ['case', ['==', ['typeof', ['get', p.field]], 'number'], step, s.noData];
}

/** The value at a zoom (three.js uniforms, the print page): fixed, or the zoom stops interpolated; data-driven = null. */
export function valueAtZoom(p: PropertyValue, zoom: number): string | number | null {
  if (p.mode === 'fixed') return p.value;
  if (p.mode === 'data') return null;
  const st = [...p.stops].sort((a, b) => a[0] - b[0]);
  if (!st.length) return null;
  if (zoom <= st[0][0]) return st[0][1];
  for (let i = 1; i < st.length; i++) {
    if (zoom <= st[i][0]) {
      const [z0, v0] = st[i - 1], [z1, v1] = st[i];
      return typeof v0 === 'number' && typeof v1 === 'number' ? v0 + ((v1 - v0) * (zoom - z0)) / (z1 - z0) : v0;
    }
  }
  return st[st.length - 1][1];
}

/** The fields a property reads (for the checks: a field missing from the data is a problem to say, not to hide). */
export const fieldsOf = (p: PropertyValue): string[] => (p.mode === 'data' ? [p.field] : []);

/** Shape checks with a path, as the project validator reports them. */
export function propertyProblems(p: unknown, path: string, want: 'color' | 'number'): string[] {
  const out: string[] = [];
  const okValue = (v: unknown) => (want === 'color' ? typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) : typeof v === 'number' && Number.isFinite(v));
  if (!p || typeof p !== 'object') return [`${path}: { mode: "fixed" | "zoom" | "data", ... }`];
  const o = p as Record<string, unknown>;
  if (o.mode === 'fixed') { if (!okValue(o.value)) out.push(`${path}.value: ${want === 'color' ? 'a #rrggbb color' : 'a number'}`); }
  else if (o.mode === 'zoom') {
    if (!Array.isArray(o.stops) || !o.stops.length || o.stops.some((s) => !Array.isArray(s) || s.length !== 2 || typeof s[0] !== 'number' || s[0] < 0 || s[0] > 24 || !okValue(s[1]))) out.push(`${path}.stops: a list of [zoom 0-24, value]`);
  } else if (o.mode === 'data') {
    if (typeof o.field !== 'string' || !o.field) out.push(`${path}.field: the field the value follows`);
    const s = o.scale as Record<string, unknown> | undefined;
    if (!s || typeof s !== 'object') out.push(`${path}.scale: categories, classes or linear`);
    else if (s.kind === 'categories') { if (!s.map || typeof s.map !== 'object' || !okValue(s.other)) out.push(`${path}.scale: categories need a map and an "other" value`); }
    else if (s.kind === 'classes') {
      const b = s.breaks as unknown[]; const r = s.range as unknown[];
      if (!Array.isArray(b) || b.length < 2 || b.some((x, i) => typeof x !== 'number' || !Number.isFinite(x) || (i > 0 && (i === b.length - 1 ? x < (b[i - 1] as number) : x <= (b[i - 1] as number))))) out.push(`${path}.scale.breaks: increasing numbers (the class edges; only the last one may repeat, a class of a single value)`);
      else if (!Array.isArray(r) || r.length !== b.length - 1 || !r.every(okValue)) out.push(`${path}.scale.range: one value per class (${b.length - 1})`);
      if (!['equal', 'quantile', 'jenks', 'stddev', 'manual'].includes(s.method as string)) out.push(`${path}.scale.method: equal, quantile, jenks, stddev or manual`);
      if (!okValue(s.noData)) out.push(`${path}.scale.noData: the value for missing data`);
    } else if (s.kind === 'linear') {
      const d = s.domain as unknown[]; const r = s.range as unknown[];
      if (!Array.isArray(d) || d.length !== 2 || !d.every((x) => typeof x === 'number') || !Array.isArray(r) || r.length !== 2 || !r.every((x) => typeof x === 'number')) out.push(`${path}.scale: linear needs domain [min, max] and range [from, to]`);
    } else out.push(`${path}.scale.kind: categories, classes or linear`);
  } else out.push(`${path}.mode: fixed, zoom or data`);
  return out;
}
