// The prisms rise out of the paper on the step's own clock; every other step, and a map with no clock, stands at
// full height.
import { afterEach, describe, expect, it } from 'vitest';
import type { Story } from './stories';
import { onTasteRise, setTasteRise, tasteRiseAt, tasteRiseNow, tasteRiseShare } from './taste-rise';

const clip = { steps: [
  { duration: 5 },
  { duration: 9, fx: { tasteLandscape: { enabled: true, rise: 3, riseDelay: 2.4 } } },
  { duration: 4, clip: false, fx: { tasteLandscape: { enabled: true, rise: 3 } } },
  { duration: 11, fx: { tasteLandscape: { enabled: true, top10: true } } },
] } as unknown as Pick<Story, 'steps'>;
afterEach(() => { setTasteRise(null); onTasteRise(null); });

describe('the prisms\' rise', () => {
  it('is flat until the delay, whole after delay + rise, and never goes down in between', () => {
    const look = { enabled: true, rise: 3, riseDelay: 2.4 };
    expect(tasteRiseShare(look, 0)).toBe(0);
    expect(tasteRiseShare(look, 2.4)).toBe(0);
    expect(tasteRiseShare(look, 5.4)).toBe(1);
    expect(tasteRiseShare(look, 9)).toBe(1);
    let last = -1;
    for (let u = 0; u <= 6; u += 0.05) { const k = tasteRiseShare(look, u); expect(k).toBeGreaterThanOrEqual(last); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1); last = k; }
    expect(tasteRiseShare({ enabled: true }, 0)).toBe(1);   // no rise asked: at full height at once
    expect(tasteRiseShare(undefined, 0)).toBe(1);
  });
  it('runs on the clip\'s clock: only on the step that asks for it, the steps out of the clip skipped', () => {
    expect(tasteRiseAt(clip, 2)).toBeNull();
    expect(tasteRiseAt(clip, 5)).toBe(0);
    expect(tasteRiseAt(clip, 5 + 2.4 + 1.5)).toBeCloseTo(1 - 0.5 ** 3, 6);
    expect(tasteRiseAt(clip, 5 + 5.4)).toBe(1);
    expect(tasteRiseAt(clip, 14.5)).toBeNull();   // the proof's prisms (no rise): whole
    expect(tasteRiseAt(clip, 999)).toBeNull();
    expect(tasteRiseAt(clip, 7.3)).toBe(tasteRiseAt(clip, 7.3));
  });
  it('tells the map once per change, and full height when the clock is taken away', () => {
    const got: number[] = [];
    onTasteRise((k) => got.push(k));
    expect(tasteRiseNow()).toBe(1);
    setTasteRise(0); setTasteRise(0); setTasteRise(0.5); setTasteRise(null);
    expect(got).toEqual([0, 0.5, 1]);
    expect(tasteRiseNow()).toBe(1);
  });
});
