// The regional analysis page's view model, pure (no React, no fetch): the rows of the table, the level note (MAUP),
// the map's classes and its refusals, the selection's total by the catalog's rules, and the CSV with the provenance
// columns. PROVISIONAL: no rank column, no "n-th place", no composite index, neutral polarity.
import { classify } from '../choropleth/classify';
import { buildLegend, type Legend } from '../choropleth/legend';
import { checkRamp, rampById, rampColors } from '../choropleth/ramps';
import { toCsv } from '../csv';
import { aggregate, indexById, uatParts, type Level, type LevelFile, type NullReason, type RegionalCatalog, type RegionalIndicator, type Result, type UnitsFile, type Value } from './aggregate';
import type { RegionalState } from './route';

type L = 'ro' | 'en';
const LOCALE: Record<L, string> = { ro: 'ro-RO', en: 'en-US' };

export const LEVEL_TEXT: Record<Level, { one: Record<L, string>; on: Record<L, string> }> = {
  uat: { one: { ro: 'UAT', en: 'Administrative unit' }, on: { ro: 'pe UAT-uri', en: 'by administrative unit (LAU)' } },
  county: { one: { ro: 'Județ', en: 'County' }, on: { ro: 'pe județe (NUTS 3)', en: 'by county (NUTS 3)' } },
  nuts2: { one: { ro: 'Regiune de dezvoltare', en: 'Development region' }, on: { ro: 'pe regiuni de dezvoltare (NUTS 2)', en: 'by development region (NUTS 2)' } },
  nuts1: { one: { ro: 'Macroregiune', en: 'Macroregion' }, on: { ro: 'pe macroregiuni (NUTS 1)', en: 'by macroregion (NUTS 1)' } },
  fua: { one: { ro: 'Zonă urbană funcțională (FUA)', en: 'Functional urban area (FUA)' }, on: { ro: 'pe zone urbane funcționale (FUA, Eurostat)', en: 'by functional urban area (FUA, Eurostat)' } },
};

/** The tier mark of a level's boundaries ("B, non-commercial"), null for the official levels (tier A). */
export function levelTierMark(cat: RegionalCatalog, level: Level, lang: L): string | null {
  const t = cat.level_tier?.[level];
  if (!t) return null;
  return t.tier === 'B' ? (lang === 'ro' ? 'limite de nivel B, doar uz necomercial' : 'tier B boundaries, non-commercial use only') : `${lang === 'ro' ? 'limite de nivel' : 'tier'} ${t.tier}`;
}

/** The FUA's doubtful members said in words (a UAT half inside the outline, left out or kept by GISCO's own area). */
export function boundaryNotes(level: LevelFile, lang: L): string[] {
  const b = level.boundaries;
  if (!b) return [];
  const fmt = (n: number) => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 }).format(n);
  return b.uncertain.map((u) => {
    const fua = u.fua ? level.units.find((x) => x.code === u.fua)?.name ?? u.fua : '';
    const diff = u.fua ? b.area_check[u.fua]?.area_diff_pct : null;
    const nm = u.name ?? u.code;
    const pct = fmt(u.share * 100);
    if (lang === 'ro') return `FUA ${fua}: UAT-ul ${nm} are doar ${pct} % din suprafață în conturul GISCO; ${u.member ? 'inclus' : 'lăsat afară'} după suprafața oficială a FUA${diff !== null && diff !== undefined ? ` (suprafața membrilor diferă cu ${fmt(diff)} % de cea GISCO)` : ''}.`;
    return `FUA ${fua}: the unit ${nm} has only ${pct} % of its area inside the GISCO outline; ${u.member ? 'kept' : 'left out'} by the FUA's official area${diff !== null && diff !== undefined ? ` (the members' area differs by ${fmt(diff)} % from GISCO's)` : ''}.`;
  });
}

