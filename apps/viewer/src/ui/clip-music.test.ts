import { describe, expect, it } from 'vitest';
import { musicLevel, musicPosition } from './clip-music';

describe('the clip track in Play', () => {
  const m = { file: 'x.mp3', lufs: -29, sourceLufs: -17.4, fadeIn: 1.5, at: { full: 23.3, tiktok: 14.4 } };
  it('comes in at the cut\'s own second, silent before', () => {
    expect(musicPosition(m, 'full', 20)).toBeNull();
    expect(musicPosition(m, 'full', 25.3)).toBeCloseTo(2, 6);
    expect(musicPosition(m, 'tiktok', 15.4)).toBeCloseTo(1, 6);
    expect(musicPosition(m, 'linkedin', 23.3)).toBe(0);
  });
  it('at the export\'s level (the loudness difference) after its fade-in', () => {
    expect(musicLevel(m, 0)).toBe(0);
    expect(musicLevel(m, 3)).toBeCloseTo(10 ** (-11.6 / 20), 6);
    expect(musicLevel(m, 0.75)).toBeCloseTo(0.5 * 10 ** (-11.6 / 20), 6);
  });
});

import { duckGain } from './clip-music';
describe('duck in Play', () => {
  it('is 1 outside a change, its gain inside it', () => {
    const d = [{ at: 10, seconds: 5, db: -6, in: 1, out: 1 }];
    expect(duckGain(d, 0)).toBe(1);
    expect(duckGain(d, 12.5)).toBeCloseTo(10 ** (-6 / 20), 6);
    expect(duckGain(undefined, 3)).toBe(1);
  });
});
