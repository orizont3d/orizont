// The "hex board". The city and its hills as a low-poly board of hexagonal prisms that is also the day's DATA surface:
// the grid is the analysis's own H3 cells (resolution 9, their parents at 8 and 7), a prism's height is the terrain's
// mean in the cell (or its residents), its TOP face carries the day's variable (the class of the share of residents
// within 10 minutes' walk of a park, core/park-access.ts) and its sides a neutral paper tone. Small trees and houses
// stand on it as SYMBOLS (drawn, not mapped one by one). One transition between cell sizes: the small prisms glide
// into their parent while heights and values interpolate.
//
// Pure: no map, no DOM, no WebGL, no randomness beyond a hash of the cell id; the same input gives the same board.
// The H3 hierarchy is read from the index's own bits (no library): a parent is the same index with a lower resolution
// and its finer digits set to 7. A parent's CENTRE is its centre child's centre; the outline drawn is a regular hexagon
// fitted to the centres (a few metres from H3's own, slightly irregular one), said in the module's limits.
import { AREA_KM2, CLASS_COLORS, CLASS_LABEL, classOf, heightM, type Res } from './park-access';
import { maupCaption, type SizeSens } from './maup-caption';
import { reliefScale } from './time-scale';
import type { Lang } from './types';

export type BoardRes = 9 | 8 | 7;
export const BOARD_RESOLUTIONS: readonly BoardRes[] = [9, 8, 7];
export const HEX_BOARD_FLAG = 'zi20-tabla';

export const HEX_BOARD = {
  enabled: false,
  /** The cell size shown: H3 resolution 9 (0.11 km2), 8 (0.74 km2) or 7 (5.2 km2). */
  resolution: 9,
  /** The size the step starts from, for the ONE transition (0 = none: the board stands at `resolution`). */
  from: 0,
  /** What a prism's height says: the terrain's mean in the cell, or the cell's residents per km2. */
  heightMode: 'terrain' as 'terrain' | 'residents',
  /** Vertical exaggeration of the terrain heights (said on the frame, "relief x3.0"). */
  exaggeration: 3,
  /** The residents' scale set so the densest cell stands as tall as the highest relief prism (linear; the
   *  factor then follows from the two maxima). Overrides residentsGain. */
  residentsMatch: false,
  /** The residents' height multiplied, still linear: 1 = the board's first day (40,000 per km2 = 600 m), 3 = 45 m
   *  for each 1,000 residents per km2. */
  residentsGain: 1,
  /** The neutral tone of the sides and of the terrain-only hexagons (unbleached paper / pale wood). Never a data color:
   *  a lighter paper would read as the "mixed" yellow under tritanopia, so this one is checked against the three
   *  classes at every shade the light gives it (hex-board.test.ts). */
  sideColor: '#b6ac9e',
  /** The low-poly symbols (trees, houses) on the cells. */
  pieces: true,
  /** Low-poly clouds over the board (still; off by default). */
  clouds: false,
  /** Seconds the merge between sizes takes, and when it starts (seconds into the step). */
  transition: 2.5,
  transitionAt: 1.5,
  /** Seconds the board takes to rise from the flat map, cell by cell (0 = standing), and when it starts. */
  rise: 0,
  riseAt: 0,
  /** Seconds one cell takes to rise. */
  cellRise: 0.6,
  /** Metres of terrain-only hexagons around the city's cells. */
  apron: 5000,
  /** Their size: the resolution 8 lattice (the board's first day) or 9, the city's own. */
  apronRes: 8,
  /** Metres of board under the lowest cell (so a flat cell still shows its sides). */
  plinth: 30,
  /** The gap between prisms, share of the radius. */
  gap: 0.04,
  quality: 'auto' as 'auto' | 'full' | 'balanced' | 'light' | 'minimal',
  opacity: 1,
  top: 'class' as 'class' | 'gray' | 'bands',
  textures: true,
  /** Metres one texture tile covers on the board. */
  texMeters: 160,
  water: false,
  /** Trees where the woods are (OSM wood), instead of the park / mapped-tree symbols. */
  forest: false,
  /** Small stones on the stone band. */
  stones: false,
  /** A cyan ambient and a warm key light ('neutral' = the board's first light). */
  light: 'neutral' as 'neutral' | 'lowpoly',
  snow: false,
  /** The style day's main move: the top faces fade from the `top` look to the park access ('class'), heights kept. */
  fadeTo: 'none' as 'none' | 'class',
  /** The city alone on a disc of water with a low wall and a floor. */
  tray: false,
  /** Clouds over the board (0 = the quality tier's number). */
  cloudCount: 0,
  /** Flags for the city and its neighbourhoods, signs for the rivers, blue stones on the banks ('small' on the data
   *  steps, so they do not compete with the data's colors). */
  labels: 'none' as 'none' | 'full' | 'small',
  /** The park access's three classes in one hue: violet, ordinal. */
  classPalette: 'day' as 'day' | 'violet',
  colorBy: 'access' as 'access' | 'density',
  /** The end: a second tray east of the first with the park access on it. */
  twin: false,
  fadeAt: 1,
  fade: 3,
  /** The fade as a wave from the city's middle out, each cell rising with a small overshoot; the share of the
   *  fade's time the wave spreads over (0 = all cells together). */
  wave: 0,
};
export type HexBoardLook = typeof HEX_BOARD;

/** The look of a theme's fx over the defaults, with the numbers kept in range (a bad value falls back, never draws wrong). */
export function hexBoardLook(fx: unknown): HexBoardLook {
  const own = ((fx as { hexBoard?: Partial<HexBoardLook> } | null | undefined)?.hexBoard ?? {}) as Partial<HexBoardLook>;
  const l = { ...HEX_BOARD, ...own };
  const res = (v: unknown, d: number) => (v === 9 || v === 8 || v === 7 ? v : d);
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return {
    ...l,
    enabled: l.enabled === true,
    resolution: res(Number(l.resolution), HEX_BOARD.resolution),
    from: res(Number(l.from), 0),
    heightMode: l.heightMode === 'residents' ? 'residents' : 'terrain',
    exaggeration: num(l.exaggeration, HEX_BOARD.exaggeration, 0.5, 10),
    residentsGain: num(l.residentsGain, HEX_BOARD.residentsGain, 0.5, 10), residentsMatch: l.residentsMatch === true,
    sideColor: /^#[0-9a-f]{6}$/i.test(String(l.sideColor)) ? String(l.sideColor) : HEX_BOARD.sideColor,
    pieces: l.pieces !== false, clouds: l.clouds === true,
    transition: num(l.transition, HEX_BOARD.transition, 0, 20), transitionAt: num(l.transitionAt, HEX_BOARD.transitionAt, 0, 120),
    rise: num(l.rise, 0, 0, 30), riseAt: num(l.riseAt, 0, 0, 120), cellRise: num(l.cellRise, HEX_BOARD.cellRise, 0.05, 5),
    apron: num(l.apron, HEX_BOARD.apron, 0, 20000), plinth: num(l.plinth, HEX_BOARD.plinth, 0, 500), gap: num(l.gap, HEX_BOARD.gap, 0, 0.3),
    quality: (['auto', 'full', 'balanced', 'light', 'minimal'] as const).includes(l.quality) ? l.quality : 'auto',
    opacity: num(l.opacity, 1, 0.2, 1),
    apronRes: Number(l.apronRes) === 9 ? 9 : 8,
    top: l.top === 'gray' || l.top === 'bands' ? l.top : 'class',
    textures: l.textures !== false, texMeters: num(l.texMeters, HEX_BOARD.texMeters, 20, 2000),
    water: l.water === true, forest: l.forest === true, stones: l.stones === true, snow: l.snow === true,
    light: l.light === 'lowpoly' ? 'lowpoly' : 'neutral',
    classPalette: l.classPalette === 'violet' ? 'violet' : 'day', colorBy: l.colorBy === 'density' ? 'density' : 'access', twin: l.twin === true,
    labels: l.labels === 'full' || l.labels === 'small' ? l.labels : 'none',
    tray: l.tray === true, cloudCount: Math.round(num(l.cloudCount, 0, 0, 12)),
    fadeTo: l.fadeTo === 'class' ? 'class' : 'none', fadeAt: num(l.fadeAt, HEX_BOARD.fadeAt, 0, 120), fade: num(l.fade, HEX_BOARD.fade, 0, 30), wave: num(l.wave, HEX_BOARD.wave, 0, 3),
  };
}


