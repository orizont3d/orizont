// Every mapped place (the same 846 points the dish morph moves, data/<place>/dish-places.geojson) adds a Gaussian
// bump; the sum is a density in places per km2, lifted like risen dough off the paper map. The surface is painted in
// flat classes on the day's ramp (core/taste-palette.ts), each class edge an ink contour line, the foot of the dough
// outlined in the same ink; each place lies on it as a small grain. The light is baked here, on the CPU, from the
// surface itself: a soft cast shadow from the key light and an ambient occlusion term per vertex, so the form reads
// from volume inside MapLibre's own WebGL context with no shadow map, the same numbers in Play and in the export.
//
// The surface, the classes, the baked light and the grains are our own.
//
// What is honest: the height and the color say the SAME thing (density), the classes are printed in the key with
// their thresholds, the kernel's radius is a choice (sigma, printed), a place alone stays under the first threshold
// and shows as its grain only. The density counts mapped places, not taste.
// Pure: no map, no clock, no random.
import { TASTE_INK, TASTE_PAPER, TASTE_RAMP } from './taste-palette';
import { TASTE_TRAY, trayEnd, trayLook, trayState, type TrayLook, type TrayState } from './taste-scene';
import { SPICES, spicesEnd, spicesLook, spicesState, type SpicesLook } from './spices';
import { TOOTHPICK_FLAG, flagEnd, flagLook, flagState, type FlagLook, type FlagState } from './toothpick-flag';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeOutCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;

/** Places per km2 at which a class starts (the last one and over: the darkest). Round numbers, printed in the key. */
export const TASTE_DENSITY_BREAKS = [10, 25, 50, 100] as const;
export const TASTE_SIGMA_M = 375;

/** `fx.tasteRelief.leaders`: the classes named on the plate's rim. From `at` s over `fade` s; gone again from `until` s
 *  (under 0: they stay). `angles`: where each label sits on the rim, degrees in the table's frame (0 = to the right
 *  along the wall, -90 = toward the viewer), the outer leaf first; `rim`: its radius (plate radii: on the broad rim).
 *  The labels are the key's own words. Drawn in a quiet gray: they name, they are not data. */
export const LEAF_LEADERS = {
  enabled: false,
  at: 2.4,
  fade: 0.6,
  until: -1,
  angles: [-160, -136, -44, -20] as number[],
  rim: 1.16,
  labels: { en: ['10 per km²', '25', '50', '100 or more'], ro: ['10 pe km²', '25', '50', '100 sau mai multe'] } as { en: string[]; ro: string[] },
  type: 19,
  color: '#5E6764',
  font: "Fraunces, 'Iowan Old Style', Georgia, serif",
};
export type LeadersLook = typeof LEAF_LEADERS;

