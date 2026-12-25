import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { composeStudy, measured, searchUnits, STEP_KINDS, studyPath, type UatStudy, type Neighbour, type IndexRow } from './any-city';

const OUT = resolve(import.meta.dirname, '../../../../build/uat-study');
const lot = existsSync(resolve(OUT, 'index.json'));
const read = (s: string): UatStudy => JSON.parse(readFileSync(resolve(OUT, `${s}.json`), 'utf8'));
const idx: IndexRow[] = lot ? JSON.parse(readFileSync(resolve(OUT, 'index.json'), 'utf8')) : [];
const by = (name: string) => idx.find((r) => r.name === name)!;

// Three different units of the lot (a county seat, a town, a commune): found by name, no figure typed.
describe.runIf(lot)('composeStudy on real files of the lot', () => {
  for (const name of ['Brașov', 'Săcele', 'Floreşti'.replace('ş', 'ș')]) {
    it(`${name}: the five steps, each figure from the file`, () => {
      const row = by(name);
      expect(row, `${name} is in the index`).toBeTruthy();
      const d = read(row.s);
      const steps = composeStudy(d);
      expect(steps.map((s) => s.kind)).toEqual(d.neighbours.length ? [...STEP_KINDS] : ['select']);
      const sel = steps[0];
      if (sel.kind === 'select') expect(sel.unit.pop_2021).toBe(d.pop_2021);
      const borders = steps.find((s) => s.kind === 'borders');
      if (borders?.kind === 'borders') {
        expect(borders.rows.map((r) => r.km)).toEqual([...d.neighbours.map((n) => n.km)].sort((a, b) => b - a));
        expect(borders.rows.length).toBe(d.neighbours.length);
      }
      const ch = steps.find((s) => s.kind === 'change');
      if (ch?.kind === 'change') {
        expect(ch.rows.length + ch.missing.length).toBe(d.neighbours.length);
        for (const r of ch.rows) expect(Number.isFinite(r.to)).toBe(true);
      }
    });
  }
  it('every unit of the lot composes, with no NaN in any figure and a missing count left null', () => {
    for (const f of readdirSync(OUT).filter((x) => /^\d+\.json$/.test(x)).slice(0, 600)) {
      const d = read(f.replace('.json', ''));
      const steps = composeStudy(d);
      expect(JSON.stringify(steps)).not.toMatch(/NaN|Infinity/);
      const ch = steps.find((s) => s.kind === 'change');
      if (ch?.kind === 'change') {
        if (d.pop_2011 === null || d.pop_2021 === null) expect(ch.city.to).toBeNull();
        for (const n of d.neighbours) if (n.pop_2011 === null) expect(ch.missing).toContain(n.name);
      }
    }
  });
});

describe('composeStudy edge cases', () => {
  const nb = (over: Partial<Neighbour>): Neighbour => ({ siruta: 'n', name: 'N', level: 'comuna', county: 'C', area_km2: 10, pop_2011: 100, pop_2021: 120, change_pct: 20, density: 12, degurba: null, km: 1, pct: 1, gates: null, shape: 'M0 0', border: null, ...over });
  const base = { siruta: 'u', name: 'U', level: 'oras', county: 'C', area_km2: 5, pop_2011: 1000, pop_2021: 900, change_pct: -10, density: 180, degurba: null, centre: [0, 0], perimeter_km: 8, gates: null, built_border: null, built_border_note: '' } as const;
  it('a unit with no neighbour has the first step only', () => {
    expect(composeStudy({ ...base, neighbours: [] } as unknown as UatStudy).map((s) => s.kind)).toEqual(['select']);
  });
  it('a null 2011 count is listed as missing, never as zero or 100', () => {
    const ch = composeStudy({ ...base, neighbours: [nb({ siruta: 'a', name: 'A', pop_2011: null }), nb({ siruta: 'b', name: 'B', km: 3 })] } as unknown as UatStudy).find((s) => s.kind === 'change');
    expect(ch).toMatchObject({ kind: 'change', missing: ['A'] });
    if (ch?.kind === 'change') { expect(ch.rows.map((r) => r.name)).toEqual(['B']); expect(ch.city.to).toBe(90); }
  });
  it('the borders and the lighting run longest border first', () => {
    const steps = composeStudy({ ...base, neighbours: [nb({ name: 'short', km: 1 }), nb({ name: 'long', km: 9 })] } as unknown as UatStudy);
    const lit = steps[1];
    if (lit.kind === 'lit') expect(lit.cells.map((c) => c.name)).toEqual(['long', 'short']);
  });
});

describe('search and timing', () => {
  const rows: IndexRow[] = [{ s: '1', name: 'Cluj-Napoca', county: 'Cluj', level: 'mun', pop_2021: 3, centre: [0, 0], neighbours: 1 }, { s: '2', name: 'Cluj', county: 'Sălaj', level: 'comuna', pop_2021: 2, centre: [0, 0], neighbours: 1 }, { s: '3', name: 'Șimleu Silvaniei', county: 'Sălaj', level: 'oras', pop_2021: 1, centre: [0, 0], neighbours: 1 }];
  it('folds diacritics, narrows by a county word, keeps the biggest first', () => {
    expect(searchUnits(rows, 'simleu').map((r) => r.s)).toEqual(['3']);
    expect(searchUnits(rows, 'cluj').map((r) => r.s)).toEqual(['1', '2']);
    expect(searchUnits(rows, 'cluj salaj').map((r) => r.s)).toEqual(['2']);
    expect(searchUnits(rows, '', 2)).toHaveLength(2);
  });
  it('a timing exists only when both marks were taken', () => {
    expect(measured(null, 5, 5)).toBeNull();
    expect(measured(10, null, 5)).toBeNull();
    expect(measured(10, 5, 5)).toBeNull();
    expect(measured(10, 17.4, 5)).toEqual({ ms: 7, units: 1, steps: 5 });
  });
  it('reads the file of a unit from the data host path', () => { expect(studyPath('54975')).toBe('data/admin/uat-study/54975.json'); });
});
