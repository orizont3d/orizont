// What each column of the two H3 files means to a visitor, and the rows the figures panel shows. PURE: values in,
// words out. Every figure is shown with four things next to it: its short source and year, the size of the cell it
// comes from, its step (mapped / global / model), and its licence. A missing value is "not in data", never 0: the
// file's 255 / 65535 / 4294967295 reach this module as null (core/h3a1.ts valueAt), and 0 is only ever a real zero.
//   - the population is a MODEL (GHS-POP): it says so, and that it may underestimate areas built after 2020;
//   - the population of a res-9 cell under 50 people is not shown (a cell of about 0.1 km2 is a few streets);
//   - the building counts say when OpenStreetMap holds under half of what Overture lists (the OSM map is incomplete),
//     and how many of the buildings have a height known (not guessed).
import { TREAPTA_LABEL } from './layer-cascade/resolve';
import type { Lang } from './types';

export type H3Tier = 'mapped' | 'global' | 'modeled';
export type H3File = 'ccby' | 'odbl';
export type MetricKind = 'share' | 'count' | 'meters' | 'epoch' | 'length';
export type MetricGroup = 'land' | 'built' | 'people' | 'buildings' | 'around';
type T = Record<Lang, string>;

export interface Metric {
  /** What a count counts, for the words after the number ("trees", "stops"). */
  unit?: T;
  key: string; file: H3File; group: MetricGroup; kind: MetricKind;
  label: T; source: T; year: string; licence: string; tier: Exclude<H3Tier, 'mapped'>;
  note?: T;
}

/** Average area of an H3 cell by resolution, km2 (CITED: https://h3geo.org/docs/core-library/restable/). */
export const CELL_KM2: Record<number, number> = { 6: 36.129062164, 7: 5.161293360, 8: 0.737327598, 9: 0.105332513 };
/** Below this a res-9 population is not shown. */
export const MIN_POP_RES9 = 50;
/** OpenStreetMap is called incomplete when it holds under this share of Overture's count. */
export const OSM_INCOMPLETE_BELOW = 0.5;

const WC: Pick<Metric, 'file' | 'source' | 'year' | 'licence' | 'tier' | 'kind'> = { file: 'ccby', source: { en: 'ESA WorldCover', ro: 'ESA WorldCover' }, year: '2021', licence: 'CC BY 4.0', tier: 'global', kind: 'share' };
const GHS = (name: string, year: string, tier: Metric['tier'], kind: MetricKind): Pick<Metric, 'file' | 'source' | 'year' | 'licence' | 'tier' | 'kind'> =>
  ({ file: 'ccby', source: { en: name, ro: name }, year, licence: 'CC BY 4.0', tier, kind });
const OSM: Pick<Metric, 'file' | 'source' | 'year' | 'licence' | 'tier' | 'kind'> = { file: 'odbl', source: { en: 'OpenStreetMap', ro: 'OpenStreetMap' }, year: '2026-10', licence: 'ODbL 1.0', tier: 'global', kind: 'count' };
const OVT: Pick<Metric, 'file' | 'source' | 'year' | 'licence' | 'tier' | 'kind'> = { file: 'odbl', source: { en: 'Overture Maps buildings', ro: 'Overture Maps, clădiri' }, year: '2026-11', licence: 'ODbL 1.0', tier: 'global', kind: 'count' };

const OVB = (name: string, nameRo: string): Pick<Metric, 'file' | 'source' | 'year' | 'licence' | 'tier'> => ({ file: 'odbl', source: { en: name, ro: nameRo }, year: '2026-11', licence: 'ODbL 1.0', tier: 'global' });

