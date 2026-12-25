import { describe, expect, it } from 'vitest';
import { fillNumbers, fractionOf, type Manifest } from '@orizont3d/data/manifest';

describe('a share in words, the nearest of a half, a third, a quarter, a fifth, a tenth', () => {
  it('the nearest fraction, EN and RO', () => {
    expect(fractionOf(20.3, 'en')).toBe('a fifth');
    expect(fractionOf(20.3, 'ro')).toBe('o cincime');
    expect(fractionOf(9, 'en')).toBe('a tenth');
    expect(fractionOf(26, 'en')).toBe('a quarter');
    expect(fractionOf(31, 'ro')).toBe('o treime');
    expect(fractionOf(48, 'ro')).toBe('o jumătate');
  });
  it('at the borders: an equal distance takes the smaller fraction', () => {
    // 15 % is as far from a tenth as from a fifth: a tenth.
    expect(fractionOf(15, 'en')).toBe('a tenth');
    // 22.5 % between a fifth and a quarter: a fifth.
    expect(fractionOf(22.5, 'en')).toBe('a fifth');
    // Just past the middle: the larger.
    expect(fractionOf(22.6, 'en')).toBe('a quarter');
    // (1/4 + 1/3) / 2 = 29.1666 %: a quarter; (1/3 + 1/2) / 2 = 41.666 %: a third.
    expect(fractionOf(29.1666, 'en')).toBe('a quarter');
    expect(fractionOf(41.6666, 'en')).toBe('a third');
  });
  it('{layer.<pct>-frac} in a text', () => {
    const m = { viewshed: { stats: { cetatuia_city_pct: 20.3 } } } as unknown as Manifest;
    expect(fillNumbers('About {viewshed.cetatuia_city_pct-frac} of Cluj', m, 'en')).toBe('About a fifth of Cluj');
    expect(fillNumbers('Circa {viewshed.cetatuia_city_pct-frac} din Cluj', m, 'ro')).toBe('Circa o cincime din Cluj');
  });
});
