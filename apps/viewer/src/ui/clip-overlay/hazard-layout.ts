// Where the hazard looks' own boxes stand in the frame (the region step's timeline, the legends, the events'
// cards) given the boxes that are already there (the chart card) and the band they may use (the safe area, down to
// the top of the text line and the source row). Pure geometry, so the rule is a test (hazard-layout.test.ts): a
// box that has no free place is not drawn.
export interface Box { x: number; y: number; w: number; h: number }

/** True when two boxes come nearer than `gap` px. */
export const boxesHit = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const inside = (a: Box, b: Box) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/** A bar `bh` px tall, as wide as the free room allows (never under `minW`), in `bounds`: at the foot of the bounds
 *  beside whatever stands there (it shrinks rather than overlap), else right under an obstacle, else right over one.
 *  Null when no row has `minW` px free. */
export function barBox(bounds: Box, bh: number, minW: number, avoid: Box[], gap: number): Box | null {
  const rows = [bounds.y + bounds.h - bh, ...avoid.map((a) => a.y + a.h + gap), ...avoid.map((a) => a.y - gap - bh)];
  for (const y of rows) {
    if (y < bounds.y - 0.5 || y + bh > bounds.y + bounds.h + 0.5) continue;
    // the free stretches of this row
    const cuts = avoid.filter((a) => y < a.y + a.h + gap && a.y < y + bh + gap).map((a) => [a.x - gap, a.x + a.w + gap] as [number, number]).sort((p, q) => p[0] - q[0]);
    let from = bounds.x, best: [number, number] | null = null;
    const take = (to: number) => { if (to - from >= minW && (!best || to - from > best[1] - best[0])) best = [from, to]; };
    for (const [c0, c1] of cuts) { take(Math.min(c0, bounds.x + bounds.w)); from = Math.max(from, c1); }
    take(bounds.x + bounds.w);
    if (best) return { x: (best as [number, number])[0], y, w: (best as [number, number])[1] - (best as [number, number])[0], h: bh };
  }
  return null;
}

/** A box of a fixed size at the first of its wanted places that is inside `bounds` and clear of every obstacle; when
 *  none is, the first place moved over, under, left or right of what it hits. Null: no free place, not drawn. */
export function freePlace(wants: Box[], bounds: Box, avoid: Box[], gap: number): Box | null {
  const free = (b: Box) => inside(b, bounds) && !avoid.some((a) => boxesHit(a, b, gap));
  for (const b of wants) if (free(b)) return b;
  for (const b of wants) for (const a of avoid.filter((o) => boxesHit(o, b, gap))) {
    for (const moved of [{ ...b, y: a.y - gap - b.h }, { ...b, y: a.y + a.h + gap }, { ...b, x: a.x - gap - b.w }, { ...b, x: a.x + a.w + gap }]) if (free(moved)) return moved;
  }
  return null;
}
