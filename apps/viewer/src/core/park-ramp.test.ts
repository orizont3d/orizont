import { describe, expect, it } from 'vitest';
import { buildLaneGraph, type CarRoad } from './car-lanes';
import { parkAlleyTreesIn, PARK_TREES } from './ez-trees';
import { findEntrances, onRamp, PARK_RAMP, pastPortal, planRamp, rampCut, rampDepth, rampFrame, sinkRampLanes, withRamp, type RoadLine } from './park-ramp';

type Pt = [number, number];
// The hero car park's outline (data/cluj-napoca/utopia-hero.geojson, OSM r/15471120).
const HERO: Pt[][][] = [[[[23.5391371, 46.7576428], [23.5397269, 46.7572685], [23.5403599, 46.7568815], [23.5407037, 46.7571376], [23.5408892, 46.7573189], [23.5409302, 46.7575283], [23.5410366, 46.7580535], [23.5410639, 46.7580965], [23.5411101, 46.7581281], [23.5416643, 46.7585282], [23.5425117, 46.7591465], [23.5425798, 46.7592853], [23.5419572, 46.7596867], [23.5418481, 46.7596166], [23.5418117, 46.7596395], [23.5417778, 46.7596607], [23.5415926, 46.759777], [23.5415207, 46.7598222], [23.5408249, 46.7593573], [23.5411491, 46.7591597], [23.5412408, 46.7591656], [23.5412386, 46.7591384], [23.5412343, 46.7590834], [23.5409723, 46.7589025], [23.5405074, 46.758578], [23.5398941, 46.7581518], [23.5393091, 46.7577618], [23.5391371, 46.7576428]]]];
const LIFT: Pt = [23.5420022, 46.7588933];
const NEAR: Pt = [23.54317, 46.76068];
// Fixture ways (not OSM): the two-lane access road from the north into the north corner, a main road to the south-west
// with a service way off it across the outline, a service aisle that joins no public road.
const ROADS: RoadLine[] = [
  { cls: 'minor', coords: [[23.5431, 46.7606], [23.5422, 46.7601], [23.5417, 46.75985], [23.5414, 46.7594]] },
  { cls: 'primary', coords: [[23.5386, 46.7574], [23.5394, 46.75692], [23.5402, 46.7564]] },
  { cls: 'service', coords: [[23.5394, 46.75692], [23.5399, 46.7576]] },
  { cls: 'service', coords: [[23.5404, 46.7590], [23.5412, 46.7585]] },
];
const look = { ...PARK_RAMP, enabled: true, lift: LIFT };
const metres = (a: Pt, b: Pt) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

describe('park ramp: the entrance', () => {
  it('is where a way of the car park crosses the outline, nearest the story point', () => {
    const e = findEntrances(HERO, ROADS, { ...look, near: NEAR });
    expect(e[0].cls).toBe('minor');
    expect(e[0].join).toEqual(e[0].at);
    expect(e[0].at[1]).toBeGreaterThan(46.7596); // the north corner
    expect(metres(e[0].at, LIFT)).toBeGreaterThan(30);
  });
  it('without the point: the service way joined to the main road, its join on that road', () => {
    const e = findEntrances(HERO, ROADS, look);
    expect(e[0].cls).toBe('service');
    expect(metres(e[0].join, [23.5394, 46.75692])).toBeLessThan(0.5);
    // the aisle that joins no public road is never an entrance
    expect(e.some((x) => metres(x.at, [23.5409, 46.7587]) < 15)).toBe(false);
  });
  it('none within liftClear of the pad', () => {
    expect(findEntrances(HERO, ROADS, { ...look, liftClear: 1000 })).toEqual([]);
  });
});

describe('park ramp: the geometry', () => {
  const plan = planRamp(HERO, ROADS, { ...look, near: NEAR })!;
  it('two lanes 6.5 m wide, 12-15 % down over 20-25 m, inside the footprint', () => {
    expect(plan).not.toBeNull();
    expect(plan.width).toBeGreaterThanOrEqual(6); expect(plan.width).toBeLessThanOrEqual(7);
    expect(plan.slope).toBeGreaterThanOrEqual(0.12); expect(plan.slope).toBeLessThanOrEqual(0.15);
    expect(plan.length).toBeGreaterThanOrEqual(20); expect(plan.length).toBeLessThanOrEqual(25);
    const F = rampFrame(plan);
    expect(rampDepth(plan, F.from([0, 0]))).toBe(0);
    expect(rampDepth(plan, F.from([plan.length, 0]))).toBeCloseTo(plan.drop, 5);
    expect(rampDepth(plan, F.from([plan.length + 4, 0]))).toBeCloseTo(plan.drop, 5);
    for (const p of plan.footprint) expect(metres(p, LIFT)).toBeGreaterThan(30);
  });
  it('goes in along the access road (south-west, into the footprint)', () => {
    const F = rampFrame(plan), end = F.from([plan.length, 0]);
    expect(end[1]).toBeLessThan(plan.at[1]);
  });
  it('no park tree and no alley on the ramp', () => {
    const laid = parkAlleyTreesIn(HERO, { ...PARK_TREES, enabled: true, layout: 'alleys' } as never, LIFT);
    const cut = rampCut(plan, laid.trees, laid.alleys);
    for (const t of cut.trees) expect(onRamp(plan, [t.lng, t.lat], 1)).toBe(false);
    for (const l of cut.alleys ?? []) for (const p of l) expect(onRamp(plan, p, 1)).toBe(false);
    expect(cut.trees.length).toBeGreaterThan(0);
  });
});

describe('park ramp: the cars', () => {
  const plan = planRamp(HERO, ROADS, look)!; // the service entrance: a join inside the main road
  const toLocal = (lng: number, lat: number): Pt => [(lng - plan.at[0]) * 111320 * Math.cos((plan.at[1] * Math.PI) / 180), (lat - plan.at[1]) * 110540];
  const roads: CarRoad[] = ROADS.map((r) => ({ cls: r.cls, coords: r.coords }));
  const lanes = buildLaneGraph(withRamp(roads, plan), toLocal, () => 0);
  const ramp = lanes.filter((l) => l.ll?.some((p) => pastPortal(plan, p)));
  it('the ramp is one more two-way street, joined to the main road at the service way\'s vertex', () => {
    expect(ramp.length).toBe(2);
    const join = `${Math.round(plan.join[0] * 2e5)},${Math.round(plan.join[1] * 2e5)}`;
    const down = ramp.find((l) => l.key!.startsWith(join))!, up = ramp.find((l) => !l.key!.startsWith(join))!;
    expect(down && up).toBeTruthy();
    // cars on the main road may turn in; cars coming up go on onto the main road
    const into = lanes.findIndex((l) => l === down);
    expect(lanes.some((l) => l !== down && l !== up && l.next?.includes(into))).toBe(true);
    expect(up.next!.length).toBeGreaterThan(0);
    expect(up.next!.every((j) => lanes[j] !== down)).toBe(true);
  });
  it('the ramp lanes sink with the floor, the others do not', () => {
    const before = lanes.map((l) => l.z.slice());
    sinkRampLanes(lanes, plan);
    const down = ramp[0], i = lanes.indexOf(down);
    expect(Math.min(...down.z)).toBeCloseTo(-plan.drop, 1);
    lanes.forEach((l, k) => { if (!ramp.includes(l)) expect(l.z).toEqual(before[k]); });
    expect(i).toBeGreaterThanOrEqual(0);
  });
});
