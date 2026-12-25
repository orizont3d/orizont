// "The data shown / all the data" with a citation, as Datawrapper's and Our World in Data's downloads: a table is exported
// either as the person sees it (the rows left by the search, in the order of the sort, the columns that hold something) or
// whole (every row, every column, the original order), and the file says which, how many rows of how many, and how to cite
// it (the sources of the mark, the map and processing credit, the link of the view, the date it was retrieved). Pure.
import { toCsv } from '../csv';
import type { ListViewSpec } from '../module';
import type { ExportMark } from './types';

export type DataScope = 'shown' | 'all';

export interface CiteInput {
  title: string;
  /** The link of the view (the page's URL); null when there is none (a test, a file opened offline). */
  url: string | null;
  retrieved: Date;
  scope: DataScope;
  rows: number;
  total: number;
  /** The search that narrowed the rows, when there is one. */
  search?: string | null;
}

export interface Citation {
  /** One sentence to paste under a chart or in a text. */
  text: string;
  /** For a CSV footer / a sidecar: the scope line and "Cite as: ...". */
  lines: string[];
  bibtex: string;
}

export const CREDIT = 'MapTheClouds';
const T = {
  en: {
    data: 'Data', made: 'Map and processing', retrieved: 'retrieved', cite: 'Cite as',
    shown: (n: number, t: number, s?: string | null) => `Rows: the data shown, ${n} of ${t}${s ? `, search "${s}"` : ''}; sorted as on the screen`,
    all: (t: number) => `Rows: all the data, ${t} rows, every column`,
  },
  ro: {
    data: 'Date', made: 'Harta și prelucrarea', retrieved: 'accesat', cite: 'Citare',
    shown: (n: number, t: number, s?: string | null) => `Rânduri: datele afișate, ${n} din ${t}${s ? `, căutarea "${s}"` : ''}; ordinea de pe ecran`,
    all: (t: number) => `Rânduri: toate datele, ${t} rânduri, toate coloanele`,
  },
} as const;

const day = (d: Date) => d.toISOString().slice(0, 10);
/** The sources with their licenses (a citation carries the license, the credit line of a picture does not). */
function sourcesOf(mark: ExportMark): string {
  const nc = mark.lang === 'ro' ? 'necomercial' : 'non-commercial';
  const rows = mark.sheet.rows.filter((r) => r.visible && r.source);
  if (!rows.length) return mark.creditLine.replace(/^(Sources|Surse):\s*/i, '');
  return rows.map((r) => { const lic = r.licence.spdx ?? r.licence.written; const extra = [lic, r.nonCommercial ? nc : null].filter(Boolean).join(', '); return `${r.source}${extra ? ` (${extra})` : ''}`; }).join('; ');
}
const bib = (s: string) => s.replace(/[{}\\]/g, '');

export function citation(mark: ExportMark, c: CiteInput): Citation {
  const t = T[mark.lang];
  const text = `${c.title.trim().replace(/\.$/, '')}. ${t.data}: ${sourcesOf(mark)}. ${t.made}: ${CREDIT}.${c.url ? ` ${c.url}` : ''} (${t.retrieved} ${day(c.retrieved)}).`;
  const scope = c.scope === 'shown' ? t.shown(c.rows, c.total, c.search?.trim() || null) : t.all(c.total);
  const key = `${CREDIT.toLowerCase()}${c.retrieved.getUTCFullYear()}${c.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20)}`;
  const bibtex = [`@misc{${key},`, `  title = {${bib(c.title.trim())}},`, `  author = {{${CREDIT}}},`, `  year = {${c.retrieved.getUTCFullYear()}},`, ...(c.url ? [`  url = {${c.url}},`] : []), `  note = {${bib(`${t.data}: ${sourcesOf(mark)}. ${t.retrieved} ${day(c.retrieved)}`)}}`, '}'].join('\n');
  return { text, lines: [scope, `${t.cite}: ${text}`], bibtex };
}

/** The table to write: `shown` = the rows given (searched, sorted) and the columns given (the ones that hold something);
 *  `all` = every row of the spec in its own order and every column. */
export function tableFor(spec: ListViewSpec, scope: DataScope, shown: { rows: ListViewSpec['rows']; columns: ListViewSpec['columns'] }): ListViewSpec {
  return scope === 'shown' ? { ...spec, rows: shown.rows, columns: shown.columns } : spec;
}

/** The CSV with its mark (the sources, the stamp, the notices) and the citation lines under the last row, as comment lines. */
export function citedCsv(spec: ListViewSpec, mark: ExportMark, cite: Citation, eol: '\n' | '\r\n' = '\n'): string {
  const csv = toCsv(spec).replace(/\n/g, eol);
  return csv + eol + [...mark.lines, ...cite.lines].map((l) => `# ${l.replace(/[\r\n]+/g, ' ')}`).join(eol) + eol;
}
