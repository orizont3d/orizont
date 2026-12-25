// The Three.js layer (three/section-block-layer.ts) only draws what is computed here. Nothing about rock or depth is
// drawn: the face is one neutral fill (a frame, not geology) and the tube sits at the surface height, its depth not
// known.
import { sectionPlane, signedDistance, type P2, type Plane } from './section-plane';
import { crossedPiece, pointAlong, stretch, type CanalRoute } from './canal';
import { fmtNum } from '@orizont3d/data/manifest';
import { fromMetres, toMetres, type LngLat } from '@orizont3d/core/geo-metres';

export { fromMetres, toMetres, type LngLat };

export interface SectionBlockLook {
  enabled: boolean;
  /** The cut line (lng / lat), north to south keeps the east side: the camera looks from the west. */
  line: [LngLat, LngLat];
  /** How far the block reaches to the kept side, metres, and the grid's cells along and across. */
  width: number; cols: number; rows: number;
  /** The block's floor below its lowest ground, metres: a frame, not a depth of anything. */
  floor: number;
  /** Vertical exaggeration, said on the map (exaggerationNote). */
  exag: number;
  /** The covered stretch to draw as a tube (lng / lat points, west to east); empty: from the manifest's piece the line crosses. */
  tube: LngLat[]; tubeRadius: number;
  /** Pulses along the tube: how many at once, a full run in seconds, their width (share of the length). */
  pulses: { count: number; seconds: number; width: number; color: string;
    /** The whole route: metres between two pulses and their speed (m/s), so they keep one spacing and one speed
     *  whatever the tube's length; 0 (the default): `count` and `seconds` over the tube as before. */
    spacing: number; speed: number };
  /** The block dissolves into the flat profile: from `at` seconds into the step, over `seconds`. */
  dissolve: { at: number; seconds: number };
  face: string; ground: string;
  /** The tube along the canal's whole mapped route (canal.geojson), not only the covered stretch, and not cut by the plane. */
  whole: boolean;
  /** The ground block and its cut face drawn (off: the tube alone, on the map's own ground). */
  block: boolean;
  /** The open stretches of the whole route against the covered ones: their radius (share of the tube's) and
   *  how much lighter they are drawn (0..1). */
  open: { radius: number; lighten: number };
  /** The boxed labels and the notes in the clip's frame (the covered stretch's length, Intake, Outfall, the
   *  vertical exaggeration, "schematic, not to scale"), every figure from the manifest. */
  labels: boolean;
  /** The tube turns into a flat schematic in place (the block's solids going), from `at` seconds into the step,
   *  over `seconds` (0: never); the dissolve above then takes the schematic away as the flat profile comes. */
  schematic: { at: number; seconds: number };
}

export const SECTION_BLOCK: SectionBlockLook = {
  enabled: false,
  line: [[23.594, 46.781], [23.594, 46.766]],
  width: 500, cols: 120, rows: 36, floor: 40, exag: 4,
  tube: [], tubeRadius: 5,
  pulses: { count: 5, seconds: 14, width: 0.03, color: '#5cc8ff', spacing: 0, speed: 0 },
  dissolve: { at: 6, seconds: 2.5 },
  face: '#8a7767', ground: '#cdd3d6',
  whole: false, block: true, open: { radius: 0.55, lighten: 0.4 }, labels: false,
  schematic: { at: 3, seconds: 0 },
};

/** The cut as a plane in metres around the line's first end; null for a line of no length. */
export function cutPlane(look: Pick<SectionBlockLook, 'line'>): Plane | null {
  const [a, b] = look.line;
  return sectionPlane([0, 0], toMetres(a, b));
}

/** THREE.Plane's normal and constant (n . p + c >= 0 is kept) for the plane, in metres around the line's first end. */
export const clipPlaneOf = (pl: Plane): { normal: [number, number, number]; constant: number } => ({ normal: [pl.normal[0], pl.normal[1], 0], constant: -(pl.normal[0] * pl.a[0] + pl.normal[1] * pl.a[1]) });

/** The lng / lat of every grid node, row-major: `rows + 1` rows from the cut line to `width` metres on the kept side, each
 *  `cols + 1` nodes from the line's first end to its second. The terrain's heights are asked at these. */
