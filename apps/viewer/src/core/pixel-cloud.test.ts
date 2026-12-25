// The cloud's values are a function of the clip's time alone (Play = export), the lift of each pixel follows its own
// hashed moment, and the look's defaults keep the cloud off for every other story.
import { describe, expect, it } from 'vitest';
import { PIXEL_CLOUD, SOURCES, pixelCloudAt, pixelCloudIn, pixelCloudLook, pointLift, pointSeed } from './pixel-cloud';
import { fxOf } from './fx';

const story = {
  steps: [
    { duration: 4, fx: { pixelCloud: { enabled: true, lift: [1, 0], seconds: 2, delay: 1 } } },
    { duration: 6, fx: { pixelCloud: { enabled: true, recolor: [0, 1], seconds: 2, delay: 0 } } },
    { duration: 3 },
  ],
} as never;

describe('fx.pixelCloud', () => {
  it('is off by default in every theme, with the six sources colored', () => {
    expect(fxOf({} as never).pixelCloud.enabled).toBe(false);
    expect(Object.keys(PIXEL_CLOUD.colors).sort()).toEqual([...SOURCES].sort());
  });
  it('a step runs from its `from` to its `to` over `seconds` after `delay`, then stands', () => {
    expect(pixelCloudAt(story, 0.5)).toMatchObject({ lift: 1 });
    expect(pixelCloudAt(story, 2)!.lift).toBeCloseTo(0.5, 6);
    expect(pixelCloudAt(story, 3.9)).toMatchObject({ lift: 0 });
    expect(pixelCloudAt(story, 4)).toMatchObject({ lift: 1, recolor: 0 });
    expect(pixelCloudAt(story, 9)).toMatchObject({ recolor: 1 });
    expect(pixelCloudAt(story, 11)).toBeNull();
  });
  it('the same time gives the same values (no clock, no random)', () => {
    expect(pixelCloudAt(story, 2.345)).toEqual(pixelCloudAt(story, 2.345));
  });
  it('without a clip the layer stands on the step\'s end', () => {
    expect(pixelCloudIn(pixelCloudLook({ lift: [0, 1], seconds: 5 }), Infinity)).toMatchObject({ lift: 1 });
    expect(pixelCloudLook({ lift: [2] as never }).lift).toEqual([1, 1]);
  });
});

describe('the pixels leave one after the other', () => {
  it('each point from the sheet (0) to its height (1), never back, its moment its own', () => {
    for (const seed of [0, 0.3, 0.99]) {
      let prev = -1;
      for (let p = 0; p <= 1.0001; p += 0.05) { const k = pointLift(p, seed, 0.6); expect(k).toBeGreaterThanOrEqual(prev - 1e-12); prev = k; }
      expect(pointLift(0, seed, 0.6)).toBe(0);
      expect(pointLift(1, seed, 0.6)).toBe(1);
    }
    expect(pointLift(0.5, 0, 0.6)).toBeGreaterThan(pointLift(0.5, 0.9, 0.6));
  });
  it('the seed: 0..1, the same for the same 1.5 m cell, spread over the cells', () => {
    expect(pointSeed(9.1, -3.2)).toBe(pointSeed(10.4, -4.4));
    expect(pointSeed(9.1, -3.2)).not.toBe(pointSeed(10.6, -3.2));
    const seeds = Array.from({ length: 2000 }, (_, i) => pointSeed((i % 50) * 1.5, Math.floor(i / 50) * 1.5 - 30));
    expect(Math.min(...seeds)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...seeds)).toBeLessThan(1);
    const mean = seeds.reduce((a, b) => a + b, 0) / seeds.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });
});
