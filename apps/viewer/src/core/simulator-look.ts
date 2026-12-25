// The "aerial simulator" look, small additions over the New York facades
// (core/facade-shader.ts) and the building detail (core/building-detail.ts), each behind a parameter of fx.simulator:
// a decorative wall palette per building (red brick, brownstone, limestone, concrete, blue or green curtain glass),
// stable by the building's id; a tint of its own on every window (warm, cool, dark); a thin metal railing over the
// parapets; a red obstacle light on a mast on the tallest roofs of the view.
// Everything here is DECORATIVE and named so in the sources line: the footprints, heights, levels, materials and
// tagged colours stay the data's, and whether a facade is glass or masonry stays the data's rule (core/facade-mix.ts:
// no height alone makes glass). The palette only chooses inside the family. Pure; no Three.js here.
import type { Profile, Pt2 } from './building-detail';

export interface SimulatorLook {
  enabled: boolean;
  /** How much the palette's wall colour replaces the building's on a building without a tagged building:colour, 0..1. */
  palette: number;
  /** The heights (m) between which the masonry mix turns from brick and brownstone to limestone and concrete. */
  lowH: number; tallH: number;
  /** The strength of the tint each window takes of its own, 0..1 (0 = the panes as the facade look draws them). */
  windowTint: number;
  /** The shares of the windows in a warm tint and in a cool, sky-like one; the rest are dark. */
  warmShare: number; coolShare: number;
  /** A thin metal railing over the parapets (needs fx.buildingDetail's parapets). */
  railing: boolean;
  /** The railing's height over the parapet (m), from which building height it is drawn (m), a post every this many
   *  metres along a wall (0 = at the corners only). Conventions, not data. */
  railingHeight: number; railingFromH: number; railingPosts: number;
  /** The obstacle lights' brightness, 0..1 (0 = none). */
  aviation: number;
  /** A light on this share of the tallest buildings of the view, never under aviationMinH (m). */
  aviationShare: number; aviationMinH: number;
  /** The share of the light kept by day (faint), and its colour. */
  aviationDay: number; aviationColor: string;
  /** Glass by height: a building with no tagged material, drawn
   *  with a flat roof and not historic, turns to curtain glass with a chance that grows from 0 at lowH to glassShare at
   *  tallH and over. DECORATIVE, not the building's material. Off = the data's rule alone (core/facade-mix.ts: no height
   *  alone makes glass), as every other theme keeps it. */
  glassByHeight: boolean; glassShare: number;
  /** Vertical fins on the curtain walls: the mullions widened, 0..1 (0 = the facade look's own mullions). */
  fins: number;
  /** A decorative crown or spire on the landmarks of core/landmark-crowns.ts whose shape the data lacks. */
  landmarks: boolean;
  /** The simulator's HUD over the map (ui/SimulatorHud.tsx): UI only, never in a clip's frames. */
  hud: boolean;
}
export const SIMULATOR: SimulatorLook = {
  enabled: false, palette: 1, lowH: 15, tallH: 45, windowTint: 0.7, warmShare: 0.22, coolShare: 0.28,
  railing: true, railingHeight: 0.5, railingFromH: 9, railingPosts: 6,
  aviation: 1, aviationShare: 0.03, aviationMinH: 25, aviationDay: 0.35, aviationColor: '#ff2a1a',
  glassByHeight: false, glassShare: 0.6, fins: 0, landmarks: false, hud: false,
};

/** The palettes: the wall colour (or the glass tint) and the facade style (core/facade-shader.ts FACADE_STYLES) whose
 *  trim, window glass and reflectivity the building takes. Colours read off the reference captures by eye. */
export interface SimPalette { id: string; glass: boolean; wall: string; style: number }
export const SIM_PALETTES: readonly SimPalette[] = [
  { id: 'red-brick', glass: false, wall: '#9c4a38', style: 1 },
  { id: 'brownstone', glass: false, wall: '#6f4a37', style: 1 },
  { id: 'limestone', glass: false, wall: '#d6c7a8', style: 0 },
  { id: 'concrete', glass: false, wall: '#9d9c98', style: 0 },
  { id: 'blue-glass', glass: true, wall: '#17304e', style: 2 },
  { id: 'green-glass', glass: true, wall: '#1d4034', style: 3 },
];
/** The masonry mix (red brick, brownstone, limestone, concrete) on a low building and on a tall one. */
export const SIM_MIX = { low: [0.5, 0.25, 0.15, 0.1], tall: [0.1, 0.05, 0.55, 0.3], blueGlass: 0.6, brickRed: 0.65 } as const;

