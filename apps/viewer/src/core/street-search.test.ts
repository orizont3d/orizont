// Street search: normalization table, ranking, house-number stripping and the message, no network.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NUMBER_NOTE, foldText, parseStreet, rankSearch, searchPlaces, splitHouseNumber, streetHits, zoomForBbox, type SearchHit, type StreetEntry } from './street-search';

const rows: StreetEntry[] = [
  ['Strada Memorandumului', 23.5918, 46.7704, 23.59, 46.77, 23.5935, 46.7712],
  ['Strada Pașcani', 23.60, 46.77, 23.6, 46.77, 23.603, 46.7702],
  ['Strada 21 Decembrie 1989', 23.59, 46.77, 23.585, 46.769, 23.595, 46.771],
  ['Piața Unirii', 23.5896, 46.7693, 23.5893, 46.7691, 23.5899, 46.7695],
  ['Strada Unirii', 23.5, 46.7, 23.49, 46.69, 23.51, 46.71],
  ['Bulevardul Eroilor', 23.5934, 46.7685, 23.59, 46.767, 23.597, 46.770],
  ['Calea Dorobanților', 23.58, 46.78, 23.57, 46.77, 23.59, 46.79],
  ['Aleea Stadionului', 23.57, 46.76, 23.569, 46.759, 23.571, 46.761],
  ['Strada Mănăștur', 23.5, 46.75, 23.5, 46.75, 23.51, 46.76],
];
const mk = (id: string, name: string, kind: string): SearchHit => ({ id, name, kind, lng: 23.6, lat: 46.77, zoom: 15 });
const all = [...streetHits(rows), mk('lm/1', 'Unirii Mall', 'landmark'), mk('sub/1', 'Unirii', 'subunit'), mk('pl/1', 'Unirea', 'place'), mk('lm/2', 'Memorandumul Museum', 'landmark')];

describe('normalization table', () => {
  it.each([
    ['Pașcani', 'pascani'], ['Paşcani', 'pascani'], ['PAȘCANI', 'pascani'], ['Țării', 'tarii'], ['Ţării', 'tarii'], ['Mănăștur', 'manastur'],
    ['Floreşti', 'floresti'], ['Dorobanților', 'dorobantilor'], ['Î', 'i'], ['â', 'a'], ['Cluj-Napoca', 'cluj napoca'],
  ])('%s -> %s', (a, b) => expect(foldText(a)).toBe(b));
  it('cedilla and comma forms fold the same', () => { expect(foldText('ș')).toBe(foldText('ş')); expect(foldText('ț')).toBe(foldText('ţ')); });
  it.each([
    ['str. Memorandumului', 'strada', 'memorandumului'], ['Strada Memorandumului', 'strada', 'memorandumului'], ['STR Memorandumului', 'strada', 'memorandumului'],
    ['bd. Eroilor', 'bulevardul', 'eroilor'], ['Bulevardul Eroilor', 'bulevardul', 'eroilor'], ['bdul Eroilor', 'bulevardul', 'eroilor'],
    ['calea Dorobanților', 'calea', 'dorobantilor'], ['p-ta Unirii', 'piata', 'unirii'], ['Piața Unirii', 'piata', 'unirii'], ['piata Unirii', 'piata', 'unirii'],
    ['aleea Stadionului', 'aleea', 'stadionului'], ['Memorandumului', null, 'memorandumului'],
  ])('%s -> type %s, key %s', (q, type, key) => expect(parseStreet(q)).toEqual({ type, key }));
});

