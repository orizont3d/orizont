import { describe, expect, it } from 'vitest';
import { lakeCaptionLayout } from './lake-caption';
import { safeInsets, type Format } from '../core/series-cards';

const measure = (t: string, f: string) => t.length * Number(/(\d+(?:\.\d+)?)px/.exec(f)![1]) * 0.55;
const title = 'One canal, two ends, 25 m apart';
const sub = 'It leaves the Someșul Mic at 350 m and returns to it at 325 m, after the whole run through Cluj-Napoca';

describe('lake caption', () => {
  for (const [format, w, h] of [['16x9', 1920, 1080], ['9x16', 1080, 1920], ['1x1', 1080, 1080], ['4x5', 1080, 1350]] as [Format, number, number][]) {
    it(`${format}: inside the safe area, the sub under the title, smaller`, () => {
      const L = lakeCaptionLayout(w, h, format, title, sub, 'Inter', measure);
      const s = safeInsets(format);
      expect(L.x).toBeGreaterThanOrEqual(s.left * w - 0.5);
      expect(L.yTitle).toBeGreaterThan(s.top * h);
      expect(L.ySub + L.sub.length * L.subSize * 1.25).toBeLessThanOrEqual(h * (1 - s.bottom) + 0.5);
      expect(L.ySub).toBeGreaterThan(L.yTitle);
      expect(L.subSize).toBeLessThan(L.size);
      for (const t of L.sub) expect(measure(t, L.subFont)).toBeLessThanOrEqual(w * (1 - s.left - s.right));
    });
  }
});
