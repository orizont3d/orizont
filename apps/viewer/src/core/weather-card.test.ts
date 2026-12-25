import { describe, expect, it } from 'vitest';
import type { CloudSnapshot } from './real-clouds';
import { compassPoint, weatherAnnouncement, weatherCard, weatherLines } from './weather-card';

// Four hours from 2026-10-26T12:00 local.
const snap = (over: Partial<CloudSnapshot> = {}): CloudSnapshot => ({
  start: '2026-10-26T12:00', hours: 4,
  cover: [5, 40, 90, 70], low: [0, 10, 60, 50], mid: [0, 0, 0, 0], high: [5, 30, 30, 20],
  wind_kmh: [10, 10, 10, 10], wind_from: [0, 0, 0, 0],
  temp_c: [12.4, 13.6, null, 9], rain_mm: [0, 0, 0, 0.6], showers_mm: [0, 0, 0, 0], snow_cm: [0, 0, 0, 0], snow_depth_m: [0, 0, 0, 0],
  wind10_kmh: [14.2, 8, 5, 20], wind10_from: [315, 90, 180, 270],
  ...over,
});

describe('the real weather card', () => {
  it('reads the hour of the clock, with the same sky as the layers', () => {
    expect(weatherCard(snap(), '2026-10-26T12:10')).toEqual({ hour: '2026-10-26T12:00', tempC: 12, wind: { kmh: 14.2, from: 315 }, sky: 'clear', forecast: false });
    expect(weatherCard(snap(), '2026-10-26T13:00')?.sky).toBe('partly');
    expect(weatherCard(snap(), '2026-10-26T14:00')?.sky).toBe('overcast');
    expect(weatherCard(snap(), '2026-10-26T15:00')?.sky).toBe('rain');
    expect(weatherCard(snap({ snow_cm: [0, 0, 0, 0.4] }), '2026-10-26T15:00')?.sky).toBe('snow');
  });

  it('says fog only when the snapshot says so', () => {
    const s = { ...snap(), code: [45, null, null, null], visibility_m: [800, 20000, 20000, 20000] };
    expect(weatherCard(s, '2026-10-26T12:00')?.sky).toBe('fog');
    expect(weatherCard(s, '2026-10-26T13:00')?.sky).toBe('partly');
  });

  it('is null without a snapshot, a clock or an hour inside it (null over wrong)', () => {
    expect(weatherCard(null, '2026-10-26T12:00')).toBeNull();
    expect(weatherCard(snap(), undefined)).toBeNull();
    expect(weatherCard(snap(), '2026-10-27T12:00')).toBeNull();
    expect(weatherCard(snap(), '2026-10-26T09:00')).toBeNull();
  });

  it('keeps a missing value missing', () => {
    const c = weatherCard(snap(), '2026-10-26T14:00')!;
    expect(c.tempC).toBeNull();
    expect(weatherLines(c, 'ro').main).toBe('- °C · vânt 5 km/h din S');
    expect(weatherCard(snap({ cover: [null, 40, 90, 70] }), '2026-10-26T12:00')?.sky).toBeNull();
  });

  it('marks the hours after the snapshot was taken as a forecast', () => {
    expect(weatherCard(snap(), '2026-10-26T13:00', '2026-10-26T12:40')?.forecast).toBe(true);
    expect(weatherCard(snap(), '2026-10-26T12:00', '2026-10-26T12:40')?.forecast).toBe(false);
    const l = weatherLines(weatherCard(snap(), '2026-10-26T13:00', '2026-10-21T21:29')!, 'ro', '2026-10-21T21:29');
    expect(l.when).toBe('13:00, 26 oct · prognoza din 21 oct');
  });

  it('writes the card in both languages', () => {
    const c = weatherCard(snap(), '2026-10-26T12:00')!;
    expect(weatherLines(c, 'ro')).toEqual({ main: '12 °C · vânt 14 km/h din NV', sky: 'Senin', when: '12:00, 26 oct', source: 'Open-Meteo' });
    expect(weatherLines(c, 'en').main).toBe('12 °C · wind 14 km/h from NW');
    expect(weatherAnnouncement(c, 'en')).toBe('Weather: 12 °C · wind 14 km/h from NW, clear, 12:00, 26 Oct, Open-Meteo.');
    expect(weatherAnnouncement(null, 'ro')).toBe('Vremea: fără date pentru această oră.');
  });

  it('names the wind on 16 points', () => {
    expect(compassPoint(0, 'ro')).toBe('N');
    expect(compassPoint(359, 'en')).toBe('N');
    expect(compassPoint(270, 'ro')).toBe('V');
    expect(compassPoint(202.5, 'en')).toBe('SSW');
    expect(compassPoint(-90, 'en')).toBe('W');
  });
});
