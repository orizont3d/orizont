import { describe, expect, it } from 'vitest';
import { CLOCK_MIN_MS, CLOCK_STEP_MIN, clockDue } from './clock-throttle';

describe('Play sets the map\'s time when the light has moved visibly', () => {
  it('the first clock, then every 5 minutes of clock and 100 ms of wall time at most', () => {
    expect(clockDue(null, '2026-11-05T07:14', 0)).toBe(true);
    expect(clockDue('2026-11-05T07:14', '2026-11-05T07:14', 500)).toBe(false);
    expect(clockDue('2026-11-05T07:14', '2026-11-05T07:18', 500)).toBe(false);
    expect(clockDue('2026-11-05T07:14', '2026-11-05T07:19', 500)).toBe(true);
    expect(clockDue('2026-11-05T07:14', '2026-11-05T07:30', CLOCK_MIN_MS - 1)).toBe(false);
    expect(CLOCK_STEP_MIN).toBe(5);
  });
  it('a jump back (a new step, a seek) or another day: at once', () => {
    expect(clockDue('2026-11-05T16:30', '2026-11-05T12:00', 0)).toBe(true);
    expect(clockDue('2026-11-05T12:00', '2026-11-07T12:00', 0)).toBe(true);
  });
  it('the day in ten seconds (07:14 -> 17:05) sets the map at most ~10 times a second instead of ~60', () => {
    let last: string | null = null, at = -1e9, n = 0;
    for (let ms = 0; ms <= 10000; ms += 1000 / 60) {
      const m = Math.round(434 + ((1025 - 434) * ms) / 10000), t = `2026-11-05T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (t !== last && clockDue(last, t, ms - at)) { last = t; at = ms; n++; }
    }
    expect(n).toBeLessThanOrEqual(101);
    expect(n).toBeGreaterThan(90);
  });
});
