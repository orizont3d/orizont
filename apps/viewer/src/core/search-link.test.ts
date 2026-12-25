// `q=` opens the app with a question asked or a street found (the launch "Try it" link).
import { describe, expect, it } from 'vitest';
import { qAction, readQ, searchLink } from './search-link';
import { readState, writeState } from './url-state';
import type { SearchHit } from './street-search';

const hits: SearchHit[] = [
  { id: 'st/1', name: 'Strada Memorandumului', kind: 'street', lng: 23.585, lat: 46.769, zoom: 16, bbox: [23.58, 46.768, 23.59, 46.77] },
  { id: 'st/2', name: 'Strada 21 Decembrie 1989', kind: 'street', lng: 23.6, lat: 46.77, zoom: 16, bbox: [23.59, 46.76, 23.61, 46.78] },
  { id: 'lm/1', name: 'Piața Unirii', kind: 'landmark', lng: 23.591, lat: 46.769, zoom: 15.5 },
];

describe('q= in the link', () => {
  it('is read, cleaned and capped at 200 characters', () => {
    expect(readQ('  how  many   benches ')).toBe('how many benches');
    expect(readQ('')).toBeUndefined();
    expect(readQ(null)).toBeUndefined();
    expect(readQ('x'.repeat(300))!.length).toBe(200);
    expect(readState('?place=cluj-napoca&q=how+many+benches+within+10+minutes+walk+of+Piata+Unirii', { place: 'cluj-napoca', theme: 'x' }).q).toBe('how many benches within 10 minutes walk of Piata Unirii');
    expect(readState('?place=cluj-napoca', { place: 'cluj-napoca', theme: 'x' }).q).toBeUndefined();
  });
  it('stays in the link while it waits, and only then', () => {
    const s = readState('?place=cluj-napoca&q=Strada%20Memorandumului', { place: 'cluj-napoca', theme: 'x' });
    expect(new URLSearchParams(writeState(s)).get('q')).toBe('Strada Memorandumului');
    expect(new URLSearchParams(writeState({ ...s, q: undefined })).get('q')).toBeNull();
  });
  it('a question is asked, a street or a name flies there, an address goes to its street, anything else opens the search', () => {
    expect(qAction('how many benches within 10 minutes walk of Piata Unirii', hits)).toEqual({ kind: 'ask', text: 'how many benches within 10 minutes walk of Piata Unirii' });
    expect(qAction('câte bănci de șezut la 5 minute de Piața Unirii', hits).kind).toBe('ask');
    const go = qAction('str. Memorandumului', hits);
    expect(go.kind === 'go' && go.hit.id).toBe('st/1');
    const addr = qAction('Strada Memorandumului 28', hits);
    expect(addr.kind === 'go' && addr.hit.id === 'st/1' && addr.number).toBe('28');
    expect(qAction('Strada 21 Decembrie 1989', hits)).toMatchObject({ kind: 'go', hit: { id: 'st/2' }, number: null });
    expect(qAction('Piata Unirii', hits)).toMatchObject({ kind: 'go', hit: { id: 'lm/1' } });
    expect(qAction('Memo', hits)).toEqual({ kind: 'open', text: 'Memo' });
    expect(qAction('Atlantis', hits)).toEqual({ kind: 'open', text: 'Atlantis' });
  });
  it('the link builder', () => {
    const u = new URL(searchLink('https://example.org/app/?x=1', 'cluj-napoca', 'how many benches within 10 minutes walk of Piata Unirii', 'en'));
    expect(u.searchParams.get('place')).toBe('cluj-napoca');
    expect(u.searchParams.get('q')).toBe('how many benches within 10 minutes walk of Piata Unirii');
    expect(u.searchParams.get('l')).toBe('en');
    expect(u.searchParams.get('x')).toBeNull();
  });
});