/** The columns of the contract, in the order the panel shows them. */
export const METRICS: Metric[] = [
  { key: 'tree', group: 'land', label: { en: 'Tree cover', ro: 'Acoperire cu arbori' }, ...WC },
  { key: 'green', group: 'land', label: { en: 'Shrubs, grass and wetland', ro: 'Arbuști, iarbă și zone umede' }, ...WC },
  { key: 'crop', group: 'land', label: { en: 'Cropland', ro: 'Terenuri agricole' }, ...WC },
  { key: 'built', group: 'land', label: { en: 'Built-up land (land cover)', ro: 'Teren construit (acoperire)' }, ...WC },
  { key: 'bare', group: 'land', label: { en: 'Bare ground, sand and rock', ro: 'Sol gol, nisip și rocă' }, ...WC },
  { key: 'water', group: 'land', label: { en: 'Water', ro: 'Apă' }, ...WC },
  { key: 'canopy', group: 'land', label: { en: 'Canopy above 2 m (1 m model)', ro: 'Coronament peste 2 m (model la 1 m)' }, file: 'ccby', kind: 'share', source: { en: 'Meta / WRI canopy height', ro: 'Meta / WRI, înălțimea coronamentului' }, year: '2024', licence: 'CC BY 4.0', tier: 'modeled',
    note: { en: 'Cut for a few cities only.', ro: 'Decupat doar pentru câteva orașe.' } },
  { key: 'bs_pct', group: 'built', label: { en: 'Built-up surface', ro: 'Suprafață construită' }, ...GHS('GHSL GHS-BUILT-S', '2020', 'global', 'share') },
  { key: 'bh_dm', group: 'built', label: { en: 'Average building height', ro: 'Înălțimea medie a clădirilor' }, ...GHS('GHSL GHS-BUILT-H', '2018', 'modeled', 'meters'),
    note: { en: 'A model of the average height, not a measured one.', ro: 'Un model al înălțimii medii, nu o măsurătoare.' } },
  { key: 'age_med', group: 'built', label: { en: 'Median construction epoch', ro: 'Epoca mediană a construcției' }, ...GHS('GHSL GHS-AGE', '2025', 'modeled', 'epoch') },
  { key: 'pop', group: 'people', label: { en: 'People living here', ro: 'Locuitori' }, ...GHS('GHSL GHS-POP', '2025', 'modeled', 'count'),
    note: { en: 'Model, may underestimate areas built after 2020.', ro: 'Model, poate subestima zonele construite după 2020.' } },
  { key: 'osm_bld', group: 'buildings', label: { en: 'Buildings in OpenStreetMap', ro: 'Clădiri în OpenStreetMap' }, ...OSM },
  { key: 'osm_bld_h', group: 'buildings', label: { en: 'of which with a height or levels', ro: 'din care cu înălțime sau etaje' }, ...OSM },
  { key: 'ov_bld', group: 'buildings', label: { en: 'Buildings in Overture Maps', ro: 'Clădiri în Overture Maps' }, ...OVT },
  { key: 'ov_bld_h', group: 'buildings', label: { en: 'of which with a known height', ro: 'din care cu înălțime cunoscută' }, ...OVT },
  // the columns of the second build (tools/catalog/global-data/attribution.json > columns): a file without them gives "not in data"
  { key: 'osm_tree', group: 'around', kind: 'count', unit: { en: 'trees', ro: 'copaci' }, label: { en: 'Trees mapped in OpenStreetMap', ro: 'Copaci cartați în OpenStreetMap' }, ...OVB('OpenStreetMap, via Overture Maps base', 'OpenStreetMap, prin Overture Maps (baza)'),
    note: { en: 'Only the trees someone mapped one by one, not the tree cover.', ro: 'Doar copacii cartați unul câte unul, nu acoperirea cu arbori.' } },
  { key: 'pt_stop', group: 'around', kind: 'count', unit: { en: 'stops', ro: 'stații' }, label: { en: 'Public transport stops', ro: 'Stații de transport public' }, ...OVB('OpenStreetMap, via Overture Maps base', 'OpenStreetMap, prin Overture Maps (baza)') },
  { key: 'pt_line_m', group: 'around', kind: 'length', label: { en: 'Public transport lines (length)', ro: 'Linii de transport public (lungime)' }, ...OVB('Overture Maps transportation', 'Overture Maps, transport') },
  { key: 'road_m', group: 'around', kind: 'length', label: { en: 'Streets and roads (length)', ro: 'Străzi și drumuri (lungime)' }, ...OVB('Overture Maps transportation (TomTom, OpenStreetMap)', 'Overture Maps, transport (TomTom, OpenStreetMap)') },
  { key: 'poi', group: 'around', kind: 'count', unit: { en: 'places', ro: 'locuri' }, label: { en: 'Places (shops, services, sights)', ro: 'Locuri (magazine, servicii, obiective)' }, ...OVB('Overture Maps places', 'Overture Maps, locuri'), licence: 'CDLA Permissive 2.0 / ODbL 1.0 (a count)',
    note: { en: 'Places come from several providers and can be incomplete or out of date.', ro: 'Locurile vin de la mai mulți furnizori și pot fi incomplete sau depășite.' } },
];
export const METRIC_BY_KEY: Record<string, Metric> = Object.fromEntries(METRICS.map((m) => [m.key, m]));
export const COLUMNS_OF: Record<H3File, string[]> = { ccby: METRICS.filter((m) => m.file === 'ccby').map((m) => m.key), odbl: METRICS.filter((m) => m.file === 'odbl').map((m) => m.key) };

