import { describe, expect, it } from 'vitest';
import { clockAtProgress, epochAtProgress, scrubs } from './scroll-scrub';

const TZ = 'Europe/Bucharest';
describe('clockAtProgress', () => {
  const step = { t: '2026-06-21T05:00', t2: '2026-06-21T21:00' };
  it('runs from t to t2 with the progress', () => {
    expect(clockAtProgress(step, 0, TZ)).toBe('2026-06-21T05:00');
    expect(clockAtProgress(step, 0.5, TZ)).toBe('2026-06-21T13:00');
    expect(clockAtProgress(step, 1, TZ)).toBe('2026-06-21T21:00');
  });
  it('is the same going back as going forward, and clamps', () => {
    expect(clockAtProgress(step, 0.25, TZ)).toBe(clockAtProgress(step, 0.25, TZ));
    expect(clockAtProgress(step, -1, TZ)).toBe('2026-06-21T05:00');
    expect(clockAtProgress(step, 9, TZ)).toBe('2026-06-21T21:00');
  });
  it('stays on t without t2 or under reduced motion; nothing without t', () => {
    expect(clockAtProgress({ t: '2026-06-21T12:00' }, 0.7, TZ)).toBe('2026-06-21T12:00');
    expect(clockAtProgress(step, 0.7, TZ, true)).toBe('2026-06-21T05:00');
    expect(clockAtProgress({}, 0.5, TZ)).toBeUndefined();
  });
  it('crosses midnight on the place date', () => {
    expect(clockAtProgress({ t: '2026-06-21T22:00', t2: '2026-06-22T02:00' }, 0.5, TZ)).toBe('2026-06-22T00:00');
  });
});

describe('epochAtProgress', () => {
  const v = [1900, 1950, 2000, 2020];
  it('shows the epochs in equal shares of the step, the last at the end', () => {
    expect([0, 0.24, 0.26, 0.5, 0.74, 0.99, 1].map((k) => epochAtProgress(v, k))).toEqual([1900, 1900, 1950, 2000, 2000, 2020, 2020]);
  });
  it('is the full picture under reduced motion, and with no values', () => {
    expect(epochAtProgress(v, 0.3, true)).toBeUndefined();
    expect(epochAtProgress([], 0.3)).toBeUndefined();
  });
});

describe('scrubs', () => {
  it('is true for a clock sweep or an epoch run only', () => {
    expect(scrubs({ t: 'a', t2: 'b' })).toBe(true);
    expect(scrubs({ epochRun: true })).toBe(true);
    expect(scrubs({ t: 'a' })).toBe(false);
  });
});
