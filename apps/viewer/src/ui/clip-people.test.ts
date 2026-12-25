import { describe, expect, it } from 'vitest';
import { peopleLayout, windowAlpha } from './clip-people';
import { lineBottom, lineFont } from './clip-short';

describe('the row of people and the veil', () => {
  it('draws each figure at least 44 px tall at 1080 x 1920 and keeps the row inside the safe sides', () => {
    const l = peopleLayout(1080, 1920, '9x16', 10);
    expect(l.fig).toBeGreaterThanOrEqual(44);
    // Night: the row smaller, its label still at least 40 px in 9:16.
    expect(l.labelSize).toBeGreaterThanOrEqual(40);
    expect(l.fig).toBeLessThan(0.07 * 1080);
    expect(l.left).toBeGreaterThanOrEqual(0.06 * 1080);
    expect(l.left + 10 * l.fig * 0.5 + 9 * l.gap).toBeLessThanOrEqual(1080 * (1 - 0.14));
    expect(l.base).toBeLessThan(1920 * 0.75);
    // Its panel never reaches a two-row short line (the review: it covered the first row).
    for (const [w, h, f] of [[1080, 1920, '9x16'], [1080, 1350, '4x5'], [2560, 1440, '16x9']] as const) {
      const p = peopleLayout(w, h, f, 10), { size } = lineFont(w, h, f);
      expect(p.panelBottom).toBeLessThan(lineBottom(w, h, f, 2) - 3 * 1.3 * size - size);
    }
  });
  it('fades its window in and out, hard edges in a still', () => {
    expect(windowAlpha(0, 0.5, 2)).toBe(0);
    expect(windowAlpha(1.2, 0.5, 2)).toBe(1);
    expect(windowAlpha(1.9, 0.5, 2)).toBeLessThan(1);
    expect(windowAlpha(0.6, 0.5, 2, false)).toBe(1);
    expect(windowAlpha(2.1, 0.5, 2)).toBe(0);
  });
});

describe('the walk clock', () => {
  it('waits for the route, counts with it, stops at the text figure', async () => {
    const { walkClockText } = await import('./clip-key');
    expect(walkClockText(0, 35)).toBeNull();
    expect(walkClockText(null, 35)).toBeNull();
    expect(walkClockText(0.5, 35)).toBe('18 min');
    expect(walkClockText(1, 35)).toBe('~35 min');
  });
});
