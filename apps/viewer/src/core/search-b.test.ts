// The live call's timeout and abort, Romanian diacritics, plural and number formatting.
import { describe, expect, it } from 'vitest';
import { askLive, LIVE_TIMEOUT_MS, MAX_QUESTION } from './ask-api';
import { rule, KINDS } from './ask';
import { compose, countKind, countText, distText, valueText } from './search-ask';

const hangs = ((_u: string, init: RequestInit) => new Promise((_res, rej) => {
  init.signal?.addEventListener('abort', () => rej(init.signal!.reason ?? new DOMException('aborted', 'AbortError')));
})) as unknown as typeof fetch;

describe('row 1: the live call ends', () => {
  it('a service that never answers is ok:false after the timeout, so the chain can fall back', async () => {
    expect(LIVE_TIMEOUT_MS).toBe(8000);
    const t0 = Date.now();
    const r = await askLive('q', 'en', undefined, hangs, 30);
    expect(r.ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
  it('the newer request aborts the older one: its signal ends the call', async () => {
    const older = new AbortController();
    const p = askLive('q', 'en', older.signal, hangs);
    older.abort();
    expect((await p).ok).toBe(false);
  });
  it('the question limit matches the server', () => expect(MAX_QUESTION).toBe(200));
});

describe('row 4: Romanian with diacritics in rule()', () => {
  it('every RO sentence of rule() holds its diacritics', () => {
    const base = { kind: KINDS.find((k) => k.id === 'school')!, metres: 750, place: ['Piața Unirii', 0, 0, 'square'] as [string, number, number, string] };
    for (const minutes of [10, null]) {
      const r = rule({ ...base, minutes }, 'ro');
      expect(r).toMatch(/[ăâîșț]/);
      expect(r).not.toMatch(/\b(distanta|strazi|dreapta)\b/);
      expect(r).toContain('distanța');
      expect(r).toContain('în linie dreaptă');
    }
  });
});

describe('row 14: plural with Intl', () => {
  it('Romanian: 1, 2, 19, 20, 101, 120', () => {
    const t = (n: number) => countKind(n, 'school', 'ro');
    expect([1, 2, 19, 20, 25, 101, 119, 120].map(t)).toEqual(['1 școală', '2 școli', '19 școli', '20 de școli', '25 de școli', '101 școli', '119 școli', '120 de școli']);
  });
  it('English: 1 vs the rest, and by plural label', () => {
    expect([1, 2, 19, 20, 101].map((n) => countKind(n, 'school', 'en'))).toEqual(['1 school', '2 schools', '19 schools', '20 schools', '101 schools']);
    expect(countKind(1, 'schools', 'en')).toBe('1 school');
    expect(countKind(25, 'școli', 'ro')).toBe('25 de școli');
  });
  it('an unknown kind keeps its text; the slider\'s value says it', () => {
    expect(countText(3, { many: 'things' }, 'en')).toBe('3 things');
    expect(valueText({ kind: 'school', mode: 'circle', minutes: 10, metres: 750, place: 'x' }, 25, 'ro')).toBe('linie dreaptă, 750 m, 25 de școli');
    expect(valueText({ kind: 'school', mode: 'circle', minutes: 10, metres: 750, place: 'x' }, 1, 'en')).toBe('straight line, 750 m, 1 school');
  });
});

describe('row 26: numbers with Intl, the composed question still parseable', () => {
  it('km with the language\'s decimal separator; the eye gets grouping', () => {
    expect(distText(1500, 'ro')).toBe('1,5 km');
    expect(distText(1500, 'en')).toBe('1.5 km');
    expect(distText(1250, 'en')).toBe('1,250 m');
    expect(distText(750, 'ro')).toBe('750 m');
    expect(compose({ kind: 'school', mode: 'circle', minutes: 20, metres: 1500, place: 'Piața Unirii' }, 'ro')).toBe('câte școli sunt la 1,5 km de Piața Unirii');
    expect(compose({ kind: 'school', mode: 'circle', minutes: 20, metres: 1250, place: 'X' }, 'en')).toBe('how many schools within 1250 m of X');
  });
});
