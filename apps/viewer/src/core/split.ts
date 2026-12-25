// The split export: the same frame in two parts, the data alone (raw, flat grey) and the finished map, cut at
// `ratio` with a divider. Vertical cut for the wide frames, horizontal for the tall ones.

export const SPLIT = {
  enabled: false,
  /** 'data-vs-map' = the data alone, flat; 'before-after' = the layer with years cut at `beforeYear` (needs one);
   *  '2d-vs-3d' = the same place as a flat map next to the tilted 3D city. */
  mode: 'data-vs-map' as 'data-vs-map' | 'before-after' | '2d-vs-3d',
  /** The "before" year; 0 = the layer's first epoch. */
  beforeYear: 0,
  /** 'auto' = a vertical cut when the frame is wider than tall, a horizontal one otherwise. */
  orientation: 'auto' as 'auto' | 'vertical' | 'horizontal',
  /** Share of the frame given to the raw data. */
  ratio: 0.5,
  /** The raw data first (left / top), or second. */
  rawFirst: true,
  /** Divider width, px at 1080 p. */
  divider: 2,
  labels: true,
  rawColor: '#9aa3ad',
};
export type SplitLook = typeof SPLIT;

/** The "before" year of a layer's epochs: the asked one if it is inside them, else the first. */
export function beforeYearOf(values: number[], asked: number): number | null {
  if (!values.length) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  return asked >= lo && asked <= hi ? asked : lo;
}

/** Where the cut is: vertical (x = at) or horizontal (y = at), in px of a w x h frame. */
export function splitAt(w: number, h: number, look: SplitLook): { vertical: boolean; at: number; rawFirst: boolean } {
  const vertical = look.orientation === 'auto' ? w >= h : look.orientation === 'vertical';
  const r = Math.min(0.7, Math.max(0.3, look.ratio));
  const rawFirst = look.rawFirst !== false;
  return { vertical, at: Math.round((vertical ? w : h) * (rawFirst ? r : 1 - r)), rawFirst };
}