export const TASTE_RELIEF = {
  enabled: false,
  /** What the board shows: `density` (the food places' kernel density, with the grains), `walk` (minutes on foot to
   *  food, core/walk-relief.ts), `districts` (the painted sheet of the districts, flat), `grains` (the grains alone on
   *  the map: no board), `cabbage` (the density drawn ON the map as a cabbage cut in half: each class a leaf that
   *  grows on its own, a rippled ink edge, drawn veins; no board, no plinth, the base map all around). */
  content: 'density' as ReliefContent,
  /** The model on its plinth: a block of the city cut out around `center` (lng, lat; null = the densest point),
   *  `blockW` x `blockH` m, standing `plinth` m over an opaque ground in the paper's color that covers the base map. */
  board: true,
  center: null as [number, number] | null,
  blockW: 6400,
  blockH: 4800,
  plinth: 260,
  /** The real ground under the data: the terrain's heights over the block's lowest point, times this (0 = a flat
   *  board). Stated in the step's key. The data's terraces stand on it. */
  relief: 2,
  /** The grid's cell (m): only the mesh's fineness, never drawn as cells. */
  cell: 20,
  /** The kernel (the only one built: a Gaussian) and its standard deviation (m): how far a place counts as "nearby". */
  kernel: 'gaussian',
  sigma: TASTE_SIGMA_M,
  /** The surface's height at the densest point (m), and the exponent that keeps the low shoulders readable. */
  height: 640,
  gamma: 0.6,
  /** 0 = a smooth surface; 1 = stacked leaves: each class a terrace with a steep edge at its threshold (the form reads
   *  from the edges' shade and cast shadow, not from a gentle dome). */
  terrace: 1,
  breaks: [...TASTE_DENSITY_BREAKS] as number[],
  ramp: [...TASTE_RAMP] as string[],
  ink: TASTE_INK,
  paper: TASTE_PAPER,
  /** The opaque neutral the surface takes where it is not lit (`top10`, `mute`). */
  rest: TASTE_PAPER,
  /** The contour lines' width (px at 1080p; the foot's outline is 1.5 times it). */
  line: 2.2,
  /** Seconds the surface takes to rise out of the paper, after `riseDelay` (0 = standing at once). */
  rise: 3,
  riseDelay: 1,
  /** The places as grains settling on the surface: on or off, their radius (m), when they start to fall (s into the
   *  step) and how long the whole fall takes (each grain waits its own turn). */
  grains: true,
  grainSize: 22,
  grainsAt: 3.2,
  grainsFall: 2.4,
  /** The proof: the densest tenth of the surface (by area) is outlined in a heavy ink line and lifted `topLift` m as
   *  one slab; every class keeps its color (nothing is grayed, nothing is see-through). Starts at `topAt` s, over `topFade` s. */
  top10: false,
  topShare: 0.1,
  topAt: 1.5,
  topFade: 1.2,
  topLift: 90,
  /** Emission on the lit tenth, as a share of its own color (0 = none). */
  glow: 0.1,
  /** The whole surface in the opaque neutral (the bowl step: the colored tokens read on a quiet relief). */
  mute: false,
  /** The studio: where the key light stands (degrees clockwise from north, degrees over the horizon), how soft its
   *  shadow is (the tangent of the light's half size), how dark the shadow and the occlusion get (0..1). */
  keyAzimuth: 305,
  keyElevation: 38,
  keySoft: 0.22,
  shadow: 0.55,
  ao: 0.55,
  /** The cool fill and the rim, small on purpose: a flat face in the open keeps the exact color of its class. */
  fill: 0.18,
  rim: 0.06,
  /** `cabbage`: the leaves grow one by one, the outer leaf first: the first starts at `leafAt` s, the next every
   *  `leafEvery` s, each over `leafRise` s (the last one stands at leafAt + 3 leafEvery + leafRise). `leafAt` under 0
   *  = never (the map with its grains only). `fold`: the step starts with the cabbage standing and folds it back to
   *  the flat map, the core first, from `foldAt` s. */
  leafAt: 1,
  leafEvery: 2,
  leafRise: 2,
  fold: false,
  foldAt: 0.4,
  /** `cabbage`: the FORM the density stands in. `mounds`: height = density (the densest point the highest, a terrace
   *  at every threshold: moundShare), the reading of a density surface. `inverted`: the open cabbage (the heart the
   *  deepest: cabbageField). `form` is the form the step ENDS in; with `morph` over 0 the step starts in the other form
   *  and turns into this one from `morphAt` s, over `morph` s (both forms are on every vertex: one mesh, one bake of the
   *  grid). On a `fold` step `foldTo` (when set) names the form the cabbage takes before it lowers flat. */
  form: 'inverted' as CabbageForm,
  foldTo: '' as CabbageForm | '',
  morphAt: 0.5,
  morph: 0,
  /** `mounds`: how wide a terrace's edge is in density (a share of its threshold: 0.5 = from 10 to 15), and how much
   *  of a class's rise is that edge (the rest a steady slope across the class, in the density's logarithm). */
  moundEdge: 0.5,
  moundTerrace: 0.5,
  /** `cabbage` with spices: the beads leave their coordinates and GATHER as a dish is drawn (core/spice-gather.ts): in
   *  the folds of the inverted cabbage or on the plate's floor near the rim. From `gatherAt` s (under 0: lying gathered
   *  from the first frame), over `gatherFall` s. On a `fold` step the other way: they start gathered and rise back to
   *  their own coordinates from `gatherAt` s. */
  gather: false,
  gatherAt: -1,
  gatherFall: 2.9,
  /** The gathering the other way on a step that does not fold (round 9: the return stops at the mounds): the beads
   *  start in their heaps and rise back to their coordinates. A `fold` step with `gather` always goes back. */
  gatherBack: false,
  /** The room's own surfaces (table, plate, wall) through the Khronos PBR Neutral curve in place of ACES (it keeps
   *  the hues; never on a leaf or a bead, which go through neither). */
  neutral: false,
  /** One light for the whole scene: the window's frame shades the leaves, the beads, the flag and the menu as it shades
   *  the table and the plate, each at its own height (core/taste-scene.ts windowLight with z). On a leaf it is one more
   *  cast shadow of the key (the same `shadow` depth): a flat leaf in a pane's light is still exactly its class's
   *  color. `barDim`: what a bead and the flag's paper keep of their own color in a bar's shade (a plain factor: the
   *  hue does not move). */
  gobo: false,
  barDim: 0.93,
  /** How much of the frame's shade a leaf takes (0..1 of a full cast shadow): under 1 so a leaf in a bar's shade stays
   *  lighter than the next class in the light (the classes are never confused by the scene's light). */
  goboLeaf: 0.5,
  /** The leaf's edge (round 10): how far (m) the sheet's edge waves up and down along its contour, an irregular wave
   *  in HEIGHT only (the contour stays where the data puts it in plan); and how much window light shows through the
   *  thin edge (0..1 of the leaf's own color). */
  leafWave: 0,
  edgeGlow: 0.06,
  /** `cabbage`: fine leader lines in a fan from the leaves to the plate's rim, naming the four classes. */
  leaders: LEAF_LEADERS as LeadersLook,
  /** The leaves' rippled edge: how far (m) the drawn wave may carry a contour from where the data puts it. Under one
   *  cell. And the veins (0..1): thin ink lines from the densest point outward. Both are drawn, not data. */
  ripple: 24,
  veins: 1,
  /** `cabbage`: the center cut out on a plate (the rest of the map replaced by the table): the map disc's radius (m)
   *  around `center`, and the seconds the table takes to close in around it at the step's start (0 = there at once). */
  plate: true,
  plateR: 3900,
  plateIn: 0,
  /** `cabbage`: the veins as raised ribs (m), drawn. */
  ribs: 7,
  /** `cabbage` on its plate, the room (core/taste-scene.ts; none of it touches the leaves or the grains' place):
   *  `env`: the room's HDRI as reflections and a low ambient on the plate, the table and the wall (off: the even studio);
   *  `envGain` its strength; `aces`: the ACES filmic curve on those three only (off: the plain shoulder);
   *  `wall`: the wall with its window as geometry, its shade cast on the table (off: the painted patch of light);
   *  `wallAt` its distance from the plate's center in plate radii, `wallBearing` the side it stands on (degrees
   *  clockwise from north: the step's camera bearing puts it at the top of the frame); `windowOnDisc`: how much of the
   *  window's shade shows on the map's disc (0..1; never on a leaf). */
  env: true,
  envGain: 1,
  aces: true,
  wall: true,
  wallAt: 1.25,
  wallBearing: -15,
  windowOnDisc: 0.35,
  /** The grains at least this many pixels across (at 1080p), whatever the zoom (0 = `grainSize` metres only). */
  grainPx: 5.5,
  /** The drawn tray beside the plate (core/taste-scene.ts TASTE_TRAY): an illustration, never data. */
  tray: TASTE_TRAY as TrayLook,
  /** `cabbage` as a vegetable in the plate (cabbageField): the steepest a leaf may stand anywhere (rise over run; 1 =
   *  45 degrees; the rule holds for the outer leaf's own curve, steepest at its foot), so no leaf is ever a wall; the width (m) of the step from one leaf down to the next;
   *  the clear band (a share of the plate's radius) between the plate's edge and the first leaf. */
  leafSlope: 0.9,
  leafStep: 280,
  leafClear: 0.05,
  /** `cabbage` on its plate: the places as colored spices (core/spices.ts) and the toothpick flag in the heart
   *  (core/toothpick-flag.ts). With the spices on, the ink grains are not drawn (one bead per place). */
  spices: SPICES as SpicesLook,
  flag: TOOTHPICK_FLAG as FlagLook,
  /** `districts`: the manifest series the sheet paints ('layer.series': its x the districts' names, its values the rate). */
  series: '',
  /** `walk`: the samples' weight under which nothing is painted (core/walk-relief.ts). */
  coverage: 0.5,
};
export function leadersLook(v: unknown): LeadersLook {
  const o = { ...LEAF_LEADERS, ...((v && typeof v === 'object' ? v : {}) as Partial<LeadersLook>) };
  const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const list = (a: unknown, d: string[]) => (Array.isArray(a) && a.length && a.every((t) => typeof t === 'string' && t.trim()) ? a.map((t) => String(t).trim()).slice(0, 4) : [...d]);
  const lab = (o.labels && typeof o.labels === 'object' ? o.labels : {}) as { en?: unknown; ro?: unknown };
  return { enabled: o.enabled === true, at: num(o.at, 0, 60, 2.4), fade: num(o.fade, 0, 10, 0.6), until: num(o.until, -1, 60, -1), angles: Array.isArray(o.angles) && o.angles.length >= 4 && o.angles.every((a) => typeof a === 'number' && Number.isFinite(a)) ? o.angles.slice(0, 4) : [...LEAF_LEADERS.angles],
    rim: num(o.rim, 1.02, 1.45, 1.16), labels: { en: list(lab.en, LEAF_LEADERS.labels.en), ro: list(lab.ro, LEAF_LEADERS.labels.ro) }, type: num(o.type, 10, 40, 19), color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : LEAF_LEADERS.color, font: typeof o.font === 'string' && o.font ? o.font : LEAF_LEADERS.font };
}
/** The leaders `u` seconds into the step, 0..1 (how much of them shows). `still`: there at once (or gone, with `until`). */
export function leadersState(l: Pick<LeadersLook, 'enabled' | 'at' | 'fade' | 'until'>, u: number, still = false): number {
  if (!l.enabled) return 0;
  if (still) return l.until >= 0 ? 0 : 1;
  const ramp = (x: number) => (l.fade > 0 ? smooth(x / l.fade) : x >= 0 ? 1 : 0);
  return ramp(u - l.at) * (l.until >= 0 ? 1 - ramp(u - l.until) : 1);
}
export interface Leader { /** The class it names. */ k: number; /** A vertex clearly inside that class, in grid units. */ at: [number, number]; /** Its label's place on the rim, meters east and north of the plate's center. */ rim: [number, number] }
/** One leader per class that stands on the plate: from the label's place on the rim to the nearest point clearly
 *  inside that class (its density a quarter over the threshold where the class has such a point, and under the next
 *  threshold), so every line ends on the leaf it names. */
export function leaderPlan(g: TasteGrid, look: Pick<TasteReliefLook, 'breaks' | 'plateR' | 'center' | 'wallBearing'> & { leaders: Pick<LeadersLook, 'angles' | 'rim'> }): Leader[] {
  const c = gridXY(g, ...(look.center ?? g.peak)), R = look.plateR, wb = (look.wallBearing * Math.PI) / 180, out: Leader[] = [], b = look.breaks;
  for (let k = 0; k < Math.min(4, b.length); k++) {
    const th = ((look.leaders.angles[k] ?? 0) * Math.PI) / 180, a = look.leaders.rim * Math.cos(th), d = look.leaders.rim * Math.sin(th);
    const rim: [number, number] = [R * (a * Math.cos(wb) + d * Math.sin(wb)), R * (-a * Math.sin(wb) + d * Math.cos(wb))], px = c[0] + rim[0] / g.cell, py = c[1] + rim[1] / g.cell;
    let best = -1, bestD = Infinity, loose = -1, looseD = Infinity;
    for (let i = 0; i < g.v.length; i++) {
      const v = g.v[i];
      if (reliefClass(v, b) !== k) continue;
      const x = i % g.cols, y = (i - x) / g.cols;
      if (Math.hypot(x - c[0], y - c[1]) * g.cell > 0.9 * R) continue;
      const dd = (x - px) ** 2 + (y - py) ** 2;
      if (dd < looseD) { looseD = dd; loose = i; }
      if (v >= 1.25 * b[k] && dd < bestD) { bestD = dd; best = i; }
    }
    // (the densest class is named at the heart itself, by the toothpick: the densest vertex, not the class's nearest lobe)
    let i = best >= 0 ? best : loose;
    if (k === Math.min(4, b.length) - 1 && reliefClass(g.max, b) === k) { const [hx, hy] = gridXY(g, ...g.peak), j = Math.round(hy) * g.cols + Math.round(hx); if (reliefClass(g.v[j] ?? 0, b) === k) i = j; }
    if (i >= 0) out.push({ k, at: [i % g.cols, Math.floor(i / g.cols)], rim });
  }
  return out;
}