/** GHS-AGE codes 1 to 10 are the epochs 1975 to 2020 (code n = 1970 + 5n); 0 is "no built-up cell", a real value. */
export const epochYear = (code: number): number | null => (Number.isInteger(code) && code >= 1 && code <= 10 ? 1970 + 5 * code : null);

export const NOT_IN_DATA: T = { en: 'not in data', ro: 'nu e în date' };
const num = (v: number, lang: Lang, digits = 0) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const km2Text = (km2: number, lang: Lang) => num(km2, lang, km2 < 10 ? (km2 < 1 ? 2 : 1) : 0);

export interface CellContext {
  kind: 'cell' | 'cells';
  /** H3 resolution of the cell(s). */
  res: number;
  /** For a sum over an area: the number of cells it is made of. */
  cells?: number;
}
/** "cell of about 0.74 km2 (H3 resolution 8)" / "sum over 120 cells of about 0.74 km2 each (H3 resolution 8)". */
export function cellLine(c: CellContext, lang: Lang): string {
  const a = km2Text(CELL_KM2[c.res] ?? NaN, lang);
  if (c.kind === 'cell') return lang === 'ro' ? `celulă de aproximativ ${a} km2 (H3, rezoluția ${c.res})` : `cell of about ${a} km2 (H3 resolution ${c.res})`;
  return lang === 'ro' ? `pe ${c.cells ?? 0} celule de aproximativ ${a} km2 fiecare (H3, rezoluția ${c.res})` : `over ${c.cells ?? 0} cells of about ${a} km2 each (H3 resolution ${c.res})`;
}

/** A value of a local source (a place's own data) that wins over the global one: the cascade's first step. */
export interface LocalValue { value: number; source: string; year?: string; licence?: string }
export type Values = Record<string, number | null | undefined>;

export interface FigureRow {
  key: string; group: MetricGroup;
  label: string;
  /** The figure as shown: a number with its unit, or "not in data". */
  value: string;
  /** true when the file holds a value (a real 0 is known); false = "not in data". */
  known: boolean;
  source: string; year: string; licence: string;
  tier: H3Tier; tierLabel: string;
  cell: string;
  note: string | null;
}

export interface RowOptions {
  lang: Lang;
  context: CellContext;
  /** Overrides from a place's own data: tier "mapped", with its own source. Cascade: local -> global -> not in data. */
  local?: Record<string, LocalValue>;
  /** An area sum or mean (true) or the value of one cell (false). Changes the population rule and the words. */
  area?: boolean;
}