export const LOWPOLY_LAYERS = ['dirt2', 'sand', 'grass', 'dirt', 'stone', 'water'] as const;
export const WATER_LAYER = 5;
export const LOWPOLY_TINTS = ['#302319', '#f4ca83', '#76ad49', '#6e513c', '#909192', '#55aaff'] as const;
export const LOWPOLY_LABEL: Record<Lang, readonly string[]> = {
  en: ['dark soil', 'sand', 'grass', 'soil', 'stone', 'water'],
  ro: ['pământ închis', 'nisip', 'iarbă', 'pământ', 'piatră', 'apă'],
};
/** The shares of the board's cells under each edge: the lowest 5% dark soil, then sand to 25%, grass to 70%, soil to
 *  93%, stone above. */
export const BAND_QUANTILES = [0.05, 0.25, 0.7, 0.93] as const;

/** The four edges (m, rounded to 5 m) from the heights of the board's cells; null with fewer than 20 heights. */
export function bandEdges(elevs: (number | null)[]): number[] | null {
  const v = elevs.filter(fin).sort((a, b) => a - b);
  if (v.length < 20) return null;
  const q = (p: number) => { const i = p * (v.length - 1), lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
  const out = BAND_QUANTILES.map((p) => Math.round(q(p) / 5) * 5);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + 5);
  return out;
}
/** The band (0 dark soil .. 4 stone) of a height. */
export const bandOf = (elev: number, edges: number[]) => { let b = 0; while (b < edges.length && elev >= edges[b]) b += 1; return b; };

/** The gray of a height between the board's lowest and highest (light low, dark high). */
export function grayOf(elev: number | null, lo: number, hi: number): string {
  if (!fin(elev) || !(hi > lo)) return '#b8b4ae';
  const t = Math.min(1, Math.max(0, (elev - lo) / (hi - lo)));
  const g = Math.round(222 - t * 150).toString(16).padStart(2, '0');
  return `#${g}${g}${g}`;
}

let bands: { edges: number[]; lo: number; hi: number } | null = null;
/** The bands of the board now on the map (set by map/hex-board.ts), for the legend. */
export function setBoardBands(b: typeof bands) { bands = b; }
export const boardBands = () => bands;
/** The population's class cuts (residents per km2, manifest hex-pop quintiles) now on the map, for the panel's legend.
 */
let densityCuts: number[] | null = null;
export function setBoardDensity(c: number[] | null) { densityCuts = c; }
export const boardDensity = () => densityCuts;

/** The style day's legend: the five bands with their metres, water, then the drawn symbols. */
export function styleLegend(look: Pick<HexBoardLook, 'top' | 'water' | 'forest' | 'stones' | 'pieces' | 'exaggeration'>, b = bands): BoardLegendRow[] {
  const rows: BoardLegendRow[] = [];
  const ex = look.exaggeration.toFixed(1);
  if (look.top === 'gray') rows.push({ label: { en: `Height: the terrain's mean in the cell, x${ex}, darker = higher (measured)`, ro: `Înălțimea: media terenului în celulă, x${ex.replace('.', ',')}, mai închis = mai sus (măsurat)` }, color: '#8a8a8a', shape: 'hex' });
  if (look.top === 'bands') {
    for (let i = 4; i >= 0; i--) {
      const lo = b ? (i === 0 ? null : b.edges[i - 1]) : null, hi = b ? (i === 4 ? null : b.edges[i]) : null;
      const range = (l: Lang) => !b ? '' : lo === null ? (l === 'ro' ? ` sub ${hi} m` : ` under ${hi} m`) : hi === null ? (l === 'ro' ? ` peste ${lo} m` : ` over ${lo} m`) : ` ${lo}-${hi} m`;
      rows.push({ label: { en: `${LOWPOLY_LABEL.en[i][0].toUpperCase()}${LOWPOLY_LABEL.en[i].slice(1)},${range('en')}, drawn`, ro: `${LOWPOLY_LABEL.ro[i][0].toUpperCase()}${LOWPOLY_LABEL.ro[i].slice(1)},${range('ro')}, desenat` }, color: LOWPOLY_TINTS[i], shape: 'hex' });
    }
  }
  if (look.water) rows.push({ label: { en: 'Water: cells the river crosses or mostly lake (OpenStreetMap)', ro: 'Apă: celulele traversate de râu sau mai mult lac (OpenStreetMap)' }, color: LOWPOLY_TINTS[WATER_LAYER], shape: 'hex' });
  if (look.top !== 'class') rows.push({ label: { en: `Height: the terrain's mean, x${ex} (measured, drawn taller)`, ro: `Înălțimea: media terenului, x${ex.replace('.', ',')} (măsurat, desenat mai înalt)` }, color: '#b6ac9e', shape: 'side' });
  if (look.forest) rows.push({ label: { en: 'Tree, drawn: on cells mostly wood (OpenStreetMap), not a tree count', ro: 'Copac, desenat: pe celulele mai mult pădure (OpenStreetMap), nu un număr de copaci' }, color: PIECE_COLORS_LOWPOLY.tree, shape: 'tree' });
  if (look.pieces && look.forest) rows.push({ label: { en: 'House, drawn: on cells with residents (estimated), not a building', ro: 'Casă, desenată: pe celulele cu locuitori (estimat), nu o clădire' }, color: PIECE_COLORS_LOWPOLY.house, shape: 'house' });
  return rows;
}
export const VIOLET_CLASSES = ['#e9d8f2', '#b28ccf', '#6a3d9a'] as const;
/** A hexagon outside the city limit, with no residents' data, on the population's tray: flat, in a neutral mid gray
 *  (not the hatch, which says zero residents known). 3:1 against the lightest violet. */
export const UNKNOWN_COLOR = '#808080';
/** The population's five classes in a light purple (L* 95 to 51), over the relief's five textures in gray
 *  (material layer + TINTED_LAYER), light to dark = sparse to dense. */
export const PURPLES5 = ['#f4f0f9', '#ddd1ee', '#c3b0df', '#a68ccd', '#8a6abb'] as const;
export const TINTED_LAYER = 10;
/** The tray's water stands this many metres over the prisms' foot (the lift is the sea's top less this): a top under
 *  it is under water. One source for the layer and the board. */