export type ReliefContent = 'density' | 'walk' | 'districts' | 'grains' | 'cabbage';
export type CabbageForm = 'mounds' | 'inverted';
export type TasteReliefLook = typeof TASTE_RELIEF;

/** The look of a step or a theme (`fx.tasteRelief`) over the defaults, every value inside its range, the classes
 *  ascending and as many as the ramp has colors. */
export function tasteReliefLook(fx: unknown): TasteReliefLook {
  const o = { ...TASTE_RELIEF, ...(((fx as { tasteRelief?: Partial<TasteReliefLook> } | null | undefined)?.tasteRelief) ?? {}) };
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const ramp = Array.isArray(o.ramp) && o.ramp.length >= 2 ? o.ramp.map(String) : [...TASTE_RELIEF.ramp];
  let breaks = Array.isArray(o.breaks) ? o.breaks.filter((v) => typeof v === 'number' && v > 0).sort((a, b) => a - b).slice(0, ramp.length) : [];
  // the walk has one threshold fewer than colors (its first class starts where there is data, not at a value)
  if (breaks.length !== ramp.length && breaks.length !== ramp.length - 1) breaks = [...TASTE_RELIEF.breaks].slice(0, ramp.length);
  const content: ReliefContent = o.content === 'walk' || o.content === 'districts' || o.content === 'grains' || o.content === 'cabbage' ? o.content : 'density';
  const center = Array.isArray(o.center) && o.center.length === 2 && o.center.every((v) => typeof v === 'number' && Number.isFinite(v)) ? [o.center[0], o.center[1]] as [number, number] : null;
  return {
    ...o, enabled: o.enabled === true, content, board: o.board !== false && content !== 'grains' && content !== 'cabbage', center, blockW: num(o.blockW, 500, 40000, 6400), blockH: num(o.blockH, 500, 40000, 4800), plinth: num(o.plinth, 0, 2000, 260), relief: num(o.relief, 0, 10, 2),
    cell: num(o.cell, 10, 200, 20), kernel: 'gaussian', sigma: num(o.sigma, 50, 2000, TASTE_SIGMA_M), height: num(o.height, 0, 3000, 640), gamma: num(o.gamma, 0.2, 1, 0.6), terrace: num(o.terrace, 0, 1, 1),
    breaks, ramp, line: num(o.line, 0, 8, 2.2), rise: num(o.rise, 0, 20, 3), riseDelay: num(o.riseDelay, 0, 20, 1),
    grains: o.grains !== false && !(content === 'cabbage' && spicesLook(o.spices).enabled), grainSize: num(o.grainSize, 1, 80, 22), grainsAt: num(o.grainsAt, 0, 60, 3.2), grainsFall: num(o.grainsFall, 0, 20, 2.4),
    top10: o.top10 === true, topShare: num(o.topShare, 0.01, 1, 0.1), topAt: num(o.topAt, 0, 60, 1.5), topFade: num(o.topFade, 0, 20, 1.2), topLift: num(o.topLift, 0, 600, 90), glow: num(o.glow, 0, 0.5, 0.1), mute: o.mute === true,
    keyAzimuth: num(o.keyAzimuth, 0, 360, 305), keyElevation: num(o.keyElevation, 5, 85, 38), keySoft: num(o.keySoft, 0.01, 1, 0.22), shadow: num(o.shadow, 0, 1, 0.55), ao: num(o.ao, 0, 1, 0.55),
    fill: num(o.fill, 0, 0.6, 0.18), rim: num(o.rim, 0, 0.4, 0.06), leafAt: num(o.leafAt, -1, 60, 1), leafEvery: num(o.leafEvery, 0, 20, 2), leafRise: num(o.leafRise, 0, 20, 2), fold: o.fold === true, foldAt: num(o.foldAt, 0, 60, 0.4),
    form: o.form === 'mounds' ? 'mounds' : 'inverted', foldTo: o.foldTo === 'mounds' || o.foldTo === 'inverted' ? o.foldTo : '', morphAt: num(o.morphAt, 0, 60, 0.5), morph: num(o.morph, 0, 20, 0), moundEdge: num(o.moundEdge, 0.05, 1.2, 0.5), moundTerrace: num(o.moundTerrace, 0, 1, 0.5),
    gather: o.gather === true && content === 'cabbage' && spicesLook(o.spices).enabled, gatherAt: num(o.gatherAt, -1, 60, -1), gatherFall: num(o.gatherFall, 0, 20, 2.9), gatherBack: o.gatherBack === true || o.fold === true, neutral: o.neutral === true, gobo: o.gobo === true, barDim: num(o.barDim, 0.4, 1, 0.93), goboLeaf: num(o.goboLeaf, 0, 1, 0.5), leafWave: num(o.leafWave, 0, 60, 0), edgeGlow: num(o.edgeGlow, 0, 0.4, 0.06), ripple: num(o.ripple, 0, 60, 24), veins: num(o.veins, 0, 1, 1),
    plate: o.plate !== false, plateR: num(o.plateR, 500, 20000, 3900), plateIn: num(o.plateIn, 0, 10, 0), ribs: num(o.ribs, 0, 40, 7),
    env: o.env !== false, envGain: num(o.envGain, 0, 4, 1), aces: o.aces !== false, wall: o.wall !== false, wallAt: num(o.wallAt, 1.2, 4, 1.25), wallBearing: num(o.wallBearing, -180, 360, -15), windowOnDisc: num(o.windowOnDisc, 0, 1, 0.35),
    grainPx: num(o.grainPx, 0, 30, 5.5), tray: trayLook(content === 'cabbage' ? o.tray : null),
    leafSlope: num(o.leafSlope, 0.2, 3, 0.9), leafStep: num(o.leafStep, 60, 1000, 280), leafClear: num(o.leafClear, 0, 0.5, 0.05),
    spices: spicesLook(content === 'cabbage' ? o.spices : null), flag: flagLook(content === 'cabbage' ? o.flag : null), leaders: leadersLook(content === 'cabbage' ? o.leaders : null),
    series: typeof o.series === 'string' ? o.series : '', coverage: num(o.coverage, 0.05, 1, 0.5),
  };
}

// ------------------------------------------------------------------------------------------------------------ grid

export interface ReliefPoint { lng: number; lat: number }
/** The density on a regular grid: row by row, south to north, west to east; `v` in places per km2 at each VERTEX. */
export interface TasteGrid {
  /** The south-west vertex (degrees), and metres per degree east and north there. */
  origin: [number, number];
  kx: number;
  ky: number;
  cell: number;
  cols: number;
  rows: number;
  v: Float32Array;
  max: number;
  /** The densest vertex (degrees). */
  peak: [number, number];
  places: number;
  sigma: number;
  /** A field whose painted part is not "v at or over the first threshold" (the walk): what decides it (painted where
   *  `mask` is at or over `maskLevel`), and its own heights (m) in place of reliefHeights. */
  mask?: Float32Array;
  maskLevel?: number;
  z?: Float32Array;
  /** The ground under the data (m over the block's lowest point, already exaggerated); absent = a flat board. */
  base?: Float32Array;
}

/** The board's ground from the terrain's heights at its vertices (m above sea): each height over the lowest one,
 *  times `exaggeration`. Null over wrong: one height missing (a tile not there, NaN) and the board stays flat, whole. */
export function reliefBase(elevation: ArrayLike<number>, exaggeration: number): Float32Array | null {
  if (!(exaggeration > 0) || !elevation.length) return null;
  let low = Infinity;
  for (let i = 0; i < elevation.length; i++) { const e = elevation[i]; if (!Number.isFinite(e)) return null; low = Math.min(low, e); }
  const out = new Float32Array(elevation.length);
  for (let i = 0; i < out.length; i++) out[i] = (elevation[i] - low) * exaggeration;
  return out;
}

