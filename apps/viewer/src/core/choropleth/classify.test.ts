import { describe, expect, it } from 'vitest';
import { classify, classOf, jenksBreaks, parseBreakList, quantileSorted } from './classify';

const ok = (r: ReturnType<typeof classify>) => { if (!r.ok) throw new Error(r.error); return r.value; };

// Smallest within-class sum of squared deviations over every split of a sorted array into k runs (brute force).
function bestSsd(s: number[], k: number): { ssd: number; breaks: number[] } {
  const ssd = (a: number, b: number) => { const x = s.slice(a, b + 1), m = x.reduce((p, q) => p + q, 0) / x.length; return x.reduce((p, q) => p + (q - m) ** 2, 0); };
  let best = { ssd: Infinity, breaks: [] as number[] };
  const rec = (start: number, left: number, cuts: number[], acc: number) => {
    if (left === 1) { const t = acc + ssd(start, s.length - 1); if (t < best.ssd) best = { ssd: t, breaks: [...cuts.map((c) => s[c]), s[s.length - 1]] }; return; }
    for (let e = start; e <= s.length - left; e++) rec(e + 1, left - 1, [...cuts, e + 1], acc + ssd(start, e));
  };
  rec(0, k, [], 0);
  best.breaks = [s[0], ...best.breaks];
  return best;
}

describe('equal interval', () => {
  it('cuts the range in equal parts', () => {
    expect(ok(classify([0, 10, 3, 7, 100], 'equal', 4)).breaks).toEqual([0, 25, 50, 75, 100]);
  });
  it('ignores nulls', () => { expect(ok(classify([null, 0, 30, undefined], 'equal', 3)).breaks).toEqual([0, 10, 20, 30]); });
});

describe('quantiles', () => {
  it('splits 1..9 in three groups of three', () => {
    const v = ok(classify([1, 2, 3, 4, 5, 6, 7, 8, 9], 'quantile', 4));
    expect(v.breaks).toEqual([1, 3, 5, 7, 9]);
    expect(quantileSorted([1, 2, 3, 4], 0.5)).toBe(2.5);
  });
  it('merges tied edges and says so', () => {
    const v = ok(classify([1, 1, 1, 1, 1, 1, 2, 9], 'quantile', 4));
    expect(v.breaks.length).toBeLessThan(5);
    expect(v.notes.join(' ')).toContain('Tied edges were merged');
    expect(v.breaks.every((b, i) => i === 0 || b > v.breaks[i - 1])).toBe(true);
  });
});

describe('Jenks natural breaks', () => {
  it('finds the three obvious groups of a small known example', () => {
    const data = [1, 2, 3, 10, 11, 12, 20, 21, 22];
    expect(ok(classify(data, 'jenks', 3)).breaks).toEqual([1, 10, 20, 22]);
  });
  it('matches the brute-force optimum on an uneven example', () => {
    const data = [1, 2, 4, 7, 8, 9, 15, 16, 30, 31, 33, 60];
    for (const k of [3, 4, 5]) {
      const best = bestSsd(data, k);
      expect(jenksBreaks(data, k)).toEqual(best.breaks);
    }
  });
  it('is not fooled by order or nulls', () => {
    expect(ok(classify([22, null, 1, 12, 3, 20, 10, 11, 2, 21], 'jenks', 3)).breaks).toEqual([1, 10, 20, 22]);
  });
  it('uses fewer classes when there are fewer distinct values', () => {
    const v = ok(classify([1, 1, 5, 5, 9, 9], 'jenks', 5));
    expect(v.breaks).toEqual([1, 5, 9, 9]);
    expect(v.notes.join(' ')).toContain('3 distinct');
  });
});

describe('manual breaks', () => {
  it('uses the interior edges the person gave, with min and max as the ends', () => {
    const v = ok(classify([2, 14, 33, 90], 'manual', 0, [10, 25, 50]));
    expect(v.breaks).toEqual([2, 10, 25, 50, 90]);
    expect(v.requested).toBe(4);
  });
  it('refuses unordered edges and a count outside 3 to 7', () => {
    expect(classify([1, 2, 3], 'manual', 0, [5, 5])).toMatchObject({ ok: false, error: 'manual-invalid' });
    expect(classify([1, 2, 3], 'manual', 0, [5, 4])).toMatchObject({ ok: false, error: 'manual-invalid' });
    expect(classify([1, 2, 3], 'manual', 0, [5])).toMatchObject({ ok: false, error: 'classes-range' });
    expect(classify([1, 2, 3], 'manual', 0, [1, 2, 3, 4, 5, 6, 7])).toMatchObject({ ok: false, error: 'classes-range' });
  });
  it('reads a typed list with the stated convention', () => {
    expect(parseBreakList('10; 25,5; 50', 'comma')).toEqual({ edges: [10, 25.5, 50], bad: null });
    expect(parseBreakList('10, 25.5, 1,000', 'dot')).toEqual({ edges: [10, 25.5, 1000], bad: null });
    expect(parseBreakList('10 abc', 'dot').bad).toBe('abc');
    expect(parseBreakList('10 25.5', null).bad).toBe('25.5');
  });
});

describe('limits', () => {
  it('3 to 7 classes only', () => {
    for (const k of [2, 8, 3.5]) expect(classify([1, 2, 3, 4], 'equal', k)).toMatchObject({ ok: false, error: 'classes-range' });
    for (const k of [3, 7]) expect(classify([1, 2, 3, 4, 5, 6, 7, 8], 'equal', k).ok).toBe(true);
  });
  it('no numbers, no classes', () => { expect(classify([null, null], 'equal', 4)).toMatchObject({ ok: false, error: 'no-values' }); });
  it('all values equal: one class', () => {
    const v = ok(classify([5, 5, 5], 'quantile', 4));
    expect(v.breaks).toEqual([5, 5]);
    expect(classOf(5, v.breaks)).toBe(0);
  });
});

describe('classOf', () => {
  const b = [0, 10, 20, 30];
  it('lower edge in, upper edge out, except the last class which takes the maximum', () => {
    expect([0, 9.99, 10, 19.9, 20, 30].map((x) => classOf(x, b))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('null is -1 (no data), never class 0', () => { expect([null, undefined, NaN].map((x) => classOf(x, b))).toEqual([-1, -1, -1]); });
});
