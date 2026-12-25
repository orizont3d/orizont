// The start ring's layout: the cards on their ellipse round the
// globe, sized by depth, then made smaller where a card would overlap a neighbour, so no two cards ever cover each
// other; today's card at most 1.35x where 1.6x does not fit. The lowest card keeps clear of the bottom corners'
// credit and signature. Pure, so it is tested on the window sizes that matter.
import { ringAt } from './end-card';

export interface RingCard { day: number; x: number; y: number; w: number; h: number; scale: number; depth: number; z: number }

const RATIO = 0.625;
/** Room kept under the lowest card for the credit and the signature, px at 1440 p (in proportion). */
const BOTTOM = 24 + 56;

/** `opts`: the card's base width, the ellipse's centre and radii (shares of the frame),
 *  the lowest card's bottom (share of the height); the start page's values otherwise. */
export interface RingOpts { base?: number; cy?: number; rx?: number; ry?: number; bottom?: number }
export function layoutRing(centre: number, turn: number, W: number, H: number, left: number, narrow: boolean, opts: RingOpts = {}): RingCard[] {
  if (!W || !H) return [];
  const free = W - left;
  const cx = left + free / 2;
  let cy = H * (opts.cy ?? (narrow ? 0.62 : 0.5));
  const rx = free * (opts.rx ?? (narrow ? 0.44 : 0.42));
  const ry0 = H * (opts.ry ?? (narrow ? 0.12 : 0.4));
  let ry = ry0;
  const base = opts.base ?? (narrow ? 80 : 130);
  const raw = ringAt(centre, turn, cx, cy, rx, ry);
  // Today's card: 1.6x as before, 1.35x where the window is narrow for it.
  const todayMax = rx * ((2 * Math.PI) / 30) < base * 1.6 ? 1.35 : 1.6;
  const cards: RingCard[] = raw.map((b, i) => {
    const scale = b.state === 'current' ? Math.min(b.scale, todayMax * (b.scale / 1.6)) : b.scale;
    const w = base * scale;
    return { day: b.day, x: b.x, y: b.y, w, h: w * RATIO, scale, depth: b.depth, z: i };
  });
  // The lowest card's bottom above the corners' credit and signature: the ring's vertical radius gives way.
  const bottomLimit = opts.bottom !== undefined ? H * opts.bottom : H - BOTTOM * (H / 1440);
  const low = cards.reduce((a, c) => (c.y + c.h / 2 > a.y + a.h / 2 ? c : a), cards[0]);
  const over = low.y + low.h / 2 - bottomLimit;
  if (over > 0) {
    ry = Math.max(ry * 0.5, ry - over);
    cy = cy - Math.max(0, over - (ry0 - ry));
    for (const c of cards) { c.y = cy + ry * c.depth; }
  }
  // No two cards overlap: shrink both of a pair until their rectangles part (a few passes settle it).
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i], b = cards[j];
      const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
      const hw = (a.w + b.w) / 2, hh = (a.h + b.h) / 2;
      if (dx >= hw || dy >= hh) continue;
      const f = Math.max(dx / hw, dy / hh) * 0.96;
      // Today's card gives way last: its neighbour shrinks (twice as fast) while it can stay readable.
      const today = a.day === centre ? a : b.day === centre ? b : null;
      const other = today === a ? b : a;
      const keep = today && other.w * f * f >= base * 0.45;
      for (const c of keep ? [other] : [a, b]) { const k = keep ? f * f : f; c.w *= k; c.h = c.w * RATIO; c.scale *= k; }
      moved = true;
    }
    if (!moved) break;
  }
  return cards;
}

/** Whether any two cards overlap (for the tests). */
export function overlaps(cards: RingCard[]): [number, number] | null {
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.01) return [a.day, b.day];
  }
  return null;
}
