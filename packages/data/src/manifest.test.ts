// The stats a caption names: `{layer.<a>-over-<b>}`, `{layer.<a>-minus-<b>}`, `-r<N>` and `-d<N>`.
import { describe, expect, it } from 'vitest';
import { statOf } from './manifest';

describe('statOf', () => {
  const stats = { a: 30, b: 20, 'x-over-y': 7, km: 35.4, ha: 2.58 };
  it('reads a stat, a ratio, a difference and a rounding', () => {
    expect(statOf(stats, 'a')).toBe(30);
    expect(statOf(stats, 'a-over-b')).toBe(50);
    expect(statOf(stats, 'a-minus-b')).toBe(10);
    expect(statOf(stats, 'x-over-y')).toBe(7);
    expect(statOf(stats, 'km-r5')).toBe(35);
    expect(statOf(stats, 'ha-d1')).toBe(2.6);
    expect(statOf(stats, 'a-over-zero')).toBeUndefined();
    expect(statOf(undefined, 'a')).toBeUndefined();
  });

  it('cuts at the last separator with a name on both sides, like before', () => {
    const s = { 'p-over-q': 30, r: 20, p: 10, 'q-over-': 5 };
    expect(statOf(s, 'p-over-q-over-r')).toBe(50);
    expect(statOf({ a: 3, 'b-minus-': 1 }, 'a-minus-b-minus-')).toBe(2);
    expect(statOf({ a: 1, b: 1 }, '-over-b')).toBeUndefined();
    expect(statOf({ a: 1, b: 1 }, 'a-over-')).toBeUndefined();
    expect(statOf({ a: 1, b: 1 }, 'a-over-\nb')).toBeUndefined();
  });

  it('stays fast on a long key made of separators', () => {
    for (const key of [`a-over-${'a-over-a'.repeat(30_000)}\n`, `a-minus-${'a-minus-a'.repeat(30_000)}\n`]) {
      const t0 = performance.now();
      expect(statOf({ a: 1 }, key)).toBeUndefined();
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});
