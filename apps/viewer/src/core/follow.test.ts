import { describe, expect, it } from 'vitest';
import { carAlong, followCamera, followSpeed, hourOf } from './follow';

const west: [number, number][] = [[23.569098, 46.762039], [23.563392, 46.760645]]; // Calea Manastur, westbound

describe('a car followed down a boulevard', () => {
  it('moves at the model pace: slow at the evening peak, faster at night', () => {
    expect(followSpeed(18)).toBeLessThan(4);
    expect(followSpeed(3)).toBeGreaterThan(7);
  });

  it('heads along the street, in the lane to its right', () => {
    const a = carAlong(west, 0), b = carAlong(west, 100);
    expect(a.bearing).toBeGreaterThan(240);
    expect(a.bearing).toBeLessThan(265);
    expect(b.lng).toBeLessThan(a.lng);
    // Westbound, the right-hand lane lies north of the centre line.
    expect(a.lat).toBeGreaterThan(west[0][1]);
    const metres = Math.hypot((b.lng - a.lng) * 111320 * Math.cos(46.76 * Math.PI / 180), (b.lat - a.lat) * 110540);
    expect(metres).toBeCloseTo(100, 0);
  });

  it('holds at the end of the line', () => {
    const end = carAlong(west, 1e6);
    expect(end.lng).toBeCloseTo(west[1][0], 4);
  });

  it('reads the hour of the story clock and puts the camera on the car', () => {
    expect(hourOf('2026-11-24T18:30')).toBe(18.5);
    expect(hourOf(undefined)).toBe(12);
    const cam = followCamera({ line: west, orbit: 20 }, 4, 4, 18);
    const car = carAlong(west, 4 * followSpeed(18));
    expect(cam[0]).toBeCloseTo(car.lng, 8);
    expect(cam[2]).toBe(18);
    expect((cam[3] - car.bearing + 360) % 360).toBeCloseTo(20, 6);
  });
});
