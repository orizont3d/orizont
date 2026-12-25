import { describe, expect, it } from 'vitest';
import { sinceLast, undelta } from './pulses';

describe('pulses on the real departures', () => {
  it('reads the delta-encoded timetable', () => {
    expect(undelta([360, 240, 600])).toEqual([360, 600, 1200]);
  });
  it('knows how long ago the last train left, across midnight', () => {
    const t = [360, 600, 1200, 86000];
    expect(sinceLast(t, 610)).toBe(10);
    expect(sinceLast(t, 600)).toBe(0);
    expect(sinceLast(t, 100)).toBe(100 + 86400 - 86000);
    expect(sinceLast([], 100)).toBe(Infinity);
  });
});
