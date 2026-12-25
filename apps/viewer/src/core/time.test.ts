// A place's wall clock to an instant, whatever the zone of the machine running the app.
import { describe, expect, it } from 'vitest';
import { clockLabel, placeSeconds, placeTime, wallClock } from './time';

describe('placeTime', () => {
  it('turns local wall-clock time into the right instant (EET winter, EEST summer, New York)', () => {
    expect(placeTime('2026-11-17T12:00', 'Europe/Bucharest').toISOString()).toBe('2026-11-17T10:00:00.000Z');
    expect(placeTime('2026-07-01T12:00', 'Europe/Bucharest').toISOString()).toBe('2026-07-01T09:00:00.000Z');
    expect(placeTime('2026-11-01T21:30', 'America/New_York').toISOString()).toBe('2026-11-02T02:30:00.000Z');
  });
  it('round-trips through wallClock', () => {
    const w = wallClock(placeTime('2026-10-25T18:45', 'Europe/Bucharest'), 'Europe/Bucharest');
    expect(w).toEqual({ date: '2026-10-25', hours: 18, minutes: 45 });
  });
  it('labels a story time without touching the clock', () => {
    expect(clockLabel('2026-11-17T07:05', 'Europe/Bucharest')).toBe('07:05');
  });
});

describe('now on the map is the place\'s', () => {
  it('counts the seconds from the place\'s midnight, whatever the browser\'s zone', () => {
    const at = new Date('2026-11-05T15:30:20Z');
    expect(placeSeconds(at, 'America/New_York')).toBe(10 * 3600 + 30 * 60 + 20);
    expect(placeSeconds(at, 'Europe/Bucharest')).toBe(17 * 3600 + 30 * 60 + 20);
  });
});

describe('local ISO times for the weather card', () => {
  it('turns a UTC extraction time into the place local time, summer and winter', async () => {
    const { extractedLocalOf } = await import('./time');
    // 2026, Cluj on EEST (+3), New York on EDT (-4).
    expect(extractedLocalOf('2026-10-21T18:29:27Z', 'Europe/Bucharest')).toBe('2026-10-21T21:29');
    expect(extractedLocalOf('2026-10-21T18:29:27Z', 'America/New_York')).toBe('2026-10-21T14:29');
    // After the change to winter time, Cluj on EET (+2).
    expect(extractedLocalOf('2026-11-02T00:30:00Z', 'Europe/Bucharest')).toBe('2026-11-02T02:30');
    expect(extractedLocalOf(undefined, 'Europe/Bucharest')).toBeUndefined();
    expect(extractedLocalOf('not a date', 'Europe/Bucharest')).toBeUndefined();
  });
});
