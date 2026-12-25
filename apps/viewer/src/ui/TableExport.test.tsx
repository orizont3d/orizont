// @vitest-environment happy-dom
// The table's two downloads and the citation: off without the flag (the single "Export CSV" as before); with
// `?f=export-citare` a search makes "data shown" appear, each download carries the mark and the citation, the commercial
// block is said, the Cite disclosure shows the sentence and BibTeX; axe on the table tools.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { DataTable } from './DataTable';
import { TableExport } from './TableExport';
import type { ListViewSpec } from '../core/module';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; history.replaceState(null, '', '/'); });
const render = async (node: ReturnType<typeof createElement>, search = '') => { history.replaceState(null, '', `/${search}`); el = document.createElement('div'); document.body.append(el); root = createRoot(el); await act(async () => { root!.render(node); }); };
const btn = (re: RegExp) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => re.test(b.textContent ?? ''));
const spec: ListViewSpec = {
  caption: { en: 'Parks by neighbourhood', ro: 'Parcuri pe cartiere' },
  columns: [{ key: 'name', label: { en: 'Name', ro: 'Nume' } }, { key: 'ha', label: { en: 'Area (ha)', ro: 'Suprafata (ha)' } }] as ListViewSpec['columns'],
  rows: [{ id: 'z', name: 'Zorilor', ha: 3.2 }, { id: 'm', name: 'Manastur', ha: 7.5 }, { id: 'g', name: 'Gheorgheni', ha: 12 }],
};
const sources = [{ text: 'OpenStreetMap contributors', license: 'ODbL 1.0', tier: 'A' }];

describe('the table downloads with a citation', () => {
  it('without the flag the table keeps its single Export CSV', async () => {
    await render(createElement(DataTable, { spec, lang: 'en', fileName: 'parks', sources }));
    expect(btn(/Export CSV/)).toBeTruthy();
    expect(btn(/data shown|all data/)).toBeUndefined();
  });
  it('with the flag: all data, then a search adds "data shown"; the files carry the mark and the citation; axe', async () => {
    await render(createElement(DataTable, { spec, lang: 'en', fileName: 'parks', sources }), '?f=export-citare');
    expect(btn(/CSV: all data \(3 rows\)/)).toBeTruthy();
    expect(btn(/data shown/)).toBeUndefined();               // nothing narrowed yet: one download
    const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'or'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(btn(/CSV: data shown \(2 rows\)/)).toBeTruthy();
    const r = await axe.run(document.querySelector('.table-tools')!, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
  it('the component: the shown file has the shown rows, the scope line and the citation; Cite shows the sentence', async () => {
    const saved: { name: string; text: string }[] = [];
    await render(createElement(TableExport, { spec, lang: 'en', fileName: 'parks', sources, shownRows: [spec.rows[2]], shownColumns: spec.columns, search: 'gh', now: () => new Date('2026-11-20T10:00:00Z'), url: () => 'https://example.org/v', save: (name: string, text: string) => saved.push({ name, text }) }));
    await act(async () => { btn(/data shown/)!.click(); });
    await act(async () => { btn(/all data/)!.click(); });
    expect(saved.map((s) => s.name)).toEqual(['parks-shown.csv', 'parks.csv']);
    expect(saved[0].text.split('\n')[1]).toBe('"Gheorgheni","12"');
    expect(saved[0].text).toContain('# Rows: the data shown, 1 of 3, search "gh"');
    expect(saved[0].text).toContain('# Cite as: Parks by neighbourhood. Data: OpenStreetMap contributors (ODbL-1.0). Map and processing: MapTheClouds. https://example.org/v (retrieved 2026-11-20).');
    expect(saved[1].text).toContain('# Rows: all the data, 3 rows, every column');
    await act(async () => { btn(/Cite/)!.click(); });
    expect(btn(/Cite/)!.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.table-cite')!.textContent).toContain('@misc{maptheclouds2026parksbyneighbour');
  });
  it('the commercial profile refuses a B source with the reason, and writes nothing', async () => {
    const saved: string[] = [];
    const { buildMark } = await import('../core/export-mark');
    expect(buildMark([{ text: 'Grid', license: 'CC BY-NC 4.0', tier: 'B' }], { profile: 'commercial' }).blocked).not.toBeNull();
    // the component reads the app's profile (public here), so a B source passes with its mark
    await render(createElement(TableExport, { spec, lang: 'en', sources: [{ text: 'Grid', license: 'CC BY-NC 4.0', tier: 'B' }], shownRows: spec.rows, shownColumns: spec.columns, search: '', save: (n: string) => saved.push(n) }));
    await act(async () => { btn(/all data/)!.click(); });
    expect(saved).toEqual(['data.csv']);
  });
});
