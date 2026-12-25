// Autumn leaves and bare branches: around the trees the trees layer draws, leaves fall
// from the crown, sway, drift with the wind and lie on the ground; in the bare season the trees stand as drawn
// branches. Everything is a function of the clock's time and a seed (frame-exact in an export, N7) and every sprite is
// drawn here on a canvas: no texture leaves the repo. A drawing of the season (tree-season.ts), not an observation.
import { EVERGREEN, seasonOf, type Season } from './tree-season';

/** The look's defaults live in fx.ts (the entry carries defaults only; this file loads with the layer). */
export interface LeavesLook {
  enabled: boolean; perTree: number; max: number; size: number;
  /** Where the trees come from: the trees layer's points ('copaci', the default) or the positions the realistic
   *  OSM trees stand at. */
  from?: 'copaci' | 'osmTrees';
  /** false: never the drawn bare branches (the ez-trees have their own bare crowns). Default true. */
  branches?: boolean;
  /** The season asked by the step, over the clock's date: only 'autumn' drops leaves. Left out = the step's
   *  fx.seasonTrees.season when that is on, else the clock's date. */
  season?: LeavesSeason;
  /** The least zoom the leaves draw at (default 15). */
  minZoom?: number;
}

/** A step's season, as fx.seasonTrees names it (core/tree-season-dance.ts). */
export type LeavesSeason = 'winter' | 'spring' | 'summer' | 'autumn';

/** The fall: from `height` metres at `speed` m/s, swaying `sway` metres, then `rest` seconds on the ground. */
export const FALL = { height: 6.5, speed: 0.55, sway: 0.7, rest: 14 };
/** The autumn palette (three leaf colours and the brown they turn on the ground). */
export const LEAF_COLOURS = ['#d08a2e', '#b5541f', '#e0b23a', '#8c5a2a'];
export const BRANCH_COLOUR = '#3e3630';
/** The petals of the spring trees by genus (cherries white-pink, lilac, black locust and linden cream). */
export const PETAL_COLOURS: Record<string, string> = { Prunus: '#f7d9e3', Syringa: '#c9a7e0', Robinia: '#f4f1de', Tilia: '#ece6a8' };

/** A petal drawn on a canvas: a rounded drop, a paler centre. Square, transparent around. */
export function drawPetal(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number, colour: string) {
  const s = size;
  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.moveTo(s / 2, s * 0.12);
  ctx.bezierCurveTo(s * 0.92, s * 0.25, s * 0.82, s * 0.85, s / 2, s * 0.9);
  ctx.bezierCurveTo(s * 0.18, s * 0.85, s * 0.08, s * 0.25, s / 2, s * 0.12);
  ctx.fillStyle = colour; ctx.fill();
  const g = ctx.createRadialGradient(s / 2, s * 0.75, 0, s / 2, s * 0.75, s * 0.35);
  g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fill();
}

