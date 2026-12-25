// The procedural trees' level of detail by their size on screen, and their culling, one tree at a time. A tree is a
// sphere around its middle (radius from its height); projected with the layer's own matrix (local metres to clip,
// three/layer-camera.ts setLayerCamera), its diameter in CSS pixels picks its level: FULL (the ez-tree mesh, ~2.300
// triangles), CARD (two crossed quads of its baked picture, 4 triangles, F03) or NONE (under `cardPx`, or wholly
// outside the frame, or behind the eye). A level changes only past a 15% margin around each threshold (hysteresis),
// so a tree on the edge does not flicker between two looks while the camera drifts. Pure: the same matrix and the
// same trees give the same levels (the export is deterministic). Off by default.

export const FULL = 0, CARD = 1, NONE = 2;
export type Level = typeof FULL | typeof CARD | typeof NONE;

export interface TreeLodLook {
  enabled: boolean;
  /** At or above this many CSS pixels across, the full tree. */
  fullPx: number;
  /** Under this, nothing (a tree of 2-3 pixels reads as the ground's colour anyway). */
  cardPx: number;
  /** The margin around each threshold, a share of it. */
  hysteresis: number;
  /** The sphere's radius as a share of the tree's height (an ez-tree is about 0.6 of its height wide). */
  radius: number;
}
export const TREE_LOD: TreeLodLook = { enabled: false, fullPx: 56, cardPx: 2.5, hysteresis: 0.15, radius: 0.55 };
export const treeLodLook = (fx: Record<string, unknown> | undefined): TreeLodLook => ({ ...TREE_LOD, ...((fx?.treeLod ?? {}) as Partial<TreeLodLook>) });

/** Where the trees stand in the layer's local metres: x, y, ground z, height, four numbers a tree. */
export type TreeBoxes = Float32Array;

const clip = new Float64Array(4);
/** m (column-major 4x4) times (x, y, z, 1) into `clip`. */
function project(m: ArrayLike<number>, x: number, y: number, z: number) {
  clip[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  clip[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  clip[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  clip[3] = m[3] * x + m[7] * y + m[11] * z + m[15];
}

/** One tree's diameter on screen in CSS pixels (the largest of its three axes' projected spans), and whether its
 *  sphere touches the frame. -1 when its middle is behind the eye. */
export function screenSpan(m: ArrayLike<number>, x: number, y: number, z: number, r: number, viewW: number, viewH: number): { px: number; inView: boolean } {
  project(m, x, y, z);
  const w = clip[3];
  if (!(w > 1e-9)) {
    // The middle behind the eye: a tree the camera stands in (the ride, at street level) still shows if any end of
    // its sphere is in front; then it is drawn full (the safe side). Wholly behind: -1.
    for (const [dx, dy, dz] of AXES) for (const sg of [1, -1]) { project(m, x + sg * dx * r, y + sg * dy * r, z + sg * dz * r); if (clip[3] > 1e-9) return { px: Infinity, inView: true }; }
    return { px: -1, inView: false };
  }
  const cx = clip[0] / w, cy = clip[1] / w;
  let span = 0;
  for (const [dx, dy, dz] of AXES) {
    project(m, x + dx * r, y + dy * r, z + dz * r);
    if (!(clip[3] > 1e-9)) continue;
    const sx = ((clip[0] / clip[3] - cx) * viewW) / 2, sy = ((clip[1] / clip[3] - cy) * viewH) / 2;
    span = Math.max(span, Math.hypot(sx, sy));
  }
  // span is the radius in pixels; the frame [-1, 1] grown by it (in NDC) is where the sphere still shows.
  const mx = (2 * span) / viewW, my = (2 * span) / viewH;
  const inView = Math.abs(cx) <= 1 + mx && Math.abs(cy) <= 1 + my;
  return { px: 2 * span, inView };
}
const AXES: [number, number, number][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** The level for `px` pixels, given the tree's level in the last frame (or none yet). */
export function levelFor(px: number, prev: Level | undefined, look: TreeLodLook): Level {
  const h = look.hysteresis;
  const upFull = look.fullPx * (1 + h), downFull = look.fullPx * (1 - h), upCard = look.cardPx * (1 + h), downCard = look.cardPx * (1 - h);
  if (prev === FULL) return px >= downFull ? FULL : px >= downCard ? CARD : NONE;
  if (prev === CARD) return px >= upFull ? FULL : px >= downCard ? CARD : NONE;
  if (prev === NONE) return px >= upFull ? FULL : px >= upCard ? CARD : NONE;
  return px >= look.fullPx ? FULL : px >= look.cardPx ? CARD : NONE;
}

/** Every tree's level for this frame, into `out` (which holds the last frame's levels on entry, 255 = none yet). */
export function treeLevels(m: ArrayLike<number>, boxes: TreeBoxes, viewW: number, viewH: number, look: TreeLodLook, out: Uint8Array): Uint8Array {
  const n = boxes.length / 4;
  for (let i = 0; i < n; i++) {
    const h = boxes[i * 4 + 3], r = h * look.radius;
    if (!look.enabled) { out[i] = FULL; continue; }
    const s = screenSpan(m, boxes[i * 4], boxes[i * 4 + 1], boxes[i * 4 + 2] + h * 0.5, r, viewW, viewH);
    const prev = out[i] === 255 ? undefined : (out[i] as Level);
    out[i] = s.px < 0 || !s.inView ? NONE : levelFor(s.px, prev, look);
  }
  return out;
}

/** How many trees at each level (for the counts the tests print and the lab shows). */
export function tally(levels: Uint8Array, n = levels.length) {
  const t = { full: 0, card: 0, none: 0 };
  for (let i = 0; i < n; i++) { if (levels[i] === FULL) t.full++; else if (levels[i] === CARD) t.card++; else t.none++; }
  return t;
}

/** Triangles drawn for a tally: a full tree its variant's average, a card 4 (two crossed quads). */
export const lodTriangles = (t: { full: number; card: number }, perTree: number) => t.full * perTree + t.card * 4;

/** True when two matrices differ (the levels are worked out again only then). */
export function matrixMoved(a: ArrayLike<number>, b: ArrayLike<number>, eps = 1e-12): boolean {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > eps * Math.max(1, Math.abs(b[i]))) return true;
  return false;
}
