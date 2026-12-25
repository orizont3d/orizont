import { describe, expect, it } from 'vitest';
import { streak } from './beacon';

describe('one real light and its reflection', () => {
  const at: [number, number] = [-73.9468, 40.8535];
  it('points the streak from the light toward the camera, at the length asked', () => {
    const s = streak(at, [-73.9468, 40.80], 300)!;
    expect(s[0]).toEqual(at);
    expect(s[1][0]).toBeCloseTo(at[0], 6);
    expect((at[1] - s[1][1]) * 111320).toBeCloseTo(300, 0);
  });

  it('never reaches past the camera, and has no direction right above the light', () => {
    const s = streak(at, [at[0], at[1] - 100 / 111320], 300)!;
    expect((at[1] - s[1][1]) * 111320).toBeCloseTo(90, 0);
    expect(streak(at, at, 300)).toBeNull();
  });
});
