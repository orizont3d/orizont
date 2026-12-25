import { describe, expect, it } from 'vitest';
import { admin1Name, nameWithAdmin1, townLabels, type TownRow } from './town-labels';
import { searchRows, type NameRow } from './name-index';

// the index rows as data/geonames/ep.json has them: [name, ascii, country, admin1, lat, lon, population, geonameid]
const EP: NameRow[] = [
  ['Epureni', '', 'RO', '38', 46.7077, 28.0383, 1703, 678562],
  ['Epureni', '', 'RO', '38', 46.2469, 27.9112, 1031, 678563],
  ['Epureni Izvoare', '', 'RO', '23', 47.3, 27.4333, 0, 678556],
  ['Epureni', '', 'RO', '07', 47.8667, 26.8333, 0, 678559],
];

describe('the counties of the place search (GeoNames admin1, CC BY 4.0)', () => {
  it('knows the Romanian counties by their GeoNames code, and nothing it was not given', () => {
    expect(admin1Name('RO', '38')).toBe('Vaslui');
    expect(admin1Name('RO', '23')).toBe('Iași');
    expect(admin1Name('RO', '13')).toBe('Cluj');
    expect(admin1Name('RO', '99')).toBeNull();
    expect(admin1Name('MD', '01')).toBeNull();
    expect(admin1Name('RO', '')).toBeNull();
  });
  it('Epureni: the county beside every Romanian row, the population where name and county repeat, no two rows alike', () => {
    const hits = searchRows(EP, 'epureni', 5);
    const en = townLabels(hits, 'en');
    expect(en).toEqual(['Epureni, Vaslui, RO · pop. 1,703', 'Epureni, Vaslui, RO · pop. 1,031', 'Epureni, Botoșani, RO', 'Epureni Izvoare, Iași, RO']);
    expect(new Set(en).size).toBe(en.length);
    expect(townLabels(hits, 'ro')[0]).toBe('Epureni, Vaslui, RO · 1.703 locuitori');
  });
  const row = (o: Partial<TownRow>): TownRow => ({ name: 'Springfield', country: 'US', admin1: 'IL', lat: 39.8, lng: -89.6, population: 0, ...o });
  it('elsewhere the country alone; a code with no known name stays the country, never a guessed division', () => {
    expect(townLabels([row({})], 'en')).toEqual(['Springfield, US']);
    const two = townLabels([row({}), row({ admin1: 'MO', lat: 37.2, lng: -93.3 })], 'en');
    expect(two.every((l) => l.startsWith('Springfield, US · '))).toBe(true);
    expect(two.join(' ')).not.toMatch(/Illinois|Missouri|IL|MO/);
  });
  it('no population to tell them apart: the coordinates; the same point twice: its GeoNames id', () => {
    const a = townLabels([row({ population: 0 }), row({ lat: 37.2, lng: -93.3, population: 0 })], 'en');
    expect(a).toEqual(['Springfield, US · 39.80° N, 89.60° W', 'Springfield, US · 37.20° N, 93.30° W']);
    const b = townLabels([row({ geonameid: 1 }), row({ geonameid: 2 })], 'en');
    expect(new Set(b).size).toBe(2);
    expect(b[1]).toContain('GeoNames 2');
  });
  it('a point\'s place takes the county beside the town (Romania only)', () => {
    expect(nameWithAdmin1('Epureni', 'RO', '38')).toBe('Epureni, Vaslui');
    expect(nameWithAdmin1('Epureni', 'RO', '99')).toBe('Epureni');
    expect(nameWithAdmin1('Valley', 'US', 'AL')).toBe('Valley');
    expect(nameWithAdmin1('Vaslui', 'RO', '38')).toBe('Vaslui');
  });
});
