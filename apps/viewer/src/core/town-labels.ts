// The rows of the place name index (GeoNames, CC BY 4.0) say their first-level division. For Romania always: "Epureni,
// Vaslui, RO" (the county from the row's admin1 code, core/admin1-names.ts, generated from the same GeoNames source).
// Elsewhere "Name, CC", with the division only when a label repeats and its name is known. A code with no name: the
// country only, never a guessed county ("null over wrong"). When name and division still repeat (two "Epureni" in
// Vaslui, geonameid 678562 and 678563), the nearest town tells them apart, the way people say it: "Epureni, near
// Bârlad, Vaslui, RO" (core/near-town.ts: 10,000 people or more, within 60 km; none near, no hint), with the
// population when each of those rows has its own; the coordinates only when the rows still read the same. Never two
// identical rows. Single names stay as they are.
import { ADMIN1_NAMES } from './admin1-names';
import { NEAR_WORD } from './near-town';
import type { Lang } from './types';

/** The name of a first-level division (a Romanian county) from its GeoNames admin1 code; null when not known. */
export const admin1Name = (country: string | undefined, code: string | undefined): string | null =>
  (country && code ? ADMIN1_NAMES[country]?.[code] ?? null : null);

/** A place's name with its county when the index knows it: "Epureni, Vaslui" (Romania only, as in the search's rows),
 *  and the nearest town when another place of the county has the same name: "Epureni, near Bârlad, Vaslui". */
export function nameWithAdmin1(name: string, country?: string, admin1?: string, town?: string | null, lang: Lang = 'en'): string {
  const region = country === 'RO' ? admin1Name(country, admin1) : null;
  return [name, town ? `${NEAR_WORD[lang]} ${town}` : null, region && region !== name ? region : null].filter(Boolean).join(', ');
}

export interface TownRow { name: string; country: string; admin1: string; lat: number; lng: number; population: number; geonameid?: number | null }

const POP: Record<Lang, (n: string) => string> = { en: (n) => `pop. ${n}`, ro: (n) => `${n} locuitori` };
const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');
const coord = (r: TownRow, d: number) => `${Math.abs(r.lat).toFixed(d)}° ${r.lat < 0 ? 'S' : 'N'}, ${Math.abs(r.lng).toFixed(d)}° ${r.lng < 0 ? 'W' : 'E'}`;

/** Groups of indexes whose labels are equal. */
function repeats(labels: string[]): number[][] {
  const by = new Map<string, number[]>();
  labels.forEach((l, i) => { const k = l.toLowerCase(); by.set(k, [...(by.get(k) ?? []), i]); });
  return [...by.values()].filter((g) => g.length > 1);
}

/** The labels before any hint: the name, its county (Romania always, elsewhere when it repeats), the country. */
function baseLabels(rows: TownRow[]): string[] {
  const region = (r: TownRow) => admin1Name(r.country, r.admin1);
  // Romania: always the county; elsewhere the country alone at first
  const labels = rows.map((r) => (r.country === 'RO' && region(r) ? `${r.name}, ${region(r)}, ${r.country}` : `${r.name}, ${r.country}`));
  // elsewhere, the division when a label repeats and its name is known
  for (const g of repeats(labels)) for (const i of g) { const r = rows[i], a = region(r); if (r.country !== 'RO' && a) labels[i] = `${r.name}, ${a}, ${r.country}`; }
  return labels;
}

/** The rows that share their name and county with another row: the ones a nearest town would tell apart. */
export const clashingRows = (rows: TownRow[]): number[] => repeats(baseLabels(rows)).flat().sort((a, b) => a - b);

/** The labels of the search's rows, in their order; no two equal. `townOf(i)`: the nearest town of a clashing row, when
 *  known (core/near-town.ts); none, and the population or the coordinates tell the rows apart as before. */
export function townLabels(rows: TownRow[], lang: Lang, townOf?: (i: number) => string | null | undefined): string[] {
  const labels = baseLabels(rows);
  // repeated: the nearest town after the name; the population when each row of the group has its own, else the
  // coordinates when the rows still read the same
  for (const g of repeats(labels)) {
    for (const i of g) { const t = townOf?.(i); if (t) labels[i] = `${rows[i].name}, ${NEAR_WORD[lang]} ${t}${labels[i].slice(rows[i].name.length)}`; }
    const pops = g.map((i) => rows[i].population);
    const byPop = pops.every((p) => p > 0) && new Set(pops).size === pops.length;
    const still = new Set(g.map((i) => labels[i].toLowerCase())).size < g.length;
    for (const i of g) if (byPop || still) labels[i] = `${labels[i]} · ${byPop ? POP[lang](num(rows[i].population, lang)) : coord(rows[i], 2)}`;
  }
  for (const g of repeats(labels)) for (const i of g) labels[i] = `${labels[i].replace(/ · [^·]*$/, '')} · ${coord(rows[i], 4)}`;
  // the same point twice in the index: its GeoNames id, else its rank
  for (const g of repeats(labels)) g.forEach((i, k) => { labels[i] = `${labels[i]} · ${rows[i].geonameid ? `GeoNames ${rows[i].geonameid}` : `${k + 1}`}`; });
  return labels;
}
