import { describe, expect, it } from 'vitest';
import { arrive, OPENING, openingEndT, openingSeconds, opensOnGlobe } from './globe-opening';

describe('the clip opening: the ending played backwards', () => {
  it('is asked by the story', () => {
    expect(opensOnGlobe({ clip: { opening: 'globe' } })).toBe(true);
    expect(opensOnGlobe({})).toBe(false);
  });
  it('holds the landing (the end card whole), then runs the fly-out backwards to the first view, then hands over', () => {
    const fly = 2.5, o = OPENING.fly;
    expect(openingSeconds()).toBe(OPENING.still + o);
    expect(o).toBeLessThan(fly);
    expect(openingEndT(0, fly)).toBeCloseTo(fly, 9);
    expect(openingEndT(OPENING.still, fly)).toBeCloseTo(fly, 9);
    expect(openingEndT(OPENING.still + o / 2, fly)).toBeCloseTo(fly / 2, 9);
    expect(openingEndT(OPENING.still + o - 1e-6, fly)).toBeCloseTo(0, 4);
    expect(openingEndT(OPENING.still + o, fly)).toBeNull();
    expect(openingEndT(0, 0)).toBeNull();
  });
  it('arrives at the first view with the descent\'s speed (no second\'s stop after the globes melt)', () => {
    expect(arrive(0, 0.4)).toBe(0);
    expect(arrive(1, 0.4)).toBeCloseTo(1, 12);
    expect((arrive(1, 0.4) - arrive(1 - 1e-6, 0.4)) / 1e-6).toBeCloseTo(0.4, 4);
    // It leaves at that speed too
    expect((arrive(1e-6, 0.4) - arrive(0, 0.4)) / 1e-6).toBeCloseTo(0.4, 4);
    for (let u = 0; u <= 1; u += 0.1) expect(arrive(u, 1)).toBeCloseTo(u, 9); // slope 1: one pace
  });
});
