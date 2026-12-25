// The sentences of the H3 figures card (core/h3-view.ts): what is said for a cell, for the ocean, for a file that is missing, for
// an area, and in the table of the neighbouring cells.
import { describe, expect, it } from 'vitest';
import { areaView, pointView } from './h3-view';
import type { H3Area, H3Cell, H3Point } from './h3-figures';

const cell = (res: number, over: Partial<H3Cell> = {}): H3Cell => ({ res, id: res === 8 ? '881e0b38edfffff' : '891e0b38ed3ffff', lat: 46.77, lon: 23.59, present: { ccby: true, odbl: true }, files: { ccby: 'ok', odbl: 'ok' },
  values: { tree: 26, green: 1, crop: 0, built: 70, bare: 0, water: 0, canopy: null, bs_pct: 29, bh_dm: 143, age_med: 1, pop: 9516, osm_bld: 593, osm_bld_h: 55, ov_bld: 624, ov_bld_h: 500 }, ...over });
const point = (over: Partial<H3Point> = {}): H3Point => ({ status: 'ok', lat: 46.77, lon: 23.59, cells: [], main: cell(8), small: cell(9), neighbours: [], requests: 6, ...over });

describe('pointView', () => {
  it('a cell: one section for the cell, one for the smaller cell with only the metrics that mean something there', () => {
    const v = pointView(point(), 'en');
    expect(v.status).toBe('ok');
    expect(v.sections.map((s) => s.id)).toEqual(['cell', 'small']);
    expect(v.sections[0].title).toBe('The cell that holds the point (about 0.74 km2, H3 resolution 8)');
    expect(v.sections[0].rows).toHaveLength(20);
    expect(v.sections[1].rows.map((r) => r.key)).toEqual(['bs_pct', 'bh_dm', 'age_med', 'pop', 'osm_bld', 'osm_bld_h', 'ov_bld', 'ov_bld_h', 'osm_tree', 'pt_stop', 'pt_line_m', 'road_m', 'poi']);
    expect(v.message).toBe('');
  });
  it('the land cell round an uninhabited place (res 7) says why the smaller cells are missing', () => {
    const v = pointView(point({ main: cell(7, { id: '871e0b38effffff' }), small: null }), 'en');
    expect(v.message).toContain('Nobody lives here and no building stands here in these sources');
    expect(v.sections).toHaveLength(1);
    expect(v.sections[0].title).toContain('H3 resolution 7');
  });
  it('the ocean, the unreachable files and the off build each say "not in data", with no section and no figure', () => {
    expect(pointView(point({ status: 'no-land', main: null, small: null }), 'en')).toMatchObject({ status: 'no-land', sections: [], neighbours: null });
    expect(pointView(point({ status: 'no-land', main: null, small: null }), 'en').message).toContain('Not in data: no land cell here (open ocean');
    expect(pointView(point({ status: 'unreachable', main: null, small: null }), 'ro').message).toBe('Nu e în date: fișierele cu cifre nu au putut fi citite acum.');
    expect(pointView(point({ status: 'off', main: null, small: null }), 'en').message).toContain('Not in data');
  });
  it('the table of neighbouring cells: the picked cell first, a missing cell is "not stored" (nobody, no building), an unreadable one is "not in data"', () => {
    const stored = cell(8, { id: '881e0b38e1fffff', values: { pop: 100, bs_pct: 30, ov_bld: 60, osm_bld: 50 } });
    const none = cell(8, { id: '881e0b38e5fffff', present: { ccby: false, odbl: false } });
    const bad = cell(8, { id: '881e0b38e9fffff', present: { ccby: false, odbl: false }, files: { ccby: 'error', odbl: 'error' } });
    const v = pointView(point({ neighbours: [stored, none, bad] }), 'en');
    const t = v.neighbours!;
    expect(t.head).toEqual(['Cell', 'People (model)', 'Built-up surface', 'Buildings, Overture', 'Buildings, OpenStreetMap']);
    expect(t.rows).toHaveLength(4);
    expect(t.rows[0]).toMatchObject({ centre: true });
    expect(t.rows[0].cells[0]).toContain('This cell');
    expect(t.rows[1].cells.slice(1)).toEqual(['100', '30 %', '60', '50']);
    expect(t.rows[2].cells[1]).toBe('Not stored: no people and no buildings in these sources');
    expect(t.rows[3].cells.slice(1)).toEqual(['not in data', 'not in data', 'not in data', 'not in data']);
  });
});