export function gridLngLat(look: Pick<SectionBlockLook, 'line' | 'width' | 'cols' | 'rows'>): LngLat[] {
  const pl = cutPlane(look);
  if (!pl) return [];
  const o = look.line[0], out: LngLat[] = [];
  for (let r = 0; r <= look.rows; r++) for (let c = 0; c <= look.cols; c++) {
    const s = (pl.length * c) / look.cols, w = (look.width * r) / look.rows;
    out.push(fromMetres(o, [pl.dir[0] * s + pl.normal[0] * w, pl.dir[1] * s + pl.normal[1] * w]));
  }
  return out;
}

/** Metres along a polyline of lng / lat points (flat earth), cumulative from 0. */
export function alongMetres(points: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) { const [x, y] = toMetres(points[i - 1], points[i]); out.push(out[i - 1] + Math.hypot(x, y)); }
  return out;
}

export interface Mesh { positions: number[]; indices: number[] }

/** The ground's surface as a mesh: `heights` (metres, null where the terrain did not answer: taken as the lowest known)
 *  at the grid's nodes, in the layer's local metres (`local` turns a lng / lat into them), z = height x exag. */
export function groundMesh(look: Pick<SectionBlockLook, 'line' | 'width' | 'cols' | 'rows' | 'exag'>, heights: (number | null)[], local: (p: LngLat) => P2): Mesh {
  const nodes = gridLngLat(look), known = heights.filter((h): h is number => h !== null), low = known.length ? Math.min(...known) : 0;
  const positions: number[] = [];
  nodes.forEach((p, i) => { const [x, y] = local(p); positions.push(x, y, (heights[i] ?? low) * look.exag); });
  const indices: number[] = [], W = look.cols + 1;
  for (let r = 0; r < look.rows; r++) for (let c = 0; c < look.cols; c++) { const a = r * W + c; indices.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  return { positions, indices };
}

/** The cut face: a ribbon along the line (the grid's first row), from the ground down to the floor (the block's lowest
 *  ground minus `floor`), neutral, two vertices per node (top, bottom). The face is a frame, not rock. */
export function faceMesh(look: Pick<SectionBlockLook, 'line' | 'cols' | 'floor' | 'exag' | 'width' | 'rows'>, heights: (number | null)[], local: (p: LngLat) => P2): Mesh & { floorZ: number } {
  const nodes = gridLngLat(look).slice(0, look.cols + 1), known = heights.slice(0, look.cols + 1).filter((h): h is number => h !== null);
  const low = known.length ? Math.min(...known) : 0, floorZ = (low - look.floor) * look.exag;
  const positions: number[] = [], indices: number[] = [];
  nodes.forEach((p, i) => { const [x, y] = local(p); positions.push(x, y, (heights[i] ?? low) * look.exag, x, y, floorZ); });
  for (let i = 0; i < nodes.length - 1; i++) { const a = i * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return { positions, indices, floorZ };
}

/** Where a polyline (lng / lat) crosses the cut line: the first crossing's point and its distance along the line (m);
 *  null when it does not cross. The tube's cap (a ring in the plane) is drawn there. */
export function crossing(look: Pick<SectionBlockLook, 'line'>, path: LngLat[]): { point: LngLat; along: number } | null {
  const pl = cutPlane(look);
  if (!pl) return null;
  const o = look.line[0], m = path.map((p) => toMetres(o, p));
  for (let i = 0; i + 1 < m.length; i++) {
    const da = signedDistance(pl, m[i]), db = signedDistance(pl, m[i + 1]);
    if ((da > 0) === (db > 0) || da === db) continue;
    const k = da / (da - db), p: P2 = [m[i][0] + (m[i + 1][0] - m[i][0]) * k, m[i][1] + (m[i + 1][1] - m[i][1]) * k];
    const along = p[0] * pl.dir[0] + p[1] * pl.dir[1];
    if (along < 0 || along > pl.length) return null;
    return { point: fromMetres(o, p), along };
  }
  return null;
}

/** The light along the water: the intensity at `u` (0 the west end, 1 the east end) at `t` seconds, Gaussian bumps
 *  `count` to the tube, moving west to east, the way the water flows; still (reduced motion) at t = 0. */
export function pulseAt(u: number, t: number, look: Pick<SectionBlockLook, 'pulses'>): number {
  const { count, seconds, width } = look.pulses;
  const phase = u * count - (t / seconds) * count, f = phase - Math.floor(phase), d = Math.min(f, 1 - f) / count;
  return Math.exp(-(d * d) / (2 * width * width));
}

/** The block's opacity at `t` seconds into the step: 1, then falling to 0 as it dissolves into the flat profile (smooth);
 *  reduced motion: the dissolved state at once is NOT used (the block stays: nothing moves), so 1. */
export function blockOpacity(t: number, reduced: boolean, look: Pick<SectionBlockLook, 'dissolve'>): number {
  if (reduced || look.dissolve.seconds <= 0) return 1;
  const x = Math.min(1, Math.max(0, (t - look.dissolve.at) / look.dissolve.seconds));
  return 1 - x * x * (3 - 2 * x);
}

/** The vertical exaggeration as the map says it ("vertical exaggeration x4"). */
export const exaggerationNote = (look: Pick<SectionBlockLook, 'exag'>, lang: 'en' | 'ro') => (lang === 'ro' ? `exagerare verticală x${look.exag}` : `vertical exaggeration x${look.exag}`);

export interface BlockLabel { id: string; at: LngLat; text: string }

/** The boxed labels' texts (lake style: a name and a height): the heights are read from the profile at the labels'
 *  points (surface model, rounded to a metre), never typed; a point with no height gets no label ("null over wrong"). */
export function blockLabels(points: { id: string; name: Record<'en' | 'ro', string>; at: LngLat; height: number | null }[], lang: 'en' | 'ro'): BlockLabel[] {
  return points.filter((p) => p.height !== null && Number.isFinite(p.height)).map((p) => ({ id: p.id, at: p.at, text: `${p.name[lang]} ${Math.round(p.height as number)} m` }));
}

// ---------------------------------------------------------------------------------------------------------------
// The continuous tube along the whole route, the schematic in place, the labels and the profile from the manifest.

/** The tube's path for a look: the whole mapped route (`whole`), the step's own points (`tube`), or the covered stretch
 *  the cut line crosses; with the covered stretches as metres along that path. Null when there is none to draw. */
export function tubePath(look: Pick<SectionBlockLook, 'whole' | 'tube' | 'line'>, route: CanalRoute | null): { points: LngLat[]; hidden: [number, number][] } | null {
  if (look.whole) return route && route.points.length > 1 ? { points: route.points, hidden: route.hidden } : null;
  if (look.tube.length > 1) return { points: look.tube, hidden: [[0, Infinity]] };
  const i = route ? crossedPiece(route, look.line) : -1;
  return i >= 0 ? { points: stretch(route!, route!.hidden[i][0], route!.hidden[i][1]), hidden: [[0, Infinity]] } : null;
}

/** The pulses' count, run and width for a tube `length` metres long, in the terms pulseAt and the shader take. With a
 *  `spacing` and a `speed` the pulses stand that many metres apart and move that fast on any length (their width the
 *  same share of a spacing as `width` is of the default tube's `count` spacings); without, the look's own numbers. */
export function pulseTiming(length: number, look: Pick<SectionBlockLook, 'pulses'>): { count: number; seconds: number; width: number } {
  const { count, seconds, width, spacing, speed } = look.pulses;
  if (!(spacing > 0) || !(speed > 0) || !(length > 0)) return { count, seconds, width };
  return { count: Math.max(1, Math.round(length / spacing)), seconds: length / speed, width: (width * count * spacing) / length };
}

/** The heights along a path with the gaps closed: a point the terrain did not answer takes the nearest answered one
 *  along the path (never zero: a tube diving to sea level would read as a depth); all unknown: null (nothing to draw). */
export function fillHeights(heights: (number | null)[]): number[] | null {
  const known = heights.map((h, i) => (h !== null && Number.isFinite(h) ? i : -1)).filter((i) => i >= 0);
  if (!known.length) return null;
  let k = 0;
  return heights.map((h, i) => {
    if (h !== null && Number.isFinite(h)) return h;
    while (k + 1 < known.length && Math.abs(known[k + 1] - i) <= Math.abs(known[k] - i)) k++;
    return heights[known[k]] as number;
  });
}

/** Heights along a path evened out: every one becomes the mean of those within `window` metres of it along the path.
 *  The surface model takes in roofs and trees (about 30 m a cell); water does not climb over them, so the tube follows
 *  the evened surface, still at the surface and still not a depth. */
export function smoothAlong(values: number[], along: number[], window: number): number[] {
  if (!(window > 0)) return values.slice();
  let a = 0, b = 0, sum = 0;
  return values.map((_, i) => {
    while (b < values.length && along[b] <= along[i] + window) sum += values[b++];
    while (along[a] < along[i] - window) sum -= values[a++];
    return sum / (b - a);
  });
}

/** How much a place is on the block (1 on it, falling smoothly to 0 over `blend` metres beyond its edges). */
export function onBlock(look: Pick<SectionBlockLook, 'line' | 'width'>, p: LngLat, blend: number): number {
  const pl = cutPlane(look);
  if (!pl) return 0;
  const [x, y] = toMetres(look.line[0], p), s = x * pl.dir[0] + y * pl.dir[1], w = x * pl.normal[0] + y * pl.normal[1];
  const out = Math.max(0, -s, s - pl.length, -w, w - look.width), k = blend > 0 ? Math.min(1, out / blend) : out > 0 ? 1 : 0;
  return 1 - k * k * (3 - 2 * k);
}

/** The tube's height at a place whose surface height is `h`: on the block the block's own ground (the height times the
 *  exaggeration, as groundMesh draws it), away from it the surface as it is, `on` (onBlock) between the two. The tube
 *  lies at the surface: its depth is not known, and no depth is drawn or said. */
export const tubeZ = (h: number, on: number, look: Pick<SectionBlockLook, 'exag'>) => h * (1 + (look.exag - 1) * on);

export interface Dissolve { /** 0 the tube, 1 the flat schematic in its place. */ morph: number; /** The ground and the cut face. */ solids: number; /** The tube / the schematic. */ opacity: number; /** The flat profile in the frame. */ profile: number }

/** The step's states at `t` seconds: the tube turning into the schematic in place while the block's solids go (the lake
 *  demo's morph before its dissolve), then the schematic dissolving as the flat profile comes. Without a schematic the
 *  block alone dissolves, as before (blockOpacity). Reduced motion: no animation, the end states as stills (with a
 *  schematic: the flat schematic on the map and the profile in the frame; without: the block whole). Written into `out`
 *  (the layer calls it every frame). */
export function dissolveAt(t: number, reduced: boolean, look: Pick<SectionBlockLook, 'dissolve' | 'schematic'>, out: Dissolve = { morph: 0, solids: 1, opacity: 1, profile: 0 }): Dissolve {
  const opacity = blockOpacity(t, reduced, look);
  if (!(look.schematic.seconds > 0)) { out.morph = 0; out.solids = opacity; out.opacity = opacity; out.profile = 0; return out; }
  if (reduced) { out.morph = 1; out.solids = 0; out.opacity = 1; out.profile = 1; return out; }
  const x = Math.min(1, Math.max(0, (t - look.schematic.at) / look.schematic.seconds)), morph = x * x * (3 - 2 * x);
  out.morph = morph; out.solids = opacity * (1 - morph); out.opacity = opacity;
  out.profile = look.dissolve.seconds > 0 ? 1 - opacity : morph;
  return out;
}

type Lang = 'en' | 'ro';
type Stats = Record<string, unknown> | undefined;
const numberOf = (stats: Stats, key: string): number | null => { const v = stats?.[key]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };

/** "schematic, not to scale": said wherever the tube is drawn (its width is a sign, not the canal's) and on the profile. */
export const schematicNote = (lang: Lang) => (lang === 'ro' ? 'schematic, nu la scară' : 'schematic, not to scale');

export interface SectionLabel { id: string; at: LngLat; text: string; dx: number; dy: number }

const NAMES = {
  covered: { en: 'Covered stretch', ro: 'Bucată acoperită' },
  intake: { en: 'Intake', ro: 'Priză' },
  outfall: { en: 'Outfall', ro: 'Vărsare' },
  drop: { en: 'drop', ro: 'cădere' },
};

/** The block's boxed labels, every figure from the manifest's canal stats: the covered stretch the cut line crosses with
 *  its mapped length (`piece_m`, in the order of the route's covered stretches), the two ends with their heights
 *  (`z_in_m`, `z_out_m`, surface model). A figure the manifest does not have hides its label, never a typed one. `dx`,
 *  `dy`: the box's offset from its point, % of the frame's height (the clip's leader labels). */
export function sectionLabels(look: Pick<SectionBlockLook, 'line'>, route: CanalRoute | null, stats: Stats, lang: Lang): SectionLabel[] {
  if (!route) return [];
  const out: SectionLabel[] = [];
  const i = crossedPiece(route, look.line), pieces = stats?.piece_m, m = i >= 0 && Array.isArray(pieces) && pieces.length === route.hidden.length ? pieces[i] : null;
  if (typeof m === 'number' && Number.isFinite(m)) out.push({ id: 'covered', at: pointAlong(route, (route.hidden[i][0] + route.hidden[i][1]) / 2), text: `${NAMES.covered[lang]} ${fmtNum(m, lang, { maximumFractionDigits: 1 })} m`, dx: 0, dy: -12 });
  const ends = blockLabels([
    ...(route.intake ? [{ id: 'intake', name: NAMES.intake, at: route.intake, height: numberOf(stats, 'z_in_m') }] : []),
    ...(route.outfall ? [{ id: 'outfall', name: NAMES.outfall, at: route.outfall, height: numberOf(stats, 'z_out_m') }] : []),
  ], lang);
  for (const e of ends) out.push({ ...e, dx: e.id === 'intake' ? 5 : -5, dy: -9 });
  return out;
}

export interface CanalProfile { left: string; right: string; drop: string | null; length: string | null; note: string }

/** The flat profile the schematic dissolves into: the two ends with their heights and the drop between them, from the
 *  manifest (`z_in_m`, `z_out_m`, `drop_m`, `total_km`); schematic, not to scale, and it says so. Null without the two
 *  heights; a missing drop or length leaves its own text out. */
export function canalProfile(stats: Stats, lang: Lang): CanalProfile | null {
  const zin = numberOf(stats, 'z_in_m'), zout = numberOf(stats, 'z_out_m'), drop = numberOf(stats, 'drop_m'), km = numberOf(stats, 'total_km');
  if (zin === null || zout === null) return null;
  return {
    left: `${NAMES.intake[lang]} ${fmtNum(zin, lang)} m`, right: `${NAMES.outfall[lang]} ${fmtNum(zout, lang)} m`,
    drop: drop === null ? null : `${NAMES.drop[lang]} ${fmtNum(drop, lang)} m`, length: km === null ? null : `${fmtNum(km, lang)} km`,
    note: schematicNote(lang),
  };
}

export interface SectionOverlay { labels: SectionLabel[]; labelAlpha: number; notes: string[]; profile: CanalProfile | null; profileAlpha: number }

/** What the clip's frame draws for a step with the block (`fx.sectionBlock` with `labels`), `t` seconds into it: the
 *  boxed labels (going with the tube), the notes (the vertical exaggeration while the block's ground is there, the
 *  schematic note) and the flat profile as it comes. Null for a step without it. */
export function sectionOverlayOf(fx: unknown, route: CanalRoute | null, stats: Stats, lang: Lang, t: number, reduced: boolean): SectionOverlay | null {
  const own = (fx as { sectionBlock?: Partial<SectionBlockLook> } | undefined)?.sectionBlock;
  if (!own?.enabled || !own.labels) return null;
  const look = { ...SECTION_BLOCK, ...own, dissolve: { ...SECTION_BLOCK.dissolve, ...own.dissolve }, schematic: { ...SECTION_BLOCK.schematic, ...own.schematic } };
  const d = dissolveAt(t, reduced, look);
  const notes = [...(look.block && look.exag !== 1 && d.solids > 0.5 ? [exaggerationNote(look, lang)] : []), ...(d.opacity > 0.5 ? [schematicNote(lang)] : [])];
  return { labels: sectionLabels(look, route, stats, lang), labelAlpha: d.opacity, notes, profile: d.profile > 0 ? canalProfile(stats, lang) : null, profileAlpha: d.profile };
}
