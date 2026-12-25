// The Marey diagram's core, on a small line written by hand (three stops, not any real feed's data).
import { describe, expect, it } from 'vitest';
import { clockText, cumulativeMetres, headwaysAt, legSpeeds, mareyDiagram, mareyText, parseGtfsTime, positionAt, timeAtDistance, tripFacts, tripProfile, type MareyStop, type MareyTrip } from './marey';

const stops: MareyStop[] = [{ id: 'A', name: 'Alpha', distM: 0 }, { id: 'B', name: 'Beta', distM: 1000 }, { id: 'C', name: 'Gamma', distM: 3000 }];
const T = (h: number, m = 0) => h * 3600 + m * 60;
// 08:00 leaves A, 08:05 arrives B (waits 1 min), 08:16 arrives C.
const t1: MareyTrip = { id: 't1', times: [{ stopId: 'A', arrival: T(8), departure: T(8) }, { stopId: 'B', arrival: T(8, 5), departure: T(8, 6) }, { stopId: 'C', arrival: T(8, 16), departure: T(8, 16) }] };
const t2: MareyTrip = { id: 't2', times: t1.times.map((r) => ({ ...r, arrival: r.arrival! + 600, departure: r.departure! + 600 })) };

describe('GTFS times', () => {
  it('parses hours past 24 and refuses malformed values', () => {
    expect(parseGtfsTime('08:05:30')).toBe(29130);
    expect(parseGtfsTime('25:10:00')).toBe(90600);
    expect(parseGtfsTime('8:05:00')).toBe(29100);
    expect(parseGtfsTime('')).toBeNull();
    expect(parseGtfsTime('08:75:00')).toBeNull();
    expect(parseGtfsTime(undefined)).toBeNull();
    expect(clockText(90600)).toBe('25:10');
  });
  it('the distance along a chain of points is cumulative metres', () => {
    const d = cumulativeMetres([[0, 0], [0, 1], [0, 2]]);
    expect(d[0]).toBe(0);
    expect(d[1]).toBeGreaterThan(111000); expect(d[1]).toBeLessThan(111400);
    expect(d[2]).toBeCloseTo(2 * d[1], 0);
  });
});

describe('a trip as a line of time and distance', () => {
  it('has a flat piece at a stop where the vehicle waits', () => {
    const p = tripProfile(t1, stops)!;
    expect(p.points).toEqual([{ t: T(8), d: 0 }, { t: T(8, 5), d: 1000 }, { t: T(8, 6), d: 1000 }, { t: T(8, 16), d: 3000 }]);
  });
  it('gives the position at a time, the dwell included, and null outside the service', () => {
    const p = tripProfile(t1, stops)!;
    expect(positionAt(p, T(8))).toBe(0);
    expect(positionAt(p, T(8, 2) + 30)).toBeCloseTo(500, 6);
    expect(positionAt(p, T(8, 5) + 30)).toBe(1000);
    expect(positionAt(p, T(8, 11))).toBeCloseTo(2000, 6);
    expect(positionAt(p, T(7, 59))).toBeNull();
    expect(positionAt(p, T(8, 17))).toBeNull();
  });
  it('gives the time at a distance, the arrival at a stop', () => {
    const p = tripProfile(t1, stops)!;
    expect(timeAtDistance(p, 1000)).toBe(T(8, 5));
    expect(timeAtDistance(p, 2000)).toBeCloseTo(T(8, 11), 6);
    expect(timeAtDistance(p, 3001)).toBeNull();
  });
  it('speeds are the slopes, km/h per leg, the dwell is not a leg', () => {
    const v = legSpeeds(tripProfile(t1, stops)!);
    expect(v.length).toBe(2);
    expect(v[0]).toBeCloseTo(12, 6); // 1 km in 5 min
    expect(v[1]).toBeCloseTo(12, 6); // 2 km in 10 min
    const f = tripFacts(tripProfile(t1, stops)!);
    expect(f.runSeconds).toBe(960);
    expect(f.averageKmh).toBeCloseTo(11.25, 6); // 3 km in 16 min
  });
  it('interpolates an untimed middle stop by distance, never beyond the timed ones', () => {
    const gap: MareyTrip = { id: 'g', times: [{ stopId: 'A', arrival: T(9), departure: T(9) }, { stopId: 'B', arrival: null, departure: null }, { stopId: 'C', arrival: T(9, 12), departure: T(9, 12) }] };
    const p = tripProfile(gap, stops)!;
    expect(p.points[1]).toEqual({ t: T(9) + 240, d: 1000 }); // a third of the way in distance
    // an untimed LAST stop is not extrapolated: the line ends at the last timed stop
    const open: MareyTrip = { id: 'o', times: [{ stopId: 'A', arrival: T(9), departure: T(9) }, { stopId: 'B', arrival: T(9, 5), departure: T(9, 5) }, { stopId: 'C', arrival: null, departure: null }] };
    expect(tripProfile(open, stops)!.points.at(-1)).toEqual({ t: T(9, 5), d: 1000 });
  });
  it('refuses a trip whose times go back, or with fewer than two stops of the line', () => {
    const back: MareyTrip = { id: 'b', times: [{ stopId: 'A', arrival: T(9), departure: T(9) }, { stopId: 'B', arrival: T(8, 50), departure: T(8, 50) }] };
    expect(tripProfile(back, stops)).toBeNull();
    expect(tripProfile({ id: 'one', times: [t1.times[0], { stopId: 'ZZ', arrival: 1, departure: 1 }] }, stops)).toBeNull();
  });
  it('runs past midnight on the feed\'s own hours', () => {
    const late: MareyTrip = { id: 'l', times: [{ stopId: 'A', arrival: parseGtfsTime('23:55:00'), departure: parseGtfsTime('23:55:00') }, { stopId: 'B', arrival: parseGtfsTime('24:03:00'), departure: parseGtfsTime('24:03:00') }] };
    expect(positionAt(tripProfile(late, stops)!, parseGtfsTime('24:00:00')!)).toBeCloseTo(1000 * (5 / 8), 6);
  });
});

