// A style that marks the trees, not insects.: ONE still particle a tree, in its crown; only its glow breathes a little
// (a slow, discreet pulse, its own phase a tree). The trees mapped in OpenStreetMap get a full one; the treetops of
// the satellite canopy model (Meta / WRI) a much smaller, fainter one, so what is mapped shines and what is only
// modeled barely shows. Pure here: how many, where and how bright, from the tree's place alone (the export draws the
// same frame twice).
export interface TreeFirefliesLook {
  enabled: boolean;
  /** The share of the model's treetops that get one (1 = every one). */
  modelShare: number;
  /** The model's particles: size and glow, as a share of the mapped ones'. */
  faint: number;
  /** Size, before the tree's scale. */
  size: number;
  color: string;
  /** The glow's pulse: +- this share, over `period` seconds. */
  pulse: number;
  period: number;
  /** Particles at most in view, the mapped first. */
  max: number;
  /** Metres over the ground (0 = in the crown, 85% of its height); a little apart a tree. */
  lift: number;
  /** The floor in pixels of a mapped tree's particle, and its core's share over the halo. */
  minPx?: number;
  core?: number;
  /** The halo's strength (0.45) and the model treetops' floor in pixels (5). */
  halo?: number;
  minPxModel?: number;
  /** The core's pulse (+-), when it differs from the halo's (`pulse`). */
  pulseCore?: number;
}
export const TREE_FIREFLIES: TreeFirefliesLook = { enabled: false, modelShare: 1, faint: 0.3, size: 3.2, color: '#d8e87a', pulse: 0.18, period: 4, max: 12000, lift: 0 };

const frac = (x: number) => x - Math.floor(x);
/** A number in 0..1 from a place and a slot, the same every time. */
export const hash = (x: number, y: number, k: number) => frac(Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453);

export interface TreeIn { x: number; y: number; z: number; h: number | null; mapped: boolean }
export interface Firefly { x: number; y: number; z: number; scale: number; glow: number; phase: number }

/** One still particle a tree, at its crown's top (the canopy's height, else 9 m): full on a mapped tree, `faint` as
 *  big and as bright on a model treetop (modelShare of them). Its pulse's phase from its place. At most `max`, the
 *  mapped first. */
export function treeFireflies(trees: TreeIn[], look: TreeFirefliesLook): Firefly[] {
  const out: Firefly[] = [];
  for (const mapped of [true, false]) for (const t of trees) {
    if (t.mapped !== mapped) continue;
    if (out.length >= look.max) return out;
    if (!mapped && hash(t.x, t.y, 1) >= look.modelShare) continue;
    const crown = Math.max(3, t.h ?? 9), s = 0.85 + 0.3 * hash(t.x, t.y, 2);
    out.push({ x: t.x, y: t.y, z: t.z + (look.lift > 0 ? look.lift * (0.5 + hash(t.x, t.y, 4)) : crown * 0.85), scale: mapped ? s : s * look.faint, glow: mapped ? 1 : look.faint, phase: hash(t.x, t.y, 3) * Math.PI * 2 });
  }
  return out;
}

/** The glow at a time: 1 +- pulse, slow, the tree's own phase; still (1) under reduced motion. */
export const pulseAt = (t: number, phase: number, look: Pick<TreeFirefliesLook, 'pulse' | 'period'>, still = false) => (still ? 1 : 1 + look.pulse * Math.sin((2 * Math.PI * t) / Math.max(0.5, look.period) + phase));
