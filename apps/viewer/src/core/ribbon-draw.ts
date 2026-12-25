// The route ribbon drawing itself on the clip's clock. Pure timing here, as the relief's rise: the export and the
// Play preview set the head's progress frame by frame (video-timeline.ts ribbonAt) with the line it is measured on
// (`k` null: the whole ribbon, on a later step or under reduced motion); null: no clip drives it (the live map draws
// the line from the tiles in view).
export interface RibbonDraw { k: number | null; line: [number, number][] }
let current: RibbonDraw | null = null;
let listener: ((d: RibbonDraw | null) => void) | null = null;
export function setRibbon(d: RibbonDraw | null) {
  if (d === current || (d && current && d.k === current.k && d.line === current.line)) return;
  current = d;
  listener?.(d);
  for (const w of watchers) w(d);
}
/** Other readers of the head (the profile chart that grows with it), beside the map's one listener. */
const watchers = new Set<(d: RibbonDraw | null) => void>();
export function watchRibbon(fn: (d: RibbonDraw | null) => void): () => void { watchers.add(fn); return () => { watchers.delete(fn); }; }
export const ribbonNow = () => current;
export function onRibbon(fn: ((d: RibbonDraw | null) => void) | null) { listener = fn; }
