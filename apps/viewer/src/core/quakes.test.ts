import { describe, expect, it } from 'vitest';
import { LIVE_FEED, MOMENTS, quakeUrl, toQuakes } from './quakes';

describe('earthquakes for the time machine', () => {
  it('uses the live feed for now and a 30-day window before a past moment', () => {
    expect(quakeUrl(null)).toBe(LIVE_FEED);
    const u = new URL(quakeUrl(new Date('1940-11-10T01:39:00Z')));
    expect(u.searchParams.get('starttime')).toBe('1940-10-11T01:39:00');
    expect(u.searchParams.get('endtime')).toBe('1940-11-10T02:39:00');
    expect(u.searchParams.get('minmagnitude')).toBe('4.5');
  });
  it('shapes the catalogue: strongest first, days counted back, no magnitude dropped', () => {
    const when = new Date('1940-11-10T02:00:00Z');
    const q = toQuakes([
      { id: 'a', properties: { mag: 6.63, place: 'Gura Teghii', time: Date.parse('1940-10-22T06:37:00Z') }, geometry: { coordinates: [26.38, 45.59, 130] } },
      { id: 'b', properties: { mag: 7.74, place: 'Comandau', time: Date.parse('1940-11-10T01:39:00Z') }, geometry: { coordinates: [26.43, 45.72, 150] } },
      { id: 'c', properties: { mag: null, place: null, time: 0 }, geometry: { coordinates: [0, 0] } },
    ], when);
    expect(q.map((x) => x.id)).toEqual(['b', 'a']);
    expect(q[0].depth).toBe(150);
    expect(q[1].daysBefore).toBeCloseTo(18.8, 1);
  });
  it('lists moments as valid UTC minutes', () => {
    for (const m of MOMENTS) expect(Number.isNaN(Date.parse(`${m.when}:00Z`))).toBe(false);
  });
});