export const TRAY_SEA_OVER = 15;
/** A cell with no value on the people's tray: its top this far under the water (m). */
export const NO_VALUE_DEPTH = 1.5;
export const NO_VALUE_COLOR = '#6f86a0';
export const PIECE_COLORS_LOWPOLY = { tree: '#5d7f3a', house: '#c9a27a', stone: '#9a958e', cloud: '#ffffff', mast: '#4a3f33', bankstone: '#5f86b0' } as const;

/** `?f=zi20-tabla` (alone, in a comma list, or repeated): the board may mount. Off without it. */
export function hexBoardFlagged(search: string | null | undefined): boolean {
  if (!search) return false;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === HEX_BOARD_FLAG);
}

// ---------------------------------------------------------------------------------------------------------------
// H3 from the index's bits (15 hex characters: mode, resolution, base cell, fifteen 3-bit digits).

const big = (id: string): bigint | null => (/^[0-9a-f]{15,16}$/i.test(id) ? BigInt(`0x${id}`) : null);
const RES_SHIFT = 52n;
const digitShift = (r: number) => BigInt((15 - r) * 3);

/** The resolution of an H3 cell id, null when the text is not a cell index. */
export function h3Resolution(id: string): number | null {
  const b = big(id);
  if (b === null || ((b >> 59n) & 15n) !== 1n) return null;
  return Number((b >> RES_SHIFT) & 15n);
}

/** The digit of a cell at resolution `r` (0 = its parent's centre child, 1..6 the six around it). */
export function h3Digit(id: string, r: number): number | null {
  const b = big(id), own = h3Resolution(id);
  if (b === null || own === null || r < 1 || r > own) return null;
  return Number((b >> digitShift(r)) & 7n);
}

/** The parent of a cell at a coarser resolution (the cell itself at its own); null when it cannot be one. */
export function h3Parent(id: string, res: number): string | null {
  const b = big(id), own = h3Resolution(id);
  if (b === null || own === null || !Number.isInteger(res) || res < 0 || res > own) return null;
  let out = (b & ~(15n << RES_SHIFT)) | (BigInt(res) << RES_SHIFT);
  for (let r = res + 1; r <= 15; r++) out |= 7n << digitShift(r);
  return out.toString(16).padStart(id.length, '0');
}

/** The child of a cell with digit `d` (0..6), one resolution finer. */
export function h3Child(id: string, d: number): string | null {
  const b = big(id), own = h3Resolution(id);
  if (b === null || own === null || own >= 15 || !Number.isInteger(d) || d < 0 || d > 6) return null;
  const r = own + 1;
  const out = (((b & ~(15n << RES_SHIFT)) | (BigInt(r) << RES_SHIFT)) & ~(7n << digitShift(r))) | (BigInt(d) << digitShift(r));
  return out.toString(16).padStart(id.length, '0');
}

// ---------------------------------------------------------------------------------------------------------------
// The lattice: where the cells are and what hexagon each one is, from the centres alone.

export interface XY { x: number; y: number }

/** The spacing between neighbouring centres (m) and the direction of one neighbour (radians, within +-30 degrees),
 *  from the nearest pairs of a set of centres on a hexagonal lattice. Null with fewer than two distinct centres. */
export function neighbourLattice(pts: XY[]): { d: number; angle: number } | null {
  let min = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
    if (d > 1e-6 && d < min) min = d;
  }
  if (!Number.isFinite(min)) return null;
  let sum = 0, n = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d = Math.hypot(dx, dy);
    if (d <= 1e-6 || d > 1.25 * min) continue;
    const a = 6 * Math.atan2(dy, dx);
    sum += d; n += 1; cx += Math.cos(a); cy += Math.sin(a);
  }
  return n ? { d: sum / n, angle: Math.atan2(cy, cx) / 6 } : null;
}

/** The angle between a resolution's lattice and its parent's: asin(sqrt(3) / (2 sqrt(7))), about 19.1 degrees. */
export const APERTURE_TURN = Math.asin(Math.sqrt(3) / (2 * Math.sqrt(7)));

/** A cell's hexagon from its lattice: the circumradius and the rotation of its first vertex (vertices sit between neighbours). */
export const hexOf = (lat: { d: number; angle: number }) => ({ radius: lat.d / Math.sqrt(3), rot: lat.angle + Math.PI / 6 });

/** `b` brought within 30 degrees of `a` (a hexagon is the same every 60), so a rotation between two sizes is the short way. */
export function nearRot(a: number, b: number): number {
  const s = Math.PI / 3;
  return b - Math.round((b - a) / s) * s;
}

/** Is the point (dx, dy from the centre) inside a regular hexagon of circumradius R whose first vertex is at `rot`? */
export function inHex(dx: number, dy: number, R: number, rot: number): boolean {
  const c = Math.cos(-rot), s = Math.sin(-rot);
  const x = Math.abs(dx * c - dy * s), y = Math.abs(dx * s + dy * c);
  const inr = (Math.sqrt(3) / 2) * R;
  return y <= inr + 1e-9 && Math.sqrt(3) * x + y <= 2 * inr + 1e-9;
}

/** The centres of the parents of a set of cells: the centre child's centre where that child is present, else the
 *  children's own centres moved back by their digit's offset (measured on the parents that do have a centre child; a
 *  digit never seen uses its opposite's, mirrored). `offsets` are also returned, for the missing siblings. A parent
 *  with no usable child falls back to its children's mean and is flagged `approx`. */
export function parentCentres(children: Map<string, XY>, parentRes: number): { centres: Map<string, XY & { n: number; approx: boolean }>; offsets: (XY | null)[] } {
  const groups = new Map<string, { d: number; p: XY }[]>();
  for (const [id, p] of children) {
    const parent = h3Parent(id, parentRes), d = h3Digit(id, parentRes + 1);
    if (!parent || d === null || d > 6) continue;
    let g = groups.get(parent);
    if (!g) groups.set(parent, g = []);
    g.push({ d, p });
  }
  const acc: { x: number; y: number; n: number }[] = Array.from({ length: 7 }, () => ({ x: 0, y: 0, n: 0 }));
  for (const g of groups.values()) {
    const c = g.find((k) => k.d === 0);
    if (!c) continue;
    for (const k of g) { acc[k.d].x += k.p.x - c.p.x; acc[k.d].y += k.p.y - c.p.y; acc[k.d].n += 1; }
  }
  const offsets: (XY | null)[] = acc.map((a, d) => (d === 0 ? { x: 0, y: 0 } : a.n ? { x: a.x / a.n, y: a.y / a.n } : null));
  // H3's digits: 1 and 6, 2 and 5, 3 and 4 are opposite directions.
  for (let d = 1; d <= 6; d++) if (!offsets[d] && offsets[7 - d]) offsets[d] = { x: -offsets[7 - d]!.x, y: -offsets[7 - d]!.y };
  const centres = new Map<string, XY & { n: number; approx: boolean }>();
  for (const [parent, g] of groups) {
    let x = 0, y = 0, n = 0;
    for (const k of g) { const o = offsets[k.d]; if (!o) continue; x += k.p.x - o.x; y += k.p.y - o.y; n += 1; }
    if (n) centres.set(parent, { x: x / n, y: y / n, n: g.length, approx: false });
    else centres.set(parent, { x: g.reduce((a, k) => a + k.p.x, 0) / g.length, y: g.reduce((a, k) => a + k.p.y, 0) / g.length, n: g.length, approx: true });
  }
  return { centres, offsets };
}

// ---------------------------------------------------------------------------------------------------------------
// The cells and their values.

