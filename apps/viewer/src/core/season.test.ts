import { describe, expect, it } from 'vitest';
import { dateOfDay, dayOfYear, daysIn, seasonTicks, withDay } from './season';

describe('the date through the year', () => {
  it('day of the year, both ways, leap years counted', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-10-20')).toBe(293);
    expect(dateOfDay(2026, 293)).toBe('2026-10-20');
    expect(daysIn(2028)).toBe(366);
    expect(dateOfDay(2028, 60)).toBe('2028-02-29');
    expect(dateOfDay(2026, 400)).toBe('2026-12-31');
  });
  it('moving the day keeps the hour', () => {
    expect(withDay('2026-10-20T18:42', dayOfYear('2026-06-21'))).toBe('2026-06-21T18:42');
  });
  it('the turning points in order through the year', () => {
    const t = seasonTicks(2026).map((x) => x.day);
    expect(t).toEqual([...t].sort((a, b) => a - b));
    expect(t[1]).toBe(172);
  });
});
