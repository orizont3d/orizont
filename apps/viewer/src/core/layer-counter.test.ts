// The counter counts only the layers on, calls empty only the ones measured as 0 in view.
import { describe, expect, it } from 'vitest';
import { layerCounter, layerCounterText } from './layer-counter';

const available = [{ id: 'a' }, { id: 'b' }, { id: 'c', counted: false }, { id: 'd' }];
describe('the layer counter', () => {
  it('on of total, with the measured-empty ones', () => {
    const c = layerCounter({ available, activeIds: ['a', 'b', 'c', 'x'], counts: { a: 120, b: 0, c: 0 } });
    expect(c).toEqual({ on: 3, total: 4, empty: 1 });
  });
  it('a layer without a count yet is not called empty', () => {
    expect(layerCounter({ available, activeIds: ['d'], counts: {} }).empty).toBe(0);
  });
  it('the text in both languages, the long form says the empty ones', () => {
    const c = { on: 3, total: 14, empty: 1 };
    expect(layerCounterText(c, 'en')).toEqual({ short: '03 of 14 on', long: '3 of 14 on, 1 with nothing in view' });
    expect(layerCounterText({ ...c, empty: 0 }, 'ro').short).toBe('03 din 14 active');
  });
});
