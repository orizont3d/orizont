// The split export: the cut follows the frame's shape and stays within 30-70%.
import { describe, expect, it } from 'vitest';
import { SPLIT, beforeYearOf, splitAt } from './split';

describe('split', () => {
  it('cuts wide frames vertically and tall ones horizontally', () => {
    expect(splitAt(1920, 1080, SPLIT)).toEqual({ vertical: true, at: 960, rawFirst: true });
    expect(splitAt(1080, 1920, SPLIT)).toEqual({ vertical: false, at: 960, rawFirst: true });
    expect(splitAt(1080, 1080, { ...SPLIT, orientation: 'horizontal' })).toEqual({ vertical: false, at: 540, rawFirst: true });
  });
  it('keeps the ratio between 0.3 and 0.7', () => {
    expect(splitAt(1000, 500, { ...SPLIT, ratio: 0.1 }).at).toBe(300);
    expect(splitAt(1000, 500, { ...SPLIT, ratio: 0.9 }).at).toBe(700);
  });
  it('picks the before year inside the epochs, else the first one', () => {
    expect(beforeYearOf([1990, 2000, 2020], 0)).toBe(1990);
    expect(beforeYearOf([1990, 2000, 2020], 2005)).toBe(2005);
    expect(beforeYearOf([1990, 2000, 2020], 2050)).toBe(1990);
    expect(beforeYearOf([], 2000)).toBeNull();
  });
});

describe('the finished map on top, the raw data under it', () => {
  it('puts the raw share at the bottom of a 9:16 when the raw data comes second', () => {
    expect(splitAt(1080, 1920, { ...SPLIT, rawFirst: false, ratio: 0.4 })).toEqual({ vertical: false, at: 1152, rawFirst: false });
    expect(splitAt(1080, 1920, { ...SPLIT, ratio: 0.4 })).toEqual({ vertical: false, at: 768, rawFirst: true });
  });
});
