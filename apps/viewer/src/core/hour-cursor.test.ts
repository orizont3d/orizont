import { describe, expect, it } from 'vitest';
import { followsClock, halfHour, halfHoursOf, hourOf } from './hour-cursor';

describe('an hourly chart whose cursor follows the step clock', () => {
  it('reads the local hour of a clock', () => {
    expect(hourOf('2026-11-12T07:50')).toBeCloseTo(7.833, 3);
    expect(hourOf(undefined)).toBeNull();
    expect(halfHour(7.83)).toBe(7.5);
    expect(halfHour(12)).toBe(12);
  });

  it('lists the half hours of the span, and none without one', () => {
    const hs = halfHoursOf('2026-11-12T07:50', '2026-11-12T17:45');
    expect(hs[0]).toBe(7.5);
    expect(hs.at(-1)).toBe(17.5);
    expect(hs).toHaveLength(21);
    expect(halfHoursOf('2026-11-12T07:50', undefined)).toEqual([]);
    expect(halfHoursOf('2026-11-12T08:00', '2026-11-12T07:00')).toEqual([]);
  });

  it('only an hourly series on a step with a span follows the clock', () => {
    expect(followsClock('hours', { t: '2026-11-12T07:50', t2: '2026-11-12T17:45' })).toBe(true);
    expect(followsClock('categories', { t: '2026-11-12T07:50', t2: '2026-11-12T17:45' })).toBe(false);
    expect(followsClock('hours', { t: '2026-11-12T07:50' })).toBe(false);
  });
});