describe('matching and ranking', () => {
  it('every spelling finds the street', () => {
    for (const q of ['memorandumului', 'STR. MEMORANDUMULUI', 'strada memorandumului', 'str memo', 'pascani', 'paşcani', 'Pașcani', 'bd eroilor', 'bulevardul eroi', 'calea dorobantilor', 'aleea stad', 'manastur']) expect(rankSearch(q, all).length, q).toBeGreaterThan(0);
    expect(rankSearch('str. pasc', all)[0].name).toBe('Strada Pașcani');
    expect(rankSearch('p-ta unirii', all)[0].name).toBe('Piața Unirii');
  });
  it('exact street first, then landmark, neighbourhood, city', () => {
    const kinds = rankSearch('unirii', all).filter((h) => foldText(h.name) === 'unirii' || parseStreet(h.name).key === 'unirii').map((h) => h.kind);
    expect(kinds).toEqual(['street', 'street', 'subunit']);
    const same = rankSearch('uni', all).map((h) => h.kind);
    expect(same.indexOf('street')).toBeLessThan(same.indexOf('landmark'));
    expect(same.indexOf('landmark')).toBeLessThan(same.indexOf('place'));
  });
  it('kind order within one rank: street, landmark, neighbourhood, city', () => {
    const hits = [mk('a', 'Alfa', 'place'), mk('b', 'Alfa', 'subunit'), mk('c', 'Alfa', 'landmark'), mk('d', 'Alfa', 'street')];
    expect(rankSearch('alfa', hits).map((h) => h.kind)).toEqual(['street', 'landmark', 'subunit', 'place']);
  });
  it('a typed street type that agrees comes first', () => {
    expect(rankSearch('piata unirii', all)[0].name).toBe('Piața Unirii');
    expect(rankSearch('str unirii', all)[0].name).toBe('Strada Unirii');
  });
  it('no match, no hit', () => { expect(rankSearch('zzzz', all)).toEqual([]); expect(rankSearch('', all)).toEqual([]); });
  it('a street with bad coordinates is dropped, never placed at 0, 0', () => {
    expect(streetHits([['X', NaN, 1, 0, 0, 1, 1], ['', 1, 1, 0, 0, 1, 1], ['Y', 23, 46, 23, 46, 23.1, 46.1]] as StreetEntry[]).map((h) => h.name)).toEqual(['Y']);
  });
});

describe('house numbers', () => {
  it.each([['Strada Memorandumului 28', '28'], ['str. Memorandumului nr. 28A', '28A'], ['Memorandumului 28/3', '28/3'], ['bd. Eroilor, 12', '12'], ['Strada Memorandumului 28 bl. 3 sc. A', '28']])('%s', (q, n) => {
    const r = searchPlaces(q, all);
    expect(r.number).toBe(n);
    expect(r.hits[0].kind).toBe('street');
    expect(r.hits[0].bbox).toBeTruthy();
  });
  it('the address goes to the street, never a fake point', () => {
    const r = searchPlaces('Strada Memorandumului 28', all);
    expect(r.hits[0].name).toBe('Strada Memorandumului');
    expect(r.hits[0].bbox).toEqual([23.59, 46.77, 23.5935, 46.7712]);
    expect(r.hits.every((h) => h.kind === 'street')).toBe(true);
  });
  it('a street that ends in a number stays a street name', () => {
    for (const q of ['Strada 21 Decembrie 1989', 'str 21 decembrie 1989', 'Strada 21']) expect(searchPlaces(q, all).number, q).toBeNull();
    expect(searchPlaces('Strada 21 Decembrie 1989', all).hits[0].name).toBe('Strada 21 Decembrie 1989');
    expect(searchPlaces('Strada 21 Decembrie 1989 nr 5', all).number).toBe('5');
  });
  it('a number alone or an unknown street gives no address', () => {
    expect(splitHouseNumber('28')).toBeNull();
    expect(searchPlaces('Strada Necunoscuta 28', all).number).toBeNull();
  });
  it('the message in both languages, with diacritics', () => {
    expect(NUMBER_NOTE.en).toBe('The exact number is not available yet.');
    expect(NUMBER_NOTE.ro).toBe('Numărul exact nu e încă disponibil.');
  });
});

describe('framing and no network', () => {
  it('a short street zooms in more than a long one, within 13..18', () => {
    const short = zoomForBbox([23.5, 46.7, 23.501, 46.701], 1200, 800), long = zoomForBbox([23.5, 46.7, 23.55, 46.73], 1200, 800);
    expect(short).toBeGreaterThan(long);
    expect(short).toBeLessThanOrEqual(18); expect(long).toBeGreaterThanOrEqual(13);
  });
  it('the search code makes no network call and names no geocoding service', () => {
    for (const f of ['./street-search.ts', '../ui/PlaceSearch.tsx']) {
      const src = readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(src, f).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|nominatim\.|photon\.komoot/i);
    }
  });
  it('the real index, when run, has no house numbers and valid boxes', () => {
    let rows: StreetEntry[] | null = null;
    try { rows = JSON.parse(readFileSync(new URL('../../../../data/cluj-napoca/streets.json', import.meta.url), 'utf8')); } catch { /* not generated yet */ }
    for (const r of rows ?? []) { expect(r.length).toBe(7); expect(r[3]).toBeLessThanOrEqual(r[5]); expect(r[4]).toBeLessThanOrEqual(r[6]); }
  });
});
