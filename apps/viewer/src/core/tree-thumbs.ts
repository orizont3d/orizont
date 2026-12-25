// The pictures of the tree models the legends draw.
// Each is a render of the model itself (its preset, its seed, its November color, the map layer's light), baked ONCE by the
// trees' layer with the map's own renderer (three/tree-thumbs.ts) and kept here by the model's name; the 2D legends
// (ui/gap-legend.ts, ui/tree-legend.ts) draw them, and draw their plain icon while there is none (no WebGL, the tests). Pure.

/** A model's picture, transparent around the tree. 17:50 (the legend's generic tree looked denser and darker than the
 *  map's): seen as the map sees it (an orthographic view from the step's pitch and bearing), so a crown seen from above in the map is
 *  seen from above in the legend. Where the tree's foot and the top of its axis fall in the picture, as shares of its width and
 *  height: the legend scales the picture so that the axis (foot to top) is exactly the height the map projects. */
export interface TreeThumb { img: CanvasImageSource; w: number; h: number; axisX: number; footY: number; topY: number }
const thumbs = new Map<string, TreeThumb>();
const listeners = new Set<() => void>();
export const setTreeThumb = (key: string, t: TreeThumb) => { thumbs.set(key, t); for (const f of listeners) f(); };
export const treeThumb = (key: string | undefined): TreeThumb | undefined => (key ? thumbs.get(key) : undefined);
export const clearTreeThumbs = () => thumbs.clear();
export const onTreeThumbs = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };

/** The picture's width over the tree's projected height (the legend's room for one tree). */
export const thumbAspect = (t: Pick<TreeThumb, 'w' | 'h' | 'footY' | 'topY'>) => t.w / t.h / Math.max(1e-6, t.footY - t.topY);
/** Where to draw a picture so that the tree's foot is at (cx, base) and the top of its axis `hPx` above it, the map's own projected
 *  height of the tree. */
export function thumbRect(t: Pick<TreeThumb, 'w' | 'h' | 'axisX' | 'footY' | 'topY'>, cx: number, base: number, hPx: number) {
  const H = hPx / Math.max(1e-6, t.footY - t.topY), W = (H * t.w) / t.h;
  return { x: cx - t.axisX * W, y: base - t.footY * H, w: W, h: H };
}
/** The species legend's picture height at 1080p, scaled to the frame. */
export const SWATCH_TREE_PX = 30;
