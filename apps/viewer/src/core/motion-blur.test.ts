// The sub-frame times of the export's motion blur and the running-mean weights of its accumulation.
import { describe, expect, it } from 'vitest';
import { estimateSeconds, FPS } from './video-timeline';
import { meanWeight, SUBFRAMES, subFrameTimes, subStep } from './motion-blur';

describe('subFrameTimes', () => {
  it('is the frame itself without blur', () => {
    expect(subFrameTimes(3.2, FPS, 1)).toEqual([3.2]);
  });
  it('takes 8 samples spread over a half-frame shutter at 180 degrees', () => {
    const t = subFrameTimes(10, 30);
    expect(t).toHaveLength(SUBFRAMES);
    expect(subStep(30)).toBeCloseTo(1 / 480, 12);
    // Slice centres: the first and last sit half a step inside the shutter, which spans half a frame.
    expect(t[SUBFRAMES - 1] - t[0] + subStep(30)).toBeCloseTo(0.5 / 30, 10);
    for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeCloseTo(subStep(30), 10);
  });
  it('is centred on the frame time and ascending', () => {
    const t = subFrameTimes(4, 24);
    expect((t[0] + t[t.length - 1]) / 2).toBeCloseTo(4, 12);
    expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
  it('a 360 degree shutter fills the frame, 90 a quarter', () => {
    const full = subFrameTimes(1, 30, 8, 360), quarter = subFrameTimes(1, 30, 8, 90);
    expect(full[7] - full[0] + subStep(30, 8, 360)).toBeCloseTo(1 / 30, 10);
    expect(quarter[7] - quarter[0] + subStep(30, 8, 90)).toBeCloseTo(0.25 / 30, 10);
  });
  it('stays inside the bounds (the clip start, a step cut)', () => {
    const t = subFrameTimes(0, 30, 8, 180, 0, 5);
    expect(Math.min(...t)).toBe(0);
    expect(subFrameTimes(5, 30, 8, 180, 0, 5).every((x) => x <= 5)).toBe(true);
    expect(subFrameTimes(2, 30, 8, 180, 2, 9).every((x) => x >= 2)).toBe(true);
  });
  it('is the same on every call (a pure function of the frame)', () => {
    expect(subFrameTimes(7.5, 30)).toEqual(subFrameTimes(7.5, 30));
  });
});

describe('meanWeight', () => {
  it('running-mean weights give the plain mean of the samples', () => {
    const xs = [10, 20, 30, 40, 50, 60, 70, 80];
    let mean = 0;
    xs.forEach((x, k) => { mean = mean * (1 - meanWeight(k)) + x * meanWeight(k); });
    expect(mean).toBeCloseTo(45, 10);
  });
  it('the first sub-frame replaces whatever was there', () => {
    expect(meanWeight(0)).toBe(1);
  });
});

describe('estimateSeconds with blur', () => {
  const story = { steps: [{ duration: 2, cam: [23.6, 46.77, 13, 0, 0] }, { duration: 2, cam: [23.6, 46.77, 13, 0, 0] }] } as never;
  it('is unchanged without blur and costs more with it', () => {
    const base = estimateSeconds(story, 0.6, 0.03);
    expect(estimateSeconds(story, 0.6, 0.03, FPS, 1)).toBe(base);
    expect(estimateSeconds(story, 0.6, 0.03, FPS, SUBFRAMES)).toBeGreaterThan(base * 4);
  });
});
