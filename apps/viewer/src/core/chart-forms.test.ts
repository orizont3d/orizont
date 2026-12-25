import { describe, expect, it } from 'vitest';
import { rankSeries, slopeSeries } from './chart-forms';

const r = (id: string, value: number | null) => ({ id, name: id.toUpperCase(), value, text: String(value), label: [0, 0] as [number, number] });
const L = { ro: 'x', en: 'x' };

describe('the new chart forms', () => {
  it('sorts every unit with a value, largest first, and marks the current one', () => {
    const s = rankSeries('a', [r('b', 2), r('a', 5), r('c', null), r('d', 3)], L, 'min', false, 'd')!;
    expect(s.kind).toBe('ordered');
    expect(s.x).toEqual(['A', 'D', 'B']);
    expect(s.current).toBe(1);
  });
  it('turns diverging when the metric is a change or a value is negative', () => {
    expect(rankSeries('a', [r('a', 5), r('b', -2), r('c', 1)], L)!.kind).toBe('diverging');
    expect(rankSeries('a', [r('a', 5), r('b', 2), r('c', 1)], L, '%', true)!.kind).toBe('diverging');
  });
  it('needs three units for a ranking and two for a slope', () => {
    expect(rankSeries('a', [r('a', 1), r('b', 2)], L)).toBeNull();
    const s = slopeSeries('s', L, ['1975', '2020'], [{ name: 'A', from: 10, to: 30 }, { name: 'B', from: 20, to: 25 }, { name: 'C', from: null, to: 3 }])!;
    expect(s.x).toEqual(['A', 'B']);
    expect(s.from).toEqual([10, 20]);
  });
});
