import { describe, expect, it } from 'vitest';
import { inQueueLane, queueCars, queueLane } from './car-queue';
import { landCamera } from './follow';

const toLocal = (lng: number, lat: number): [number, number] => [lng, lat];

describe('car queue', () => {
  const q = { line: [[0, 0], [100, 0]] as [number, number][], offset: 2, gap: 6.6, crawl: 0.12 };
  const lane = queueLane(q, toLocal);
  it('lays the lane right of the line', () => { expect(lane.pts[0][1]).toBeCloseTo(-2); expect(lane.cum[1]).toBeCloseTo(100); });
  it('fills it bumper to bumper, the front car by the stop line, no two cars closer than a car', () => {
    const cars = queueCars(lane, q, 0, 0);
    expect(cars.length).toBeGreaterThan(13);
    const xs = cars.map((c) => c.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(4.6);
    expect(Math.max(...xs)).toBeGreaterThan(97);
    expect(Math.max(...xs)).toBeLessThan(100);
  });
  it('crawls forward and keeps each car\'s identity (seed) as it moves', () => {
    const a = queueCars(lane, q, 0, 0), b = queueCars(lane, q, 5, 0);
    const sa = new Map(a.map((c) => [c.seed, c.x]));
    const moved = b.filter((c) => sa.has(c.seed)).map((c) => c.x - sa.get(c.seed)!);
    expect(moved.length).toBeGreaterThan(10);
    for (const d of moved) expect(d).toBeCloseTo(0.6, 5);
  });
  it('keeps the moving cars out of the queued lane, same way only', () => {
    expect(inQueueLane([lane], 50, -2, 1, 0)).toBe(true);
    expect(inQueueLane([lane], 50, -2, -1, 0)).toBe(false);
    expect(inQueueLane([lane], 50, 3, 1, 0)).toBe(false);
  });
});

describe('follow.land', () => {
  const own = [23.553, 46.766, 19.3, 255, 70], hold = [23.5505, 46.7658, 19.67, 310, 76];
  it('rides before `at`, lands on hold after `at + seconds`', () => {
    expect(landCamera(own, hold, { at: 6, seconds: 4 }, 3)).toEqual(own);
    expect(landCamera(own, hold, { at: 6, seconds: 4 }, 10)[3]).toBeCloseTo(310);
    expect(landCamera(own, hold, { at: 6, seconds: 4 }, 10)[0]).toBeCloseTo(23.5505);
  });
});