describe('the columns of the second build: trees, stops, lines, streets, places', () => {
  const v = (over: Record<string, number | null>) => pointView(point({ main: cell(8, { values: { ...cell(8).values, osm_tree: 120, pt_stop: 4, road_m: 6400, poi: 37, ...over } }) }), 'en').sections[0].rows;
  it('each shows its value with source, year, cell size and step', () => {
    const rows = v({});
    const by = (k: string) => rows.find((r) => r.key === k)!;
    expect(by('osm_tree')).toMatchObject({ value: '120 trees', tier: 'global', year: '2026-11', known: true });
    expect(by('pt_stop')).toMatchObject({ value: '4 stops' });
    expect(by('road_m')).toMatchObject({ value: '6.4 km', source: expect.stringContaining('TomTom') });
    expect(by('poi').value).toBe('37 places');
    expect(by('poi').licence).toContain('CDLA');
    for (const k of ['osm_tree', 'pt_stop', 'pt_line_m', 'road_m', 'poi']) { expect(by(k).cell, k).toContain('0.74 km2'); expect(by(k).source, k).not.toBe(''); expect(by(k).tierLabel, k).not.toBe(''); }
    expect(by('road_m').key).toBe('road_m');
  });
  it('a column the file does not have (pt_line_m may be absent), or has as no data, is "not in data", never 0; a real 0 is 0', () => {
    const rows = v({ poi: null, pt_stop: 0 });
    expect(rows.find((r) => r.key === 'pt_line_m')).toMatchObject({ value: 'not in data', known: false });
    expect(rows.find((r) => r.key === 'poi')).toMatchObject({ value: 'not in data', known: false });
    expect(rows.find((r) => r.key === 'pt_stop')).toMatchObject({ value: '0 stops', known: true });
    expect(v({ road_m: 850 }).find((r) => r.key === 'road_m')?.value).toBe('850 m');
  });
});

describe('areaView', () => {
  const area = (over: Partial<H3Area> = {}): H3Area => ({ status: 'ok', res: 8, areaKm2: 54, cells: 75, rows: { ccby: 70, odbl: 70 }, tiles: 1, tilesMissing: 0,
    values: { pop: 30000, osm_bld: 2000, ov_bld: 6000, ov_bld_h: 60, tree: 12.5, bh_dm: 80, age_med: 6, canopy: 3 }, basis: {}, sharesOverInhabitedOnly: true, requests: 6, ...over });
  it('the sums say they are sums over cells whose centres are inside, and that land shares are over inhabited cells', () => {
    const v = areaView('Florești', area(), 'en');
    expect(v.sections[0].title).toBe('Florești: figures for the whole area');
    expect(v.sections[0].cell).toBe('over 75 cells of about 0.74 km2 each (H3 resolution 8)');
    expect(v.sections[0].lines.join(' ')).toContain('Added up over 75 cells');
    expect(v.sections[0].lines.join(' ')).toContain('mean of the cells that hold people or buildings');
    expect(v.sections[0].rows.find((r) => r.key === 'pop')?.value).toBe('about 30,000');
    expect(v.sections[0].lines.join(' ')).toContain('The OpenStreetMap map is incomplete here: 2,000 buildings mapped, against 6,000 in Overture');
    expect(v.sections[0].lines.join(' ')).toContain('Height known for 1 % of the buildings');
    expect(v.sections[0].rows.find((r) => r.key === 'green')?.value).toBe('not in data');
  });
  it('missing tiles are named and left out, never zero; too large and too small say what to do', () => {
    expect(areaView('X', area({ tilesMissing: 2 }), 'en').sections[0].lines.join(' ')).toContain('2 tiles of the area have no data: left out, not counted as zero.');
    expect(areaView('X', area({ status: 'too-large' }), 'en').message).toContain('too large');
    expect(areaView('X', area({ status: 'too-small' }), 'ro').message).toContain('mai mică decât o celulă');
    expect(areaView('X', area({ status: 'unreachable' }), 'en').message).toContain('Not in data');
  });
});
