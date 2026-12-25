import { describe, expect, it } from 'vitest';
import { nightAt, sunAltitude } from './night-time';

describe('opening the sky at night', () => {
  it('keeps a night moment as it is', () => {
    const d = new Date('2026-10-15T21:00:00Z');
    expect(nightAt(23.59, 46.77, d)).toEqual({ when: d, shifted: false });
  });
  it('moves a daytime moment to the first astronomical night after it, the same evening in October', () => {
    const r = nightAt(23.59, 46.77, new Date('2026-10-15T09:00:00Z'));
    expect(r.shifted).toBe(true);
    expect(sunAltitude(23.59, 46.77, r.when)).toBeLessThanOrEqual(-18);
    // in mid-October in Cluj astronomical night begins around 17:30 UTC (20:30 local)
    expect(r.when.getUTCHours()).toBeGreaterThanOrEqual(16);
    expect(r.when.getUTCHours()).toBeLessThanOrEqual(18);
  });
  it('falls back to the darkest moment where the night never gets fully dark', () => {
    const r = nightAt(25.0, 66.5, new Date('2026-06-21T10:00:00Z'));
    expect(r.shifted).toBe(true);
    expect(sunAltitude(25.0, 66.5, r.when)).toBeGreaterThan(-18);
  });
});

describe('opening the diorama in daylight', () => {
  it('moves a night moment to the next morning with the Sun 20 degrees up', async () => {
    const { dayAt, sunAltitude } = await import('./night-time');
    const r = dayAt(23.59, 46.38, new Date('2026-10-15T20:00:00Z'));
    expect(r.shifted).toBe(true);
    expect(sunAltitude(23.59, 46.38, r.when)).toBeGreaterThanOrEqual(20);
    expect(r.when.getUTCDate()).toBe(16);
  });
});