export const NULL_TEXT: Record<NullReason, Record<L, string>> = {
  no_open_source: { ro: 'nu există o sursă deschisă', en: 'no open source' },
  below_uat: { ro: 'sursa nu publică la acest nivel', en: 'the source does not publish at this level' },
  tier_D_request_possible: { ro: 'doar la cerere de la instituție', en: 'only on request from the institution' },
  not_computed_yet: { ro: 'necalculat încă', en: 'not computed yet' },
  source_failed: { ro: 'sursa nu a putut fi citită', en: 'the source could not be read' },
  not_published: { ro: 'nepublicat de sursă', en: 'not published by the source' },
  not_aggregable: { ro: 'nu se poate aduna peste unități', en: 'does not add up over units' },
  boundary_changed: { ro: 'unitatea nu există în acel an', en: 'the unit did not exist that year' },
  not_matched: { ro: 'numele nu s-a găsit o singură dată în tabelul sursei', en: 'the name was not found once in the source table' },
  part_missing: { ro: 'lipsește valoarea unei unități componente', en: 'a component unit has no value' },
};

export const CLASS_TEXT: Record<string, Record<L, string>> = {
  city: { ro: 'oraș', en: 'city' }, town: { ro: 'zonă intermediară', en: 'town or suburb' }, rural: { ro: 'rural', en: 'rural' },
};
export const UNIT_TEXT: Record<string, Record<L, string>> = {
  km2: { ro: 'km²', en: 'km²' }, persons: { ro: 'persoane', en: 'people' }, '%': { ro: '%', en: '%' },
  'persons/km2': { ro: 'loc. / km²', en: 'people / km²' }, class: { ro: '', en: '' },
};
export const SIZE_TEXT: Record<string, Record<L, string>> = {
  lt10k: { ro: 'sub 10.000 loc.', en: 'under 10,000' }, '10k-50k': { ro: '10.000-50.000', en: '10,000-50,000' },
  '50k-100k': { ro: '50.000-100.000', en: '50,000-100,000' }, '100k-250k': { ro: '100.000-250.000', en: '100,000-250,000' }, ge250k: { ro: 'peste 250.000', en: '250,000 and over' },
};

export function decimalsOf(i: RegionalIndicator): number {
  return i.measure === 'count' || i.measure === 'change' ? (i.unit === 'km2' ? 1 : 0) : i.measure === 'density' ? 1 : 1;
}

export function formatValue(v: Value, i: RegionalIndicator, lang: L): string {
  if (v === null) return '';
  if (typeof v === 'string') return CLASS_TEXT[v]?.[lang] ?? v;
  const d = decimalsOf(i);
  const s = new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  return i.measure === 'change' && v > 0 ? `+${s}` : i.measure === 'rate' && i.diverging_center === 0 && v > 0 ? `+${s}` : s;
}

/** "By county (NUTS 3), 42 units": the level always said beside the title (scale effect, SPEC 2.4). */
export function levelNote(level: Level, n: number, of: number, lang: L): string {
  const lv = LEVEL_TEXT[level].on[lang];
  if (lang === 'ro') return n === of ? `${lv[0].toUpperCase()}${lv.slice(1)}, ${n} ${n === 1 ? 'unitate' : 'de unități'}` : `${lv[0].toUpperCase()}${lv.slice(1)}, ${n} din ${of} unități`;
  return n === of ? `${lv[0].toUpperCase()}${lv.slice(1)}, ${n} units` : `${lv[0].toUpperCase()}${lv.slice(1)}, ${n} of ${of} units`;
}

export const MAUP_NOTE: Record<L, string> = {
  ro: 'Aceeași măsură arată altfel pe UAT-uri, pe județe sau pe regiuni (efectul de scară și de zonare). O diferență între unități nu descrie oamenii din ele și nu e o cauză.',
  en: 'The same measure looks different by unit, county or region (the scale and zoning effects). A difference between units does not describe the people in them and is not a cause.',
};

