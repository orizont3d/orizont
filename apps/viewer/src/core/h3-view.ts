// The words of the H3 figures panel: from what the reader found (core/h3-figures.ts) to sections of rows, sentences and the
// table of neighbouring cells. PURE: no fetch, no DOM. The panel (ui/H3Figures.tsx) only draws it, so a test can hold every
// sentence. The figures are TEXT (a visitor with a screen reader gets the same as one who sees the hexagon); the table of the
// cells round the clicked one is the list alternative of the hexagons on the map.
import { buildingLines, cellLine, figureRows, km2Text, NOT_IN_DATA, METRIC_BY_KEY, type FigureRow, type LocalValue } from './h3-metrics';
import { CELL_KM2 } from './h3-metrics';
import type { H3Area, H3Cell, H3Point } from './h3-figures';
import type { Lang } from './types';

export interface FigureSection { id: string; title: string; cell: string; rows: FigureRow[]; lines: string[] }
export interface NeighbourTable { caption: string; head: string[]; rows: { cells: string[]; centre: boolean }[]; note: string }
export interface H3View {
  /** One sentence on the state of the whole panel: what was read, or why there is nothing. */
  message: string;
  /** The status as a word, for the live region and for tests. */
  status: H3Point['status'] | 'loading';
  sections: FigureSection[];
  neighbours: NeighbourTable | null;
}

const T = {
  en: {
    title: 'Figures for this point', area: 'Figures for the area', loading: 'Reading the figures for this point...',
    off: 'Not in data: the files of figures are not set up for this build.',
    unreachable: 'Not in data: the files of figures could not be read just now.',
    noLand: 'Not in data: no land cell here (open ocean, or outside the data). No figures on land for this point.',
    cellTitle: (res: number, km2: string) => `The cell that holds the point (about ${km2} km2, H3 resolution ${res})`,
    smallTitle: (km2: string) => `A smaller cell, round the point (about ${km2} km2)`,
    coarse: 'Nobody lives here and no building stands here in these sources, so only the surrounding cell of land is shown.',
    smallNone: '',
    notStored: 'Not stored: no people and no buildings in these sources',
    centre: 'This cell', cell: 'Cell', people: 'People (model)', built: 'Built-up surface', bld: 'Buildings, Overture', osm: 'Buildings, OpenStreetMap',
    tableCaption: (res: number) => `The cells round the one you picked (H3 resolution ${res}), as a list`,
    tableNote: 'A cell that is not stored has no people and no buildings in these sources; a cell that cannot be read says "not in data".',
    areaTitle: (name: string) => `${name}: figures for the whole area`,
    areaSum: (n: number, res: number, km2: string) => `Added up over ${n} cells (H3 resolution ${res}, about ${km2} km2 each), whose centers are inside the boundary: the edge is approximate.`,
    areaInhabited: 'Land shares are the mean of the cells that hold people or buildings, not of the whole area.',
    areaStored: 'Trees, stops, streets and places are added up over the cells the file stores, which are the cells with people, built-up surface or a building: outside them they are not counted, not zero.',
    areaMissing: (n: number) => `${n} tile${n === 1 ? '' : 's'} of the area have no data: left out, not counted as zero.`,
    tooLarge: 'The area is too large to add up in the browser: use the figures of the cell.', tooSmall: 'The area is smaller than one cell: use the figures of the cell.',
    areaNone: 'Not in data: no figures for this area.',
  },
  ro: {
    title: 'Cifre pentru acest punct', area: 'Cifre pentru zonă', loading: 'Citesc cifrele pentru acest punct...',
    off: 'Nu e în date: fișierele cu cifre nu sunt configurate în această versiune.',
    unreachable: 'Nu e în date: fișierele cu cifre nu au putut fi citite acum.',
    noLand: 'Nu e în date: nicio celulă de uscat aici (ocean deschis sau în afara datelor). Nicio cifră pe uscat pentru acest punct.',
    cellTitle: (res: number, km2: string) => `Celula care conține punctul (aproximativ ${km2} km2, H3 rezoluția ${res})`,
    smallTitle: (km2: string) => `O celulă mai mică, în jurul punctului (aproximativ ${km2} km2)`,
    coarse: 'Aici nu locuiește nimeni și nu stă nicio clădire în aceste surse, deci se arată doar celula de uscat din jur.',
    smallNone: '',
    notStored: 'Nestocată: nicio persoană și nicio clădire în aceste surse',
    centre: 'Această celulă', cell: 'Celula', people: 'Locuitori (model)', built: 'Suprafață construită', bld: 'Clădiri, Overture', osm: 'Clădiri, OpenStreetMap',
    tableCaption: (res: number) => `Celulele din jurul celei alese (H3 rezoluția ${res}), ca listă`,
    tableNote: 'O celulă nestocată nu are nicio persoană și nicio clădire în aceste surse; o celulă care nu poate fi citită spune "nu e în date".',
    areaTitle: (name: string) => `${name}: cifre pentru toată zona`,
    areaSum: (n: number, res: number, km2: string) => `Adunate pe ${n} celule (H3 rezoluția ${res}, aproximativ ${km2} km2 fiecare), cu centrul în interiorul limitei: marginea e aproximativă.`,
    areaInhabited: 'Ponderile terenului sunt media celulelor cu locuitori sau clădiri, nu a întregii zone.',
    areaStored: 'Copacii, stațiile, străzile și locurile sunt adunate pe celulele pe care fișierul le păstrează, adică cele cu locuitori, suprafață construită sau o clădire: în afara lor nu sunt numărate, nu sunt zero.',
    areaMissing: (n: number) => `${n} dală${n === 1 ? '' : 'e'} din zonă nu au date: lăsate deoparte, nu numărate ca zero.`,
    tooLarge: 'Zona e prea mare ca să fie adunată în browser: folosește cifrele celulei.', tooSmall: 'Zona e mai mică decât o celulă: folosește cifrele celulei.',
    areaNone: 'Nu e în date: nicio cifră pentru această zonă.',
  },
} as const;
export const H3_TEXT = T;

