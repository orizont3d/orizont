// The x axis labels of a chart, laid out so each one fits inside the chart: a label that would stand past an edge is
// moved in (the first starts at the left edge, the last ends at the right one) and a middle one that would touch
// another is dropped. The text is the chart's mono face (0.6 em an advance), so a label's width is known without a canvas.

/** A mono face's advance in em. */
export const MONO_EM = 0.6;

export interface AxisLabel { i: number; x: number; anchor: 'start' | 'middle' | 'end' }

/** Places the candidate labels, each `text` centred at `x` (in index order, `i` the caller's own key), inside
 *  [min, max]; `size` is the font size and `gap` the room kept between two labels. The last and the first come first,
 *  then the others in order; one that collides with a kept label is left out. */
export function axisLabels(items: { i: number; text: string; x: number }[], min: number, max: number, size = 9, gap = 4): AxisLabel[] {
  const rank = (k: number) => (k === items.length - 1 ? 0 : k === 0 ? 1 : 2);
  const kept: (AxisLabel & { l: number; r: number })[] = [];
  for (const k of items.map((_, k) => k).sort((a, b) => rank(a) - rank(b) || a - b)) {
    const { i, text, x } = items[k], w = text.length * MONO_EM * size;
    const box = x - w / 2 < min ? { x: min, anchor: 'start' as const, l: min } : x + w / 2 > max ? { x: max, anchor: 'end' as const, l: max - w } : { x, anchor: 'middle' as const, l: x - w / 2 };
    const r = box.l + w;
    if (kept.some((o) => box.l < o.r + gap && r > o.l - gap)) continue;
    kept.push({ i, x: box.x, anchor: box.anchor, l: box.l, r });
  }
  return kept.sort((a, b) => a.i - b.i).map(({ i, x, anchor }) => ({ i, x, anchor }));
}
