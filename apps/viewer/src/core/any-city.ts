// "Any city": the neighbours study of ANY Romanian administrative unit composed from the precomputed file
// of that unit (pipeline/admin/uat_study.py -> admin/uat-study/<siruta>.json). Nothing is typed here: every figure of the
// five steps is read from the file, and a figure that is null stays null (the step says it is missing, never zero).
import type { Lang } from './types';

export interface Degurba { class: 'city' | 'town' | 'rural'; urban_centre_pct: number; urban_pct: number }
export interface Gates { DN: number; DJ: number; street: number }
export interface UnitFacts {
  siruta: string; name: string; level: string; county: string; area_km2: number;
  pop_2011: number | null; pop_2021: number | null; change_pct: number | null; density: number | null; degurba: Degurba | null;
}
export interface Neighbour extends UnitFacts { km: number; pct: number | null; gates: Gates | null; shape: string; border: string | null }
export interface UatStudy extends UnitFacts {
  centre: [number, number]; perimeter_km: number; neighbours: Neighbour[];
  gates: (Gates & { external: number }) | null; built_border: null; built_border_note: string;
}
export interface IndexRow { s: string; name: string; county: string; level: string; pop_2021: number | null; centre: [number, number]; neighbours: number }

export type Step =
  | { kind: 'select'; unit: UnitFacts; perimeter_km: number; neighbours: number }
  | { kind: 'lit'; cells: { siruta: string; name: string; shape: string; border: string | null; order: number }[] }
  | { kind: 'borders'; perimeter_km: number; rows: { siruta: string; name: string; km: number; pct: number | null }[] }
  | { kind: 'cards'; cards: Neighbour[] }
  | { kind: 'change'; city: { name: string; from: 100; to: number | null }; rows: { siruta: string; name: string; to: number | null }[]; missing: string[] };

export const STEP_KINDS = ['select', 'lit', 'borders', 'cards', 'change'] as const;
const index2011 = (a: number | null, b: number | null) => (a && b !== null ? Math.round((100 * b) / a) : null);

/** The five steps of the study, in order, from one unit's file. A unit with no neighbours still has its first step. */
export function composeStudy(d: UatStudy): Step[] {
  const ns = [...d.neighbours].sort((a, b) => b.km - a.km);
  const steps: Step[] = [{ kind: 'select', unit: d, perimeter_km: d.perimeter_km, neighbours: ns.length }];
  if (!ns.length) return steps;
  steps.push(
    { kind: 'lit', cells: ns.map((n, order) => ({ siruta: n.siruta, name: n.name, shape: n.shape, border: n.border, order })) },
    { kind: 'borders', perimeter_km: d.perimeter_km, rows: ns.map((n) => ({ siruta: n.siruta, name: n.name, km: n.km, pct: n.pct })) },
    { kind: 'cards', cards: ns },
    { kind: 'change', city: { name: d.name, from: 100, to: index2011(d.pop_2011, d.pop_2021) },
      rows: ns.map((n) => ({ siruta: n.siruta, name: n.name, to: index2011(n.pop_2011, n.pop_2021) })).filter((r) => r.to !== null),
      missing: ns.filter((n) => index2011(n.pop_2011, n.pop_2021) === null).map((n) => n.name) },
  );
  return steps;
}

/** Where the study of a unit is read from (the data host's path, resolved by core/data.ts dataUrl). */
export const studyPath = (siruta: string) => `data/admin/uat-study/${encodeURIComponent(siruta)}.json`;
export const indexPath = () => 'data/admin/uat-study/index.json';

/** The search over the index: names without diacritics, a county word narrows, biggest first; at most `limit` rows. */
export function searchUnits(rows: IndexRow[], query: string, limit = 12): IndexRow[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = fold(query.trim()).split(/\s+/).filter(Boolean);
  const hits = q.length ? rows.filter((r) => { const h = fold(`${r.name} ${r.county}`); return q.every((w) => h.includes(w)); }) : rows;
  return hits.slice(0, limit);
}

const nf = (lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB');
export const fmt = (n: number | null | undefined, lang: Lang, digits = 0) =>
  n === null || n === undefined ? null : new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
export const people = (n: number | null, lang: Lang) => (n === null ? null : nf(lang).format(n));

/** One timing: from the click on a unit to the last of the five layers drawn; null until it has been measured. */
export interface Timing { ms: number; units: number; steps: number }
export const measured = (t0: number | null, t1: number | null, steps: number): Timing | null =>
  t0 !== null && t1 !== null && t1 >= t0 ? { ms: Math.round(t1 - t0), units: 1, steps } : null;
