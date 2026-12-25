import { describe, expect, it } from 'vitest';
import { FALL, leafAt, seasonParts, sheds } from './leaves';

describe('autumn leaves', () => {
  it('reads the season of the clock: falling in November, bare at the end of it, nothing in summer', () => {
    expect(seasonParts('2026-11-01')).toMatchObject({ falling: true, ground: true, branches: false });
    expect(seasonParts('2026-11-28')).toMatchObject({ falling: false, ground: true, branches: true });
    expect(seasonParts('2026-07-10')).toMatchObject({ falling: false, ground: false, branches: false });
  });

  it('a leaf falls from the crown to the ground, then rests, and repeats', () => {
    const fall = FALL.height / FALL.speed;
    const states = Array.from({ length: 200 }, (_, k) => leafAt(0, 3, k * 0.25, [0, 0]));
    const air = states.filter((s) => !s.onGround), ground = states.filter((s) => s.onGround);
    expect(air.length).toBeGreaterThan(0);
    expect(ground.length).toBeGreaterThan(0);
    for (const s of air) { expect(s.z).toBeGreaterThan(0); expect(s.z).toBeLessThanOrEqual(FALL.height); }
    for (const s of ground) { expect(s.z).toBeCloseTo(0.03, 6); expect(s.tilt).toBe(0); }
    // The same leaf at the same time is the same (an export redraws frames out of order).
    expect(leafAt(4, 9, 12.5, [1, 0])).toEqual(leafAt(4, 9, 12.5, [1, 0]));
    // One cycle later it is where it was.
    expect(leafAt(4, 9, 12.5, [0, 0]).z).toBeCloseTo(leafAt(4, 9, 12.5 + fall + FALL.rest, [0, 0]).z, 6);
  });

  it('the wind carries the falling leaves, and grounded leaves lie at their landing point', () => {
    const calm = leafAt(2, 5, 0, [0, 0], true), windy = leafAt(2, 5, 0, [3, 0], true);
    expect(windy.x - calm.x).toBeCloseTo(3 * 0.35 * (FALL.height / FALL.speed), 6);
    expect(windy.onGround).toBe(true);
  });

  it('the evergreens keep their needles', () => {
    expect(sheds('Pinus nigra')).toBe(false);
    expect(sheds('Tilia cordata')).toBe(true);
    expect(sheds(null)).toBe(true);
  });
});
