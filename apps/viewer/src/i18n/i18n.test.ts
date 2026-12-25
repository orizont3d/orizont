import { describe, expect, it } from 'vitest';
import { en } from './en';
import { ro } from './ro';
import { formatMessage, formatNumber, formatPercent, makeT, pluralCategory, text } from './index';

type Tree = { [k: string]: string | Tree };
const leaves = (t: Tree, p = ''): Array<[string, string]> => Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)));
/** The top-level params of a message (the words inside plural branches are text, not params). */
const params = (m: string) => {
  const out = new Set<string>();
  let depth = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] === '{') { if (depth === 0) out.add(m.slice(i + 1).split(/[,}]/)[0].trim()); depth++; } else if (m[i] === '}') depth--;
  }
  return [...out].sort();
};

describe('the catalogs', () => {
  const E = new Map(leaves(en as unknown as Tree));
  const R = new Map(leaves(ro as unknown as Tree));
  it('have the same keys', () => {
    expect([...R.keys()].sort()).toEqual([...E.keys()].sort());
  });
  it('use the same params in both languages', () => {
    for (const [k, v] of E) expect([k, params(R.get(k) ?? '')]).toEqual([k, params(v)]);
  });
  it('have no empty text and no cedilla ş / ţ in Romanian', () => {
    for (const [k, v] of [...E, ...R]) expect([k, v.trim().length > 0]).toEqual([k, true]);
    for (const [k, v] of R) expect([k, /[şţŞŢ]/.test(v)]).toEqual([k, false]);
  });
});

describe('t', () => {
  it('reads a key in a language, with params', () => {
    expect(text('en', 'notices.reload')).toBe('Reload');
    expect(makeT('ro')('shell.map', { name: 'Cluj-Napoca' })).toBe('Hartă: Cluj-Napoca');
  });
  it('Romanian plurals: one / few / other (CLDR)', () => {
    expect([0, 1, 2, 19, 20, 21, 100, 101, 102, 119, 120, 1.5].map((n) => pluralCategory('ro', n))).toEqual(
      ['few', 'one', 'few', 'few', 'other', 'other', 'other', 'few', 'few', 'few', 'other', 'few']);
    const m = '{n, plural, one {# zi} few {# zile} other {# de zile}}';
    expect([1, 2, 19, 20, 101].map((n) => formatMessage('ro', m, { n }))).toEqual(['1 zi', '2 zile', '19 zile', '20 de zile', '101 zile']);
    expect([1, 2].map((n) => formatMessage('en', '{n, plural, one {# day} other {# days}}', { n }))).toEqual(['1 day', '2 days']);
    expect(formatMessage('en', '{n, plural, =0 {none} one {one} other {#}}', { n: 0 })).toBe('none');
  });
  it('numbers by Intl: ro-RO comma decimals, a year stays as is', () => {
    expect(formatNumber('ro', 12345.6, { maximumFractionDigits: 1 })).toBe('12.345,6');
    expect(formatNumber('en', 12345.6, { maximumFractionDigits: 1 })).toBe('12,345.6');
    expect(formatMessage('ro', '{x, number, 1} m', { x: 3.14159 })).toBe('3,1 m');
    expect(formatMessage('ro', 'în {year}', { year: 2026 })).toBe('în 2026');
    expect(formatMessage('ro', '{n, plural, one {# clădire} other {# clădiri}}', { n: 1234 })).toBe('1.234 clădiri');
    expect([formatPercent('ro', 12.4), formatPercent('en', 12.4)]).toEqual(['12 %', '12%']);
  });
  it('a missing key reads as the key, never empty', () => {
    expect(text('en', 'no.such' as never)).toBe('no.such');
  });
});