const frac = (x: number) => x - Math.floor(x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** The building's own 0..1 for the palette, from its seed (three/walls.ts seedOf(id)): independent of the facade
 *  look's tone, so a style and a palette do not march together. */
export const simRand = (seed: number): number => frac(seed * 37.71 + 0.293);

/** The masonry shares at a height: SIM_MIX.low at lowH and under, SIM_MIX.tall at tallH and over, linear between. */
export function masonryShares(height: number, look: Pick<SimulatorLook, 'lowH' | 'tallH'>): number[] {
  const t = look.tallH > look.lowH ? clamp01((height - look.lowH) / (look.tallH - look.lowH)) : height >= look.tallH ? 1 : 0;
  return SIM_MIX.low.map((l, i) => l * (1 - t) + SIM_MIX.tall[i] * t);
}

/** The palette of one building, an index into SIM_PALETTES. `glass` and `brick` are what the facade already is (the
 *  data's material, or the mix by use); `seed` the building's (seedOf(id)), so the same building keeps its palette at
 *  every zoom, tile and render. A glass facade is blue or green; a brick material red brick or brownstone; any other
 *  masonry leans to brick while low and to limestone and concrete while tall. */
export function simPalette(b: { glass: boolean; brick?: boolean; height: number; seed: number }, look: Pick<SimulatorLook, 'lowH' | 'tallH'>): number {
  const r = simRand(b.seed);
  if (b.glass) return r < SIM_MIX.blueGlass ? 4 : 5;
  if (b.brick) return r < SIM_MIX.brickRed ? 0 : 1;
  const shares = masonryShares(b.height, look);
  let acc = 0;
  for (let i = 0; i < shares.length; i++) { acc += shares[i]; if (r < acc) return i; }
  return shares.length - 1;
}

/** A masonry building's wall colour in the look, for the layers that draw its other walls (the roofs' gables), by the
 *  same rule as the volumes; null for a place of worship (it keeps its own look) or when the palette does not colour
 *  (under a half). A tagged building:colour is the caller's to prefer. `material` is building-look's index (1 = brick). */
export function simWall(b: { material: number; worship: boolean; height: number; seed: number }, look: Pick<SimulatorLook, 'enabled' | 'palette' | 'lowH' | 'tallH'>): string | null {
  if (!look.enabled || !(look.palette >= 0.5) || b.worship) return null;
  return SIM_PALETTES[simPalette({ glass: false, brick: b.material === 1, height: b.height, seed: b.seed }, look)].wall;
}

/** Glass by height (decorative): whether a building that the data does not make glass is drawn as curtain glass. Never
 *  one with a tagged material, a historic one, a place of worship or one under a drawn roof shape; the chance is 0 up
 *  to lowH, glassShare from tallH, linear between, by the building's own lot (independent of the palette's). */
export const glassRand = (seed: number): number => frac(seed * 59.37 + 0.711);
export function glassByHeight(b: { height: number; seed: number; tagged: boolean; historic: boolean; worship: boolean; drawnRoof: boolean }, look: Pick<SimulatorLook, 'enabled' | 'glassByHeight' | 'glassShare' | 'lowH' | 'tallH'>): boolean {
  if (!look.enabled || !look.glassByHeight || b.tagged || b.historic || b.worship || b.drawnRoof) return false;
  const t = look.tallH > look.lowH ? clamp01((b.height - look.lowH) / (look.tallH - look.lowH)) : b.height >= look.tallH ? 1 : 0;
  return glassRand(b.seed) < clamp01(look.glassShare) * t;
}

/** The names of the palettes for the inspector's style line (always shown as decorative). */
export const SIM_PALETTE_NAMES: Record<string, { en: string; ro: string }> = {
  'red-brick': { en: 'Red brick', ro: 'Cărămidă roșie' }, brownstone: { en: 'Brownstone', ro: 'Brownstone' },
  limestone: { en: 'Limestone', ro: 'Calcar' }, concrete: { en: 'Concrete', ro: 'Beton' },
  'blue-glass': { en: 'Blue curtain glass', ro: 'Perete cortină albastru' }, 'green-glass': { en: 'Green curtain glass', ro: 'Perete cortină verde' },
};

/** The tint of one window from its own 0..1: warm under warmShare, cool in the next coolShare, dark otherwise. The
 *  shader's twin is simPane (three/volumes-layer.ts), the same two thresholds. */
export type WindowTint = 'warm' | 'cool' | 'dark';
export function windowTint(rand: number, warmShare: number, coolShare: number): WindowTint {
  const w = clamp01(warmShare), c = Math.min(clamp01(coolShare), 1 - w);
  return rand < w ? 'warm' : rand < w + c ? 'cool' : 'dark';
}

/** Whether a roof takes the railing: only over a parapet (so never under a drawn roof shape or on a historic
 *  building, core/building-detail.ts parapetOn), from railingFromH up, on a roof at least 6 m across. */
export function railingOn(parapet: 'data' | 'decorative' | null | undefined, height: number, size: Pt2 | null, look: Pick<SimulatorLook, 'enabled' | 'railing' | 'railingFromH'>): boolean {
  return look.enabled && look.railing && !!parapet && height >= look.railingFromH && !!size && Math.min(size[0], size[1]) >= 6;
}

const RAIL = 0.05; // the rail's section (m)
/** The railing's two rails as closed profiles for sweepRing, over the middle of a parapet `ph` tall and `pw` thick:
 *  the top rail `h` above it, the other halfway. Each: its outer face, its top, its inner face, its underside. */
export function railingProfiles(ph: number, pw: number, h: number): Profile[] {
  const o = -(pw - RAIL) / 2, i = o - RAIL;
  const bar = (top: number): Profile => [[o, top - RAIL], [o, top], [i, top], [i, top - RAIL], [o, top - RAIL]];
  return [bar(ph + h), bar(ph + h / 2)];
}

/** The railing's posts along a ring (first point repeated last, the outer counter-clockwise, a hole clockwise: the
 *  building is on the left of the direction of travel on both): one at the start of every drawn edge and one every
 *  `spacing` metres along it (0 = the corners only), `inset` metres inside the wall, at most `max`. Edges flagged in
 *  `cut` (a tile's clip line) or under 5 cm are skipped. */
export function railingPosts(ring: Pt2[], spacing: number, inset: number, cut?: boolean[], max = 60): { x: number; y: number; angle: number }[] {
  const out: { x: number; y: number; angle: number }[] = [];
  for (let i = 0; i < ring.length - 1 && out.length < max; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 0.05 || cut?.[i]) continue;
    const ux = dx / len, uy = dy / len, n = spacing > 0 ? Math.max(1, Math.floor(len / spacing)) : 1, step = len / n;
    for (let k = 0; k < n && out.length < max; k++) {
      const s = Math.min(len, k * step + inset);
      out.push({ x: x0 + ux * s - uy * inset, y: y0 + uy * s + ux * inset, angle: Math.atan2(dy, dx) });
    }
  }
  return out;
}

/** The height from which a building of this view carries an obstacle light: the height that leaves `share` of the
 *  buildings above it (so every city lights its own tallest), never under `minH`. Infinity when there is none. */
export function aviationThreshold(heights: number[], share: number, minH: number): number {
  const h = heights.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => b - a);
  if (!h.length || !(share > 0)) return Infinity;
  const n = Math.max(1, Math.round(h.length * Math.min(1, share)));
  return Math.max(minH, h[n - 1]);
}
/** Whether a building carries the light: the look asks, its roof is drawn flat, it reaches the view's threshold. */
export function aviationOn(height: number, threshold: number, flat: boolean, look: Pick<SimulatorLook, 'enabled' | 'aviation'>): boolean {
  return look.enabled && look.aviation > 0 && flat && height >= threshold;
}
/** The mast under the light: 3 to 7 m by the building's seed (a convention). */
export const mastHeight = (seed: number): number => 3 + 4 * frac(seed * 53.9 + 0.61);