/** A field's slope (dz/dx, dz/dy) at every vertex of a grid of `cell` m (central differences, one-sided at the edges). */
export function slopes(z: ArrayLike<number>, cols: number, rows: number, cell: number): { gx: Float32Array; gy: Float32Array } {
  const gx = new Float32Array(cols * rows), gy = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const xa = Math.max(0, x - 1), xb = Math.min(cols - 1, x + 1), ya = Math.max(0, y - 1), yb = Math.min(rows - 1, y + 1);
    gx[y * cols + x] = (z[y * cols + xb] - z[y * cols + xa]) / ((xb - xa) * cell || cell);
    gy[y * cols + x] = (z[yb * cols + x] - z[ya * cols + x]) / ((yb - ya) * cell || cell);
  }
  return { gx, gy };
}

/** A block of a grid: the vertices within `halfW` / `halfH` m of a point (snapped to the grid, clipped to it). */
export function cropGrid(g: TasteGrid, center: [number, number], halfW: number, halfH: number): TasteGrid {
  const [cx, cy] = gridXY(g, center[0], center[1]);
  const x0 = Math.max(0, Math.round(cx - halfW / g.cell)), x1 = Math.min(g.cols - 1, Math.round(cx + halfW / g.cell));
  const y0 = Math.max(0, Math.round(cy - halfH / g.cell)), y1 = Math.min(g.rows - 1, Math.round(cy + halfH / g.cell));
  const cols = Math.max(2, x1 - x0 + 1), rows = Math.max(2, y1 - y0 + 1);
  const cut = (f: Float32Array | undefined) => { if (!f) return undefined; const o = new Float32Array(cols * rows); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) o[y * cols + x] = f[Math.min(g.rows - 1, y0 + y) * g.cols + Math.min(g.cols - 1, x0 + x)]; return o; };
  return { ...g, origin: [g.origin[0] + (x0 * g.cell) / g.kx, g.origin[1] + (y0 * g.cell) / g.ky], cols, rows, v: cut(g.v)!, mask: cut(g.mask), z: cut(g.z), base: cut(g.base) };
}

/** The kernel density of the places: each adds a Gaussian of standard deviation `sigma` m whose volume is one place,
 *  so the surface's integral is the count (within the cut at 4 sigma, 99.97 %). The grid covers the places and 4
 *  sigma around them, so the surface always comes down to the paper inside it. Null with no place. */
export function tasteGrid(points: ReliefPoint[], look: Pick<TasteReliefLook, 'cell' | 'sigma'> = TASTE_RELIEF): TasteGrid | null {
  const pts = points.filter((p) => p && Number.isFinite(p.lng) && Number.isFinite(p.lat));
  if (!pts.length) return null;
  let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
  for (const p of pts) { w = Math.min(w, p.lng); e = Math.max(e, p.lng); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  const ky = 110574, kx = 111320 * Math.cos((((s + n) / 2) * Math.PI) / 180);
  const { cell, sigma } = look, pad = 4 * sigma;
  const cols = Math.ceil(((e - w) * kx + 2 * pad) / cell) + 1, rows = Math.ceil(((n - s) * ky + 2 * pad) / cell) + 1;
  const origin: [number, number] = [w - pad / kx, s - pad / ky];
  const v = new Float32Array(cols * rows);
  const reach = Math.ceil(pad / cell), amp = 1e6 / (2 * Math.PI * sigma * sigma), inv = 1 / (2 * sigma * sigma);
  for (const p of pts) {
    const px = (p.lng - origin[0]) * kx, py = (p.lat - origin[1]) * ky;
    const cx = Math.round(px / cell), cy = Math.round(py / cell);
    for (let y = Math.max(0, cy - reach); y <= Math.min(rows - 1, cy + reach); y++) {
      const dy = y * cell - py;
      for (let x = Math.max(0, cx - reach); x <= Math.min(cols - 1, cx + reach); x++) {
        const dx = x * cell - px;
        v[y * cols + x] += amp * Math.exp(-(dx * dx + dy * dy) * inv);
      }
    }
  }
  let max = 0, at = 0;
  for (let i = 0; i < v.length; i++) if (v[i] > max) { max = v[i]; at = i; }
  return { origin, kx, ky, cell, cols, rows, v, max, peak: [origin[0] + ((at % cols) * cell) / kx, origin[1] + (Math.floor(at / cols) * cell) / ky], places: pts.length, sigma };
}

/** The places the surface holds in all: its integral (cells times density), to check that nothing is lost. */
export const gridPlaces = (g: TasteGrid) => { let sum = 0; for (let i = 0; i < g.v.length; i++) sum += g.v[i]; return (sum * g.cell * g.cell) / 1e6; };

/** A grid's value at a point in grid units (x east, y north, in cells), bilinear; 0 outside. */
export function sampleField(f: ArrayLike<number>, cols: number, rows: number, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x <= cols - 1 && y <= rows - 1)) return 0;
  const x0 = Math.min(cols - 2, Math.floor(x)), y0 = Math.min(rows - 2, Math.floor(y)), fx = x - x0, fy = y - y0, i = y0 * cols + x0;
  return (f[i] * (1 - fx) + f[i + 1] * fx) * (1 - fy) + (f[i + cols] * (1 - fx) + f[i + cols + 1] * fx) * fy;
}
/** A place's position in grid units. */
export const gridXY = (g: Pick<TasteGrid, 'origin' | 'kx' | 'ky' | 'cell'>, lng: number, lat: number): [number, number] => [((lng - g.origin[0]) * g.kx) / g.cell, ((lat - g.origin[1]) * g.ky) / g.cell];

// ---------------------------------------------------------------------------------------------------------- height

const step01 = (lo: number, hi: number, x: number) => { const t = clamp01((x - lo) / Math.max(1e-9, hi - lo)); return t * t * (3 - 2 * t); };
/** How wide a terrace's edge is, as a share of its threshold: the edge starts AT the threshold and is climbed by 12 % over it. */
export const TERRACE_EDGE = 0.12;
/** The stacked leaves, 0..1: at each threshold a steep edge up to the next terrace (the edge belongs to the class it
 *  climbs to), and a gentle slope across each terrace (a quarter of an edge) so two densities never share a height. */
export function terraceShare(d: number, max: number, breaks: readonly number[]): number {
  const n = breaks.length;
  if (!n) return 0;
  let t = 0;
  for (let i = 0; i < n; i++) {
    const next = i + 1 < n ? breaks[i + 1] : Math.max(max, breaks[i] * (1 + TERRACE_EDGE));
    t += step01(breaks[i], breaks[i] * (1 + TERRACE_EDGE), d) + 0.25 * clamp01((d - breaks[i]) / Math.max(1e-9, next - breaks[i]));
  }
  return t / (1.25 * n);
}

/** The surface's height (m) for a density: 0 at the first threshold (the surface lies on the paper there), `height` at
 *  the densest point, never decreasing in between. `terrace` 1: stacked leaves (terraceShare); 0: a smooth power
 *  curve; between: their mix. The order of two densities is never changed. */
export function reliefHeight(d: number, max: number, look: Pick<TasteReliefLook, 'height' | 'gamma' | 'breaks'> & { terrace?: number }): number {
  const b0 = look.breaks[0] ?? 0, span = Math.max(1e-9, max - b0);
  const t = clamp01((d - b0) / span), eps = 0.02, smoothT = ((t + eps) ** look.gamma - eps ** look.gamma) / ((1 + eps) ** look.gamma - eps ** look.gamma);
  const k = look.terrace ?? 1;
  return look.height * ((1 - k) * smoothT + k * terraceShare(d, max, look.breaks));
}

/** The heights of every vertex (m). */
export function reliefHeights(g: TasteGrid, look: Pick<TasteReliefLook, 'height' | 'gamma' | 'breaks'> & { terrace?: number }): Float32Array {
  if (g.z) return g.z;
  const z = new Float32Array(g.v.length);
  for (let i = 0; i < z.length; i++) z[i] = reliefHeight(g.v[i], g.max, look);
  return z;
}

/** The class of a rate on a ramp with one threshold fewer than colors (the districts, the walk): 0 under the first threshold. */
export function rateClass(v: number, breaks: readonly number[]): number {
  let k = 0;
  for (const b of breaks) if (v >= b) k += 1;
  return k;
}

/** The class of a density: -1 under the first threshold (not painted), else the index of the last threshold reached. */
export function reliefClass(d: number, breaks: readonly number[]): number {
  let k = -1;
  for (let i = 0; i < breaks.length; i++) if (d >= breaks[i]) k = i;
  return k;
}

/** The density above which the densest `share` of the painted surface lies (by area: vertices at or over the first
 *  threshold). Infinity when nothing is painted. */
