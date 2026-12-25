// The public power data carries no voltage, so the energy module draws and lists the lines by their OSM kind (line,
// cable, minor line) and never reads `kv`.
import { describe, expect, it } from 'vitest';
import energie, { powerLegend } from '../../../../modules/energie/index.ts';

const theme = { mode: 'dark', palette: { bg: '#040e14' } } as never;
const layers = (energie as unknown as { layers: (t: unknown) => { id: string; paint?: Record<string, unknown> }[] }).layers(theme);

describe('the energy module: width by kind, no voltage', () => {
  it('no layer reads kv', () => { expect(JSON.stringify(layers)).not.toMatch(/"kv"/); });
  it('the halo and the line: line thicker than cable, cable thicker than the rest', () => {
    for (const [id, w] of [['energie-halo', [10, 7, 4]], ['energie', [2, 1.4, 0.8]]] as const) {
      expect(layers.find((l) => l.id === id)!.paint!['line-width']).toEqual(['match', ['get', 'kind'], 'line', w[0], 'cable', w[1], w[2]]);
    }
  });
  it('the legend says the width is the kind, the list has no kV column and labels the kinds', () => {
    const legend = energie.legend!(theme).map((l) => l.label.en).join(' ');
    expect(legend).toMatch(/width = kind/); expect(legend).not.toMatch(/voltage/);
    const rows = [{ id: 'a', kind: 'line', lineKind: 'cable' }, { id: 'b', kind: 'substation', lineKind: null }, { id: 'c', kind: 'line', lineKind: 'line' }];
    const v = energie.listView!(rows as never, 'en');
    expect(v.columns.map((c) => c.key)).toEqual(['label', 'kindLabel']);
    expect(v.rows.map((r) => r.kindLabel)).toEqual(['substation', 'line', 'cable']);
  });
  // The public tiles carry no OSM id; the list must not fold every object into one row
  it('without ids: nodes by kind and place, lines not counted one by one (null over wrong), the text without a line count', () => {
    const f = (layer: string, props: Record<string, unknown>, geometry: unknown) => ({ layer: { id: layer }, properties: props, geometry });
    const pt = (x: number, y: number) => ({ type: 'Point', coordinates: [x, y] });
    const ln = (x: number) => ({ type: 'LineString', coordinates: [[x, 46.7], [x + 0.01, 46.71]] });
    const feats = [f('od:energie-noduri', { kind: 'substation' }, pt(23.6, 46.77)), f('od:energie-noduri', { kind: 'substation' }, pt(23.6, 46.77)),
      f('od:energie-noduri', { kind: 'transformer' }, pt(23.61, 46.78)), f('od:energie', { kind: 'line' }, ln(23.5)), f('od:energie', { kind: 'cable' }, ln(23.7))];
    const rows = energie.rows!(feats as never);
    expect(rows.filter((r) => r.kind !== 'line').map((r) => r.kind).sort()).toEqual(['substation', 'transformer']);
    expect(rows.filter((r) => r.kind === 'line')).toHaveLength(1);
    const s = energie.stats!(rows);
    expect(s[0].value).toBeNull();
    expect(s[1].value).toBe(1);
    expect(energie.listView!(rows, 'en').rows.map((r) => r.kindLabel)).toEqual(['substation', 'transformer']);
    const text = energie.story!(s, { name: { en: 'Cluj-Napoca', ro: 'Cluj-Napoca' } } as never, 'en');
    expect(text).toMatch(/^Cluj-Napoca: 1 substations in view/);
    expect(text).not.toMatch(/null/);
  });
  it('with ids: every line counted once', () => {
    const rows = energie.rows!([{ layer: { id: 'od:energie' }, properties: { id: 'w/1', kind: 'line' } }, { layer: { id: 'od:energie' }, properties: { id: 'w/1', kind: 'line' } }, { layer: { id: 'od:energie' }, properties: { id: 'w/2', kind: 'cable' } }] as never);
    expect(energie.stats!(rows)[0].value).toBe(2);
  });
  // The public data has only lines, substations, plants and generators
  it('the public legend names only what the public data draws; the full legend keeps the kinds', () => {
    const pub = powerLegend({ mode: 'dark' }, true).map((l) => `${l.label.en} ${l.label.ro}`).join(' ');
    expect(pub).not.toMatch(/cable|minor|transformer|cablu|minora|transformatoare|width = kind/i);
    expect(pub).toMatch(/power lines/); expect(pub).toMatch(/substations, plants, generators/);
    const full = powerLegend({ mode: 'dark' }, false).map((l) => l.label.en).join(' ');
    expect(full).toMatch(/cable, minor line/); expect(full).toMatch(/transformers/);
    expect(energie.legend!(theme).map((l) => l.label.en)).toEqual(powerLegend({ mode: 'dark' }, false).map((l) => l.label.en));   // not the public build here
  });
});
