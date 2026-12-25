import { describe, expect, it } from 'vitest';
import { safeInsets, type Format } from '../core/series-cards';
import { BRAND_ALPHA, brandBox, brandsDay, sourceRow } from './clip-layout';

const F: [Format, number, number][] = [['16x9', 1920, 1080], ['16x9', 2560, 1440], ['4x5', 1080, 1350], ['9x16', 1080, 1920], ['1x1', 1080, 1080]];
describe('the brand on the clips', () => {
  it('from story 8 on, at 70 %', () => {
    expect(brandsDay(7)).toBe(false); expect(brandsDay(8)).toBe(true); expect(BRAND_ALPHA).toBe(0.7);
  });
  for (const [fmt, w, h] of F) for (const captions of [false, true]) for (const rows of [1, 3]) {
    it(`${fmt} ${w}x${h}${captions ? ' clean' : ''}, ${rows} source rows: in the safe area, in the source row's reserved room`, () => {
      const b = brandBox(w, h, fmt, captions, rows), s = safeInsets(fmt, captions), f = sourceRow(w, h, fmt, captions, rows);
      expect(b.x).toBeGreaterThanOrEqual(s.left * w);
      expect(b.x + b.w).toBeLessThanOrEqual(w - s.right * w + 0.01);
      expect(b.y + b.h).toBeLessThanOrEqual(h - s.bottom * h + 0.01);
      // under everything the layout puts above the source row
      expect(b.y).toBeGreaterThanOrEqual(f.above);
      // room left for the credits beside it
      expect(f.R - f.L - b.w - b.gap).toBeGreaterThan(0.5 * (f.R - f.L));
      if (fmt === '9x16') expect(b.y + b.h).toBeLessThanOrEqual(0.75 * h + 0.01);
    });
  }
});
