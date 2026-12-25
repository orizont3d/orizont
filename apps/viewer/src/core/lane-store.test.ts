import { describe, expect, it } from 'vitest';
import { drawnLane, localLanes, pointAt, type LaneFile, type StoreLane } from './lane-store';

const lane = (id: string, role: 'traffic' | 'parking', index: number): StoreLane => ({ id, edge: 'e', index, lanes: 2, internal: false, width: 3.2, role, osm: '27883566', twoway: true, speed: 13.9, coords: [[0, 0], [0.001, 0]], next: [] });

describe('the lane store', () => {
  const profile = { traffic: 3.5, parking: 2.3 };
  it('turns the two SUMO lanes of a profiled direction into one traffic lane by the axis and a parking lane by the kerb', () => {
    const t = drawnLane(lane('e_1', 'traffic', 1), profile), p = drawnLane(lane('e_0', 'parking', 0), profile);
    expect(t.width).toBe(3.5); expect(1.6 + t.shift).toBeCloseTo(1.75);
    expect(p.width).toBe(2.3); expect(4.8 + p.shift).toBeCloseTo(4.65);
  });
  it('gives a point along a lane, shifted right of travel', () => {
    const f: LaneFile = { centre: [0, 0], radius: 100, profile, lanes: [lane('e_1', 'traffic', 1)], junctions: [] };
    const ll = localLanes(f, (lng, lat) => [lng * 1e5, lat * 1e5]).get('e_1')!;
    const p = pointAt(ll, 50);
    expect(p.x).toBeCloseTo(50); expect(p.y).toBeCloseTo(-0.15); expect(p.hx).toBeCloseTo(1);
  });
});