export function topLevel(g: Pick<TasteGrid, 'v'>, breaks: readonly number[], share = 0.1): number {
  const b0 = breaks[0] ?? 0, painted: number[] = [];
  for (let i = 0; i < g.v.length; i++) if (g.v[i] >= b0) painted.push(g.v[i]);
  if (!painted.length) return Infinity;
  painted.sort((a, b) => b - a);
  return painted[Math.max(0, Math.ceil(painted.length * share) - 1)];
}

// ----------------------------------------------------------------------------------------------------- baked light

/** The unit vector toward the key light in the grid's frame (x east, y north, z up). */
export function keyDirection(azimuth: number, elevation: number): [number, number, number] {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)];
}

export interface ReliefBake {
  /** Per vertex: the slope (dz/dx, dz/dy), for the normal. */
  gx: Float32Array;
  gy: Float32Array;
  /** Per vertex, 0..1: how much of the key light arrives (1 = in the open, 0 = in the full shadow of the surface). */
  lit: Float32Array;
  /** Per vertex, 0..1: how open the sky is over it (1 = a plain, lower in a hollow or at the foot of a slope). */
  open: Float32Array;
}

/** The light baked from the heights (m) of a grid of `cell` m. The cast shadow: a ray marched from each vertex toward
 *  the key light over the height field; the nearest miss, relative to its distance, gives the penumbra (`soft` = the
 *  tangent of the light's half size: a larger light, a wider edge). The occlusion: the mean of the horizon's rise in
 *  eight directions, at six distances. Heights under the paper count as the paper (the ground is flat there). */
export function bakeLight(zIn: ArrayLike<number>, cols: number, rows: number, cell: number, look: Pick<TasteReliefLook, 'keyAzimuth' | 'keyElevation' | 'keySoft'> = TASTE_RELIEF): ReliefBake {
  const n = cols * rows, z = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) { z[i] = Math.max(0, zIn[i]); top = Math.max(top, z[i]); }
  const gx = new Float32Array(n), gy = new Float32Array(n), lit = new Float32Array(n), open = new Float32Array(n);
  const [lx, ly, lz] = keyDirection(look.keyAzimuth, look.keyElevation);
  const lh = Math.hypot(lx, ly) || 1e-9, ux = lx / lh, uy = ly / lh, climb = (lz / lh) * cell, soft = Math.max(0.01, look.keySoft);
  // a ray is followed until it is so far over the highest point that even the penumbra cannot reach it
  const clear = climb - soft * cell, maxSteps = Math.min(Math.max(cols, rows), clear > 0 ? Math.ceil(top / clear) + 1 : Math.max(cols, rows));
  const DIRS = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)] as const), REACH = [1, 2, 3, 5, 8, 12];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, z0 = z[i];
    gx[i] = (z[y * cols + Math.min(cols - 1, x + 1)] - z[y * cols + Math.max(0, x - 1)]) / ((Math.min(cols - 1, x + 1) - Math.max(0, x - 1)) * cell || cell);
    gy[i] = (z[Math.min(rows - 1, y + 1) * cols + x] - z[Math.max(0, y - 1) * cols + x]) / ((Math.min(rows - 1, y + 1) - Math.max(0, y - 1)) * cell || cell);
    // the cast shadow
    let pen = 1;
    for (let k = 1; k <= maxSteps; k++) {
      const ray = z0 + climb * k;
      if (ray - top > soft * k * cell) break;
      const gap = ray - sampleField(z, cols, rows, x + ux * k, y + uy * k);
      if (gap <= 0) { pen = 0; break; }
      pen = Math.min(pen, gap / (soft * k * cell));
    }
    lit[i] = smooth(pen);
    // the occlusion
    let sum = 0;
    for (const [dx, dy] of DIRS) {
      let rise = 0;
      for (const r of REACH) rise = Math.max(rise, (sampleField(z, cols, rows, x + dx * r, y + dy * r) - z0) / (r * cell));
      sum += rise / Math.sqrt(1 + rise * rise);   // the sine of the horizon's angle
    }
    open[i] = 1 - sum / DIRS.length;
  }
  return { gx, gy, lit, open };
}

/** The matte shading of a face, as the layer's shader computes it (kept here so a test can hold it): the key's
 *  diffuse term normalized so that a flat face in the open is exactly 1 (its class's own color), the cool fill and
 *  the occlusion around it. `n` is the unit normal, `lit` and `open` the baked terms. Returns the three channels'
 *  factors (the key slightly warm, the fill slightly cool: at most a few percent apart). */
export function shade(n: [number, number, number], lit: number, open: number, look: Pick<TasteReliefLook, 'keyAzimuth' | 'keyElevation' | 'shadow' | 'ao' | 'fill'> = TASTE_RELIEF): [number, number, number] {
  const L = keyDirection(look.keyAzimuth, look.keyElevation);
  const key = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / L[2];   // 1 on a flat face
  const fillDir = [-L[0], -L[1], L[2]], fill = Math.max(0, n[0] * fillDir[0] + n[1] * fillDir[1] + n[2] * fillDir[2]) / L[2];
  const k = (1 - look.fill) * key * (1 - look.shadow * (1 - lit)), f = look.fill * fill, a = 1 - look.ao * (1 - open);
  // each channel divided by what a flat open face gets, so that face is exactly white whatever the fill's share
  const ch = (c: 0 | 1 | 2) => ((k * KEY_TINT[c] + f * FILL_TINT[c]) / ((1 - look.fill) * KEY_TINT[c] + look.fill * FILL_TINT[c])) * a;
  return [ch(0), ch(1), ch(2)];
}
/** The lights' tints: the key a little warm, the fill a little cool (a few percent, so a slope facing the key reads
 *  warm and one facing away cool, and no class changes its hue). */
// The key about 3,000 K from the window's side, the fill a faint cool one. A flat open face is still exactly its own
// color (shade divides by what such a face gets); only the slopes take the warmth or the cool.
export const KEY_TINT: [number, number, number] = [1.05, 1, 0.92], FILL_TINT: [number, number, number] = [0.94, 0.99, 1.1];

// ---------------------------------------------------------------------------------------------------------- timing

/** The open cabbage's shares: how much of the rim's height one inner leaf steps DOWN at its threshold, how much it
 *  slopes down across itself, and how tall a leaf's curled lip is (all shares of `height`). */
export const LEAF_DROP = 0.22, LEAF_SLOPE = 0.04, LEAF_CURL = 0.07;
const bell = (x: number) => Math.exp(-x * x);
/** The cabbage's height (m) for a density with its leaves at `leaves` (0..1 each, the outer leaf first). An INVERSION,
 *  "deeper in the center". The outer leaf rises from the map to the rim (`height`) at the first threshold; every
 *  denser class steps DOWN inside the one around it (LEAF_DROP at its threshold, LEAF_SLOPE across it), so the densest
 *  places are the deepest: the heart of an open cabbage. Depth = density. Drawn on top of that, not data: each leaf's
 *  edge curls up a little before the step (LEAF_CURL). An inner leaf that has not opened yet leaves its place level
 *  with the leaf around it. Never under the map: the heart stays over 0. */
export function leafHeight(d: number, max: number, breaks: readonly number[], leaves: readonly number[], height: number): number {
  const n = breaks.length;
  if (!n) return 0;
  const L = (i: number) => clamp01(leaves[i] ?? 0), b0 = breaks[0];
  let t = L(0) * (step01(b0, b0 * (1 + TERRACE_EDGE), d) + LEAF_CURL * bell((d - b0 * (1 + TERRACE_EDGE)) / (0.1 * b0)));
  for (let i = 1; i < n; i++) {
    const b = breaks[i], next = i + 1 < n ? breaks[i + 1] : Math.max(max, b * (1 + TERRACE_EDGE)), down = step01(b, b * (1 + TERRACE_EDGE), d);
    t -= L(i) * (LEAF_DROP * down + LEAF_SLOPE * clamp01((d - b) / Math.max(1e-9, next - b)));
    t += L(0) * L(i) * LEAF_CURL * bell((d - 0.97 * b) / (0.06 * b)) * (1 - down);
  }
  return height * Math.max(0, t);
}

