import { describe, expect, it } from 'vitest';
import { fold, namedOf, readGo, resolveGo, tryItLink, MAX_GO, type Named } from './try-link';
import { readState, writeState } from './url-state';

const items: Named[] = [
  { id: 'sub/gh', name: 'Gheorgheni', kind: 'subunit', lng: 23.62, lat: 46.77, zoom: 14 },
  { id: 'sub/mn', name: 'Mănăștur', kind: 'subunit', lng: 23.56, lat: 46.76, zoom: 14 },
  { id: 'lm/mn', name: 'Biserica din Mănăștur', kind: 'landmark', lng: 23.57, lat: 46.76, zoom: 15.5 },
  { id: 'lm/cet', name: 'Cetățuia', kind: 'landmark', lng: 23.58, lat: 46.775, zoom: 15.5 },
  { id: 'st/mem', name: 'Strada Memorandumului', kind: 'street', lng: 23.58, lat: 46.77, zoom: 16 },
];

describe('try-link: the "Try it" deep link', () => {
  it('folds case, diacritics (comma and cedilla forms) and punctuation', () => {
    expect(fold('Mănăștur')).toBe('manastur');
    expect(fold('Mănăştur')).toBe('manastur');
    expect(fold('  Piața   Unirii! ')).toBe('piata unirii');
  });

  it('reads go= trimmed and capped, nothing for an empty value', () => {
    expect(readGo(null)).toBeUndefined();
    expect(readGo('   ')).toBeUndefined();
    expect(readGo('  Gheorgheni  ')).toBe('Gheorgheni');
    expect(readGo('x'.repeat(200))).toHaveLength(MAX_GO);
  });

  it('prefers an exact name, and a neighborhood over a landmark', () => {
    expect(resolveGo('manastur', items)?.id).toBe('sub/mn');
    expect(resolveGo('MĂNĂȘTUR', items)?.how).toBe('exact');
    expect(resolveGo('cetatuia', items)?.id).toBe('lm/cet');
  });

  it('matches the start of a name, then a whole word inside it', () => {
    expect(resolveGo('gheorg', items)).toMatchObject({ id: 'sub/gh', how: 'start' });
    expect(resolveGo('memorandumului', items)).toMatchObject({ id: 'st/mem', how: 'word' });
  });

  it('finds nothing for one letter or an unknown name (no point is invented)', () => {
    expect(resolveGo('g', items)).toBeNull();
    expect(resolveGo('Zorilor', items)).toBeNull();
    expect(resolveGo('Gheorgheni', [])).toBeNull();
  });

  it('collects neighborhoods and point landmarks only', () => {
    const named = namedOf([{ id: 'gh', name: 'Gheorgheni', label: [23.62, 46.77] }], {
      features: [
        { properties: { id: 'a', name: 'Cetățuia' }, geometry: { type: 'Point', coordinates: [23.58, 46.775] } },
        { properties: { id: 'b', name: 'A line' }, geometry: { type: 'LineString', coordinates: [] } },
        { properties: { id: 'c' }, geometry: { type: 'Point', coordinates: [0, 0] } },
      ],
    });
    expect(named.map((n) => n.id)).toEqual(['sub/gh', 'lm/a']);
    expect(namedOf(undefined, null)).toEqual([]);
  });

  it('builds the link a post carries', () => {
    expect(tryItLink('https://app.example.org/?x=1', 'cluj-napoca', 'Gheorgheni', 'en')).toBe('https://app.example.org/?place=cluj-napoca&go=Gheorgheni&l=en');
    expect(tryItLink('https://app.example.org/', 'cluj-napoca', 'Piața Unirii')).toBe('https://app.example.org/?place=cluj-napoca&go=Pia%C8%9Ba+Unirii');
  });

  it('go= is read into the state and kept in the link until the map has flown there', () => {
    const s = readState('?place=cluj-napoca&go=Gheorgheni&l=en', { place: 'cluj-napoca', theme: 'noapte' });
    expect(s.go).toBe('Gheorgheni');
    expect(s.home).toBeUndefined();
    expect(writeState(s)).toContain('go=Gheorgheni');
    expect(writeState({ ...s, go: undefined })).not.toContain('go=');
  });
});
