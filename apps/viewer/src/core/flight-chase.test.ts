import { describe, expect, it } from 'vitest';
import { flightLabel, pickTrack, recordingFromTrack, type FlightTrack } from './flight-chase';

// A plane flying due east over Cluj at 2,000 m, 100 m/s, one point every 10 s.
const east: FlightTrack = { id: 'a-0', day: '2026-10-14', kind: 'airline', flight: 'TEST12', pts: Array.from({ length: 13 }, (_, i) => [23.5 + i * 0.013, 46.77, 2000, 100, 50400 + i * 10]) };
const high: FlightTrack = { id: 'b-0', day: '2026-10-14', kind: 'ga', flight: null, pts: Array.from({ length: 13 }, (_, i) => [23.58 + i * 0.013, 46.77, 11000, 230, 50400 + i * 10]) };

describe('the chase camera behind a real flight', () => {
  it('picks the track passing closest to the place, favouring low flight', () => {
    expect(pickTrack([high, east], [23.58, 46.77])?.id).toBe('a-0');
  });

  it('replays the track around its closest pass, heading east at its height and speed', () => {
    const rec = recordingFromTrack(east, [23.58, 46.77], 20, 10)!;
    expect(rec.kind).toBe('plane');
    expect(rec.frames.length).toBe(201);
    const mid = rec.frames[100];
    expect(mid.heading).toBeCloseTo(90, 0);
    expect(mid.alt).toBeCloseTo(2000);
    expect(mid.speed).toBeCloseTo(100);
    // 20 s at ~100 m/s: about 2 km covered.
    expect(rec.frames[200].x - rec.frames[0].x).toBeGreaterThan(1800);
    expect(rec.frames[200].x - rec.frames[0].x).toBeLessThan(2200);
    expect(rec.route).toHaveLength(13);
  });

  it('labels the flight with its public number, or as anonymous', () => {
    expect(flightLabel(east, 50460, 'en')).toBe('Real flight TEST12 · ADS-B (adsb.lol) · 2026-10-14 14:01 UTC');
    expect(flightLabel(high, 50460, 'ro')).toContain('Zbor real anonim');
  });
});