// The same density (the same kernel, grid and thresholds), the same inversion (each denser class sits a step lower
// inside the leaf around it; the heart, the densest class, is the lowest point of the head it lies in), the same
// order of growth. What changes is the leaf's own profile, and it is DRAWN:
//  - the outer leaf starts lying on the plate at the first threshold's contour and rises toward the next contour on a
//    curve that is steepest at its foot and level at its rim; its rim stands as high as its own width allows at
//    `leafSlope` (never over `height`), so a wide leaf stands tall and a narrow one stays low, and none is a wall;
//  - each denser leaf steps down inside it over `leafStep` m, a small lip before the step;
//  - nothing stands within `leafClear` of the plate's edge: the leaves come down to the plate before its rim.
// So the height is no longer a function of the density alone: the COLOR carries the classes exactly (the key), the
// depth carries their order (down at every threshold, inward), the leaf's rise is the drawing.

/** The unsigned distance (in cells) from every vertex to the contour of `level` in a field: the crossings are placed on
 *  the grid's edges by linear interpolation (under a cell), then carried over the grid in four sweeps (each vertex
 *  takes the nearest crossing its neighbors know). Infinity where the field never crosses the level. */
export function contourDistance(v: ArrayLike<number>, cols: number, rows: number, level: number): Float32Array {
  const n = cols * rows, px = new Float32Array(n), py = new Float32Array(n), d2 = new Float32Array(n).fill(Infinity);
  const take = (i: number, x: number, y: number, qx: number, qy: number) => { const d = (qx - x) ** 2 + (qy - y) ** 2; if (d < d2[i]) { d2[i] = d; px[i] = qx; py[i] = qy; } };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, a = v[i] - level;
    if (x + 1 < cols) { const b = v[i + 1] - level; if ((a < 0) !== (b < 0)) { const q = x + a / (a - b); take(i, x, y, q, y); take(i + 1, x + 1, y, q, y); } }
    if (y + 1 < rows) { const b = v[i + cols] - level; if ((a < 0) !== (b < 0)) { const q = y + a / (a - b); take(i, x, y, x, q); take(i + cols, x, y + 1, x, q); } }
  }
  const from = (i: number, x: number, y: number, j: number) => { if (d2[j] < Infinity) take(i, x, y, px[j], py[j]); };
  for (let pass = 0; pass < 4; pass++) {
    const fwd = pass % 2 === 0;
    for (let k = 0; k < n; k++) {
      const i = fwd ? k : n - 1 - k, x = i % cols, y = (i - x) / cols;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if ((dx || dy) && X >= 0 && Y >= 0 && X < cols && Y < rows) from(i, x, y, Y * cols + X);
      }
    }
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(d2[i]);
  return out;
}

/** The lip before each step down, as a share of the leaf's own rim, and its half width (m). */
export const CABBAGE_LIP = 0.05, CABBAGE_LIP_M = 70;
/** The cabbage's shape on a grid, per vertex four shares [s0, q1, q2, q3]: s0 the outer leaf's height there as a share
 *  of `height` (0 on the plate, at most 1), q1..q3 how much of that each denser leaf takes away once it is open
 *  (a little under 0 on its lip). The surface is cabbageZ of these: linear in every leaf, so a leaf grows smoothly. */
export interface CabbageField { cols: number; rows: number; cell: number; share: Float32Array; /** The MOUNDS on the same vertices: four shares of `height`, one per class (moundShare / classes); their sum times `height` is the mound. */ mound: Float32Array }

// Still terraced on the key's thresholds, in the leaves' colors: each class adds its own share, an edge that starts
// AT its threshold and a steady slope across the class (in the density's logarithm: a Gaussian's shoulder becomes a
// round mound, not a spike). Linear in every leaf, so the leaves still grow one by one, the outer first. Only at the
// plate's edge is the height not the density's alone: the mounds come down to the plate over MOUND_RIM_M before the
// clear band (drawn).

/** The meters over which the mounds come down to the plate before the clear band at its edge. */
export const MOUND_RIM_M = 300;
/** Class `i`'s share of the mound at a density, 0..1: 0 up to its threshold, 1 where the next class starts (the last:
 *  at the densest point), never decreasing. `edge`, `terrace`: TASTE_RELIEF.moundEdge, moundTerrace. */
export function moundShare(d: number, max: number, breaks: readonly number[], i: number, edge = TASTE_RELIEF.moundEdge, terrace = TASTE_RELIEF.moundTerrace): number {
  const b = breaks[i];
  if (!(i >= 0 && i < breaks.length) || !(b > 0) || !(d > b)) return 0;
  const next = i + 1 < breaks.length ? breaks[i + 1] : Math.max(max, b * (1 + edge));
  return terrace * step01(b, b * (1 + edge), d) + (1 - terrace) * clamp01(Math.log(d / b) / Math.max(1e-9, Math.log(next / b)));
}
/** The mound's height (m) for a density with its leaves at `leaves`: 0 at the first threshold, `height` at the densest
 *  point with every leaf open, never decreasing in the density. */
export function moundHeight(d: number, max: number, breaks: readonly number[], leaves: readonly number[], height: number, edge = TASTE_RELIEF.moundEdge, terrace = TASTE_RELIEF.moundTerrace): number {
  const n = Math.min(4, breaks.length);
  let t = 0;
  for (let i = 0; i < n; i++) t += clamp01(leaves[i] ?? 0) * moundShare(d, max, breaks, i, edge, terrace);
  return n ? (height * t) / n : 0;
}

type CabbageLook = Pick<TasteReliefLook, 'breaks' | 'height' | 'leafSlope' | 'leafStep' | 'leafClear' | 'plate' | 'plateR' | 'center'> & Partial<Pick<TasteReliefLook, 'moundEdge' | 'moundTerrace'>>;
/** The cabbage of a density grid (the comment above). `look.center` and `plateR` give the plate (no plate: the leaves
 *  go as far as the data does). Signed distances in meters: over 0 inside a class's contour, under 0 outside it. */
export function cabbageField(g: TasteGrid, look: CabbageLook): CabbageField {
  const { cols, rows, cell } = g, n = cols * rows, b = look.breaks, share = new Float32Array(n * 4), mound = new Float32Array(n * 4), H = Math.max(1e-6, look.height);
  if (!b.length || !(look.height > 0)) return { cols, rows, cell, share, mound };
  const signed = b.slice(0, 4).map((level) => { const d = contourDistance(g.v, cols, rows, level); for (let i = 0; i < n; i++) d[i] = (g.v[i] >= level ? 1 : -1) * (Number.isFinite(d[i]) ? d[i] * cell : 1e9); return d; });
  const c = look.plate ? gridXY(g, ...(look.center ?? g.peak)) : null, rin = look.plateR * (1 - look.leafClear);
  const nb = Math.min(4, b.length);
  for (let i = 0; i < n; i++) {
    let foot = signed[0][i];
    const edge = c ? rin - Math.hypot((i % cols) - c[0], Math.floor(i / cols) - c[1]) * cell : 1e9;
    // the mounds: the density's own height, class by class; down to the plate before its edge
    if (g.v[i] > b[0] && edge > 0) { const fade = smooth(edge / MOUND_RIM_M); for (let k = 0; k < nb; k++) mound[i * 4 + k] = (fade * moundShare(g.v[i], g.max, b, k, look.moundEdge, look.moundTerrace)) / nb; }
    foot = Math.min(foot, edge);
    if (!(foot > 0)) continue;
    // the outer leaf: from its foot (0) to the next leaf's contour (1), as tall as its own width allows
    const inner = signed[1]?.[i] ?? -1e9, band = Math.max(cell, Math.min(1e7, foot - inner)), t = clamp01(foot / band);
    share[i * 4] = Math.min(1, (look.leafSlope * band) / (2 * H)) * (1 - (1 - t) * (1 - t));
    for (let k = 1; k < Math.min(4, b.length); k++) {
      const sd = signed[k][i];
      share[i * 4 + k] = LEAF_DROP * smooth(sd / look.leafStep) + (sd > 0 ? LEAF_SLOPE * clamp01(sd / (6 * look.leafStep)) : 0) - CABBAGE_LIP * bell(sd / CABBAGE_LIP_M);
    }
  }
  return { cols, rows, cell, share, mound };
}

/** The surface's height (m) from a vertex's four shares with the leaves at `leaves` (0..1 each, the outer first): the
 *  outer leaf's own rise, less what each open inner leaf takes. Never under the plate. The layer's vertex shader is
 *  this line (CABBAGE_GLSL). */
