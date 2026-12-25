// Where each point label goes, in screen space. Candidate positions around the point in Imhof's order, labels placed
// in priority order, a position refused when it leaves the frame, meets a reserved zone, a marker or a label already
// placed; a label with no free position is left out with its reason (never overlapped, never shrunk). Pure.
export interface Rect { x: number; y: number; w: number; h: number }
export type Slot = 'ne' | 'se' | 'nw' | 'sw' | 'e' | 'w' | 'n' | 's';
/** Imhof's preference: the upper right first, then lower right, upper left, lower left, then beside and above / below. */
export const IMHOF_ORDER: Slot[] = ['ne', 'se', 'nw', 'sw', 'e', 'w', 'n', 's'];

export interface LabelInput { id: string; name: string; /** screen px of the point */ x: number; y: number; /** the label's box size, px (measured by the caller) */ w: number; h: number; priority: number; /** radius of the point's marker, px */ marker?: number }
export interface PlaceOptions { frame: Rect; reserved?: Rect[]; /** px kept free around every label and marker */ margin?: number; /** gap between the marker and the label */ gap?: number; order?: Slot[]; previous?: ReadonlyMap<string, Slot> }
export interface Placed { id: string; slot: Slot; box: Rect }
export interface Left { id: string; why: 'outside-frame' | 'reserved' | 'overlap' | 'invalid' }

export const overlaps = (a: Rect, b: Rect, m = 0): boolean => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const inside = (a: Rect, f: Rect) => a.x >= f.x && a.y >= f.y && a.x + a.w <= f.x + f.w && a.y + a.h <= f.y + f.h;

/** The label's box for a slot: its corner or side touching the point's marker, `gap` px away. */
export function slotBox(l: LabelInput, slot: Slot, gap: number): Rect {
  const r = (l.marker ?? 0) + gap;
  const left = slot.includes('w') ? l.x - r - l.w : slot === 'n' || slot === 's' ? l.x - l.w / 2 : l.x + r;
  const top = slot.startsWith('n') ? l.y - r - l.h : slot === 'e' || slot === 'w' ? l.y - l.h / 2 : l.y + r;
  return { x: left, y: top, w: l.w, h: l.h };
}

export function placeLabels(labels: LabelInput[], { frame, reserved = [], margin = 2, gap = 2, order = IMHOF_ORDER, previous }: PlaceOptions): { placed: Placed[]; left: Left[] } {
  const placed: Placed[] = [], left: Left[] = [];
  const valid = labels.filter((l) => {
    const ok = [l.x, l.y, l.w, l.h, l.priority].every(Number.isFinite) && l.w > 0 && l.h > 0;
    if (!ok) left.push({ id: l.id, why: 'invalid' });
    return ok;
  });
  // Every marker blocks every label, its own included on the slots that would cover it (the gap keeps it clear).
  const markers: Rect[] = valid.map((l) => { const r = l.marker ?? 0; return { x: l.x - r, y: l.y - r, w: 2 * r, h: 2 * r }; });
  const sorted = [...valid].sort((a, b) => b.priority - a.priority || a.name.length - b.name.length || a.id.localeCompare(b.id));
  for (const l of sorted) {
    const first = previous?.get(l.id);
    const slots = first && order.includes(first) ? [first, ...order.filter((s) => s !== first)] : order;
    let why: Left['why'] = 'overlap';
    let done = false;
    for (const slot of slots) {
      const box = slotBox(l, slot, gap);
      if (!inside(box, frame)) { why = 'outside-frame'; continue; }
      if (reserved.some((z) => overlaps(box, z))) { why = 'reserved'; continue; }
      if (markers.some((m) => m.w > 0 && overlaps(box, m, margin)) || placed.some((p) => overlaps(box, p.box, margin))) { why = 'overlap'; continue; }
      placed.push({ id: l.id, slot, box });
      done = true;
      break;
    }
    if (!done) left.push({ id: l.id, why });
  }
  return { placed, left };
}

/** The smallest type of a data label drawn on the map of a clip (CSS px on the map's own frame): the
 *  contours' heights were 10 px and the cartogram's smallest names 14 px, unread at 1080p. */
export const MIN_DATA_LABEL_PX = 18;
