// The big number: counting up in its own format, the sparkline's runs.
import { describe, expect, it } from 'vitest';
import { countUpText, easeOut, sparkRuns } from './kpi';

describe('count-up', () => {
  it('keeps the number\'s format while counting, and lands on the exact text', () => {
    expect(countUpText('31,250', 1)).toBe('31,250');
    expect(countUpText('31,250', 0)).toBe('0');
    expect(countUpText('31,250', 0.5)).toBe('27,344'); // easeOut(0.5) = 0.875
    expect(countUpText('31.250', 0.5)).toBe('27.344');  // ro thousands
    expect(countUpText('12.5', 0.5)).toBe('10.9');      // decimals kept
    expect(countUpText('12,5 km2', 0.5)).toBe('10,9 km2');
    expect(countUpText('+54%', 0.5)).toBe('+47%');
    expect(countUpText('n/a', 0.5)).toBe('n/a');
    expect(easeOut(0)).toBe(0); expect(easeOut(1)).toBe(1); expect(easeOut(2)).toBe(1);
  });
});

describe('sparkline', () => {
  it('fits the values in the box, breaks at gaps, and needs two values', () => {
    const r = sparkRuns([0, 10, null, 5, 5], 100, 20);
    expect(r).toHaveLength(2); // before the gap and after it
    expect(r[0]).toEqual([[0, 20], [25, 0]]);
    expect(r[1]).toEqual([[75, 10], [100, 10]]);
    expect(sparkRuns([1, null, 2, 3], 30, 10)).toEqual([[[20, 5], [30, 0]]]);
    expect(sparkRuns([3], 10, 10)).toEqual([]);
  });
});
