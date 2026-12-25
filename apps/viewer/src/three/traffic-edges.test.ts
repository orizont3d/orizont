import { describe, expect, it } from 'vitest';
import { fallbackLook, indexEdges, trafficFlowAt, trafficLookAt, type EdgeFlowFile } from './traffic-edges';

const file: EdgeFlowFile = {
  t0: 27000, step: 60, n: 3,
  edges: [{ id: '-123#1', osm: 123, name: 'Strada Avram Iancu', lanes: 2, length: 200, free_kmh: 50, coords: [[23.5, 46.75], [23.51, 46.75]],
    flow: [300, 1800, 900], dens: [8, 140, 40], speed: [49, 5, 25] }],
};

describe('trafficLookAt: a simulated density and speed in the terms of the ribbon shader', () => {
  it('quiet road: the widest slot, few cars, full pace (same numbers as the pipeline test)', () => {
    const q = trafficLookAt(8, 50, 50);
    expect(q.slot).toBe(18);
    expect(q.share).toBeLessThan(0.2);
    expect(q.pace).toBe(1);
  });
  it('bumper to bumper and crawling: the narrowest slot, every slot full, the slowest pace', () => {
    expect(trafficLookAt(140, 5, 50)).toEqual({ share: 1, pace: 0.2, slot: 8 });
  });
  it('in between', () => {
    const m = trafficLookAt(40, 25, 50);
    expect(m.slot).toBe(18);
    expect(m.share).toBeCloseTo(0.72, 2);
    expect(m.pace).toBe(0.5);
  });
  it('nothing on the road', () => {
    expect(trafficLookAt(0, 0, 50)).toEqual({ share: 0, pace: 0.2, slot: 18 });
  });
});

describe('trafficFlowAt(edge, t): a pure function of the time', () => {
  const index = indexEdges(file);
  it('reads the minute that t falls in', () => {
    expect(trafficFlowAt(file, index, '-123#1', 27000)!.slot).toBe(18);
    expect(trafficFlowAt(file, index, '-123#1', 27075)!.share).toBe(1);
  });
  it('the same t gives the same answer, and outside the window or for an unknown edge it gives null', () => {
    expect(trafficFlowAt(file, index, '-123#1', 27100)).toEqual(trafficFlowAt(file, index, '-123#1', 27100));
    expect(trafficFlowAt(file, index, '-123#1', 26999)).toBeNull();
    expect(trafficFlowAt(file, index, '-123#1', 27180)).toBeNull();
    expect(trafficFlowAt(file, index, 'nope', 27000)).toBeNull();
  });
  it('the hourly model stays available for the streets the scenario leaves empty', () => {
    const f = fallbackLook(0.8);
    expect(f.share).toBe(0.8);
    expect(f.slot).toBeLessThan(18);
  });
});
