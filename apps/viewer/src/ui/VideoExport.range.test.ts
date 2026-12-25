// An export of a time range alone (the ending, to look for the fans round the globe in a one-minute run).
import { describe, expect, it } from 'vitest';
import { allFrames, rangeOf } from './VideoExport';

describe('the export\'s time range', () => {
  it('none asked: null; from / to in seconds, clamped to the clip, at least a frame', () => {
    expect(rangeOf(new URLSearchParams(''), 1800, 30)).toBeNull();
    expect(rangeOf(new URLSearchParams('from=44&to=56'), 1800, 30)).toEqual([1320, 1680]);
    expect(rangeOf(new URLSearchParams('from=44'), 1800, 30)).toEqual([1320, 1800]);
    expect(rangeOf(new URLSearchParams('to=2'), 1800, 30)).toEqual([0, 60]);
    expect(rangeOf(new URLSearchParams('from=100&to=200'), 1800, 30)).toEqual([1799, 1800]);
    expect(rangeOf(new URLSearchParams('from=x&to=1'), 1800, 30)).toEqual([0, 30]);
  });

  it('--from without --to runs to the end of the hold, not the end of the fly-out', () => {
    const frames = 1845, flyN = 330, endN = 465;
    expect(allFrames(frames, flyN, endN)).toBe(2310);
    expect(rangeOf(new URLSearchParams('from=60.5'), allFrames(frames, flyN, endN), 30)).toEqual([1815, 2310]);
    // Without an end card: the fly-out alone, as before.
    expect(allFrames(frames, 0, null)).toBe(1845);
  });
});
