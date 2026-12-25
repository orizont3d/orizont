// Where a tour bubble goes by its element. The bubble is put beside its target, never over it: the sides are tried in
// order (a tall target, a card or a panel: right, below, left, above; a small one, a button in the top strip: below,
// above, right, left), each pulled inside the window, and the first that does not cover the target wins. When none
// fits (a phone with a card the width of the screen) the side that covers the least of it. The "flip" and "shift" of a
// popover, as Floating UI / Popper do it, in a few lines. Pure.

export interface Box { left: number; top: number; width: number; height: number }
export type Side = 'below' | 'above' | 'right' | 'left';

/** A target taller than this reads as a card or a panel: the bubble goes to its side first. */
const TALL = 120;

const overlap = (a: Box, b: Box): number => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};

/** Whether two boxes share any area (touching edges do not). */
export const boxesOverlap = (a: Box, b: Box): boolean => overlap(a, b) > 0;

/** The bubble's top-left corner beside `target`: `size` is the bubble's, `view` the window's; `gap` between the bubble
 *  and its target, `margin` kept from the window's edges. */
export function placeBeside(target: Box, size: { width: number; height: number }, view: { width: number; height: number }, gap = 10, margin = 16): { left: number; top: number; side: Side } {
  const { width: w, height: h } = size;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const cx = target.left + target.width / 2, cy = target.top + target.height / 2;
  const raw: Record<Side, { left: number; top: number }> = {
    below: { left: cx - w / 2, top: target.top + target.height + gap },
    above: { left: cx - w / 2, top: target.top - gap - h },
    // beside a tall target the bubble starts at its top (the card's title), beside a short one it is centred on it
    right: { left: target.left + target.width + gap, top: target.height >= TALL ? target.top : cy - h / 2 },
    left: { left: target.left - gap - w, top: target.height >= TALL ? target.top : cy - h / 2 },
  };
  const order: Side[] = target.height >= TALL ? ['right', 'below', 'left', 'above'] : ['below', 'above', 'right', 'left'];
  let best: { left: number; top: number; side: Side; cover: number } | null = null;
  for (const side of order) {
    const left = clamp(raw[side].left, margin, view.width - w - margin);
    const top = clamp(raw[side].top, margin, view.height - h - margin);
    const cover = overlap({ left, top, width: w, height: h }, target);
    if (cover === 0) return { left, top, side };
    if (!best || cover < best.cover) best = { left, top, side, cover };
  }
  return { left: best!.left, top: best!.top, side: best!.side };
}
