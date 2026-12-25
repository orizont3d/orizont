// The link's `q` runs once, after the map and the place's names; a name is searched, a question asked; a name the
// place does not have offers the places that have it.
import { describe, expect, it } from 'vitest';
import { qAction, qStep } from './search-link';
import { isQuestion } from './search-ask';
import { namesElsewhere, notFoundText } from './name-elsewhere';
import { readState, writeState } from './url-state';
import { enterPick } from '../ui/PlaceSearch';
import type { Entry } from './ask';
import type { SearchHit } from './street-search';

describe('q= in the link', () => {
  it('is parsed with the other parameters and written back while the search is unchanged', () => {
    const s = readState('?place=cluj-napoca&q=Strada+Memorandumului&l=en&f=panouri-noi,panouri-pliabile', { place: 'cluj-napoca', theme: 'civic' });
    expect(s.q).toBe('Strada Memorandumului');
    expect(s.place).toBe('cluj-napoca');
    expect(new URLSearchParams(writeState({ ...s, cam: { lng: 23.6, lat: 46.77, zoom: 14, bearing: 0, pitch: 45 } })).get('q')).toBe('Strada Memorandumului');
  });
  it('runs once per place and text, after the map and the names (or the wait cap)', () => {
    const base = { q: 'Strada Memorandumului', place: 'cluj-napoca', mapReady: true, namesReady: true, lastKey: null };
    expect(qStep(base)).toEqual({ kind: 'run', key: 'cluj-napoca|Strada Memorandumului' });
    expect(qStep({ ...base, lastKey: 'cluj-napoca|Strada Memorandumului' })).toEqual({ kind: 'none' });
    expect(qStep({ ...base, mapReady: false })).toEqual({ kind: 'wait' });
    expect(qStep({ ...base, namesReady: false })).toEqual({ kind: 'wait' });
    expect(qStep({ ...base, namesReady: false, timedOut: true }).kind).toBe('run');
    expect(qStep({ ...base, mapReady: false, timedOut: true }).kind).toBe('wait');
    expect(qStep({ ...base, q: undefined }).kind).toBe('none');
    expect(qStep({ ...base, home: true }).kind).toBe('none');
    expect(qStep({ ...base, story: 'day-1' }).kind).toBe('none');
    // the same text in another place runs again there
    expect(qStep({ ...base, place: 'iasi', lastKey: 'cluj-napoca|Strada Memorandumului' }).kind).toBe('run');
  });
  it('without the street index, an address goes to the gazetteer street point with its number', () => {
    const gz: SearchHit[] = [{ id: 'gz/1', name: 'Strada Memorandumului', kind: 'gz-street', lng: 23.587, lat: 46.7698, zoom: 16 }];
    expect(qAction('Strada Memorandumului', gz)).toMatchObject({ kind: 'go', hit: { id: 'gz/1' }, number: null });
    expect(qAction('Strada Memorandumului 28', gz)).toMatchObject({ kind: 'go', hit: { id: 'gz/1' }, number: '28' });
  });
});

describe('a name is searched, a question is asked', () => {
  it('place names are not questions', () => {
    for (const t of ['Palatul culturii', 'Palatul Culturii', 'Piata Unirii', 'Strada Memorandumului', 'Turnul Sfatului', 'Catedrala']) expect(isQuestion(t), t).toBe(false);
  });
  it('question words go to the ask flow', () => {
    for (const t of ['how many benches within 10 minutes walk of Piata Unirii', 'which schools are near Piata Mare', 'where are the pharmacies near me', 'nearest pharmacy to Piata Mare', 'câte bănci sunt la 5 minute de Piața Unirii', 'care școli sunt lângă Piața Mare', 'unde sunt farmaciile din centru', 'cel mai apropiat parc de aici']) expect(isQuestion(t), t).toBe(true);
  });
  it('Enter on a name never asks: the first place, or nothing when only "Ask anyway" is left', () => {
    expect(enterPick(false, [{ id: 'gz/1' }, { id: 'ask-anyway' }])).toEqual({ id: 'gz/1' });
    expect(enterPick(false, [{ id: 'away/iasi' }, { id: 'ask-anyway' }])).toEqual({ id: 'away/iasi' });
    expect(enterPick(false, [{ id: 'ask-anyway' }])).toBeUndefined();
    expect(enterPick(true, [{ id: 'ask' }])).toBeUndefined();
  });
  it('a name not here: the other places that have it exactly', () => {
    const g = (n: string): Entry[] => [[n, 27.58, 47.16, 'sight']];
    const all = { sibiu: g('Turnul Sfatului'), iasi: g('Palatul Culturii'), 'targu-mures': g('Palatul Culturii'), cluj: g('Palatul Culturii de Vara'), arad: null };
    expect(namesElsewhere('Palatul culturii', all, 'sibiu')).toEqual([{ place: 'iasi', name: 'Palatul Culturii' }, { place: 'targu-mures', name: 'Palatul Culturii' }]);
    expect(namesElsewhere('Palatul culturii', all, 'iasi').map((e) => e.place)).toEqual(['targu-mures']);
    expect(namesElsewhere('Atlantis', all, 'sibiu')).toEqual([]);
    expect(notFoundText('Sibiu', 'en')).toBe('Not found in Sibiu.');
  });
});