export function cabbageZ(s0: number, q1: number, q2: number, q3: number, leaves: readonly number[], height: number): number {
  return Math.max(0, height * clamp01(leaves[0] ?? 0) * s0 * (1 - clamp01(leaves[1] ?? 0) * q1 - clamp01(leaves[2] ?? 0) * q2 - clamp01(leaves[3] ?? 0) * q3));
}
/** The same in GLSL: `aS` the vertex's four shares (attribute, itemSize 4: CabbageField.share), `leaves` uLeaves. */
export const CABBAGE_GLSL = /* glsl */ `float cabbageZ(vec4 s, vec4 leaves, float height) { return max(0.0, height * leaves.x * s.x * (1.0 - dot(leaves.yzw, s.yzw))); }`;
/** The mound's height (m) from a vertex's four mound shares: the sum of the open leaves' shares. The layer's vertex
 *  shader is this line (MOUND_GLSL). */
export function moundZ(m0: number, m1: number, m2: number, m3: number, leaves: readonly number[], height: number): number {
  return height * (clamp01(leaves[0] ?? 0) * m0 + clamp01(leaves[1] ?? 0) * m1 + clamp01(leaves[2] ?? 0) * m2 + clamp01(leaves[3] ?? 0) * m3);
}
/** The same in GLSL: `m` the vertex's four mound shares (attribute aT: CabbageField.mound). */
export const MOUND_GLSL = /* glsl */ `float moundZ(vec4 m, vec4 leaves, float height) { return height * dot(leaves, m); }`;
/** The surface between its two forms (m): `k` 0 = the mounds, 1 = the inverted cabbage; in between, the two heights
 *  mixed on every vertex (the layer's shader: mix(moundZ, cabbageZ, uForm)). */
export const formMix = (mound: number, inverted: number, k: number) => mound + (inverted - mound) * clamp01(k);
/** Every vertex's height (m) as mounds at `leaves`. */
export function moundHeights(f: CabbageField, leaves: readonly number[], height: number): Float32Array {
  const z = new Float32Array(f.cols * f.rows), m = f.mound;
  for (let i = 0; i < z.length; i++) z[i] = moundZ(m[i * 4], m[i * 4 + 1], m[i * 4 + 2], m[i * 4 + 3], leaves, height);
  return z;
}
/** Every vertex's height (m) at `leaves` and at the form `k` (0 mounds .. 1 inverted). */
export function formHeights(f: CabbageField, leaves: readonly number[], height: number, k: number): Float32Array {
  const a = moundHeights(f, leaves, height), b = cabbageHeights(f, leaves, height);
  for (let i = 0; i < a.length; i++) a[i] = formMix(a[i], b[i], k);
  return a;
}
/** The surface's height (m) at any point of the grid (grid units, bilinear over the cell's four corners: the mesh's
 *  own), at `leaves` and the form `k`; 0 off the grid (the plate). */
export function fieldHeight(f: CabbageField, x: number, y: number, leaves: readonly number[], height: number, k = 1): number {
  if (!(x >= 0 && y >= 0 && x <= f.cols - 1 && y <= f.rows - 1)) return 0;
  const x0 = Math.min(f.cols - 2, Math.floor(x)), y0 = Math.min(f.rows - 2, Math.floor(y)), fx = x - x0, fy = y - y0, i = y0 * f.cols + x0, s = f.share, m = f.mound;
  const at = (j: number) => formMix(moundZ(m[j * 4], m[j * 4 + 1], m[j * 4 + 2], m[j * 4 + 3], leaves, height), cabbageZ(s[j * 4], s[j * 4 + 1], s[j * 4 + 2], s[j * 4 + 3], leaves, height), k);
  return (at(i) * (1 - fx) + at(i + 1) * fx) * (1 - fy) + (at(i + f.cols) * (1 - fx) + at(i + f.cols + 1) * fx) * fy;
}
/** Every vertex's height (m) at `leaves` (all open: what the light is baked from). */
export function cabbageHeights(f: CabbageField, leaves: readonly number[], height: number): Float32Array {
  const z = new Float32Array(f.cols * f.rows), s = f.share;
  for (let i = 0; i < z.length; i++) z[i] = cabbageZ(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3], leaves, height);
  return z;
}
/** A point of the grid (grid units) as its cell's four corners and their weights, kept once per bead or grain, so its
 *  height is the mesh's own (the corners' heights, bilinear) at any state of the leaves; null off the grid. */
export interface CabbageSpot { w: [number, number, number, number]; s: Float32Array; /** The corners' mound shares. */ m: Float32Array }
export function cabbageSpot(f: CabbageField, x: number, y: number): CabbageSpot | null {
  if (!(x >= 0 && y >= 0 && x <= f.cols - 1 && y <= f.rows - 1)) return null;
  const x0 = Math.min(f.cols - 2, Math.floor(x)), y0 = Math.min(f.rows - 2, Math.floor(y)), fx = x - x0, fy = y - y0, i = y0 * f.cols + x0, s = new Float32Array(16), m = new Float32Array(16);
  [i, i + 1, i + f.cols, i + f.cols + 1].forEach((j, k) => { s.set(f.share.subarray(j * 4, j * 4 + 4), k * 4); m.set(f.mound.subarray(j * 4, j * 4 + 4), k * 4); });
  return { w: [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], s, m };
}
/** The surface's height (m) under a spot, with the leaves at `leaves` and at the form `form` (0 the mounds .. 1 the
 *  inverted cabbage, the default); 0 with no spot (off the grid: the plate). */
export function spotHeight(p: CabbageSpot | null, leaves: readonly number[], height: number, form = 1): number {
  if (!p) return 0;
  let z = 0;
  for (let k = 0; k < 4; k++) z += p.w[k] * formMix(moundZ(p.m[k * 4], p.m[k * 4 + 1], p.m[k * 4 + 2], p.m[k * 4 + 3], leaves, height), cabbageZ(p.s[k * 4], p.s[k * 4 + 1], p.s[k * 4 + 2], p.s[k * 4 + 3], leaves, height), form);
  return z;
}

/** The leaves `u` seconds into a cabbage step, the outer leaf first. Growing: leaf i from leafAt + i leafEvery, over
 *  leafRise, on an ease that lands (no bounce); `leafAt` under 0: none. Folding: all standing, then the core first
 *  (the same spacing), each down over leafRise. `still` (reduced motion): the end state at once. */
export function leafState(look: Pick<TasteReliefLook, 'leafAt' | 'leafEvery' | 'leafRise' | 'fold' | 'foldAt'>, u: number, still = false, n = 4): number[] {
  const up = (t: number) => (look.leafRise > 0 ? easeOutCubic(t / look.leafRise) : t >= 0 ? 1 : 0);
  if (look.fold) return Array.from({ length: n }, (_, i) => (still ? 0 : 1 - up(u - look.foldAt - (n - 1 - i) * look.leafEvery)));
  if (look.leafAt < 0) return Array.from({ length: n }, () => 0);
  return Array.from({ length: n }, (_, i) => (still ? 1 : up(u - look.leafAt - i * look.leafEvery)));
}
/** When the last leaf stands (growing) or the last one is down (folding), seconds into the step. */
export const leafEnd = (look: Pick<TasteReliefLook, 'leafAt' | 'leafEvery' | 'leafRise' | 'fold' | 'foldAt'>, n = 4) => (look.fold ? look.foldAt : Math.max(0, look.leafAt)) + (n - 1) * look.leafEvery + look.leafRise;

type FormTiming = Pick<TasteReliefLook, 'form' | 'foldTo' | 'fold' | 'morphAt' | 'morph'>;
/** The form the step ends in (before a fold lowers it flat): 0 the mounds, 1 the inverted cabbage. */
export const formTarget = (look: Pick<TasteReliefLook, 'form' | 'foldTo' | 'fold'>): 0 | 1 => ((look.fold && look.foldTo ? look.foldTo : look.form) === 'mounds' ? 0 : 1);
/** The form `u` seconds into a cabbage step, 0 (mounds) .. 1 (inverted): the step's own form, or with `morph` over 0
 *  the other form until `morphAt`, turning into it over `morph` s on a smooth ease. `still`: the end form at once. */
