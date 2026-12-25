// The city profile: the types of the indicator catalog (pipeline/cityprofile/indicators.json), of one unit's profile
// and of the national index, and the pure helpers the page uses: chapters in reading order, the "what we don't know"
// table, the strip of other cities. Nothing is computed here from raw data: every figure comes precalculated from
// pipeline/cityprofile/city_profile.py. PROVISIONAL: no ranking and no composite index; polarity null everywhere;
// tier B only in the local ("only here") layer.
import type { Lang } from './types';
import type { OutputSource } from '@orizont3d/core/licence/output-gate';

export type DomainId = 'D00' | 'D01' | 'D02' | 'D03' | 'D04' | 'D05' | 'D06' | 'D07' | 'D08' | 'D09' | 'D10' | 'D11' | 'D12' | 'D13' | 'D14' | 'D15' | 'DX';
export type Tier = 'A' | 'B' | 'C' | 'D';
export type Certainty = 'near' | 'likely' | 'foreseeable' | 'hypothetical';
/** `not_published` is a PROPOSAL: the open source gives no value for this city in that year. */
export type NullReason = 'no_open_source' | 'below_uat' | 'tier_D_request_possible' | 'not_computed_yet' | 'source_failed' | 'not_published';
/** The territorial unit a profile or an index row describes: a UAT (SIRUTA), a county (NUTS 3), a region (NUTS 2), a
 *  functional urban area or a named group of units. The regional analysis page reads the same shape. */
export type UnitKind = 'uat' | 'nuts3' | 'nuts2' | 'fua' | 'group';
export type Bi = { ro: string; en: string };

/** How a group of units gets a value (pipeline/cityprofile/catalog.py aggregate): add up, weight the parts' values,
 *  divide the aggregated numerator by the aggregated denominator, or not at all. */
export type Aggregation =
  | { method: 'sum'; note?: string }
  | { method: 'weighted_mean'; weight: string; note?: string }
  | { method: 'ratio'; numerator: string; denominator: string; scale?: number; note?: string }
  | { method: 'none'; note?: string };

export interface IndicatorMeta {
  id: string;
  domain: DomainId;
  label: Bi;
  question: Bi;
  definition: { en: string; ro?: string };
  definition_note?: Bi;
  /** Said next to the figure itself, every time it is shown. */
  value_note?: Bi;
  unit: string;
  value_type: 'number' | 'class';
  /** N: the same source and definition for any Romanian city; C: only where a local source exists (`places`). */
  scope: 'N' | 'C';
  places?: string[];
  source: string;
  tier: Tier;
  year: number | null;
  certainty: Certainty;
  polarity: null | 'high' | 'low';
  /** The existing module that shows it on the map ("See on the map"), if any. */
  module: string | null;
  compare: boolean;
  frameworks: { iso37120?: string; sdg?: string; eurostat?: string };
  aggregation: Aggregation;
  input: { kind: 'tempo' | 'manifest' | 'uat_study' | 'derived' | 'eurostat' | 'none'; null_reason?: NullReason; null_note?: string; [k: string]: unknown };
}

export interface SourceMeta { name: string; url: string | null; license: string | null; tier: Tier; tier_note?: string }

export interface Catalog {
  version: number;
  note: string;
  provisional: Record<string, string>;
  certainty_levels: Certainty[];
  null_reasons: NullReason[];
  unit_kinds: UnitKind[];
  aggregation_methods: Aggregation['method'][];
  sources: Record<string, SourceMeta>;
  domains: Record<DomainId, { order: number; label: Bi; question: Bi }>;
  indicators: IndicatorMeta[];
}

export interface Unit { kind: UnitKind; id: string; name: string; place?: string | null; codes?: { siruta?: string; nuts?: string; county_code?: string }; composed_of?: string[] }

export interface ProfileEntry {
  id: string;
  value: number | string | null;
  year: number | null;
  /** reference: the year the figure is about; read: only the day it was read is known (a snapshot, e.g. OSM). */
  year_basis?: 'reference' | 'read';
  null_reason?: NullReason;
  null_note?: string;
  source_read_at: string | null;
  source_ref?: string;
  marked?: boolean;
  note?: string;
  n_cities_with_data?: number;
}

