// Rain and snow: fixed seeds, drops that fall and wrap, near drops faster, the wind pushing sideways.
import { describe, expect, it } from 'vitest';
import { PRECIP, dropAt, realPrecip, seedOf } from './precip';
import { weatherAt, type CloudSnapshot } from './real-clouds';

describe('precip', () => {
  it('seeds every drop the same way on every run, inside the frame', () => {
    expect(seedOf(7)).toEqual(seedOf(7));
    expect(seedOf(7)).not.toEqual(seedOf(8));
    for (let i = 0; i < 200; i++) for (const v of seedOf(i)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('falls down the frame and wraps to the top', () => {
    const look = { ...PRECIP, kind: 'rain' as const, wind: 0 };
    const a = dropAt([0.5, 0.1, 1], 0, look), b = dropAt([0.5, 0.1, 1], 0.2, look);
    expect(b[1]).toBeGreaterThan(a[1]);
    expect(b[0]).toBeCloseTo(a[0], 9);
    const later = dropAt([0.5, 0.1, 1], 10, look);
    expect(later[1]).toBeGreaterThanOrEqual(0); expect(later[1]).toBeLessThan(1);
  });
  it('drops near ones faster than far ones, snow slower than rain, the wind to the side', () => {
    const rain = { ...PRECIP, kind: 'rain' as const, wind: 0 };
    expect(dropAt([0, 0, 1], 0.1, rain)[1]).toBeGreaterThan(dropAt([0, 0, 0], 0.1, rain)[1]);
    expect(dropAt([0, 0, 1], 0.1, { ...rain, kind: 'snow' })[1]).toBeLessThan(dropAt([0, 0, 1], 0.1, rain)[1]);
    expect(dropAt([0.2, 0, 1], 0.1, { ...rain, wind: 0.3 })[0]).toBeGreaterThan(0.2);
  });
  it('rains only at the hours it rained, as dense as it fell, and keeps the streets wet two hours', () => {
    const n = null;
    const snap: CloudSnapshot = { start: '2026-10-20T00:00', hours: 6, cover: [0, 0, 0, 0, 0, 0], low: [], mid: [], high: [], wind_kmh: [], wind_from: [],
      rain_mm: [0, 4, 0, 0, 0, n], showers_mm: [0, 0, 0, 0, 0, 0], snow_cm: [0, 0, 0, 0, 1, 0], snow_depth_m: [0, 0, 0, 0, 0.02, 0.03] };
    const real = { ...PRECIP, source: 'real' as const, kind: 'none' as const };
    expect(realPrecip(real, weatherAt(snap, '2026-10-20T00:10')).kind).toBe('none');
    const pour = realPrecip(real, weatherAt(snap, '2026-10-20T01:20'));
    expect(pour.kind).toBe('rain');
    expect(pour.density).toBeCloseTo(PRECIP.density * 2, 6);
    expect(weatherAt(snap, '2026-10-20T03:00')?.wet).toBe(true);
    expect(weatherAt(snap, '2026-10-20T04:00')?.wet).toBe(false);
    expect(realPrecip(real, weatherAt(snap, '2026-10-20T04:00')).kind).toBe('snow');
    expect(weatherAt(snap, '2026-10-20T05:00')?.snowDepthM).toBe(0.03);
    // No weather (no clock, outside the snapshot, an old snapshot): the theme's own kind; manual ignores the weather.
    expect(realPrecip({ ...real, kind: 'rain' }, weatherAt(snap, '2026-11-20T01:00')).kind).toBe('rain');
    expect(weatherAt({ ...snap, rain_mm: undefined }, '2026-10-20T01:00')).toBeNull();
    expect(realPrecip({ ...PRECIP, kind: 'snow' }, weatherAt(snap, '2026-10-20T00:00')).kind).toBe('snow');
  });
});
