import { describe, expect, it } from 'vitest';
import { axisLabels, MONO_EM } from './axis-labels';

// The chart is 300 wide, its plot from 6 to 294; the labels are 9 px mono.
const W = 300, size = 9;
const years = (xs: (number | string)[]) => {
  const n = xs.length, x = (i: number) => 6 + (i / (n - 1)) * 288;
  return axisLabels([...new Set([0, Math.floor(n / 2), n - 1])].map((i) => ({ i, text: String(xs[i]), x: x(i) })), 2, W - 2, size);
};
const box = (l: { x: number; anchor: string }, text: string) => {
  const w = text.length * MONO_EM * size;
  return l.anchor === 'start' ? [l.x, l.x + w] : l.anchor === 'end' ? [l.x - w, l.x] : [l.x - w / 2, l.x + w / 2];
};

describe('the axis labels fit inside the chart', () => {
  const ending2026 = Array.from({ length: 27 }, (_, i) => 2000 + i);
  const ending2026_07 = [...Array.from({ length: 26 }, (_, i) => 2000 + i), '2026-07'];
  for (const [name, xs] of [['2026', ending2026], ['"2026-07"', ending2026_07]] as const) {
    it(`a series ending in ${name}: every label inside [2, ${W - 2}], the last ends at the edge`, () => {
      const out = years(xs);
      for (const l of out) { const [a, b] = box(l, String(xs[l.i])); expect(a).toBeGreaterThanOrEqual(2); expect(b).toBeLessThanOrEqual(W - 2); }
      const last = out.find((l) => l.i === xs.length - 1)!;
      expect(last.anchor).toBe('end');
      expect(last.x).toBe(W - 2);
      expect(out.find((l) => l.i === 0)!.anchor).toBe('start');
    });
  }
  it('the middle label stays centred under its bar when it fits', () => {
    const mid = years(ending2026).find((l) => l.i === 13)!;
    expect(mid.anchor).toBe('middle');
  });
  it('a middle label that would touch the last is dropped, the first and the last stay', () => {
    // 20 px between the middle and the last centres, two labels of 37.8 px: they collide.
    const out = axisLabels([{ i: 0, text: '2025-01', x: 6 }, { i: 1, text: '2025-02', x: 270 }, { i: 2, text: '2025-03', x: 294 }], 2, W - 2, size);
    expect(out.map((l) => l.i)).toEqual([0, 2]);
  });
  it('a first and a last label that cannot both fit keep the last', () => {
    const out = axisLabels([{ i: 0, text: '2025-01-01', x: 6 }, { i: 1, text: '2025-12-31', x: 40 }], 2, 80, size);
    expect(out.map((l) => l.i)).toEqual([1]);
  });
});