export interface CityProfile {
  schema: 'city-profile/1';
  place: string | null;
  siruta: string | null;
  unit: Unit;
  generated: string;
  catalog_version: number;
  provisional: boolean;
  /** The place's modules (place.json), for the "See on the map" links. */
  modules?: string[];
  indicators: ProfileEntry[];
}

export interface ProfilesIndex {
  schema: 'profiles-index/1';
  generated: string;
  catalog_version: number;
  units: Unit[];
  indicators: Record<string, { year: number | null; n_with_data: number; values: Record<string, number | null> }>;
}

// Where the files are read from: core/city-profile-decisions.ts, kept out of this file so the main chunk, which reads
// profileRoute, does not carry the decisions.

/** The page's flag (`?f=profil`) and route (`?profil=<place>`): both are needed, so the page stays off for a visitor. */
export function profileRoute(search: string): string | null {
  const q = new URLSearchParams(search);
  const flags = q.getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase());
  const place = q.get('profil');
  return flags.includes('profil') && place && /^[a-z0-9-]+$/.test(place) ? place : null;
}

export interface Chapter { domain: DomainId; label: Bi; question: Bi; rows: { meta: IndicatorMeta; entry: ProfileEntry }[] }

/** The chapters in the catalog's reading order, each with the profile's entries in catalog order. An entry the catalog
 *  does not know is left out; a catalog indicator the profile lacks is left out too (scope C elsewhere). */
export function chapters(cat: Catalog, p: CityProfile): Chapter[] {
  const byId = new Map(p.indicators.map((e) => [e.id, e]));
  const doms = (Object.keys(cat.domains) as DomainId[]).sort((a, b) => cat.domains[a].order - cat.domains[b].order);
  return doms.map((d) => ({
    domain: d,
    label: cat.domains[d].label,
    question: cat.domains[d].question,
    rows: cat.indicators.filter((i) => i.domain === d && byId.has(i.id)).map((meta) => ({ meta, entry: byId.get(meta.id)! })),
  })).filter((c) => c.rows.length > 0);
}

export const NULL_REASON_TEXT: Record<NullReason, Bi> = {
  no_open_source: { ro: 'nu există o sursă deschisă', en: 'no open source' },
  below_uat: { ro: 'există doar sub nivelul orașului, nepublicat', en: 'exists only below city level, unpublished' },
  tier_D_request_possible: { ro: 'există, dar nu e deschis; se poate cere (Legea 544/2001)', en: 'exists but is not open; can be requested (Law 544/2001)' },
  not_computed_yet: { ro: 'încă necalculat', en: 'not computed yet' },
  source_failed: { ro: 'sursa nu a răspuns', en: 'the source did not answer' },
  not_published: { ro: 'sursa deschisă nu dă valoarea pentru acest oraș în acel an', en: 'the open source gives no value for this city in that year' },
};

/** "What we don't know": every null of the profile, with its reason, in chapter order. */
export function gaps(cat: Catalog, p: CityProfile): { meta: IndicatorMeta; reason: NullReason; note: string | null }[] {
  return chapters(cat, p).flatMap((c) => c.rows)
    .filter((r) => r.entry.value === null)
    .map((r) => ({ meta: r.meta, reason: r.entry.null_reason ?? 'not_computed_yet', note: r.entry.null_note ?? null }));
}

/** The other cities on one compared indicator, for the strip and its table: the chosen city marked, the median given,
 *  cities without a value counted, never placed. No rank is returned on purpose (PROVISIONAL: no ranking). */
export function strip(idx: ProfilesIndex, id: string, unitId: string): { rows: { id: string; name: string; value: number; chosen: boolean }[]; median: number | null; n: number; of: number; year: number | null } | null {
  const block = idx.indicators[id];
  if (!block) return null;
  const names = new Map(idx.units.map((u) => [u.id, u.name]));
  const rows = Object.entries(block.values)
    .filter((kv): kv is [string, number] => kv[1] !== null)
    .map(([k, v]) => ({ id: k, name: names.get(k) ?? k, value: v, chosen: k === unitId }))
    .sort((a, b) => a.value - b.value || a.name.localeCompare(b.name));
  const vs = rows.map((r) => r.value);
  const median = vs.length ? (vs.length % 2 ? vs[(vs.length - 1) / 2] : (vs[vs.length / 2 - 1] + vs[vs.length / 2]) / 2) : null;
  return { rows, median, n: rows.length, of: idx.units.length, year: block.year };
}

