// The regional analysis page: the catalog's types and the aggregation rules, the same as
// pipeline/regional/aggregate.py (both tested on pipeline/regional/fixture.json). The pipeline writes the four
// official levels; the browser applies these rules only to a group the reader picks (a selection of units), from the
// UAT values. sum the sum; null `part_missing` as soon as one part has no value (never a silent partial sum) ratio
// sum(numerator) / sum(denominator) x scale; never the mean of the ratios change the difference of the two aggregated
// levels share the part of `field` in the units of one class over the whole `field` class one unit's class; a group is
// `not_aggregable` none `not_aggregable`

// `fua`: Eurostat's Functional Urban Areas, beside the official chain, not in it; the boundaries are tier B
// (non-commercial), so the level is marked on the page and never offered in the commercial build (route.ts levelsFor).
export type Level = 'uat' | 'county' | 'nuts2' | 'nuts1' | 'fua';
export const LEVELS: Level[] = ['uat', 'county', 'nuts2', 'nuts1', 'fua'];
export type NullReason =
  | 'no_open_source' | 'below_uat' | 'tier_D_request_possible' | 'not_computed_yet' | 'source_failed' | 'not_published'
  | 'not_aggregable' | 'boundary_changed' | 'not_matched' | 'part_missing';
export type Measure = 'count' | 'density' | 'rate' | 'share' | 'change' | 'class';
export type Tier = 'A' | 'B' | 'C' | 'D';
export interface Bi { ro: string; en: string }

export interface Agg {
  method: 'sum' | 'ratio' | 'change' | 'share' | 'class' | 'none';
  field?: string; num?: string; den?: string; scale?: number; of?: [string, string]; class_field?: string; class?: string;
}
export interface RegionalIndicator {
  id: string; catalog_id: string | null; label: Bi; unit: string; value_type: 'number' | 'class'; measure: Measure;
  agg: Agg; map: boolean; diverging_center?: number; definition_id: string; definitions_differ?: boolean;
  year: number | null; period: string | null; boundary_year: number | null; levels: Level[];
  source: string; source_name: string; tier: Tier; tier_note: string | null; certainty: string; compare: boolean; note: Bi;
}
export interface RegionalCatalog {
  version: number; provisional: Record<string, string>; levels: Level[]; null_reasons: NullReason[];
  indicators: RegionalIndicator[]; sources: Record<string, { name: string; license?: string; tier: Tier; tier_note?: string | null }>;
  /** A level whose boundaries are not tier A (the FUA): its tier, source and the note said on the page. */
  level_tier?: Partial<Record<Level, { tier: Tier; source: string; note: Bi }>>;
  generated?: string;
}
export type Value = number | string | null;
export interface LevelIndicator {
  year: number | null; period: string | null; values: Record<string, Value>; null_reason: Record<string, NullReason>;
  n_with_data: number; coverage: Record<string, [number, number]>;
}
export interface Boundaries { uncertain: { code: string; name?: string; fua: string | null; share: number; member: boolean }[]; area_check: Record<string, { member_km2: number; gisco_km2: number | null; area_diff_pct: number | null }> }
/** `place`: the unit has a city profile ("Orasul, pe scurt"); an FUA carries its most populous profiled member's. */
export interface LevelFile { level: Level; units: { code: string; name: string; members: number; place?: string }[]; indicators: Record<string, LevelIndicator>; boundaries?: Boundaries; generated?: string }
export interface UnitRow { code: string; name: string; type: string; county: string; nuts2: string; nuts1: string; size_class: string | null; degurba_class: string | null; fua?: string | null }
export interface UnitsFile { units: UnitRow[]; names: Record<string, string>; counts: Record<Level, number> }
/** The base fields of one unit, as the aggregation reads them. */
export interface Part { [field: string]: number | string | null | undefined | Record<string, NullReason> | undefined; null_reason?: Record<string, NullReason> }

export interface Result { value: Value; reason: NullReason | null; n: number }

export function aggregate(by: Record<string, RegionalIndicator>, id: string, parts: Part[]): Result {
  const ind = by[id];
  if (!ind) return { value: null, reason: 'not_computed_yet', n: 0 };
  const a = ind.agg;
  if (a.method === 'sum') {
    const f = a.field!;
    const vals = parts.map((p) => p[f] as number | null | undefined);
    const n = vals.filter((v) => typeof v === 'number').length;
    if (!parts.length || n < parts.length) {
      const reasons = new Set(parts.filter((p) => typeof p[f] !== 'number').map((p) => p.null_reason?.[f] ?? null));
      const only = [...reasons][0];
      return { value: null, reason: parts.length === 1 && reasons.size === 1 && only ? only : 'part_missing', n };
    }
    return { value: (vals as number[]).reduce((s, v) => s + v, 0), reason: null, n };
  }
  if (a.method === 'ratio') {
    const num = aggregate(by, a.num!, parts), den = aggregate(by, a.den!, parts);
    const n = Math.min(num.n, den.n);
    if (num.value === null || den.value === null) return { value: null, reason: num.reason ?? den.reason, n };
    if (den.value === 0) return { value: null, reason: 'part_missing', n };
    return { value: ((num.value as number) / (den.value as number)) * (a.scale ?? 1), reason: null, n };
  }
  if (a.method === 'change') {
    const x = aggregate(by, a.of![0], parts), y = aggregate(by, a.of![1], parts);
    const n = Math.min(x.n, y.n);
    if (x.value === null || y.value === null) return { value: null, reason: x.reason ?? y.reason, n };
    return { value: (x.value as number) - (y.value as number), reason: null, n };
  }
  if (a.method === 'share') {
    const f = a.field!, cf = a.class_field!;
    const ok = parts.filter((p) => typeof p[f] === 'number' && typeof p[cf] === 'string');
    if (!parts.length || ok.length < parts.length) return { value: null, reason: 'part_missing', n: ok.length };
    const total = ok.reduce((s, p) => s + (p[f] as number), 0);
    if (total === 0) return { value: null, reason: 'part_missing', n: ok.length };
    return { value: (ok.filter((p) => p[cf] === a.class).reduce((s, p) => s + (p[f] as number), 0) / total) * 100, reason: null, n: ok.length };
  }
  if (a.method === 'class') {
    if (parts.length !== 1) return { value: null, reason: 'not_aggregable', n: 0 };
    const v = parts[0][a.field!];
    return typeof v === 'string' ? { value: v, reason: null, n: 1 } : { value: null, reason: 'not_computed_yet', n: 0 };
  }
  return { value: null, reason: 'not_aggregable', n: 0 };
}

export const indexById = (cat: RegionalCatalog): Record<string, RegionalIndicator> => Object.fromEntries(cat.indicators.map((i) => [i.id, i]));

/** The base fields of a UAT rebuilt from the UAT level file (the browser holds no other copy of them). */
export function uatParts(uat: LevelFile, codes: string[]): Part[] {
  const v = (id: string, c: string) => uat.indicators[id]?.values[c] ?? null;
  const r = (id: string, c: string) => uat.indicators[id]?.null_reason[c];
  return codes.map((c) => {
    const nr: Record<string, NullReason> = {};
    for (const [f, id] of [['area_km2', 'd00.area_km2'], ['pop_2011', 'd01.population_2011'], ['pop_2021', 'd00.population_2021']] as const) {
      const why = r(id, c);
      if (why) nr[f] = why;
    }
    return { area_km2: v('d00.area_km2', c) as number | null, pop_2011: v('d01.population_2011', c) as number | null, pop_2021: v('d00.population_2021', c) as number | null, degurba_class: v('d00.degurba_class', c) as string | null, null_reason: nr };
  });
}
