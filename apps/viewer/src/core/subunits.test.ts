// Per-neighbourhood values: formatted for labels, ranked best first, unknown values last.
import { describe, expect, it } from 'vitest';
import { metricText, subunitLabels, subunitValues, countText } from './subunits';
import type { OdModule } from './module';

describe('metricText', () => {
  it('formats by language with the unit', () => {
    expect(metricText(1285, undefined, 'ro')).toBe('1.285');
    expect(metricText(12.84, 'm', 'en')).toBe('12.8 m');
    expect(metricText(5, '%', 'ro')).toBe('5%');
    expect(metricText(null, 'dB', 'ro')).toBe('-');
  });
});

describe('subunitValues', () => {
  const mod = { subunit: { metric: 'trees', label: { ro: 'copaci', en: 'trees' } } } as unknown as OdModule;
  const data = {
    units: [{ id: 'a', name: 'A', type: 'suburb', approx: true, area_km2: 1, label: [0, 0] as [number, number] },
      { id: 'b', name: 'B', type: 'suburb', approx: true, area_km2: 1, label: [1, 1] as [number, number] },
      { id: 'c', name: 'C', type: 'suburb', approx: true, area_km2: 1, label: [2, 2] as [number, number] }],
    stats: { layers: [], subunits: { a: { name: 'A', area_km2: 1, metrics: { trees: 5 } }, b: { name: 'B', area_km2: 1, metrics: { trees: 50 } }, c: { name: 'C', area_km2: 1, metrics: {} } } },
  };
  it('ranks best first and puts unknown last', () => {
    expect(subunitValues(mod, data, 'ro').map((v) => v.id)).toEqual(['b', 'a', 'c']);
  });
  it('is empty without a metric or stats', () => {
    expect(subunitValues({} as OdModule, data, 'ro')).toEqual([]);
    expect(subunitValues(mod, { units: data.units, stats: null }, 'ro')).toEqual([]);
  });
});

describe('counts ranked by density (the course audit, G12)', () => {
  it('a small dense neighbourhood ranks over a large one with more in all, the count beside', () => {
    const mod = { subunit: { metric: 'trees', label: { ro: 'copaci', en: 'trees' }, perKm2: true } } as unknown as OdModule;
    const data = {
      units: [{ id: 'big', name: 'Big', type: 'suburb', approx: false, area_km2: 20, label: [0, 0] as [number, number] },
        { id: 'small', name: 'Small', type: 'suburb', approx: false, area_km2: 1, label: [1, 1] as [number, number] },
        { id: 'none', name: 'None', type: 'suburb', approx: false, area_km2: null, label: [2, 2] as [number, number] }],
      stats: { layers: [], subunits: { big: { name: 'Big', area_km2: 20, metrics: { trees: 400 } }, small: { name: 'Small', area_km2: 1, metrics: { trees: 90 } }, none: { name: 'None', area_km2: null, metrics: { trees: 10 } } } },
    };
    const v = subunitValues(mod, data, 'en');
    expect(v.map((x) => x.id)).toEqual(['small', 'big', 'none']);
    expect(v[0].text).toBe('90 / km² (90)');
    expect(v[1].text).toBe('20 / km² (400)');
    expect(v[2].value).toBeNull(); // no area, no density
  });
  it('the unit is named, "trees / km²" and "(6,657 trees)"; RO "copaci / km²", "(6.657 de copaci)"', () => {
    const mod = { subunit: { metric: 'trees', label: { ro: 'copaci', en: 'trees' }, perKm2: true, noun: { ro: 'copaci', en: 'trees' } } } as unknown as OdModule;
    const data = { units: [{ id: 'a', name: 'A', type: 'suburb', approx: false, area_km2: 2.361, label: [0, 0] as [number, number] }], stats: { layers: [], subunits: { a: { name: 'A', area_km2: 2.361, metrics: { trees: 6657 } } } } };
    expect(subunitValues(mod, data, 'en')[0].text).toBe('2,819.6 trees / km² (6,657 trees)');
    expect(subunitValues(mod, data, 'ro')[0].text).toBe('2.819,6 copaci / km² (6.657 de copaci)');
    expect(countText(12, 'copaci', 'ro')).toBe('12 copaci');
    expect(countText(101, 'copaci', 'ro')).toBe('101 copaci');
    expect(countText(100, 'copaci', 'ro')).toBe('100 de copaci');
  });
});

describe('signed metrics (N14)', () => {
  it('puts a + before a growth, nothing before a fall or a zero', () => {
    expect(metricText(38.2, '%', 'en', true)).toBe('+38.2%');
    expect(metricText(-4, '%', 'en', true)).toBe('-4%');
    expect(metricText(0, '%', 'en', true)).toBe('0%');
    expect(metricText(12, 'ha', 'ro', true)).toBe('+12 ha');
    expect(metricText(38.2, '%', 'en')).toBe('38.2%');
  });
});

describe('subunitLabels', () => {
  it('names every unit; the value and rank only where the ranking has one', () => {
    const units = [
      { id: 'a', name: 'Gheorgheni', type: 'neighbourhood', approx: false, area_km2: 4, label: [23.62, 46.77] as [number, number] },
      { id: 'b', name: 'Zorilor', type: 'neighbourhood', approx: false, area_km2: 3, label: [23.58, 46.75] as [number, number] },
    ];
    const fc = subunitLabels(units, [{ id: 'b', name: 'Zorilor', value: 12, text: '12', label: [23.58, 46.75] }]);
    expect(fc.features.map((f) => f.properties)).toEqual([{ name: 'Gheorgheni', value: '', rank: 99 }, { name: 'Zorilor', value: '12', rank: 0 }]);
  });
});