export function formState(look: FormTiming, u: number, still = false): number {
  const to = formTarget(look);
  if (still || !(look.morph > 0)) return to;
  const k = smooth((u - look.morphAt) / look.morph);
  return to ? k : 1 - k;
}
type GatherTiming = Pick<TasteReliefLook, 'gather' | 'gatherAt' | 'gatherFall' | 'fold'> & Partial<Pick<TasteReliefLook, 'gatherBack'>>;
/** Whether the step's gathering goes back to the coordinates. */
export const gathersBack = (look: GatherTiming) => look.gather && (look.fold || look.gatherBack === true);
/** The second the beads start to gather (or, on a fold step, to rise back). */
export const gatherStart = (look: GatherTiming) => Math.max(0, look.gatherAt);
/** The gathering `u` seconds into the step, 0..1 of its sequence. Gathering: 0 = every bead on its coordinate, 1 = all
 *  at rest in their heaps (`gatherAt` under 0: 1 from the first frame). On a fold step (`gatherBack`): 0 = all in their
 *  heaps, 1 = every bead back on its coordinate. `still`: the end at once. */
export function gatherState(look: GatherTiming, u: number, still = false): number {
  if (!look.gather) return 0;
  if (still || !(look.gatherFall > 0) || (!gathersBack(look) && look.gatherAt < 0)) return 1;
  return clamp01((u - gatherStart(look)) / look.gatherFall);
}
/** When the form and the gathering are done, seconds into the step (0: nothing of the two moves). */
export const formEnd = (look: FormTiming & GatherTiming) => Math.max(look.morph > 0 ? look.morphAt + look.morph : 0, look.gather && look.gatherFall > 0 && (gathersBack(look) || look.gatherAt >= 0) ? gatherStart(look) + look.gatherFall : 0);

export interface TasteReliefState {
  /** The share of its height the surface stands at, 0..1. */
  rise: number;
  /** The grains' fall, 0 (none has left) .. 1 (all lie on the surface). */
  grains: number;
  /** The proof, 0 (every class in its color) .. 1 (only the densest tenth lit). */
  top: number;
  /** The cabbage's leaves, the outer one first (absent on every other content: the whole surface follows `rise`). */
  leaves?: number[];
  /** The plate, 0 (the whole map) .. 1 (the table closed in around the map's disc). */
  plate?: number;
  /** The drawn tray (the cabbage on its plate only). */
  tray?: TrayState;
  /** The spices' fall, 0 (none has left) .. 1 (all at rest); the toothpick flag; the step's own seconds (the cabbage only). */
  spices?: number;
  flag?: FlagState;
  u?: number;
  /** The cabbage's form, 0 (mounds: height = density) .. 1 (inverted: the open cabbage); absent = 1. */
  form?: number;
  /** The beads' gathering, 0..1 of its sequence (gatherState), and its direction (true: back to the coordinates). */
  gather?: number;
  gatherBack?: boolean;
  /** The leaders naming the classes on the rim, 0..1. */
  leaders?: number;
}

/** The surface `u` seconds into its step. `still` (reduced motion): the end state at once, nothing moves. */
export function tasteReliefState(look: TasteReliefLook, u: number, still = false): TasteReliefState {
  if (look.content === 'cabbage') {
    // the grains lie on the map from the first frame unless the step lets them fall (grainsFall over 0 on a step with no leaf yet)
    const falling = look.leafAt < 0 && !look.fold && look.grainsFall > 0 && !still;
    return { rise: 1, grains: !look.grains ? 0 : falling ? clamp01((u - look.grainsAt) / look.grainsFall) : 1, top: 0, leaves: leafState(look, u, still, look.ramp.length), plate: !look.plate ? 0 : still || !(look.plateIn > 0) ? 1 : smooth(u / look.plateIn), tray: trayState(look.tray, u, still),
      spices: spicesState(look.spices, u, still), flag: flagState(flagAge === null ? look.flag : { ...look.flag, t0: flagAge }, u, still, look.fold || look.leafAt < 0 ? 0 : leafEnd(look, look.ramp.length)), u: still ? 0 : Math.max(0, u),
      form: formState(look, u, still), gather: gatherState(look, u, still), gatherBack: gathersBack(look), leaders: leadersState(look.leaders, u, still) };
  }
  if (look.content === 'grains' || look.content === 'districts') return { rise: look.content === 'grains' ? 0 : 1, grains: look.content === 'grains' ? 1 : 0, top: 0 };
  if (still) return { rise: 1, grains: look.grains ? 1 : 0, top: look.top10 ? 1 : 0 };
  return {
    rise: look.rise > 0 ? easeOutCubic((u - look.riseDelay) / look.rise) : 1,
    grains: !look.grains ? 0 : look.grainsFall > 0 ? clamp01((u - look.grainsAt) / look.grainsFall) : u >= look.grainsAt ? 1 : 0,
    top: !look.top10 ? 0 : look.topFade > 0 ? smooth((u - look.topAt) / look.topFade) : u >= look.topAt ? 1 : 0,
  };
}
/** The seconds the sequence takes (the live clock runs until then). */
export const tasteReliefEnd = (look: TasteReliefLook) => look.content === 'cabbage' ? Math.max(leafEnd(look, look.ramp.length), formEnd(look), look.leaders.enabled ? Math.max(look.leaders.at, look.leaders.until) + look.leaders.fade : 0, trayEnd(look.tray), look.plateIn, look.grains && look.leafAt < 0 && !look.fold ? look.grainsAt + look.grainsFall : 0, spicesEnd(look.spices), flagEnd(look.flag, look.fold || look.leafAt < 0 ? 0 : leafEnd(look, look.ramp.length))) : Math.max(look.rise > 0 ? look.riseDelay + look.rise : 0, look.grains ? look.grainsAt + look.grainsFall : 0, look.top10 ? look.topAt + look.topFade : 0);

/** One grain between the air (0) and the surface (1) at the fall's `k`: it waits its `turn` (0..1, its rank among the
 *  grains) over the first 70 % of the fall, then drops on an ease; every grain is down when k = 1. */
export function grainK(k: number, turn: number): number {
  const wait = 0.7 * clamp01(turn);
  return easeOutCubic((clamp01(k) - wait) / 0.3);
}
/** A grain's turn from its index among `n` grains: spread over 0..1 by the golden ratio, so neighbors in the file do
 *  not fall together and the order is the same at every run. */
export const grainTurn = (i: number, n: number) => (n > 1 ? ((i * 0.6180339887498949) % 1) : 0);

// ------------------------------------------------------------------------------------------------------------- key

export interface ReliefKeyRow { color: string; shape?: 'dot' | 'line'; /** A class's outline, as on the surface: the ink of its contour line. */ ground?: string; /** The threshold a class row starts at. */ from?: number }
/** The rows of the step's key, exactly as the surface is painted: one square per class in the class's own color (its
 *  threshold named), the grain and the contour line in the ink. A story's key is checked against this. */
export function reliefKey(look: Pick<TasteReliefLook, 'ramp' | 'breaks' | 'ink' | 'grains'> = TASTE_RELIEF): ReliefKeyRow[] {
  // as many class rows as colors; a ramp with one threshold fewer (the walk) starts its first class at 0
  const from = look.breaks.length === look.ramp.length ? look.breaks : [0, ...look.breaks];
  const rows: ReliefKeyRow[] = look.ramp.map((color, i) => ({ color, ground: look.ink, from: from[i] }));
  if (look.grains) rows.push({ color: look.ink, shape: 'dot' });
  rows.push({ color: look.ink, shape: 'line' });
  return rows;
}

// ----------------------------------------------------------------------------------------------------------- clock

// The clip's clock for the surface: the preview and the export push the seconds into the step frame by frame
// (core/video-timeline/taste-relief-at.ts); null = no clip is driving, the layer counts from the step's arrival.
let clock: number | null = null;
const listeners = new Map<string, (u: number) => void>();
export const tasteReliefClock = () => clock;
export function setTasteReliefClock(u: number | null) { if (u === null) flagAge = null; if (u === clock) return; clock = u; if (u !== null) for (const fn of listeners.values()) fn(u); }
/** How long the flag has already stood when the clip's current step starts (s): the clip's own clock gives it
 *  (core/video-timeline/taste-relief-at.ts flagAgeAt, whatever the cut), so the paper's breath goes on across the
 *  steps; null: no clip is driving (a step's own `flag.t0`, 0 by default). Cleared with the clock. */
let flagAge: number | null = null;
export const tasteFlagAge = () => flagAge;
export function setTasteFlagAge(seconds: number | null) { flagAge = seconds === null || !Number.isFinite(seconds) ? null : Math.max(0, seconds); }
/** One listener per board (`owner`: the layer's id), so a board that leaves does not silence the one that stays. */
export function onTasteReliefClock(fn: ((u: number) => void) | null, owner = 'density') { if (fn) listeners.set(owner, fn); else listeners.delete(owner); }