export interface Cell { value: Value; reason: NullReason | null; coverage: [number, number] | null }
export interface Row { code: string; name: string; parent: string | null; cells: Record<string, Cell> }

/** The units of the level after the reader's filter (UAT level) and pick. */
export function unitCodes(state: RegionalState, level: LevelFile, units: UnitsFile | null): string[] {
  let codes = level.units.map((u) => u.code);
  if (state.level === 'uat' && state.filter && units) {
    const f = state.filter;
    const keep = new Set(units.units.filter((u) => (f.key === 'type' ? u.type === f.value : f.key === 'size' ? u.size_class === f.value : f.key === 'deg' ? u.degurba_class === f.value : u.county === f.value)).map((u) => u.code));
    codes = codes.filter((c) => keep.has(c));
  }
  if (state.units.length) {
    const pick = new Set(state.units);
    codes = codes.filter((c) => pick.has(c));
  }
  return codes;
}

export function rows(state: RegionalState, level: LevelFile, units: UnitsFile | null): Row[] {
  const names = new Map(level.units.map((u) => [u.code, u.name]));
  const parentOf = new Map((units?.units ?? []).map((u) => [u.code, u.county]));
  return unitCodes(state, level, units).map((code) => {
    const cells: Record<string, Cell> = {};
    for (const id of state.ind) {
      const li = level.indicators[id];
      const v = li ? li.values[code] ?? null : null;
      const cov = li?.coverage[code] ?? null;
      cells[id] = { value: v, reason: li ? (v === null ? li.null_reason[code] ?? 'not_computed_yet' : null) : 'not_computed_yet', coverage: cov && cov[1] > 1 ? cov : null };
    }
    const p = state.level === 'uat' ? parentOf.get(code) ?? null : null;
    return { code, name: names.get(code) ?? code, parent: p ? units?.names[p] ?? p : null, cells };
  });
}

/** The pick's total by the catalog's rules (CARTO's "formula" widget, O11), from the UAT values of every unit inside
 *  the pick. A rule that does not add up says so; nothing is averaged. */
export function selectionTotal(state: RegionalState, cat: RegionalCatalog, uat: LevelFile, units: UnitsFile): Record<string, Result> {
  const by = indexById(cat);
  const pick = new Set(state.units);
  const key = state.level === 'uat' ? 'code' : state.level;
  const members = units.units.filter((u) => { const k = u[key as 'code' | 'county' | 'nuts2' | 'nuts1' | 'fua']; return k != null && pick.has(k); }).map((u) => u.code);
  const parts = uatParts(uat, members);
  return Object.fromEntries(state.ind.map((id) => {
    const i = by[id];
    // a class on the UAT level does not add up; the shares exist only above it
    return [id, i ? aggregate(by, id, parts) : { value: null, reason: 'not_computed_yet', n: 0 }];
  }));
}

// ---------------------------------------------------------------- the map
export const FEW_UNITS = 12;
export type MapModel =
  | { kind: 'blocked'; why: 'count' | 'class' }
  | { kind: 'values'; note: Record<L, string> }
  | { kind: 'classes'; legend: Legend; colors: string[]; diverging: boolean; method: Record<L, string> };

/** Only rates, densities and shares are painted: a count on a choropleth reads as density (SPEC O2, the warning of
 *  warn.ts made blocking). Below 12 units no classes: the values are written on the units. Quantiles, 5 classes, by
 *  default; a change with a meaningful center (0) gets a diverging ramp with 0 as an edge, said in the legend. */
