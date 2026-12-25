// The token gate's reader (scripts/check-public-tokens-lib.mts).
import { describe, expect, it } from 'vitest';
import { stringsOf, unfilled } from './check-public-tokens-lib.mts';

describe('no unfilled number in a reader\'s text', () => {
  // the page's reader, for a manifest with budget_cities.b3 = 250 only
  const fill = (t: string) => t.replace('{budget_cities.b3}', '250');
  it('finds every string with its path', () => {
    expect(stringsOf({ a: { en: 'x', ro: 'y' }, b: [1, 'z'] })).toEqual([{ where: 'a.en', text: 'x' }, { where: 'a.ro', text: 'y' }, { where: 'b.1', text: 'z' }]);
  });
  it('a token the manifest fills passes; one it cannot fill fails, in its own language only', () => {
    const t = stringsOf({ label: { en: '{budget_cities.b3} lei or more', ro: '{budget_cities.b4} lei' } });
    expect(unfilled(t, fill, 'en')).toEqual([]);
    expect(unfilled(t, fill, 'ro').map((x) => x.where)).toEqual(['label.ro']);
    expect(unfilled(stringsOf({ v: '~{noise-pa.people}' }), fill, 'en').length).toBe(1);
    expect(unfilled(stringsOf({ v: 'no token {here}' }), fill, 'en')).toEqual([]);
  });
});