/** A resolution 9 cell as the data has it. `sharePct` is the share of ITS residents within 10 minutes of a park
 *  (`park_ok_pct`); `elev` the terrain's mean in the cell (m), null where it could not be sampled; `green` the share of
 *  the cell covered by a mapped park (0..1) and `trees` the trees mapped in it, both null when the layer is missing. */
export interface BoardAtom { id: string; x: number; y: number; pop: number; sharePct: number | null; elev: number | null; green?: number | null; trees?: number | null; /** A sibling outside the analysis's cells: terrain only. */ filler?: boolean }

export interface BoardCell {
  id: string; res: BoardRes; x: number; y: number;
  /** Residents per km2 on the cell's own area (hex-pop.json), when the place has it. */
  density?: number;
  /** A terrain-only cell that touches the city's limit (boundary.geojson): gray on the people's tray, not left off. */
  edge?: boolean;
  /** Children of resolution 9 that are analysis cells, and all of them (with the terrain-only siblings). */
  atoms: number; parts: number;
  pop: number;
  /** Population-weighted share of residents within 10 minutes of a park; null without residents. */
  sharePct: number | null;
  cls: 0 | 1 | 2 | null;
  /** Mean terrain height over the cell's parts that have one; null when none has. */
  elev: number | null;
  green: number | null; trees: number | null;
  /** No analysis cell in it: terrain only (neutral top). */
  filler: boolean;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The cells of one size from the atoms: residents summed, the share weighted by residents (an atom without residents
 *  has no share: null over wrong), the terrain averaged over the parts (equal areas). `centre` places a parent. A cell
 *  whose parent or centre cannot be found is left out and counted in `dropped`. */
export function aggregate(atoms: BoardAtom[], res: BoardRes, centre: (id: string) => XY | null): { cells: BoardCell[]; dropped: number } {
  const by = new Map<string, { pop: number; served: number; e: number; en: number; g: number; gn: number; t: number; tn: number; atoms: number; parts: number }>();
  let dropped = 0;
  for (const a of atoms) {
    const id = h3Parent(a.id, res);
    if (!id) { dropped += 1; continue; }
    let c = by.get(id);
    if (!c) by.set(id, c = { pop: 0, served: 0, e: 0, en: 0, g: 0, gn: 0, t: 0, tn: 0, atoms: 0, parts: 0 });
    c.parts += 1;
    if (fin(a.elev)) { c.e += a.elev; c.en += 1; }
    if (a.filler) continue;
    c.atoms += 1;
    const pop = fin(a.pop) && a.pop > 0 ? a.pop : 0;
    if (pop > 0 && fin(a.sharePct)) { c.pop += pop; c.served += (pop * Math.min(100, Math.max(0, a.sharePct))) / 100; }
    else if (pop > 0) c.pop += pop;
    if (fin(a.green)) { c.g += a.green; c.gn += 1; }
    if (fin(a.trees)) { c.t += a.trees; c.tn += 1; }
  }
  // Residents of atoms whose share is unknown would bias the cell's share: such a cell has no share at all.
  const unknown = new Set<string>();
  for (const a of atoms) if (!a.filler && fin(a.pop) && a.pop > 0 && !fin(a.sharePct)) { const id = h3Parent(a.id, res); if (id) unknown.add(id); }
  const cells: BoardCell[] = [];
  for (const [id, c] of by) {
    const at = centre(id);
    if (!at || !fin(at.x) || !fin(at.y)) { dropped += c.parts; continue; }
    const sharePct = c.pop > 0 && !unknown.has(id) ? (100 * c.served) / c.pop : null;
    cells.push({ id, res, x: at.x, y: at.y, atoms: c.atoms, parts: c.parts, pop: c.pop, sharePct, cls: classOf(sharePct), elev: c.en ? c.e / c.en : null, green: c.gn ? c.g / c.gn : null, trees: c.tn ? c.t : null, filler: c.atoms === 0 });
  }
  return { cells: cells.sort((a, b) => a.id.localeCompare(b.id)), dropped };
}

/** The whole grid: the atoms with their missing siblings added as terrain-only parts (so a parent is a whole hexagon
 *  at every size), the cells of the three sizes, each size's hexagon, and what was dropped. `elevAt` samples the
 *  terrain's mean in a hexagon (null when it cannot). */
export interface BoardGrid {
  atoms: BoardAtom[];
  cells: Record<BoardRes, BoardCell[]>;
  hex: Record<BoardRes, { radius: number; rot: number; d: number }>;
  dropped: number;
  /** Parents placed at their children's mean (no centre child and no measured offsets): approximate. */
  approx: number;
  /** The cells added to fill the holes inside the city's limit (`inside`); kept out of the bands and the maxima. */
  holes: Set<string>;
}

export function boardGrid(input: BoardAtom[], elevAt?: (x: number, y: number, radius: number, rot: number) => number | null, inside?: (x: number, y: number) => boolean): BoardGrid | null {
  const own = input.filter((a) => h3Resolution(a.id) === 9 && fin(a.x) && fin(a.y));
  let dropped = input.length - own.length;
  if (own.length < 2) return null;
  const lat9 = neighbourLattice(own);
  if (!lat9) return null;
  const pos9 = new Map<string, XY>(own.map((a) => [a.id, { x: a.x, y: a.y }]));
  const up8 = parentCentres(pos9, 8);
  const hex9 = { ...hexOf(lat9), d: lat9.d };
  // The missing siblings of every resolution 8 parent, where the digit's offset is known.
  const atoms: BoardAtom[] = [...own];
  for (const [parent, c] of up8.centres) {
    if (c.approx) continue;
    for (let d = 0; d <= 6; d++) {
      const id = h3Child(parent, d), o = up8.offsets[d];
      if (!id || !o || pos9.has(id)) continue;
      const x = c.x + o.x, y = c.y + o.y;
      atoms.push({ id, x, y, pop: 0, sharePct: null, elev: elevAt ? elevAt(x, y, hex9.radius, hex9.rot) : null, filler: true });
      pos9.set(id, { x, y });
    }
  }
  const pos8 = new Map<string, XY>([...up8.centres].map(([id, c]) => [id, { x: c.x, y: c.y }]));
  const up7 = parentCentres(pos8, 7);
  const lat8 = neighbourLattice([...pos8.values()]) ?? { d: lat9.d * Math.sqrt(7), angle: lat9.angle + APERTURE_TURN };
  const lat7 = neighbourLattice([...up7.centres.values()]) ?? { d: lat8.d * Math.sqrt(7), angle: lat8.angle - APERTURE_TURN };
  const hex8 = { ...hexOf(lat8), d: lat8.d }, hex7 = { ...hexOf(lat7), d: lat7.d };
  hex8.rot = nearRot(hex9.rot, hex8.rot); hex7.rot = nearRot(hex8.rot, hex7.rot);
  // With `inside` (the city's limit), the resolution 9 cells of the resolution 8 parents that hold no analysis cell at
  // all (a wood, Făget) are added as terrain-only parts where their centre lies inside the limit, so the board has no
  // hole within the city.
  const holes = new Set<string>();
  if (inside) {
    for (const [p7, c7] of up7.centres) {
      if (c7.approx) continue;
      for (let d8 = 0; d8 <= 6; d8++) {
        const id8 = h3Child(p7, d8), o7 = up7.offsets[d8];
        if (!id8 || !o7 || up8.centres.has(id8)) continue;
        const x8 = c7.x + o7.x, y8 = c7.y + o7.y;
        let added = 0;
        for (let d = 0; d <= 6; d++) {
          const id = h3Child(id8, d), o = up8.offsets[d];
          if (!id || !o || pos9.has(id)) continue;
          const x = x8 + o.x, y = y8 + o.y;
          if (!inside(x, y)) continue;
          atoms.push({ id, x, y, pop: 0, sharePct: null, elev: elevAt ? elevAt(x, y, hex9.radius, hex9.rot) : null, filler: true });
          pos9.set(id, { x, y }); holes.add(id); added += 1;
        }
        if (added) up8.centres.set(id8, { x: x8, y: y8, n: 0, approx: false });
      }
    }
  }
  const c9 = aggregate(atoms, 9, (id) => pos9.get(id) ?? null), c8 = aggregate(atoms, 8, (id) => up8.centres.get(id) ?? null), c7 = aggregate(atoms, 7, (id) => up7.centres.get(id) ?? null);
  dropped += c9.dropped;
  const approx = [...up8.centres.values(), ...up7.centres.values()].filter((c) => c.approx).length;
  return { atoms: atoms.sort((a, b) => a.id.localeCompare(b.id)), cells: { 9: c9.cells, 8: c8.cells, 7: c7.cells }, hex: { 9: hex9, 8: hex8, 7: hex7 }, dropped, approx, holes };
}

/** Seven points of a hexagon for a mean: its centre and six at 0.6 of the radius, between the vertices. */
export function samplePoints(x: number, y: number, radius: number, rot: number): XY[] {
  const out: XY[] = [{ x, y }];
  for (let i = 0; i < 6; i++) { const a = rot + Math.PI / 6 + (i * Math.PI) / 3; out.push({ x: x + 0.6 * radius * Math.cos(a), y: y + 0.6 * radius * Math.sin(a) }); }
  return out;
}

/** The mean of a sampler over a hexagon's seven points; null when fewer than four of them have a value. */
export function meanIn(sample: (x: number, y: number) => number | null, x: number, y: number, radius: number, rot: number): number | null {
  let s = 0, n = 0;
  for (const p of samplePoints(x, y, radius, rot)) { const v = sample(p.x, p.y); if (fin(v)) { s += v; n += 1; } }
  return n >= 4 ? s / n : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Quality tiers and the terrain-only apron.

export interface BoardTier { level: number; apron: number; pieces: number; clouds: number }
/** The caps per tier: terrain-only hexagons around the city, symbols at one size, clouds. */
export const BOARD_TIERS: Record<Exclude<HexBoardLook['quality'], 'auto'>, BoardTier> = {
  full: { level: 0, apron: 900, pieces: 4000, clouds: 8 },
  balanced: { level: 1, apron: 450, pieces: 1500, clouds: 5 },
  light: { level: 2, apron: 150, pieces: 400, clouds: 0 },
  minimal: { level: 3, apron: 0, pieces: 0, clouds: 0 },
};
/** The tier a look runs at: its own, or under 'auto' the map's quality level (0 full .. 3 minimal). */
export function boardTier(quality: HexBoardLook['quality'], mapLevel = 0): BoardTier {
  if (quality !== 'auto') return BOARD_TIERS[quality];
  const l = Math.min(3, Math.max(0, Math.round(mapLevel)));
  return Object.values(BOARD_TIERS).find((t) => t.level === l)!;
}

export interface ApronCell { x: number; y: number; elev: number | null; /** Hidden at these sizes: its centre is inside a city cell of that size. */ under: BoardRes[] }

/** Terrain-only hexagons on the resolution 8 lattice, from the city's cells out to `apronM` metres beyond their
 *  bounding box, nearest first, at most `cap`. They are a continuation of the lattice, not H3 cells with ids. */
export function apronCells(grid: BoardGrid, apronM: number, cap: number, elevAt?: (x: number, y: number, radius: number, rot: number) => number | null, res: 8 | 9 = 8): ApronCell[] {
  const city = grid.cells[res];
  if (!city.length || !(cap > 0) || !(apronM > 0)) return [];
  const { d, radius, rot } = grid.hex[res];
  const ang = rot - Math.PI / 6;
  const a = { x: d * Math.cos(ang), y: d * Math.sin(ang) }, b = { x: d * Math.cos(ang + Math.PI / 3), y: d * Math.sin(ang + Math.PI / 3) };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, mx = 0, my = 0;
  for (const c of city) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); mx += c.x; my += c.y; }
  mx /= city.length; my /= city.length;
  x0 -= apronM; x1 += apronM; y0 -= apronM; y1 += apronM;
  const o = city[0];
  const span = Math.ceil((Math.hypot(x1 - x0, y1 - y0) / d) * 1.2) + 2;
  // Taken: a city cell of the same size within half a step.
  const bucket = new Map<string, XY[]>(), key = (x: number, y: number) => `${Math.floor(x / d)}|${Math.floor(y / d)}`;
  for (const c of city) { const k = key(c.x, c.y); (bucket.get(k) ?? bucket.set(k, []).get(k)!).push(c); }
  const taken = (x: number, y: number) => {
    const bx = Math.floor(x / d), by = Math.floor(y / d);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of bucket.get(`${bx + i}|${by + j}`) ?? []) if (Math.hypot(c.x - x, c.y - y) < 0.5 * d) return true;
    return false;
  };
  const out: (ApronCell & { far: number })[] = [];
  for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
    const x = o.x + i * a.x + j * b.x, y = o.y + i * a.y + j * b.y;
    if (x < x0 || x > x1 || y < y0 || y > y1 || taken(x, y)) continue;
    out.push({ x, y, elev: null, under: [], far: Math.hypot(x - mx, y - my) });
  }
  out.sort((p, q) => p.far - q.far || p.x - q.x || p.y - q.y);
  const h7 = grid.hex[7], h8 = grid.hex[8];
  return out.slice(0, Math.floor(cap)).map(({ far: _far, ...c }) => ({
    ...c,
    elev: elevAt ? elevAt(c.x, c.y, radius, rot) : null,
    under: [
      ...(res === 9 && grid.cells[8].some((k) => inHex(c.x - k.x, c.y - k.y, h8.radius, h8.rot)) ? [8 as BoardRes] : []),
      ...(grid.cells[7].some((k) => inHex(c.x - k.x, c.y - k.y, h7.radius, h7.rot)) ? [7 as BoardRes] : []),
    ],
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// Heights.

/** The lowest terrain height of the board (m): the level the prisms stand on. Null when no cell has a height. */
export function boardBase(grid: BoardGrid, apron: ApronCell[] = []): number | null {
  let min = Infinity;
  for (const a of grid.atoms) if (fin(a.elev)) min = Math.min(min, a.elev);
  for (const a of apron) if (fin(a.elev)) min = Math.min(min, a.elev);
  return Number.isFinite(min) ? min : null;
}

/** A prism's height over the map's plane (m). Terrain: (mean height - the board's base) x the exaggeration, over the
 *  plinth; a cell with no terrain height stands at the plinth alone (flat, not guessed). Residents: residents per km2
 *  on the day's own scale (core/park-access.ts heightM, the same at every size), over the plinth. */
export function prismHeight(c: { res?: BoardRes; pop?: number; elev: number | null; filler?: boolean; density?: number }, look: Pick<HexBoardLook, 'heightMode' | 'exaggeration' | 'plinth'> & { residentsGain?: number }, base: number | null): number {
  if (look.heightMode === 'residents') {
    // The cell's own area when the place has it (hex-pop.json), else the resolution's mean.
    const density = c.res && !c.filler && fin(c.pop) && c.pop > 0 ? (fin(c.density) ? c.density : c.pop / AREA_KM2[c.res as Res]) : null;
    return look.plinth + (heightM(density) ?? 0) * (look.residentsGain ?? 1);
  }
  if (!fin(c.elev) || base === null) return look.plinth;
  return look.plinth + Math.max(0, c.elev - base) * look.exaggeration;
}

/** "relief x3.0" for the frame's scales line (the app's rule, core/time-scale.ts): only in the terrain mode. */
export function boardScale(look: Pick<HexBoardLook, 'enabled' | 'heightMode' | 'exaggeration'>, lang: Lang): string | null {
  return look.enabled && look.heightMode === 'terrain' ? reliefScale(look.exaggeration, lang) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Colors: the top face is data, everything else is neutral.

/** A cell without residents (no share to show): dark gray stripes over the neutral tone on the board (a solid gray on
 *  the flat map), never a ramp color. */
export const NO_DATA_COLOR = '#55504a';
/** The symbols: dark neutral tones, told apart by shape (buildings one color). The clouds (off by default) are white. */
export const PIECE_COLORS = { tree: '#4a4032', house: '#2e2820', cloud: '#ffffff' } as const;
/** The light on the sides: from this share of the tone (in shadow) to the tone itself. */
export const SIDE_SHADE = [0.76, 1] as const;
/** The thin outline inside a top face: the neutral tone at this share. */
export const RIM_SHADE = 0.8;

/** The top face of a cell: its class's color (the day's own three, Okabe-Ito); the neutral tone with `hatch` (stripes
 *  of the no-data gray) for a city cell without residents; the plain neutral tone for terrain only. */
export function topColor(c: Pick<BoardCell, 'cls' | 'filler'>, sideColor: string): { color: string; hatch: boolean } {
  if (c.filler) return { color: sideColor, hatch: false };
  if (c.cls === null) return { color: sideColor, hatch: true };
  return { color: CLASS_COLORS[c.cls], hatch: false };
}

// ---------------------------------------------------------------------------------------------------------------
// Time: the rise from the flat map and the one transition between sizes.

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export interface BoardPhase {
  /** Seconds on the rise's clock (a large number = standing). */
  riseT: number;
  /** The size shown first and the one shown last; equal when nothing changes. */
  from: BoardRes; to: BoardRes;
  /** 0 = at `from`, 1 = at `to`. */
  k: number;
  /** True under reduced motion: nothing moves, `from` fades out as `to` fades in over the same window. */
  crossfade: boolean;  /** Seconds into the step (the snow's clock). */
  u?: number;
  /** The style fade, 0..1 (smoothstep), when the look asks for one. */
  fade?: number;
  /** Under reduced motion: every move at its end. */
  still?: boolean;
}

/** The board `u` seconds into its step. Reduced motion: the board stands at once, the sizes crossfade. */
export function boardPhase(look: HexBoardLook, u: number, reduced = false): BoardPhase {
  const to = look.resolution as BoardRes, from = (look.from && look.from !== look.resolution ? look.from : look.resolution) as BoardRes;
  const t = from === to ? 1 : look.transition > 0 ? clamp01((u - look.transitionAt) / look.transition) : u >= look.transitionAt ? 1 : 0;
  const k = reduced ? t : t * t * t * (t * (6 * t - 15) + 10);
  const riseT = look.rise > 0 && !reduced ? u - look.riseAt : 1e6;
  // Under reduced motion the fade does not play: the end state from its start on.
  const f = look.fadeTo === 'none' ? 0 : reduced ? (u >= look.fadeAt ? 1 : 0) : look.fade > 0 ? clamp01((u - look.fadeAt) / look.fade) : u >= look.fadeAt ? 1 : 0;
  return { riseT, from, to, k, crossfade: reduced && from !== to, u: reduced ? 0 : u, fade: f * f * (3 - 2 * f), still: reduced };
}

/** When the board's own motion ends (s into the step): the live clock stops then. */
export const boardEnd = (look: HexBoardLook) => Math.max(look.rise > 0 ? look.riseAt + look.rise : 0, look.from && look.from !== look.resolution ? look.transitionAt + look.transition : 0, look.fadeTo !== 'none' ? look.fadeAt + look.fade : 0, look.snow ? 3600 : 0);

/** When each cell starts to rise (s on the rise's clock): outward from the cells' middle, the last one done at `rise`. */
export function riseDelays(cells: XY[], look: Pick<HexBoardLook, 'rise' | 'cellRise'>): number[] {
  if (!cells.length || !(look.rise > 0)) return cells.map(() => 0);
  const mx = cells.reduce((a, c) => a + c.x, 0) / cells.length, my = cells.reduce((a, c) => a + c.y, 0) / cells.length;
  const order = cells.map((c, i) => ({ i, far: Math.hypot(c.x - mx, c.y - my) })).sort((a, b) => a.far - b.far || a.i - b.i);
  const span = Math.max(0, look.rise - look.cellRise), out = new Array<number>(cells.length).fill(0);
  order.forEach((o, rank) => { out[o.i] = cells.length > 1 ? (rank / (cells.length - 1)) * span : 0; });
  return out;
}

/** How far a cell has risen (0..1) at `riseT`: the shader's formula (ease-out cubic). */
export function riseK(riseT: number, delay: number, cellRise: number): number {
  const u = cellRise > 0 ? clamp01((riseT - delay) / cellRise) : riseT >= delay ? 1 : 0;
  return 1 - (1 - u) ** 3;
}

// ---------------------------------------------------------------------------------------------------------------
// The symbols: trees and houses, deterministic from the cell id.

/** FNV-1a of a text, 32 bits. */
export function hashId(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** A small generator seeded by a hash (mulberry32): the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const PIECES = {
  /** A cell is "green" from this share of its area in a mapped park, or this many mapped trees per 0.11 km2. */
  greenShare: 0.3, treesPerAtom: 20,
  /** At most this many symbols on a cell, and a symbol's footprint radius as a share of the cell's radius. */
  perCell: 4, footprint: 0.16,
  /** Residents per km2 at which a cell carries its third house (the day's full-height density). */
  houseFull: 40000,
};

export interface Piece { kind: 'tree' | 'house' | 'stone' | 'mast' | 'bankstone'; cell: string; /** -1: at every size (the apron's). */ res: BoardRes | -1; x: number; y: number; /** Footprint radius (m) and height (m). */ r: number; h: number; turn: number }

/** The symbols of one size's cells. Trees on cells with a mapped park over `greenShare` of them or many mapped trees;
 *  houses on cells with residents, one to three by residents per km2. Each sits on one of seven slots of its cell
 *  (the centre and six around it), picked by the cell id's hash, so nothing overlaps and nothing changes between runs.
 *  Over `cap`, the cells kept are the ones with the lowest hash (stable, not by value). */
export function boardPieces(cells: BoardCell[], hex: { radius: number; rot: number }, cap: number): Piece[] {
  if (!(cap > 0)) return [];
  const all: (Piece & { rank: number })[] = [];
  for (const c of cells) {
    if (c.filler) continue;
    const rnd = seeded(hashId(c.id));
    const perAtom = c.atoms > 0 && fin(c.trees) ? c.trees / c.atoms : 0;
    const green = (fin(c.green) && c.green >= PIECES.greenShare) || perAtom >= PIECES.treesPerAtom;
    const trees = green ? Math.min(3, 1 + Math.floor(Math.max(fin(c.green) ? c.green : 0, Math.min(1, perAtom / (3 * PIECES.treesPerAtom))) * 3)) : 0;
    const density = c.pop > 0 ? c.pop / AREA_KM2[c.res as Res] : 0;
    const houses = c.pop > 0 ? Math.min(3, 1 + Math.floor((3 * density) / PIECES.houseFull)) : 0;
    const kinds: Piece['kind'][] = [...Array<Piece['kind']>(trees).fill('tree'), ...Array<Piece['kind']>(houses).fill('house')];
    // The seven slots in an order shuffled by the cell's own numbers.
    const slots = [0, 1, 2, 3, 4, 5, 6].map((s) => ({ s, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.s);
    const rank = hashId(`${c.id}|rank`);
    // Houses first when the cell is over its limit: residents are the day's subject.
    const picked = kinds.sort((a, b) => (a === b ? 0 : a === 'house' ? -1 : 1)).slice(0, PIECES.perCell);
    picked.forEach((kind, i) => {
      const s = slots[i];
      const a = hex.rot + Math.PI / 6 + ((s - 1) * Math.PI) / 3, off = s === 0 ? 0 : 0.5 * hex.radius;
      const size = 0.75 + 0.25 * rnd();
      const r = PIECES.footprint * hex.radius * size;
      all.push({ kind, cell: c.id, res: c.res, x: c.x + off * Math.cos(a), y: c.y + off * Math.sin(a), r, h: kind === 'tree' ? r * 3.2 : r * (1.1 + 0.9 * Math.min(1, density / PIECES.houseFull)), turn: rnd() * Math.PI * 2, rank });
    });
  }
  if (all.length <= cap) return all.map(({ rank: _r, ...p }) => p);
  const order = [...new Set(all.map((p) => p.cell))].sort((a, b) => hashId(`${a}|rank`) - hashId(`${b}|rank`) || a.localeCompare(b));
  const keep = new Set<string>();
  let n = 0;
  for (const id of order) { const k = all.filter((p) => p.cell === id).length; if (n + k > cap) break; keep.add(id); n += k; }
  return all.filter((p) => keep.has(p.cell)).map(({ rank: _r, ...p }) => p);
}

/** A place for the style day's symbols: a city cell of one size, or an apron hexagon (res -1). */
export interface StyleSite { id: string; res: BoardRes | -1; x: number; y: number; radius: number; rot: number; wood: number | null; band: number; water: boolean; pop: number; areaKm2: number }

/** The style day's symbols: trees on cells mostly wood (one to three by the wood's share), stones on the stone band
 *  (one or two), houses on cells with residents (one to three by density, as the board's first day); never on water.
 *  Deterministic from the id; over `cap`, the lowest hashes are kept. */
export function stylePieces(sites: StyleSite[], look: Pick<HexBoardLook, 'forest' | 'stones' | 'pieces'>, cap: number): Piece[] {
  if (!(cap > 0)) return [];
  const all: (Piece & { rank: number })[] = [];
  for (const c of sites) {
    if (c.water) continue;
    const rnd = seeded(hashId(`${c.id}|style`));
    const kinds: Piece['kind'][] = [];
    if (look.pieces && c.pop > 0) { const density = c.pop / c.areaKm2; kinds.push(...Array<Piece['kind']>(Math.min(3, 1 + Math.floor((3 * density) / PIECES.houseFull))).fill('house')); }
    if (look.forest && fin(c.wood) && c.wood >= PIECES.greenShare) kinds.push(...Array<Piece['kind']>(Math.min(3, 1 + Math.floor(c.wood * 3))).fill('tree'));
    if (look.stones && c.band === 4) kinds.push(...Array<Piece['kind']>(1 + Math.floor(rnd() * 2)).fill('stone'));
    if (!kinds.length) continue;
    const slots = [0, 1, 2, 3, 4, 5, 6].map((s) => ({ s, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.s);
    const rank = hashId(`${c.id}|rank`);
    kinds.slice(0, PIECES.perCell).forEach((kind, i) => {
      const s = slots[i];
      const a = c.rot + Math.PI / 6 + ((s - 1) * Math.PI) / 3, off = s === 0 ? 0 : 0.5 * c.radius;
      const size = 0.75 + 0.25 * rnd();
      const r = PIECES.footprint * c.radius * size * (kind === 'stone' ? 0.7 : 1);
      all.push({ kind, cell: c.id, res: c.res, x: c.x + off * Math.cos(a), y: c.y + off * Math.sin(a), r, h: kind === 'tree' ? r * 3.2 : kind === 'stone' ? r * 0.8 : r * 1.4, turn: rnd() * Math.PI * 2, rank });
    });
  }
  if (all.length <= cap) return all.map(({ rank: _r, ...p }) => p);
  return all.sort((a, b) => a.rank - b.rank).slice(0, Math.floor(cap)).map(({ rank: _r, ...p }) => p);
}

/** The largest share of a top face the symbols may cover (perCell discs of the footprint over the hexagon's area). */
export const maxPieceCover = () => (PIECES.perCell * Math.PI * PIECES.footprint ** 2) / ((3 * Math.sqrt(3)) / 2);

/** Still clouds over the board, from a seed; none unless asked. */
export function boardClouds(seed: string, n: number, box: { x0: number; x1: number; y0: number; y1: number; top: number }): { x: number; y: number; z: number; r: number; turn: number }[] {
  const rnd = seeded(hashId(`${seed}|clouds`));
  return Array.from({ length: Math.max(0, Math.floor(n)) }, () => ({ x: box.x0 + rnd() * (box.x1 - box.x0), y: box.y0 + rnd() * (box.y1 - box.y0), z: box.top * (1.6 + 0.8 * rnd()), r: 260 + 240 * rnd(), turn: rnd() * Math.PI * 2 }));
}

// ---------------------------------------------------------------------------------------------------------------
// The instances the layer draws: every part at the size the step starts from and at the size it ends on.

export interface PrismState { x: number; y: number; radius: number; rot: number; height: number; color: string; hatch: boolean; hidden: boolean; /** Texture layer of the top and sides (LOWPOLY_LAYERS), -1 none. */ layer?: number; /** Only the top's outline (a cell with no value). */ outline?: boolean; /** Drawn as seen under the tray's water (a cell with no value). */ wet?: boolean }
export interface PrismInstance { id: string; from: PrismState; to: PrismState; delay: number; kind: 'city' | 'terrain' }

/** One prism per resolution 9 part (so seven of them become their parent, exactly coincident, at a coarser size) and
 *  one per apron hexagon. Heights, colors and places at both ends of the transition; the delays of the rise. */
export function boardInstances(grid: BoardGrid, apron: ApronCell[], look: HexBoardLook, from: BoardRes, to: BoardRes): PrismInstance[] {
  const base = boardBase(grid, apron);
  const stateOf = (res: BoardRes) => {
    const m = new Map<string, PrismState>(), h = grid.hex[res];
    for (const c of grid.cells[res]) m.set(c.id, { x: c.x, y: c.y, radius: h.radius, rot: h.rot, height: prismHeight(c, look, base), ...topColor(c, look.sideColor), hidden: false });
    return m;
  };
  const sa = stateOf(from), sb = from === to ? sa : stateOf(to);
  const startCells = grid.cells[from], delays = riseDelays(startCells, look), delayOf = new Map(startCells.map((c, i) => [c.id, delays[i]]));
  const out: PrismInstance[] = [];
  for (const a of grid.atoms) {
    const ia = h3Parent(a.id, from), ib = h3Parent(a.id, to);
    const A = ia ? sa.get(ia) : undefined, B = ib ? sb.get(ib) : undefined;
    if (!A || !B) continue;
    out.push({ id: a.id, from: A, to: { ...B, rot: nearRot(A.rot, B.rot) }, delay: delayOf.get(ia!) ?? 0, kind: 'city' });
  }
  const h8 = grid.hex[look.apronRes as BoardRes], last = Math.max(0, look.rise - look.cellRise);
  apron.forEach((c, i) => {
    const s: PrismState = { x: c.x, y: c.y, radius: h8.radius, rot: h8.rot, height: prismHeight({ elev: c.elev, filler: true }, { ...look, heightMode: look.heightMode }, base), color: look.sideColor, hatch: false, hidden: false };
    // In the residents mode the terrain-only hexagons lie flat at the plinth: they carry no residents.
    out.push({ id: `apron-${i}`, from: { ...s, hidden: c.under.includes(from) }, to: { ...s, hidden: c.under.includes(to) }, delay: look.rise > 0 ? last : 0, kind: 'terrain' });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The table, the legend, the caption.

export interface BoardRow { id: string; res: number; pop: number; share_pct: number | null; class: string | null; elev_m: number | null; height_m: number; parts: number }

/** The cells of one size as rows (the accessible alternative): residents, share, class, mean terrain height and the
 *  prism's drawn height. Terrain-only parts are left out: they are not cells of the analysis. Densest first. */
export function boardRows(grid: BoardGrid, apron: ApronCell[], look: HexBoardLook, res: BoardRes, lang: Lang): BoardRow[] {
  const base = boardBase(grid, apron);
  return grid.cells[res].filter((c) => !c.filler).map((c) => ({
    id: c.id, res, pop: Math.round(c.pop), share_pct: c.sharePct === null ? null : Math.round(c.sharePct * 10) / 10,
    class: c.cls === null ? null : CLASS_LABEL[lang][c.cls], elev_m: c.elev === null ? null : Math.round(c.elev), height_m: Math.round(prismHeight(c, look, base)), parts: c.atoms,
  })).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
}

let table: { res: BoardRes; rows: Record<Lang, BoardRow[]>; exaggeration: number; heightMode: HexBoardLook['heightMode']; /** The class colors the board shows. */ palette?: HexBoardLook['classPalette'] } | null = null;
/** The board now on the map, for the module's list view (set by map/hex-board.ts, null when the board is off). */
export function setBoardTable(t: typeof table) { table = t; }
export const boardTable = () => table;

export interface BoardLegendRow { label: Record<Lang, string>; color: string; shape: 'hex' | 'hex-hatch' | 'tree' | 'house' | 'side' }

export function boardLegend(look: Pick<HexBoardLook, 'heightMode' | 'exaggeration' | 'sideColor' | 'pieces'>): BoardLegendRow[] {
  const cuts = ['< 25%', '25-75%', '>= 75%'], cutsRo = ['< 25 %', '25-75 %', '>= 75 %'];
  const rows: BoardLegendRow[] = ([2, 1, 0] as const).map((k) => ({
    label: {
      en: `Top face: ${CLASS_LABEL.en[k]} (${cuts[k]} of the cell's residents within 10 minutes' walk of a park), estimated`,
      ro: `Fața de sus: ${['în mare parte neservite', 'mixte', 'în mare parte servite'][k]} (${cutsRo[k]} dintre locuitorii celulei la cel mult 10 minute pe jos de un parc), estimat`,
    },
    color: CLASS_COLORS[k], shape: 'hex' as const,
  }));
  rows.push({ label: { en: 'Hatched: no residents in the cell, so no share', ro: 'Hașurat: niciun locuitor în celulă, deci niciun procent' }, color: NO_DATA_COLOR, shape: 'hex-hatch' });
  const ex = look.exaggeration.toFixed(1);
  rows.push(look.heightMode === 'terrain'
    ? { label: { en: `Height: the terrain's mean in the cell, x${ex} (measured terrain, drawn taller); plain hexagons are terrain only`, ro: `Înălțimea: media terenului în celulă, x${ex.replace('.', ',')} (teren măsurat, desenat mai înalt); hexagoanele simple sunt doar teren` }, color: look.sideColor, shape: 'side' }
    : { label: { en: 'Height: residents per km2, estimated (the same scale at every cell size)', ro: 'Înălțimea: locuitori pe km2, estimat (aceeași scară la orice mărime de celulă)' }, color: look.sideColor, shape: 'side' });
  if (look.pieces) {
    rows.push({ label: { en: 'Tree, drawn: a symbol on cells with a mapped park or many mapped trees (OpenStreetMap), not a tree count', ro: 'Copac, desenat: un simbol pe celulele cu parc cartat sau cu mulți copaci cartați (OpenStreetMap), nu un număr de copaci' }, color: PIECE_COLORS.tree, shape: 'tree' });
    rows.push({ label: { en: 'House, drawn: a symbol on cells with residents, one to three by residents per km2 (estimated), not a building', ro: 'Casă, desenată: un simbol pe celulele cu locuitori, una până la trei după locuitori pe km2 (estimat), nu o clădire' }, color: PIECE_COLORS.house, shape: 'house' });
  }
  return rows;
}

/** The caption under the board: the honest sentence of the day (core/maup-caption.ts, from the sensitivity table; null
 *  when the table is incomplete) and the note that says what is drawn. */
export function boardCaption(sizes: SizeSens[] | null, look: Pick<HexBoardLook, 'heightMode' | 'exaggeration' | 'pieces'>, lang: Lang): { maup: string | null; note: string } {
  const ex = look.exaggeration.toFixed(1);
  const height = look.heightMode === 'terrain'
    ? (lang === 'ro' ? `Înălțimea prismelor este terenul, exagerat de ${ex.replace('.', ',')} ori` : `The prisms' height is the terrain, exaggerated ${ex} times`)
    : (lang === 'ro' ? 'Înălțimea prismelor este numărul estimat de locuitori pe km2' : 'The prisms\' height is the estimated residents per km2');
  const sym = look.pieces ? (lang === 'ro' ? '; copacii și casele sunt simboluri desenate, nu obiecte cartate' : '; the trees and houses are drawn symbols, not mapped objects') : '';
  const model = lang === 'ro' ? '. Locuitorii sunt un model (GHS-POP), drumul pe jos la fel.' : '. Residents are a model (GHS-POP), and so is the walk.';
  return { maup: maupCaption(sizes, lang), note: `${height}${sym}${model}` };
}

// ---------------------------------------------------------------------------------------------------------------
// The clip's clock (as the density relief's): the Play preview and the export set the step's seconds frame by frame.

let clock: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the board's step (null: no clip is driving it, the map runs its own clock from the step's arrival). */
export function setHexBoardClock(u: number | null) { if (u === clock) return; clock = u; if (u !== null) listener?.(u); }
export const hexBoardClock = () => clock;
export function onHexBoardClock(fn: ((u: number) => void) | null) { listener = fn; }