export function mapModel(i: RegionalIndicator, values: Value[], lang: L): MapModel {
  if (!i.map) return { kind: 'blocked', why: i.measure === 'class' ? 'class' : 'count' };
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (nums.length < FEW_UNITS) return { kind: 'values', note: { ro: `Sub ${FEW_UNITS} unități: fără clase, valorile sunt scrise pe hartă.`, en: `Under ${FEW_UNITS} units: no classes, the values are written on the map.` } };
  if (i.diverging_center !== undefined && nums.some((v) => v < i.diverging_center!) && nums.some((v) => v > i.diverging_center!)) {
    const c = i.diverging_center;
    const m = Math.max(...nums.map((v) => Math.abs(v - c)));
    const edges = [c - (2 * m) / 3, c - m / 3, c, c + m / 3, c + (2 * m) / 3];
    const r = classify(values as (number | null)[], 'manual', 6, edges);
    const colors = rampColors(rampById('puor')!, 6);
    if (r.ok) return { kind: 'classes', legend: buildLegend(values as (number | null)[], r.value.breaks, colors, lang), colors, diverging: true, method: { ro: `intervale egale în jurul lui ${c}, centrul are sens (fără schimbare)`, en: `equal steps around ${c}, a meaningful center (no change)` } };
  }
  const r = classify(values as (number | null)[], 'quantile', 5);
  if (!r.ok) return { kind: 'values', note: { ro: 'Nu sunt valori de clasificat.', en: 'No values to classify.' } };
  const colors = rampColors(rampById('blues')!, r.value.breaks.length - 1);
  return { kind: 'classes', legend: buildLegend(values as (number | null)[], r.value.breaks, colors, lang), colors, diverging: false, method: { ro: 'cuantile, 5 clase', en: 'quantiles, 5 classes' } };
}

export const rampsAreChecked = () => checkRamp(rampColors(rampById('blues')!, 5)).ok && checkRamp(rampColors(rampById('puor')!, 6), 'diverging').ok;

// ---------------------------------------------------------------- the CSV ("the data shown", with provenance)
export function csvOf(state: RegionalState, cat: RegionalCatalog, rs: Row[], lang: L): string {
  const by = indexById(cat);
  const columns: { key: string; label: Record<L, string> }[] = [
    { key: 'code', label: { ro: 'cod', en: 'code' } }, { key: 'name', label: { ro: 'nume', en: 'name' } }, { key: 'level', label: { ro: 'nivel', en: 'level' } },
    { key: 'boundaries_tier', label: { ro: 'boundaries_tier', en: 'boundaries_tier' } },
  ];
  // the tier of the level's boundaries, on every row
  const lt = cat.level_tier?.[state.level];
  const boundaries = lt ? `${lt.tier}${lt.tier === 'B' ? ', non-commercial' : ''} (${cat.sources[lt.source]?.name ?? lt.source})` : 'A';
  for (const id of state.ind) {
    columns.push({ key: id, label: { ro: id, en: id } }, { key: `${id}|null_reason`, label: { ro: `${id} null_reason`, en: `${id} null_reason` } },
      { key: `${id}|year`, label: { ro: `${id} year`, en: `${id} year` } }, { key: `${id}|definition`, label: { ro: `${id} definition_id`, en: `${id} definition_id` } },
      { key: `${id}|source`, label: { ro: `${id} source`, en: `${id} source` } }, { key: `${id}|tier`, label: { ro: `${id} tier`, en: `${id} tier` } });
  }
  const data = rs.map((r) => {
    const o: Record<string, string | number | null> = { id: r.code, code: r.code, name: r.name, level: state.level, boundaries_tier: boundaries };
    for (const id of state.ind) {
      const i = by[id];
      const c = r.cells[id];
      o[id] = c.value; o[`${id}|null_reason`] = c.reason; o[`${id}|year`] = i?.period ?? i?.year ?? null;
      o[`${id}|definition`] = i?.definition_id ?? null; o[`${id}|source`] = i?.source_name ?? null; o[`${id}|tier`] = i ? (i.tier_note ? 'A? (B)' : i.tier) : null;
    }
    return o;
  });
  void lang;
  return toCsv({ caption: { ro: '', en: '' }, columns: columns.map((c) => ({ ...c, format: undefined })) as never, rows: data as never });
}
