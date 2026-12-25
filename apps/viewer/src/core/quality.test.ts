import { describe, expect, it } from 'vitest';
import { Governor, pixelRatioAt, QUALITY } from './quality';

/** Frames at `fps` from `t0` for `seconds`; the level changes seen. */
function run(g: Governor, fps: number, t0: number, seconds: number): number[] {
  const out: number[] = [];
  for (let t = t0; t < t0 + seconds; t += 1 / fps) { const l = g.frame(t); if (l !== null) out.push(l); }
  return out;
}

describe('automatic quality', () => {
  it('steps down when the frame rate stays low, one level at a time, to the floor', () => {
    const g = new Governor(QUALITY);
    expect(run(g, 25, 0, 30)).toEqual([1, 2, 3]);
    expect(g.level).toBe(3);
  });

  it('stays put at a good frame rate and comes back up only after a long good stretch', () => {
    const g = new Governor(QUALITY);
    expect(run(g, 60, 0, 10)).toEqual([]);
    run(g, 25, 10, 2);
    expect(g.level).toBe(1);
    expect(run(g, 60, 12, 5)).toEqual([]);
    expect(run(g, 60, 17, 6)).toEqual([0]);
  });

  it('does not count the map resting as slow frames', () => {
    const g = new Governor(QUALITY);
    // Bursts of fast drawing with long pauses between them.
    for (let b = 0; b < 10; b++) run(g, 60, b * 5, 1);
    expect(g.level).toBe(0);
  });

  it('lowers the pixel ratio by level', () => {
    expect(pixelRatioAt(0, 2)).toBe(2);
    expect(pixelRatioAt(1, 2)).toBe(1.5);
    expect(pixelRatioAt(1, 1)).toBe(1);
    expect(pixelRatioAt(3, 2)).toBe(1);
  });
});
