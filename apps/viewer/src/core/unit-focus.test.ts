import { describe, expect, it } from 'vitest';
import { focusedUnit, focusUnit, onUnitChart, onUnitFocus, unitChartShown } from './unit-focus';

describe('the neighbourhood in focus', () => {
  it('tells the listeners once per change, and when a chart of units is shown', () => {
    const seen: (string | null)[] = [];
    const off = onUnitFocus((n) => seen.push(n));
    focusUnit('Marasti'); focusUnit('Marasti'); focusUnit(null);
    off(); focusUnit('Gruia');
    expect(seen).toEqual(['Marasti', null]);
    expect(focusedUnit()).toBe('Gruia');
    let charts = 0;
    const offC = onUnitChart(() => charts++);
    const r1 = unitChartShown(); offC(); const r2 = unitChartShown();
    expect(charts).toBe(1);
    r1(); r2();
  });
  it('says when the last chart of units goes, and clears the focus then', () => {
    const seen: boolean[] = [];
    const off = onUnitChart((shown) => seen.push(shown));
    const a = unitChartShown(), b = unitChartShown();
    focusUnit('Marasti');
    a(); a();
    expect(focusedUnit()).toBe('Marasti');
    b();
    expect(seen).toEqual([true, true, true, false]);
    expect(focusedUnit()).toBeNull();
    off();
  });
});