/** The text of one value by the kind of the metric. */
function valueText(m: Metric, v: number, o: RowOptions): string {
  const { lang } = o;
  if (m.kind === 'share') return `${num(v, lang, Number.isInteger(v) ? 0 : 1)} %`;
  if (m.kind === 'meters') return `${num(v / 10, lang, 1)} m`;
  if (m.kind === 'length') return v >= 1000 ? `${num(v / 1000, lang, 1)} km` : `${num(v, lang)} m`;
  if (m.kind === 'epoch') {
    if (v === 0) return lang === 'ro' ? 'nicio celulă construită' : 'no built-up cell';
    const y = epochYear(v);
    return y === null ? NOT_IN_DATA[lang] : lang === 'ro' ? `construit până în ${y}` : `built by ${y}`;
  }
  if (m.key === 'pop' && !o.area && o.context.res === 9 && v < MIN_POP_RES9) {
    return lang === 'ro' ? `sub ${MIN_POP_RES9} de locuitori (nu se arată la această mărime de celulă)` : `under ${MIN_POP_RES9} people (not shown at this cell size)`;
  }
  if (m.key === 'pop' && o.area) return lang === 'ro' ? `aproximativ ${num(v, lang)}` : `about ${num(v, lang)}`;
  return m.unit ? `${num(v, lang)} ${m.unit[lang]}` : num(v, lang);
}

/** The rows of one cell (or one area): every metric of the contract, in order, each with its source, year, cell size,
 *  step and licence. A metric with no value, and no local one, is "not in data". Keys in `skip` are left out. */
export function figureRows(values: Values, o: RowOptions, skip: readonly string[] = []): FigureRow[] {
  const cell = cellLine(o.context, o.lang);
  return METRICS.filter((m) => !skip.includes(m.key)).map((m): FigureRow => {
    const loc = o.local?.[m.key];
    const g = values[m.key];
    const known = loc !== undefined || (g !== null && g !== undefined && Number.isFinite(g));
    const v = loc ? loc.value : (g as number);
    const tier: H3Tier = loc ? 'mapped' : m.tier;
    const note = !loc && m.note ? m.note[o.lang] : null;
    return {
      key: m.key, group: m.group, label: m.label[o.lang],
      value: known ? valueText(m, v, o) : NOT_IN_DATA[o.lang], known,
      source: loc ? loc.source : m.source[o.lang], year: loc ? (loc.year ?? '') : m.year, licence: loc ? (loc.licence ?? '') : m.licence,
      tier, tierLabel: TREAPTA_LABEL[tier][o.lang], cell, note,
    };
  });
}

/** The sentences under the figures: building completeness and the share of heights known. null when the counts are not known. */
export function buildingLines(values: Values, lang: Lang): { completeness: string | null; heights: string | null; osmIncomplete: boolean } {
  const osm = values.osm_bld, ov = values.ov_bld;
  const known = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
  let completeness: string | null = null, osmIncomplete = false;
  if (known(osm) && known(ov) && ov > 0 && osm < ov * OSM_INCOMPLETE_BELOW) {
    osmIncomplete = true;
    completeness = lang === 'ro'
      ? `Harta OpenStreetMap e incompletă aici: ${num(osm, lang)} clădiri cartate, față de ${num(ov, lang)} în Overture (din imagini, ODbL).`
      : `The OpenStreetMap map is incomplete here: ${num(osm, lang)} buildings mapped, against ${num(ov, lang)} in Overture (from imagery, ODbL).`;
  }
  let heights: string | null = null;
  const ovh = values.ov_bld_h;
  if (known(ov) && ov > 0 && known(ovh)) {
    const pct = Math.round((ovh / ov) * 100);
    heights = lang === 'ro' ? `Înălțime cunoscută pentru ${pct} % dintre clădiri (Overture).` : `Height known for ${pct} % of the buildings (Overture).`;
  }
  return { completeness, heights, osmIncomplete };
}
