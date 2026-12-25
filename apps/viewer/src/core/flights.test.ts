// The flights: the clock's seconds, the recorded day for a date, the lines for the map.
import { describe, expect, it } from 'vitest';
import { LOW_CEILING_M, LOW_RADIUS_M, altitudeT, isLowTrack, metresBetween, pickDay, runwayMiddle, secondsOfDay, tracksToGeoJSON, type FlightsDay } from './flights';

describe('flights', () => {
  it('reads the clock as seconds of the day', () => {
    expect(secondsOfDay('2026-10-14T06:30')).toBe(6 * 3600 + 30 * 60);
    expect(secondsOfDay(undefined)).toBeNull(); expect(secondsOfDay('nope')).toBeNull();
  });
  it('shows the recorded day of the clock\'s date, else the nearest recorded one', () => {
    const days = ['2026-10-11', '2026-10-12', '2026-10-14'];
    expect(pickDay(days, '2026-10-12')).toBe('2026-10-12');
    expect(pickDay(days, '2026-10-13')).toBe('2026-10-12');
    expect(pickDay(days, '2026-11-24')).toBe('2026-10-14');
    expect(pickDay(days, undefined)).toBe('2026-10-11');
    expect(pickDay([], '2026-10-12')).toBeUndefined();
  });
  it('turns the tracks into lines with their facts, leaving out general aviation when asked', () => {
    const day: FlightsDay = { day: '2026-10-14', tracks: [
      { id: 'a-0', day: '2026-10-14', kind: 'airline', category: 'A3', flight: 'ROT123', ground: false, alt_max: 11000, pts: [[23.6, 46.7, 1000, 100, 100], [23.7, 46.8, 2000, 120, 160]] },
      { id: 'b-0', day: '2026-10-14', kind: 'ga', category: 'A1', flight: null, ground: true, alt_max: 315, pts: [[23.6, 46.7, 315, 0, 100], [23.61, 46.7, 315, 5, 130]] },
      { id: 'c-0', day: '2026-10-14', kind: 'airline', category: 'A3', flight: null, ground: false, alt_max: null, pts: [[23.6, 46.7, null, null, 1]] },
    ] };
    const all = tracksToGeoJSON(day);
    expect(all.features.map((f) => f.properties?.id)).toEqual(['a-0', 'b-0']);
    expect(all.features[0].properties).toMatchObject({ flight: 'ROT123', kind: 'airline', start: 100, end: 160, alt_max: 11000 });
    expect(tracksToGeoJSON(day, false).features.map((f) => f.properties?.id)).toEqual(['a-0']);
  });
  it('maps altitude onto the ramp, unknown at the bottom', () => {
    expect(altitudeT(5500, 0, 11000)).toBeCloseTo(0.5); expect(altitudeT(null, 0, 11000)).toBe(0); expect(altitudeT(20000, 0, 11000)).toBe(1);
  });
  // The same cases as the pipeline's test (pipeline/tests/test_flights_low.py), so the map's `low`
  // lines are the tracks the manifest's `flights-low` counts.
  it('marks the low tracks near the airport by the pipeline\'s rule', () => {
    const airport = runwayMiddle([[23.69635, 46.79024], [23.67112, 46.7845]])!;
    expect(airport[0]).toBeCloseTo(23.683735, 9); expect(airport[1]).toBeCloseTo(46.78737, 9);
    expect(runwayMiddle(undefined)).toBeUndefined();
    expect(LOW_RADIUS_M).toBe(8000); expect(LOW_CEILING_M).toBe(3000);
    expect(Math.abs(metresBetween(23.6, 46.0, 23.6, 47.0) - 111195)).toBeLessThan(5);
    expect(isLowTrack([[23.68, 46.79, 900, null, 0]], airport)).toBe(true);
    expect(isLowTrack([[23.68, 46.79, 9000, null, 0]], airport)).toBe(false);
    expect(isLowTrack([[23.68, 46.79, null, null, 0]], airport)).toBe(false);
    expect(isLowTrack([[23.30, 46.79, 900, null, 0]], airport)).toBe(false);
    expect(isLowTrack([[23.68, 46.79, 3000, null, 0]], airport)).toBe(false);
    expect(isLowTrack([[23.30, 46.79, 9000, null, 0], [23.69, 46.788, 400, null, 60]], airport)).toBe(true);
  });
  it('writes `low` on the lines only when the airport is known', () => {
    const day: FlightsDay = { day: '2026-10-15', tracks: [
      { id: 'a-0', day: '2026-10-15', kind: 'airline', category: 'A3', flight: null, ground: false, alt_max: 900, pts: [[23.68, 46.79, 900, 70, 1], [23.69, 46.79, 700, 70, 20]] },
      { id: 'b-0', day: '2026-10-15', kind: 'airline', category: 'A3', flight: null, ground: false, alt_max: 11000, pts: [[23.68, 46.79, 11000, 230, 1], [23.78, 46.79, 11000, 230, 40]] },
    ] };
    expect(tracksToGeoJSON(day, true, [23.683735, 46.78737]).features.map((f) => f.properties?.low)).toEqual([1, 0]);
    expect(tracksToGeoJSON(day).features.every((f) => !('low' in (f.properties ?? {})))).toBe(true);
  });
});