/** A stable 0..1 number for a seed and a salt. */
export function hash(seed: number, salt: number): number {
  const x = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** What the season asks of the layer: falling leaves, leaves lying on the ground, bare branches. */
export function seasonParts(date: string): { season: Season; falling: boolean; ground: boolean; branches: boolean } {
  const season = seasonOf(date);
  return { season, falling: season === 'autumn', ground: season === 'autumn' || season === 'bare', branches: season === 'bare' };
}

/** What to draw for a look: a season the step asks (the look's own, else `stepSeason`) wins over the clock's date;
 *  only autumn drops leaves (falling, and lying under the tree), the other seasons draw nothing; `branches: false`
 *  never draws the bare branches. Pure. */
export function leavesParts(date: string, look: Pick<LeavesLook, 'season' | 'branches'>, stepSeason?: LeavesSeason): { season: Season; falling: boolean; ground: boolean; branches: boolean } {
  const asked = look.season ?? stepSeason;
  const base = asked
    ? { season: (asked === 'winter' ? 'bare' : asked) as Season, falling: asked === 'autumn', ground: asked === 'autumn', branches: false }
    : seasonParts(date);
  return look.branches === false ? { ...base, branches: false } : base;
}

/** Whether a tree of this species (the Latin name, or nothing) sheds leaves: the evergreen conifers do not. */
export const sheds = (species: string | null | undefined) => { const g = (species ?? '').toLowerCase(); return !EVERGREEN.some((e) => g.startsWith(e)); };

export interface LeafState { x: number; y: number; z: number; spin: number; tilt: number; onGround: boolean }

/** Leaf `i` of a tree at time `t` (seconds): where it is around the trunk (metres east / north / up) and how it lies.
 *  Each leaf repeats its own cycle (the fall, then the rest on the ground), offset by its seed so the tree never
 *  drops all its leaves at once. `wind` is the drift in m/s (east, north). `grounded` lays every leaf at its landing
 *  point (reduced motion, the bare season). */
export function leafAt(i: number, seed: number, t: number, wind: [number, number], grounded = false): LeafState {
  const h = (k: number) => hash(seed, i * 7.3 + k);
  const fall = FALL.height / FALL.speed, period = fall + FALL.rest;
  const u0 = ((t + h(1) * period) % period + period) % period;
  const u = grounded ? fall : u0;
  const falling = u < fall;
  const d = Math.min(u, fall);
  // The sway: two slow sines, each leaf with its own phase, plus the wind's drift (a leaf takes about a third of it).
  const a = FALL.sway * (0.6 + 0.8 * h(2));
  const x = a * Math.sin(d * (1.2 + h(3)) + h(4) * 6.283) + wind[0] * 0.35 * d + (h(5) - 0.5) * 2.2;
  const y = a * 0.7 * Math.cos(d * (0.9 + h(6)) + h(7) * 6.283) + wind[1] * 0.35 * d + (h(8) - 0.5) * 2.2;
  const z = falling ? FALL.height - FALL.speed * d : 0.03;
  return {
    x, y, z,
    spin: falling ? d * (1.5 + 2 * h(9)) + h(10) * 6.283 : h(10) * 6.283,
    // Tumbling as it falls, flat on the ground.
    tilt: falling ? 0.9 + 0.5 * Math.sin(d * 2.1 + h(11) * 6.283) : 0,
    onGround: !falling,
  };
}

/** A leaf drawn on a canvas: a pointed oval of two curves, a darker midrib, a short stem. Square, transparent around. */
export function drawLeaf(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number, colour: string, seed: number) {
  const s = size, w = s * (0.28 + 0.1 * hash(seed, 1)), tip = s * 0.08, base = s * 0.82;
  ctx.clearRect(0, 0, s, s);
  ctx.beginPath();
  ctx.moveTo(s / 2, tip);
  ctx.quadraticCurveTo(s / 2 + w * 1.6, s * 0.45, s / 2, base);
  ctx.quadraticCurveTo(s / 2 - w * 1.6, s * 0.45, s / 2, tip);
  ctx.fillStyle = colour; ctx.fill();
  ctx.strokeStyle = 'rgba(40,20,5,0.45)'; ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.beginPath(); ctx.moveTo(s / 2, tip + s * 0.04); ctx.lineTo(s / 2, base); ctx.stroke();
  // Side veins.
  ctx.lineWidth = Math.max(0.6, s * 0.012);
  for (let k = 1; k <= 3; k++) {
    const y = tip + (base - tip) * (0.25 * k), dx = w * (1 - 0.22 * k);
    ctx.beginPath(); ctx.moveTo(s / 2, y); ctx.lineTo(s / 2 + dx, y + s * 0.06); ctx.moveTo(s / 2, y); ctx.lineTo(s / 2 - dx, y + s * 0.06); ctx.stroke();
  }
  ctx.lineWidth = Math.max(1, s * 0.025); ctx.strokeStyle = 'rgba(60,35,10,0.8)';
  ctx.beginPath(); ctx.moveTo(s / 2, base); ctx.lineTo(s / 2 + s * 0.03, s * 0.95); ctx.stroke();
}

/** A bare tree drawn on a canvas (width w, height h): a trunk from the bottom centre and branches that split, thin and
 *  shorten four times, leaning a little with the seed so two trees never look the same. Transparent around. */
export function drawBranches(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, colour: string, seed: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = colour; ctx.lineCap = 'round';
  let n = 0;
  const branch = (x: number, y: number, len: number, angle: number, width: number, depth: number) => {
    const x2 = x + Math.sin(angle) * len, y2 = y - Math.cos(angle) * len;
    ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    n++;
    if (depth === 0) return;
    const k = hash(seed, n);
    const forks = depth >= 3 ? 2 : 2 + (k > 0.5 ? 1 : 0);
    for (let i = 0; i < forks; i++) {
      const spread = 0.35 + 0.35 * hash(seed, n * 3 + i);
      const a = angle + (i - (forks - 1) / 2) * spread + (hash(seed, n * 5 + i) - 0.5) * 0.3;
      branch(x2, y2, len * (0.62 + 0.14 * hash(seed, n * 7 + i)), a, Math.max(0.6, width * 0.6), depth - 1);
    }
  };
  branch(w / 2, h * 0.98, h * 0.3, (hash(seed, 0) - 0.5) * 0.12, Math.max(2, w * 0.05), 4);
}
