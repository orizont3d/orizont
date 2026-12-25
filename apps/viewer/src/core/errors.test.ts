import { beforeEach, describe, expect, it } from 'vitest';
import { caughtErrors, dismissErrors, keepError, messageOf, onErrors, onReported, resetErrors, setErrorRoute, sourceOf, takeDataFail, takeError } from './errors';
import { codeOf, type Seen } from './error-code';

describe('errors the app did not catch (course audit F2)', () => {
  beforeEach(() => dismissErrors());
  it('keeps the last three, once each, and tells the notice', () => {
    let told = 0;
    const off = onErrors(() => { told++; });
    for (const m of ['a', 'b', 'b', 'c', 'd']) keepError(m, 1);
    expect(caughtErrors().map((e) => e.message)).toEqual(['b', 'c', 'd']);
    expect(told).toBe(4);
    off();
  });
  it('lets the browsers\' harmless noise go', () => {
    keepError('ResizeObserver loop completed with undelivered notifications.', 1);
    keepError('AbortError: The operation was aborted.', 1);
    expect(caughtErrors()).toEqual([]);
  });
  it('reads a message from anything thrown', () => {
    expect(messageOf(new TypeError('x is undefined'))).toBe('x is undefined');
    expect(messageOf('plain')).toBe('plain');
    expect(messageOf({ code: 3 })).toBe('{"code":3}');
  });
});

// The notice belongs to a route; the start globe does not show a city's data or a lazy part.
describe('errors and the route', () => {
  beforeEach(() => resetErrors());
  const data = 'data unavailable: https://data.example/v1/data/cluj-napoca/manifest.json (network error)';
  const chunk = 'error loading dynamically imported module: https://example.org/assets/home-globe-abc.js';
  it('tells a data file, a lazy part and a script error apart', () => {
    expect(sourceOf(data)).toBe('data');
    expect(sourceOf(chunk)).toBe('chunk');
    expect(sourceOf('Failed to fetch dynamically imported module: /assets/shop-fronts-1.js')).toBe('chunk');
    expect(sourceOf('Unable to preload CSS for /assets/x.css')).toBe('chunk');
    expect(sourceOf('entry.extracted is null')).toBe('script');
  });
  it('(a) a new route empties the notice: home, a city, another city, a story, home', () => {
    setErrorRoute('home', 'home');
    keepError('boom', 1);
    expect(caughtErrors()).toHaveLength(1);
    setErrorRoute('city:cluj-napoca', 'city');
    expect(caughtErrors()).toEqual([]);
    keepError(data, 2);
    setErrorRoute('city:cluj-napoca', 'city');   // the same route again: kept
    expect(caughtErrors()).toHaveLength(1);
    setErrorRoute('city:manhattan', 'city');
    expect(caughtErrors()).toEqual([]);
    keepError('boom', 3);
    setErrorRoute('story:01', 'story');
    expect(caughtErrors()).toEqual([]);
    keepError('boom', 4);
    setErrorRoute('home', 'home');
    expect(caughtErrors()).toEqual([]);
  });
  it('(b) on the globe a city\'s data and a failed lazy part are not kept; a script error is', () => {
    setErrorRoute('home', 'home');
    keepError(data, 1);
    keepError(chunk, 2);
    expect(caughtErrors()).toEqual([]);
    keepError('boom', 3);
    expect(caughtErrors().map((e) => e.message)).toEqual(['boom']);
  });
  it('(b) what arrived before the app named its first route is sorted the same way', () => {
    keepError(data, 1);
    keepError(chunk, 2);
    keepError('boom', 3);
    setErrorRoute('home', 'home');
    expect(caughtErrors().map((e) => e.message)).toEqual(['boom']);
  });
  it('(b) in a city both are kept', () => {
    setErrorRoute('city:cluj-napoca', 'city');
    keepError(data, 1);
    keepError(chunk, 2);
    expect(caughtErrors().map((e) => e.source)).toEqual(['data', 'chunk']);
  });
});

// Three levels; the code of what is kept is the code of its report row.
describe('background, partial, and the reference code', () => {
  beforeEach(() => resetErrors());
  const fail = { url: 'https://data.example/v1/data/cluj-napoca/flights/index.json', reason: 'network error' };
  it('a layer\'s file (background) is reported but never kept for the notice', () => {
    setErrorRoute('city:cluj-napoca', 'city');
    const sent: Seen[] = [];
    const off = onReported((s) => sent.push(s));
    takeDataFail({ ...fail, background: true }, 1);
    expect(caughtErrors()).toEqual([]);
    expect(sent.map((s) => s.message)).toEqual([`data unavailable: ${fail.url} (network error)`]);
    // a file of the page the visitor opened is kept (partial), and reported as well
    takeDataFail(fail, 2);
    expect(caughtErrors().map((e) => e.source)).toEqual(['data']);
    expect(sent).toHaveLength(2);
    off();
  });
  it('on the globe a city\'s file is reported, not kept', () => {
    setErrorRoute('home', 'home');
    takeDataFail(fail, 1);
    expect(caughtErrors()).toEqual([]);
  });
  it('the code kept is the code of the same fields the report sends', () => {
    setErrorRoute('city:cluj-napoca', 'city');
    const seen: Seen = { message: 'Uncaught TypeError: x is undefined', url: 'http://localhost:3000/assets/index-abc.js', line: 12, col: 4 };
    takeError(seen, 1);
    expect(caughtErrors()[0].code).toBe(codeOf(seen));
    keepError('boom', 2);
    expect(caughtErrors()[1].code).toBe(codeOf({ message: 'boom' }));
  });
  it('a failed lazy part with no reload possible here (no session storage) is kept, to be said', () => {
    setErrorRoute('city:cluj-napoca', 'city');
    takeError({ message: 'TypeError: Failed to fetch dynamically imported module: https://example.org/assets/x.js' }, 1);
    expect(caughtErrors().map((e) => e.source)).toEqual(['chunk']);
    takeError(null, 2);
    expect(caughtErrors()).toHaveLength(1);
  });
});