/** Rows for the smaller cell: the metrics that mean something at 0.1 km2 (not the land cover of a few streets). */
const SMALL_KEYS = ['bs_pct', 'bh_dm', 'age_med', 'pop', 'osm_bld', 'osm_bld_h', 'ov_bld', 'ov_bld_h', 'osm_tree', 'pt_stop', 'pt_line_m', 'road_m', 'poi'];

function sectionOf(id: string, title: string, values: H3Cell['values'], res: number, lang: Lang, local?: Record<string, LocalValue>, only?: string[]): FigureSection {
  const rows = figureRows(values, { lang, context: { kind: 'cell', res }, ...(local ? { local } : {}) }, only ? Object.keys(METRIC_BY_KEY).filter((k) => !only.includes(k)) : []);
  const b = buildingLines(values, lang);
  return { id, title, cell: cellLine({ kind: 'cell', res }, lang), rows, lines: [b.completeness, b.heights].filter((x): x is string => !!x) };
}

const pct = (v: number | null | undefined, lang: Lang) => (v === null || v === undefined ? NOT_IN_DATA[lang] : `${v} %`);
const cnt = (v: number | null | undefined, lang: Lang) => (v === null || v === undefined ? NOT_IN_DATA[lang] : v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US'));

function neighbourTable(p: H3Point, lang: Lang): NeighbourTable | null {
  const main = p.main;
  if (!main) return null;
  const t = T[lang];
  const cells = [main, ...p.neighbours];
  const line = (c: H3Cell, centre: boolean) => {
    const stored = c.present.ccby || c.present.odbl;
    const dead = !stored && (c.files.ccby === 'error' || c.files.odbl === 'error' || c.files.ccby === 'no-tile' || c.files.odbl === 'no-tile' || (c.files.ccby === 'off' && c.files.odbl === 'off'));
    const id = `${c.id.slice(0, 4)}...${c.id.slice(-4)}`;
    const label = centre ? `${id} (${t.centre})` : id;
    if (!stored) return { centre, cells: [label, ...(dead ? [NOT_IN_DATA[lang], NOT_IN_DATA[lang], NOT_IN_DATA[lang], NOT_IN_DATA[lang]] : [t.notStored, '', '', ''])] };
    const pop = c.values.pop;
    return { centre, cells: [label, cnt(pop, lang), pct(c.values.bs_pct, lang), cnt(c.values.ov_bld, lang), cnt(c.values.osm_bld, lang)] };
  };
  return { caption: t.tableCaption(main.res), head: [t.cell, t.people, t.built, t.bld, t.osm], rows: cells.map((c, i) => line(c, i === 0)), note: t.tableNote };
}

/** The panel of a point: the cell that holds it (res 8, else the land cell round it at res 7), a smaller cell (res 9) when a file holds it. */
export function pointView(p: H3Point, lang: Lang, local?: Record<string, LocalValue>): H3View {
  const t = T[lang];
  if (p.status === 'off') return { message: t.off, status: 'off', sections: [], neighbours: null };
  if (p.status === 'unreachable') return { message: t.unreachable, status: 'unreachable', sections: [], neighbours: null };
  if (p.status === 'no-land' || !p.main) return { message: t.noLand, status: 'no-land', sections: [], neighbours: null };
  const sections: FigureSection[] = [sectionOf('cell', t.cellTitle(p.main.res, km2Text(CELL_KM2[p.main.res], lang)), p.main.values, p.main.res, lang, local)];
  if (p.small) sections.push(sectionOf('small', t.smallTitle(km2Text(CELL_KM2[9], lang)), p.small.values, 9, lang, undefined, SMALL_KEYS));
  return { message: p.main.res === 8 ? '' : t.coarse, status: 'ok', sections, neighbours: neighbourTable(p, lang) };
}

/** The panel of an area (a UAT): sums and means over its cells, with how they were made said in sentences. */
export function areaView(name: string, a: H3Area, lang: Lang): H3View {
  const t = T[lang];
  const none = (message: string): H3View => ({ message, status: 'no-land', sections: [], neighbours: null });
  if (a.status === 'too-large') return none(t.tooLarge);
  if (a.status === 'too-small') return none(t.tooSmall);
  if (a.status !== 'ok') return none(t.areaNone);
  const rows = figureRows(a.values, { lang, context: { kind: 'cells', res: a.res, cells: a.cells }, area: true });
  const b = buildingLines(a.values, lang);
  const lines = [t.areaSum(a.cells, a.res, km2Text(CELL_KM2[a.res], lang)), a.sharesOverInhabitedOnly ? t.areaInhabited : '', a.sharesOverInhabitedOnly ? t.areaStored : '', a.tilesMissing ? t.areaMissing(a.tilesMissing) : '', b.completeness ?? '', b.heights ?? ''].filter(Boolean);
  return { message: '', status: 'ok', sections: [{ id: 'area', title: t.areaTitle(name), cell: cellLine({ kind: 'cells', res: a.res, cells: a.cells }, lang), rows, lines }], neighbours: null };
}
