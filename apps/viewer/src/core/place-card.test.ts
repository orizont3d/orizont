// The place card's arithmetic, with known points in Cluj.
import { describe, expect, it } from 'vitest';
import { cellNear, dist, distToLine, emergencyNumber, linesNear, nearestSensor, nearestStops, noiseNear, toCentre, type Pt } from './place-card';

const unirii: Pt = [23.5896, 46.7694];

describe('distances in lng / lat order', () => {
  it('measures a known distance', () => {
    // 0.01 degree of latitude is about 1112 m; of longitude at 46.77 N about 762 m.
    expect(dist(unirii, [23.5896, 46.7794])).toBeCloseTo(1112, -1);
    expect(dist(unirii, [23.5996, 46.7694])).toBeCloseTo(762, -1);
    expect(distToLine([23.5896, 46.7704], [[23.58, 46.7694], [23.60, 46.7694]])).toBeCloseTo(111, -1);
  });
});

describe('getting there', () => {
  it('keeps the nearest stops, one per name', () => {
    const s = nearestStops(unirii, [
      { name: 'Piata Unirii', modes: 'bus', at: [23.5899, 46.7697] },
      { name: 'Piata Unirii', modes: 'bus', at: [23.5893, 46.7691] },
      { name: 'Memorandumului', modes: 'bus', at: [23.5866, 46.7693] },
      { name: 'Far away', modes: 'bus', at: [23.62, 46.79] },
    ]);
    expect(s.map((x) => x.name)).toEqual(['Piata Unirii', 'Memorandumului']);
    expect(s[1].m).toBeGreaterThan(200);
    expect(s[0].min).toBe(1);
  });

  it('groups the lines near the point by mode, in natural order', () => {
    const near: Pt[][] = [[[23.585, 46.7695], [23.595, 46.7695]]];
    expect(linesNear(unirii, [
      { ref: '24B', mode: 'bus', coords: near }, { ref: '3', mode: 'trolleybus', coords: near }, { ref: '24', mode: 'bus', coords: near },
      { ref: '35', mode: 'bus', coords: near }, { ref: '24', mode: 'bus', coords: near }, { ref: '101', mode: 'bus', coords: [[[23.7, 46.8], [23.71, 46.8]]] }, { ref: null, mode: 'bus', coords: near },
    ])).toEqual([{ mode: 'bus', refs: ['24', '24B', '35'] }, { mode: 'trolleybus', refs: ['3'] }]);
  });

  it('says the walk to the centre is at least the straight line', () => {
    expect(toCentre([23.5896, 46.7794], unirii)).toEqual({ km: 1.1, minAtLeast: 15 });
  });
});

describe('now and practical', () => {
  it('reads the nearest road noise and the nearest sensor, or nothing', () => {
    expect(noiseNear(unirii, [{ db: 68.4, coords: [[[23.589, 46.7697], [23.591, 46.7697]]] }, { db: 55, coords: [[[23.589, 46.7690], [23.591, 46.7690]]] }])).toBe(68);
    expect(noiseNear(unirii, [{ db: 70, coords: [[[23.60, 46.78], [23.61, 46.78]]] }])).toBeNull();
    expect(nearestSensor(unirii, [{ name: 'a', pm25: null, time: null, at: unirii }, { name: 'b', pm25: 7, time: 't', at: [23.592, 46.77] }])?.name).toBe('b');
    expect(nearestSensor(unirii, [{ name: 'c', pm25: 7, time: 't', at: [23.7, 46.8] }])).toBeNull();
  });

  it('finds the residents cell under the point, or none where nobody lives', () => {
    const cells = { lon: [23.5897, 23.62], lat: [46.7695, 46.78] };
    expect(cellNear(cells, unirii)).toBe(0);
    expect(cellNear(cells, [23.65, 46.70])).toBeNull();
  });

  it('gives the emergency number of the country, never a guess', () => {
    expect(emergencyNumber('RO')).toBe('112');
    expect(emergencyNumber('US')).toBe('911');
    expect(emergencyNumber('XX')).toBeNull();
    expect(emergencyNumber(undefined)).toBeNull();
  });
});
