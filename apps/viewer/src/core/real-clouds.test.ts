import { describe, expect, it } from 'vitest';
import { cloudsAt, LOW_DECK_M, MID_DECK_M, temperatureAt, type CloudSnapshot } from './real-clouds';

const snap: CloudSnapshot = {
  start: '2026-10-20T00:00', hours: 3,
  cover: [81, null, 10], low: [22, 0, 10], mid: [69, 0, 0], high: [2, 0, 0],
  wind_kmh: [36, 10, 18], wind_from: [180, 0, 270],
};

describe('cloudsAt', () => {
  it('the hour asked: cover as a share, the mid deck when it carries more, the wind as m/s towards', () => {
    expect(cloudsAt(snap, '2026-10-20T00:00')).toEqual({ hour: '2026-10-20T00:00', coverage: 0.81, altitude: MID_DECK_M, drift: 10, wind: 0 });
  });
  it('the nearest hour: 02:20 reads 02:00, low deck, the wind from the west blows east', () => {
    expect(cloudsAt(snap, '2026-10-20T02:20')).toMatchObject({ hour: '2026-10-20T02:00', coverage: 0.1, altitude: LOW_DECK_M, drift: 5, wind: 90 });
  });
  it('null over wrong: no clock, outside the snapshot, a missing hour', () => {
    expect(cloudsAt(snap, undefined)).toBeNull();
    expect(cloudsAt(snap, '2026-10-19T23:00')).toBeNull();
    expect(cloudsAt(snap, '2026-10-20T05:00')).toBeNull();
    expect(cloudsAt(snap, '2026-10-20T01:00')).toBeNull();
    expect(cloudsAt(null, '2026-10-20T00:00')).toBeNull();
  });
});

describe('temperatureAt', () => {
  it('the nearest hour, rounded; null over wrong', () => {
    const withTemp = { ...snap, temp_c: [12.4, null, 9.6] };
    expect(temperatureAt(withTemp, '2026-10-20T00:20')).toBe(12);
    expect(temperatureAt(withTemp, '2026-10-20T02:00')).toBe(10);
    expect(temperatureAt(withTemp, '2026-10-20T01:00')).toBeNull();
    expect(temperatureAt(snap, '2026-10-20T00:00')).toBeNull();
    expect(temperatureAt(withTemp, undefined)).toBeNull();
  });
});

describe('fog and overcast only when the weather says so (points 198, 205)', () => {
  it('reads fog from the WMO code or the visibility, null without them', async () => {
    const { fogAt } = await import('./real-clouds');
    const withFog = { ...snap, code: [45, 3, 0], visibility_m: [300, 20000, 800] };
    expect(fogAt(withFog, '2026-10-20T00:00')).toBe(true);
    expect(fogAt(withFog, '2026-10-20T01:00')).toBe(false);
    expect(fogAt(withFog, '2026-10-20T02:00')).toBe(true);
    expect(fogAt(snap, '2026-10-20T00:00')).toBeNull();
  });

  it('calls the sky overcast at 85 % cover or more', async () => {
    const { overcastAt } = await import('./real-clouds');
    expect(overcastAt({ ...snap, cover: [90, 50, null] }, '2026-10-20T00:00')).toBe(true);
    expect(overcastAt({ ...snap, cover: [90, 50, null] }, '2026-10-20T01:00')).toBe(false);
    expect(overcastAt({ ...snap, cover: [90, 50, null] }, '2026-10-20T02:00')).toBeNull();
  });
});
