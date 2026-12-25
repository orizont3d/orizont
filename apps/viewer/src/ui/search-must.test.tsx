import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { PlaceSearch } from './PlaceSearch';
import { AskAnswerView } from './AskAnswerView';
import { askLive, LIVE_TIMEOUT_MS, type AskAnswer } from '../core/ask-api';
import { roDe } from './ask-run';
import { rule, KINDS } from '../core/ask';
import type { Place } from '../core/types';

const place = JSON.parse(readFileSync(new URL('../../../../places/cluj-napoca/place.json', import.meta.url), 'utf8')) as Place;

describe('MUST 1: the live answer has a timeout and is aborted with its run', () => {
  it('a signal that ends with the run\'s, and an 8 s limit', async () => {
    let seen: AbortSignal | undefined;
    const f = ((_u: string, init: RequestInit) => { seen = init.signal ?? undefined; return new Promise(() => {}); }) as unknown as typeof fetch;
    const c = new AbortController();
    void askLive('q', 'en', c.signal, f);
    expect(seen).toBeDefined(); expect(seen!.aborted).toBe(false);
    c.abort();
    expect(seen!.aborted).toBe(true);
    expect(LIVE_TIMEOUT_MS).toBe(8000);
    const r = await askLive('q', 'en', undefined, (() => Promise.reject(new DOMException('t', 'TimeoutError'))) as unknown as typeof fetch);
    expect(r.ok).toBe(false);
  });
});

describe('MUST 3: one short live status, said once the answer settles', () => {
  const served = { mode: 'live' as const, a: { question: 'q', parsed: null, count: 7, countCircle: 9, countWalk: 7, features: null, zone: null, circle: null, unknown: [], steps: [{ rule: 'walk', detail: 'walk: 2 of the 9 ...' }], sources: null, query: null } as AskAnswer };
  it('a single role=status with the count only', () => {
    const html = renderToStaticMarkup(<AskAnswerView lang="en" place={place} manifest={null} served={served} result={null} localNote={false} />);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    const status = /role="status"[^>]*>([^<]*)</.exec(html)![1];
    expect(status).toContain('7 (9 in a straight line, 7 in the walking isochrone');
    expect(status).not.toContain('walk: 2 of the 9');
  });
  it('nothing said while it loads', () => {
    const html = renderToStaticMarkup(<AskAnswerView lang="en" place={place} manifest={null} served={null} result="loading" localNote={false} />);
    expect(/role="status"[^>]*>([^<]*)</.exec(html)![1]).toBe('');
  });
});

describe('MUST 4 and the SHOULDs: Romanian with diacritics, the field\'s attributes', () => {
  it('the rule and the film\'s placeholder in Romanian with diacritics; "20 de"', () => {
    const q = { kind: KINDS.find((k) => k.id === 'school')!, metres: 750, minutes: 10, place: ['Piața Unirii', 0, 0, 'square'] as [string, number, number, string] };
    expect(rule(q, 'ro')).toContain('în linie dreaptă; pe străzi');
    expect(rule(q, 'ro')).toContain('distanța =');
    expect(readFileSync(new URL('../app/use-film-chrome.ts', import.meta.url), 'utf8')).toContain("ro: 'Poți întreba o hartă?'");
    expect([1, 19, 20, 25, 100, 101, 119, 120].map((n) => roDe(n))).toEqual(['', '', ' de', ' de', ' de', '', '', ' de']);
  });
  it('the search: a combobox, at most 200 characters, nothing active before the first arrow', () => {
    const html = renderToStaticMarkup(<PlaceSearch lang="en" place={place} places={[place]} onGo={() => {}} onAsk={() => {}} examples={[]} />);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('maxLength="200"');
    expect(html).not.toContain('aria-activedescendant');
    expect(html).toContain('aria-label="Search a place or ask the map"');
  });
});
