// "The data shown / all the data" and the citation: the sentence, the scope line, BibTeX, the table chosen, the CSV with
// the mark and the citation under the last row, in both languages; no dash characters anywhere.
import { describe, expect, it } from 'vitest';
import { buildMark, citation, citedCsv, tableFor, type MarkSource } from './index';
import type { ListViewSpec } from '../module';

const OSM: MarkSource = { text: 'OpenStreetMap contributors', license: 'ODbL 1.0', tier: 'A' };
const B: MarkSource = { text: 'Population grid X', license: 'CC BY-NC 4.0', tier: 'B' };
const at = new Date('2026-11-20T18:30:00Z');
const spec: ListViewSpec = {
  caption: { en: 'Parks by neighbourhood', ro: 'Parcuri pe cartiere' },
  columns: [{ key: 'name', label: { en: 'Name', ro: 'Nume' } }, { key: 'ha', label: { en: 'Area (ha)', ro: 'Suprafață (ha)' } }, { key: 'empty', label: { en: 'Empty', ro: 'Gol' } }] as ListViewSpec['columns'],
  rows: [{ id: 'z', name: 'Zorilor', ha: 3.2 }, { id: 'm', name: 'Manastur', ha: 7.5 }, { id: 'g', name: 'Gheorgheni', ha: 12 }],
};
const DASH = /[\u2013\u2014]/;

describe('the citation', () => {
  it('names the table, the sources, the credit, the link and the date; the scope says shown or all', () => {
    const m = buildMark([OSM, B], { profile: 'public', lang: 'en' });
    const c = citation(m, { title: 'Parks by neighbourhood', url: 'https://example.org/?place=cluj-napoca', retrieved: at, scope: 'shown', rows: 2, total: 3, search: 'or' });
    expect(c.text).toBe('Parks by neighbourhood. Data: OpenStreetMap contributors (ODbL-1.0); Population grid X (CC-BY-NC-4.0, non-commercial). Map and processing: MapTheClouds. https://example.org/?place=cluj-napoca (retrieved 2026-11-20).');
    expect(c.lines[0]).toBe('Rows: the data shown, 2 of 3, search "or"; sorted as on the screen');
    expect(c.lines[1]).toBe(`Cite as: ${c.text}`);
    expect(citation(m, { title: 'T', url: null, retrieved: at, scope: 'all', rows: 3, total: 3 }).lines[0]).toBe('Rows: all the data, 3 rows, every column');
    expect(c.bibtex).toMatch(/^@misc\{maptheclouds2026parksbyneighbourhood,/);
    expect(c.bibtex).toContain('author = {{MapTheClouds}}');
    expect(c.bibtex).toContain('url = {https://example.org/?place=cluj-napoca}');
    expect([c.text, ...c.lines, c.bibtex].join(' ')).not.toMatch(DASH);
  });
  it('in Romanian, and without a link or a source', () => {
    const m = buildMark([], { profile: 'public', lang: 'ro' });
    const c = citation(m, { title: 'Parcuri pe cartiere', url: null, retrieved: at, scope: 'shown', rows: 1, total: 3 });
    expect(c.text).toBe('Parcuri pe cartiere. Date: nespecificate. Harta și prelucrarea: MapTheClouds. (accesat 2026-11-20).');
    expect(c.lines[0]).toBe('Rânduri: datele afișate, 1 din 3; ordinea de pe ecran');
    expect(c.bibtex).not.toContain('url =');
  });
});

describe('the table and the file', () => {
  it('shown = the rows and columns given; all = the whole spec', () => {
    const shown = tableFor(spec, 'shown', { rows: [spec.rows[2], spec.rows[0]], columns: spec.columns.slice(0, 2) });
    expect(shown.rows.map((r) => r.name)).toEqual(['Gheorgheni', 'Zorilor']);
    expect(shown.columns).toHaveLength(2);
    expect(tableFor(spec, 'all', { rows: [], columns: [] })).toBe(spec);
  });
  it('the CSV: the rows untouched, then the mark and the citation as comment lines', () => {
    const m = buildMark([OSM, B], { profile: 'public', lang: 'en' });
    const c = citation(m, { title: 'Parks', url: 'u', retrieved: at, scope: 'all', rows: 3, total: 3 });
    const csv = citedCsv(spec, m, c);
    const lines = csv.trimEnd().split('\n');
    expect(lines[0]).toBe('"Name","Area (ha)","Empty"');
    expect(lines.slice(1, 4)).toEqual(['"Zorilor","3.2",""', '"Manastur","7.5",""', '"Gheorgheni","12",""']);
    expect(lines.slice(4)).toEqual([...m.lines, ...c.lines].map((l) => `# ${l}`));
    expect(lines).toContain('# Non-commercial data');
    expect(citedCsv(spec, m, c, '\r\n')).toContain('"Zorilor","3.2",""\r\n');
  });
});
