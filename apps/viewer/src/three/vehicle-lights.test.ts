import { describe, expect, it } from 'vitest';
import { BRAKE, HEADLIGHTS, brakeAt, glowOfNight, headlightBeamScale, headlightDistance, lampFaces, pickNearest, ringAt } from './vehicle-lights';

describe('the vehicles\' lights at street level (after slop-newyork js/vehicle-lights.js)', () => {
  it('keeps his low beam: the color, the cone, the pitch and the reach', () => {
    expect(HEADLIGHTS.color).toBe(0xfff8ec);
    expect([HEADLIGHTS.distance, HEADLIGHTS.angle, HEADLIGHTS.penumbra, HEADLIGHTS.pitch, HEADLIGHTS.toeOut]).toEqual([36, 0.14, 0.85, 0.145, 0.005]);
  });
  it('is off by day and on at night (his beam scale over his time presets)', () => {
    expect(headlightBeamScale(glowOfNight(0))).toBe(0);
    expect(headlightBeamScale(0.48)).toBe(0);
    expect(headlightBeamScale(glowOfNight(1))).toBeCloseTo(1.28, 6);
  });
  it('ranks a vehicle behind or beside the camera as farther', () => {
    expect(headlightDistance(20, 20)).toBe(20);
    expect(headlightDistance(20, -5)).toBeCloseTo(20 + 10 * 3.2, 6);
  });
  it('hands the pool to the nearest vehicles ahead, nearest first, the same every time', () => {
    // x, y, heading: five vehicles ahead of an eye at the origin looking east, one right behind it.
    const s = Float32Array.from([40, 0, 0, 10, 0, 0, 25, 2, 0, -4, 0, 0, 80, 0, 0, 15, -1, 0]);
    const out = new Int32Array(3), score = new Float32Array(3);
    const n = pickNearest(s, 6, 3, { x: 0, y: 0 }, { x: 1, y: 0 }, out, score);
    expect(n).toBe(3);
    expect([...out]).toEqual([1, 5, 2]);
    const again = new Int32Array(3);
    pickNearest(s, 6, 3, { x: 0, y: 0 }, { x: 1, y: 0 }, again, new Float32Array(3));
    expect([...again]).toEqual([...out]);
    expect(pickNearest(s, 2, 3, { x: 0, y: 0 }, { x: 1, y: 0 }, out, score)).toBe(2);
    expect(pickNearest(s, 6, 3, { x: 0, y: 0 }, { x: 1, y: 0 }, out, score, 0)).toBe(0);
  });
  it('lights the brakes from the track: braking into a slower stretch, standing in the queue, off when cruising or pulling away', () => {
    // 14 m/s for 5 s, then 10, 6, 2 m/s, standing 4 s, then away at 5 m/s.
    const t = [0, 5, 6, 7, 8, 12, 14], x = [0, 70, 80, 86, 88, 88, 98], y = [0, 0, 0, 0, 0, 0, 0];
    expect(brakeAt(t, x, y, 2)).toBe(0);
    expect(brakeAt(t, x, y, 5 - BRAKE.look / 2)).toBe(1);
    expect(brakeAt(t, x, y, 6.5)).toBe(1);
    expect(brakeAt(t, x, y, 9)).toBe(1);
    expect(brakeAt(t, x, y, 11.5)).toBe(0);
    expect(brakeAt(t, x, y, 13)).toBe(0);
    expect(brakeAt(t, x, y, 20)).toBe(0);
  });
  it('has a lamp face at the nose and one at the tail', () => {
    const f = lampFaces();
    expect(f.positions.length).toBe(24);
    expect(f.positions[0]).toBeGreaterThan(2.2);
    expect(f.positions[12]).toBeLessThan(-2.2);
    expect(f.index.length).toBe(12);
  });
  it('pulses the ring once: out from the junction to its radius, thinning to nothing, nothing before or after', () => {
    expect(ringAt(0, 24)).toBeNull();
    expect(ringAt(1, 24)).toBeNull();
    expect(ringAt(-0.2, 24)).toBeNull();
    const a = ringAt(0.2, 24)!, b = ringAt(0.6, 24)!, c = ringAt(0.98, 24)!;
    expect(b.r).toBeGreaterThan(a.r);
    expect(c.r).toBeGreaterThan(b.r);
    expect(c.r).toBeLessThanOrEqual(24);
    expect(c.half).toBeLessThan(b.half);
    expect(c.half).toBeLessThan(0.1);
  });
});
