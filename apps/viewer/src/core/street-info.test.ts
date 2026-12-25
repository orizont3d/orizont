// The drive readout's facts: nearest way, next crossing, speed limits as written.
import { describe, expect, it } from 'vitest';
import { crossStreet, crossingAhead, nearestWay, parseMaxspeed } from './street-info';

describe('street info', () => {
  const segs = [
    { ax: -100, ay: 0, bx: 100, by: 0, props: { name: 'Calea Turzii', maxspeed: 50, lanes: 2, turn_lanes: 'left|through', surface: 'asphalt', oneway: 0 } },
    { ax: 0, ay: 30, bx: 0, by: 200, props: { name: 'Str. Fara Taguri', maxspeed: null, lanes: null, turn_lanes: null, surface: null, oneway: 1 } },
  ];
  it('finds the nearest way within reach, with nulls where the tags are missing', () => {
    const a = nearestWay(segs, 10, 3)!;
    expect(a.name).toBe('Calea Turzii'); expect(a.maxspeed).toBe(50); expect(a.lanes).toBe(2); expect(a.turnLanes).toBe('left|through'); expect(a.distance).toBeCloseTo(3);
    const b = nearestWay(segs, 2, 100)!;
    expect(b.name).toBe('Str. Fara Taguri'); expect(b.maxspeed).toBeNull(); expect(b.lanes).toBeNull(); expect(b.turnLanes).toBeNull(); expect(b.oneway).toBe(true);
    expect(nearestWay(segs, 60, 60)).toBeNull();
  });
  it('sees the next crossing ahead on the heading, not behind or beside', () => {
    const pts = [{ x: 0, y: 80, signals: true, kind: 'traffic_signals' }, { x: 0, y: -40, signals: false, kind: 'zebra' }, { x: 40, y: 60, signals: false, kind: null }];
    const north = crossingAhead(pts, 0, 0, 0)!;
    expect(north.distance).toBeCloseTo(80); expect(north.signals).toBe(true);
    const south = crossingAhead(pts, 0, 0, 180)!;
    expect(south.distance).toBeCloseTo(40); expect(south.kind).toBe('zebra');
    expect(crossingAhead(pts, 0, 0, 90)).toBeNull(); // east: the one at (40, 60) is 60 m to the side
    expect(crossingAhead(pts, 0, 0, 0, 50)).toBeNull(); // too far
  });
  it('reads speed limits as written, in km/h, and refuses what it cannot read', () => {
    expect(parseMaxspeed('50')).toBe(50); expect(parseMaxspeed('30 mph')).toBe(48); expect(parseMaxspeed('RO:urban')).toBe(50);
    expect(parseMaxspeed('signals')).toBeNull(); expect(parseMaxspeed(undefined)).toBeNull(); expect(parseMaxspeed(70)).toBe(70);
  });
  // The other street at a junction, for X & Y.
  it('names the other street at a junction, none mid-block or where it has no name', () => {
    const segs = [
      { ax: -50, ay: 0, bx: 50, by: 0, props: { name: 'Strada Memorandumului' } },
      { ax: 0, ay: -50, bx: 0, by: 50, props: { name: 'Strada Barnutiu' } },
      { ax: 30, ay: -50, bx: 30, by: 50, props: {} },
    ];
    expect(crossStreet(segs, 2, 1, 'Strada Memorandumului')).toBe('Strada Barnutiu');
    expect(crossStreet(segs, 40, 1, 'Strada Memorandumului')).toBeNull();
    expect(crossStreet(segs, 30, 1, 'Strada Memorandumului')).toBeNull();
  });
});
