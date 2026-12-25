// Streets and squares in the place search, ranked; a hand-written gazetteer, no real data.
import { describe, expect, it } from 'vitest';
import type { Entry } from './ask';
import { gazetteerHits, kindWord, matchRank, printCaption, rankHits, resultsSaid } from './place-hits';

const gaz: Entry[] = [
  ['Piața Mihai Viteazul', 23.59, 46.77, 'square'], ['Strada Mihai Eminescu', 23.60, 46.78, 'street'], ['Strada Eminescu', 23.61, 46.79, 'street'],
  ['Parcul Central', 23.58, 46.77, 'park'], ['Strada Mihai Eminescu', 23.60, 46.78, 'street'], ['Colegiul Mihai Eminescu', 23.62, 46.76, 'institution'],
  ['Cartierul Mărăști', 23.62, 46.78, 'weird-kind'], ['', 23, 46, 'street'], ['Fără loc', NaN, 46, 'street'], ['Dincolo', 23, 95, 'street'],
];

describe('the gazetteer as hits', () => {
  it('drops entries without a name or a usable position and keeps unknown kinds as plain places', () => {
    const h = gazetteerHits(gaz);
    expect(h.map((x) => x.name)).not.toContain('');
    expect(h.map((x) => x.name)).not.toContain('Fără loc');
    expect(h.map((x) => x.name)).not.toContain('Dincolo');
    expect(h.find((x) => x.name === 'Cartierul Mărăști')!.kind).toBe('gz-place');
    expect(h.find((x) => x.name === 'Piața Mihai Viteazul')).toMatchObject({ kind: 'gz-square', zoom: 17, lng: 23.59 });
  });
});

describe('ranking', () => {
  it('ranks a whole name, a start, a word, then the inside, without diacritics or case', () => {
    expect(matchRank('Strada Eminescu', 'strada eminescu')).toBe(0);
    expect(matchRank('Strada Eminescu', 'STRAD')).toBe(1);
    expect(matchRank('Strada Eminescu', 'eminesc')).toBe(2);
    expect(matchRank('Strada Eminescu', 'minesc')).toBe(3);
    expect(matchRank('Piața Mărăști', 'maras')).toBe(2);
    expect(matchRank('Strada Eminescu', 'zzz')).toBeNull();
    expect(matchRank('Strada Eminescu', '')).toBeNull();
  });
  it('puts the kind next (an institution before a street), the shorter name next, and lists a repeated street once', () => {
    const r = rankHits('eminescu', gazetteerHits(gaz));
    expect(r.map((h) => h.name)).toEqual(['Colegiul Mihai Eminescu', 'Strada Eminescu', 'Strada Mihai Eminescu']);
    expect(rankHits('strada m', gazetteerHits(gaz))[0].name).toBe('Strada Mihai Eminescu'); // a start of the name before any word inside it
    const m = rankHits('mihai', gazetteerHits(gaz));
    expect(m[0].name).toBe('Piața Mihai Viteazul'); // a word start in a square before the same in a street
  });
  it('caps the list and finds nothing for nothing', () => {
    expect(rankHits('a', gazetteerHits(gaz), 2).length).toBe(2);
    expect(rankHits('qqq', gazetteerHits(gaz))).toEqual([]);
  });
});

describe('the words', () => {
  it('says the results in both languages', () => {
    expect(resultsSaid(0, 'xx', 'en')).toBe('No results for "xx"');
    expect(resultsSaid(1, 'x', 'en')).toBe('One result');
    expect(resultsSaid(5, 'x', 'ro')).toBe('5 rezultate');
    expect(resultsSaid(0, 'xx', 'ro')).toBe('Niciun rezultat pentru „xx”');
  });
  it('names the kind and the source on a printed map; an unknown kind adds no word', () => {
    const h = gazetteerHits(gaz).find((x) => x.name === 'Strada Eminescu')!;
    expect(printCaption(h, 'en')).toBe('Strada Eminescu (street). Data: OpenStreetMap contributors');
    expect(printCaption(h, 'ro')).toBe('Strada Eminescu (stradă). Date: contribuitorii OpenStreetMap');
    expect(kindWord('landmark', 'en')).toBeNull();
    expect(printCaption({ id: 'x', name: 'Z', kind: 'landmark', lng: 0, lat: 0, zoom: 10 }, 'en')).toBe('Z. Data: OpenStreetMap contributors');
  });
});
