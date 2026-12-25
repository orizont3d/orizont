// Today and the scenario side by side, the divider sliding in on the clip's clock.
import { describe, expect, it } from 'vitest';
import { STATE_SPLIT, dividerAt, halves, splitAxis } from './state-split';

describe('state split', () => {
  it('the divider slides from the edge to its place and holds; reduced motion: at its place at once', () => {
    expect(dividerAt(0)).toBe(0);
    expect(dividerAt(STATE_SPLIT.slide)).toBeCloseTo(STATE_SPLIT.ratio, 9);
    expect(dividerAt(5)).toBeCloseTo(STATE_SPLIT.ratio, 9);
    let prev = -1;
    for (let u = 0; u <= 1; u += 0.02) { const a = dividerAt(u); expect(a).toBeGreaterThanOrEqual(prev); prev = a; }
    expect(dividerAt(0, STATE_SPLIT, true)).toBe(STATE_SPLIT.ratio);
  });

  it('stands up in 16:9, lies across in 9:16 and 4:5; the halves tile the frame', () => {
    expect(splitAxis('16x9')).toBe('x');
    expect(splitAxis('9x16')).toBe('y');
    expect(splitAxis('4x5')).toBe('y');
    for (const [f, w, h] of [['16x9', 1920, 1080], ['9x16', 1080, 1920], ['4x5', 1080, 1350]] as const) {
      const hv = halves(w, h, f, 0.5);
      expect(hv.before.w * hv.before.h + hv.after.w * hv.after.h).toBeCloseTo(w * h, 6);
    }
  });

  it('labels in both languages', () => {
    expect(STATE_SPLIT.labels.before).toEqual({ en: 'Today', ro: 'Azi' });
    expect(STATE_SPLIT.labels.after.ro).toBe('Scenariu');
  });
});