/** A value as text in the page's language; a class stays as given, a number gets the locale's separators. */
export function formatValue(v: number | string | null, lang: Lang): string | null {
  if (v === null) return null;
  if (typeof v === 'string') return v;
  const digits = Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1;
  return new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: digits }).format(v);
}

/** One sentence of the summary: its text and the indicators whose figures it quotes (a test checks every figure in
 *  the text is the table's). Written only from the figures, never a cause or an adjective without a number behind it. */
export interface SummarySentence { text: string; ids: string[] }

/** The summary: up to five sentences, each written only when all its figures exist (a gap never becomes a word). The
 *  figures are formatted exactly as in the tables (formatValue), so the same text can be found there. */
export function summary(p: CityProfile, lang: Lang): SummarySentence[] {
  const by = new Map(p.indicators.map((e) => [e.id, e]));
  const v = (id: string) => { const e = by.get(id); return e && e.value !== null ? formatValue(e.value, lang) : null; };
  const y = (id: string) => by.get(id)?.year ?? null;
  const name = p.unit.name;
  const out: SummarySentence[] = [];
  const add = (ids: string[], ro: (f: (string | number)[]) => string, en: (f: (string | number)[]) => string, years: string[] = []) => {
    const f = ids.map(v);
    const ys = years.map(y);
    if (f.some((x) => x === null) || ys.some((x) => x === null) || new Set(ys).size > 1) return;
    const all = [...(f as string[]), ...(ys as number[])];
    out.push({ text: lang === 'ro' ? ro(all) : en(all), ids });
  };
  add(['d00.population_2021', 'd00.area_km2'],
    ([a, b]) => `${name} avea ${a} de locuitori rezidenți la recensământul din 2021, pe o suprafață de ${b} km².`,
    ([a, b]) => `${name} had ${a} usual residents at the 2021 census, on an area of ${b} km².`);
  add(['d01.population_domicile', 'd01.share_under_15_pct', 'd01.share_65_plus_pct'],
    ([a, b, c, yr]) => `La 1 ianuarie ${yr}, ${a} de persoane aveau domiciliul aici; ${b}% aveau sub 15 ani și ${c}% aveau 65 de ani sau mai mult.`,
    ([a, b, c, yr]) => `On 1 January ${yr}, ${a} people had their domicile here; ${b}% were under 15 and ${c}% were 65 or older.`,
    ['d01.population_domicile']);
  add(['d02.built_up_ha', 'd02.built_before_1975_pct', 'd02.built_after_2000_pct'],
    ([a, b, c]) => `Suprafața construită (model GHSL) e de ${a} ha: ${b}% era deja construită în 1975, ${c}% s-a construit după 2000.`,
    ([a, b, c]) => `The built-up area (GHSL model) is ${a} ha: ${b}% was already built by 1975, ${c}% was built after 2000.`);
  add(['d08.green_space_m2_per_person', 'd03.dwellings_completed'],
    ([a, b, yr]) => `În ${yr}, INS număra ${a} m² de spațiu verde pe persoană după domiciliu; locuințe terminate în anul acela: ${b}.`,
    ([a, b, yr]) => `In ${yr}, INS counted ${a} m² of green space per person by domicile; dwellings completed that year: ${b}.`,
    ['d08.green_space_m2_per_person', 'd03.dwellings_completed']);
  add(['d06.walk_school_median_min', 'd06.walk_health_median_min'],
    ([a, b]) => `Pe rețeaua de străzi cartată, jumătate dintre locuitori (estimați) au o școală la cel mult ${a} minute de mers și un loc de îngrijire medicală la cel mult ${b} minute.`,
    ([a, b]) => `On the mapped street network, half of the (estimated) residents have a school within ${a} minutes' walk and a health place within ${b} minutes.`);
  return out;
}

/** C10b: the sources of what the printed profile carries, for the one license gate: each indicator WITH a value, its
 *  catalog source (name, license) at the indicator's own tier. A gap (no value) carries no data, so no source. */
export function printSources(cat: Catalog, p: CityProfile): OutputSource[] {
  return chapters(cat, p).flatMap((c) => c.rows).filter((r) => r.entry.value !== null).map(({ meta }) => {
    const s = cat.sources[meta.source];
    return { id: meta.source, text: s?.name ?? meta.source, license: s?.license ?? null, tier: meta.tier ?? null, url: s?.url ?? null };
  });
}