describe('the diagram', () => {
  it('scales every line to the unit square and keeps the stops in distance order', () => {
    const d = mareyDiagram([stops[2], stops[0], stops[1]], [t1, t2])!;
    expect(d.stops.map((s) => [s.id, s.y])).toEqual([['A', 0], ['B', 1 / 3], ['C', 1]]);
    expect(d.t0).toBe(T(8)); expect(d.t1).toBe(T(8, 26));
    expect(d.lines[0].points[0]).toEqual({ x: 0, y: 0 });
    expect(d.lines[1].points.at(-1)).toEqual({ x: 1, y: 1 });
    expect(d.lines.every((l) => l.points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1))).toBe(true);
  });
  it('says which trips it left out and why, and is null when none has a line', () => {
    const bad: MareyTrip = { id: 'bad', times: [{ stopId: 'A', arrival: T(9), departure: T(9) }, { stopId: 'B', arrival: T(8), departure: T(8) }] };
    const few: MareyTrip = { id: 'few', times: [t1.times[0]] };
    expect(mareyDiagram(stops, [t1, bad, few])!.skipped).toEqual([{ id: 'bad', why: 'times-out-of-order' }, { id: 'few', why: 'too-few-stops' }]);
    expect(mareyDiagram(stops, [bad, few])).toBeNull();
  });
  it('headways at a stop are the gaps between departures, in order', () => {
    const t3: MareyTrip = { id: 't3', times: t1.times.map((r) => ({ ...r, arrival: r.arrival! + 1500, departure: r.departure! + 1500 })) };
    expect(headwaysAt([t3, t1, t2], 'B')).toEqual([600, 900]);
    expect(headwaysAt([t1], 'B')).toEqual([]);
  });
});

describe('the text alternative', () => {
  it('names the line, the trips and their speeds in both languages', () => {
    const en = mareyText(stops, [t2, t1], 'en', 'Line 1');
    expect(en).toContain('Line 1: 2 trips between Alpha and Gamma, 3 km (straight line between stops), from 08:00 to 08:26.');
    expect(en).toContain('08:00: 16 min, 11 km/h; 08:10: 16 min, 11 km/h.');
    expect(mareyText(stops, [t1], 'ro')).toContain('1 cursă între Alpha și Gamma');
    expect(mareyText(stops, [], 'en')).toContain('No trip');
  });
});
