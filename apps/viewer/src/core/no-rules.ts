// It fills what the picture misses on a layer of its own, "illustrative", and never touches the real data:
//  - a plausible height for an EXISTING building whose height the cascade does not know (the 9 m "unknown" of
//    core/building-look.ts drawnHeight); a house with an inferred gable keeps its deduced 6.4 m. No building is
//  - trees in the green areas with no mapped tree (the jittered lattice of core/scene-trees.ts) and alignment trees along the
//    streets (the sides of three/roads.ts lampPoints, at a tree's spacing);
//  - cars parked on the ground car parks and at the kerb, and cars in the lanes (three/roads.ts laneLayout);
//  - street poles along the streets (three/roads.ts lampPoints, 30 m), drawn as the app's street lamps;
//  - part 2, each asked for by name (FILL_KINDS_ALL): people walking there and back on the footways and in the green
//    areas (the walker of core/park-people.ts), benches and bins (the models of three/furniture-layer.ts), and two
//    styles that place nothing: the look of the mapped water and a chosen sky and light.
// Every placed object carries its record { kind, rule, seed, guide } (the mini-study, section 3); the "what was invented"
// list is counted from those records, so the panel, the label and the export metadata say the same numbers.
// Pure and seeded: the same view and the same data give the same picture (Play = export).
import { UNKNOWN_H, drawnHeight } from './building-look';
import { fromMeters, hash01, inPolygon, toMeters } from './scene-trees';
import { FOOTWAY_METRES, ROAD_METRES, laneLayout, lampPoints, type RoadLine } from '../three/roads';
import type { Box } from '../three/diorama-grid';

export const ILLUSTRATIVE_LABEL = 'Illustrative: details invented';
/** The long form, when real data is also visible in the frame (the mini-study, section 5). */
export const ILLUSTRATIVE_LABEL_LONG = 'Illustrative: details invented. Geometry: OpenStreetMap contributors (ODbL). Heights of unknown buildings, trees, cars, poles, people, street furniture, the look of the water and the sky are illustrative.';
/** The debug tint of "Reveal invented": magenta at 60 %, on screen only, never exported. */
export const REVEAL_TINT = '#ff00ff';

export type InventedKind = 'building-height' | 'tree' | 'car' | 'pole' | 'person' | 'furniture' | 'water' | 'sky';
export const INVENTED_KINDS: readonly InventedKind[] = ['building-height', 'tree', 'car', 'pole', 'person', 'furniture', 'water', 'sky'];
export const KIND_LABEL: Record<InventedKind, string> = { 'building-height': 'Building heights', tree: 'Trees', car: 'Cars', pole: 'Street poles', person: 'People', furniture: 'Street furniture', water: 'Water (style only)', sky: 'Sky and light (style only)' };
/** The kinds a fill makes when it is not told which: the four of part 1. The others are asked for by name. */
export const FILL_KINDS_V1: readonly InventedKind[] = ['building-height', 'tree', 'car', 'pole'];
export const FILL_KINDS_ALL: readonly InventedKind[] = INVENTED_KINDS;

/** The receipt of one placed object. `guide` names what guided the place or the value, or 'none'. */
export interface InventedRecord { kind: InventedKind; rule: string; seed: number; guide: string }
export interface InventedRow { kind: InventedKind; rule: string; guide: string; count: number; method: string }

export const RULE_METHOD: Record<string, string> = {
  'heights/levels-v1': 'mapped levels x 3.2 m',
  'heights/neighbours-v1': 'median of known neighbours of the same type within 150 m, +-10 % by id',
  'heights/neighbours-any-v1': 'median of known neighbours of any type within 150 m, +-10 % by id',
  'heights/type-default-v1': 'a default by building type (house 2 storeys, apartments 5, ...)',
  'area-trees/v1': 'seeded scatter every 9 m in green areas with no mapped tree, off buildings',
  'street-trees/v1': 'every 10 m at the footway edge of residential to primary streets, off mapped trees and buildings',
  'parked-cars/v1': 'rows of 2.5 x 5 m bays in ground car parks, 70 % taken by seed',
  'kerb-cars/v1': 'every 6 m along the kerb, a share by street class, by seed',
  'lane-cars/v1': 'in the lanes of tertiary to primary streets (laneLayout), every 25-60 m by seed',
  'poles/v1': 'a street lamp every 30 m beside the carriageway, its arm turned to the street (the street lamps model)',
  'street-people/v1': 'walkers on the footways, there and back over 15 to 45 m; one every 18 m (arteries) to 45 m (small streets), 3 in 4 kept by seed',
  'path-people/v1': 'walkers on footpaths and pedestrian streets, one every 20 m, 3 in 4 kept by seed',
  'park-people/v1': 'walkers in the green areas, a seeded 22 m lattice, half kept, there and back over 10 to 30 m',
  'street-people/v2': 'walkers on the footways, there and back over 15 to 45 m; one every 18 m (arteries) to 45 m (small streets); how many are kept follows the hour and the mapped places within 60 m (open ones count most)',
  'path-people/v2': 'walkers on footpaths and pedestrian streets, one every 20 m; how many are kept follows the hour and the mapped places within 60 m',
  'park-people/v2': 'walkers in the green areas, a seeded 22 m lattice, there and back over 10 to 30 m; how many are kept follows the hour and the mapped places within 60 m',
  'benches/v1': 'a bench every 60 m at the back of the footway, facing the street, never on a carriageway; in green areas a seeded 35 m lattice, 6 in 10 kept',
  'bins/v1': 'a waste basket 1.6 m beside every second bench',
  'water-style/v1': 'the mapped water areas drawn with a chosen color, a lighter shore line and light ripples that drift slowly (still under reduced motion); their geometry is not changed',
  'sky-preset/v1': 'a chosen sky and a low warm light (golden hour), not the real weather or hour',
  'sky-dawn/v1': 'a chosen sky and a low cool light from the east (dawn), not the real weather or hour',
  'sky-noon/v1': 'a chosen clear sky and a high white light (noon), not the real weather or hour',
  'sky-overcast/v1': 'a chosen grey sky and a flat soft light (overcast), not the real weather or hour',
  'sky-night/v1': 'a chosen night sky, a faint cool light and the street lamps lit (night), not the real weather or hour',
};

// ---- inputs (lng / lat) ----
export interface NrBuilding { id: string; rings: [number, number][][]; h: number | null; src?: string | null; kind?: string | null; levels?: number | null; roof?: string | null; roof_src?: string | null }
export interface NrStreet { id: string; cls: string; coords: [number, number][]; oneway?: boolean; lanes?: number | null }
export interface NrParking { at: [number, number]; m2: number; name?: string }
export interface NrInput {
  box: Box;
  buildings: readonly NrBuilding[];
  /** Green areas as polygons (rings), lng / lat. */
  greens: readonly [number, number][][][];
  /** Mapped trees (lng, lat). */
  trees: readonly [number, number][];
  parkings: readonly NrParking[];
  streets: readonly NrStreet[];
  /** The mapped water areas (rings), read only for the illustrative water style; never changed. */
  water?: readonly [number, number][][][];
  /** The project's seed (NR_SEED when absent): another seed gives another picture of the same view. */
  seed?: number;
  /** The mapped places people go to (the place's POI source), read only to steer how many invented walkers are kept
   *  near them; never changed and never drawn by this mode. */
  pois?: readonly NrPoi[];
  /** The hour of the day (0 to 23, the place's clock) and the day (0 = Monday) the people are made for. With neither
   *  an hour nor places the people are those of the v1 rules. */
  hour?: number;
  day?: number;
}
/** A mapped place (or a cluster of `n` of them, as the archive keeps them), with its week of opening half hours when
 *  the source has one. */
export interface NrPoi { at: [number, number]; n: number; group?: string | null; oh?: string | null }

/** How the people follow the hour and the places (one place to change it). `hours`: the share of walkers kept at each
 *  hour of the day, an illustrative curve of a city street (quiet at night, peaks at noon and after work), not a count
 *  of anyone. `reach` m around a walker; `full` places make the busiest spot; a spot with none keeps `far` of its
 *  walkers and the busiest `near`; a closed place counts `closed`, one with no hours `unknown`, an open one 1. */
export const PEOPLE_RULE = {
  hour: 17, day: 2, reach: 60, full: 6, far: 0.4, near: 1.4, closed: 0.15, unknown: 0.6,
  hours: [0.08, 0.05, 0.04, 0.04, 0.06, 0.12, 0.3, 0.6, 0.9, 0.8, 0.8, 0.9, 1, 1, 0.85, 0.85, 0.9, 1, 1, 0.85, 0.7, 0.5, 0.3, 0.15],
} as const;
/** True when the people of an input are steered by an hour or by places (the v2 rules). */
export const peopleSteered = (input: Pick<NrInput, 'pois' | 'hour'>) => input.hour !== undefined || !!input.pois?.length;

// ---- outputs ----
export interface InventedHeight extends InventedRecord { kind: 'building-height'; id: string; h: number }
export interface InventedPoint extends InventedRecord { lng: number; lat: number; heading: number }
/** A walker: from its place to `to` and back (core/park-people.ts Walker), `phase` where on the way it starts. */
export interface InventedPerson extends InventedPoint { kind: 'person'; to: [number, number]; phase: number }
/** A bench or a bin (the models of three/furniture-layer.ts); `heading` is the bench's facing, radians clockwise from north. */
export interface InventedFurniture extends InventedPoint { kind: 'furniture'; model: 'bench' | 'waste_basket' }
/** A style that places nothing: how the mapped water is drawn, or the sky and light chosen. */
export interface InventedStyle extends InventedRecord { kind: 'water' | 'sky'; preset: string }
export interface PlausibilityFlag { id: string; h: number; median: number; note: string }
export interface NoRulesFill { box: Box; level: number; heights: InventedHeight[]; trees: InventedPoint[]; cars: InventedPoint[]; poles: InventedPoint[]; people: InventedPerson[]; furniture: InventedFurniture[]; styles: InventedStyle[]; flags: PlausibilityFlag[] }

/** The budgets per quality level (0 export / strong GPU .. 2 the AMD 610M .. 3 lowest): the mini-study, section 7. */
export const BUDGET = { trees: [30000, 10000, 3000, 2000], cars: [4000, 1300, 400, 250], poles: [8000, 2500, 800, 500], people: [3000, 1000, 300, 200] } as const;
/** The chosen styles (one place to change them). */
export const WATER_PRESET = 'calm-blue';
export const SKY_PRESET = 'golden-hour';
/** The sky and light presets to choose from (SKY_PRESET is the one a fill starts with), each with its rule. */
export const SKY_PRESETS = ['dawn', 'noon', 'golden-hour', 'overcast', 'night'] as const;
export type SkyPresetName = (typeof SKY_PRESETS)[number];
export const SKY_LABEL: Record<SkyPresetName, string> = { dawn: 'Dawn', noon: 'Noon', 'golden-hour': 'Golden hour', overcast: 'Overcast', night: 'Night' };
export const SKY_RULE: Record<SkyPresetName, string> = { dawn: 'sky-dawn/v1', noon: 'sky-noon/v1', 'golden-hour': 'sky-preset/v1', overcast: 'sky-overcast/v1', night: 'sky-night/v1' };
export const isSkyPreset = (v: unknown): v is SkyPresetName => (SKY_PRESETS as readonly unknown[]).includes(v);
export const budgetAt = (k: keyof typeof BUDGET, level: number) => BUDGET[k][Math.min(3, Math.max(0, Math.round(level)))];

/** Caps on any height, invented or real (the Melbourne lesson): never above this, never below 3 m. */
export const HEIGHT_CAP = { min: 3, max: 60, neighbours: 3 } as const;
const STOREY = 3.2;
/** The default height by building type (m), when no neighbour of known height is near. */
export const TYPE_HEIGHT: Record<string, number> = {
  house: 2 * STOREY, detached: 2 * STOREY, semidetached_house: 2 * STOREY, terrace: 2 * STOREY, bungalow: STOREY, residential: 3 * STOREY,
  apartments: 5 * STOREY, dormitory: 5 * STOREY, hotel: 5 * STOREY, office: 4 * STOREY, commercial: 2 * STOREY, retail: 2 * STOREY,
  industrial: 8, warehouse: 8, garage: 3, garages: 3, shed: 3, roof: 4, school: 3 * STOREY, university: 4 * STOREY, college: 3 * STOREY,
  kindergarten: 2 * STOREY, hospital: 4 * STOREY, public: 3 * STOREY, government: 4 * STOREY, church: 15, cathedral: 25, train_station: 10,
};
const DEFAULT_H = 2 * STOREY;

/** A stable 0..1 number for a string (FNV-1a), the seed of a building's own value. */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

const median = (v: number[]) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const centroid = (r: readonly (readonly number[])[]): [number, number] => { let x = 0, y = 0; const n = Math.max(1, r.length - (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? 1 : 0)); for (let i = 0; i < n; i++) { x += r[i][0]; y += r[i][1]; } return [x / n, y / n]; };
const inBox = (p: readonly number[], b: Box) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const round = (v: number, k = 10) => Math.round(v * k) / k;

/** True when the cascade has no height for it: the app draws it at the 9 m "unknown". */
export const unknownHeight = (b: Pick<NrBuilding, 'h' | 'roof' | 'roof_src'>) => typeof b.h !== 'number' && drawnHeight({ h: b.h, roof: b.roof, roof_src: b.roof_src }) === UNKNOWN_H;

/** A bucket grid in local metres, for "who is near" without testing every pair. */
class Grid<T> {
  private cells = new Map<string, T[]>();
  private cell: number;
  constructor(cell: number) { this.cell = cell; }
  private key(x: number, y: number) { return `${Math.floor(x / this.cell)},${Math.floor(y / this.cell)}`; }
  add(x: number, y: number, v: T) { const k = this.key(x, y); const a = this.cells.get(k); if (a) a.push(v); else this.cells.set(k, [v]); }
  near(x: number, y: number, r: number): T[] {
    const out: T[] = [], n = Math.ceil(r / this.cell), cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = this.cells.get(`${cx + i},${cy + j}`); if (a) out.push(...a); }
    return out;
  }
}

/** The street class the road model knows (three/roads.ts ROAD_METRES uses the basemap's classes). */
export function roadClass(cls: string): string {
  const c = cls.replace(/_link$/, '');
  return c === 'residential' || c === 'unclassified' || c === 'living_street' ? 'minor' : c;
}
const KERB_SHARE: Record<string, number> = { minor: 0.6, tertiary: 0.45, secondary: 0.3, primary: 0.25 };
const TREE_STREETS = new Set(['minor', 'tertiary', 'secondary', 'primary']);
const LANE_STREETS = new Set(['tertiary', 'secondary', 'primary', 'trunk']);

/** Points every `step` metres along a local line, `off` metres to its side (+ = left of the direction). */
function along(c: [number, number][], step: number, off: number, start: number): { x: number; y: number; heading: number; n: number }[] {
  const out: { x: number; y: number; heading: number; n: number }[] = [];
  let next = start, at = 0, n = 0;
  for (let i = 0; i < c.length - 1; i++) {
    const [x0, y0] = c[i], [x1, y1] = c[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) continue;
    const tx = (x1 - x0) / len, ty = (y1 - y0) / len;
    while (next <= at + len) { const d = next - at; out.push({ x: x0 + tx * d - ty * off, y: y0 + ty * d + tx * off, heading: Math.atan2(ty, tx), n: n++ }); next += step; }
    at += len;
  }
  return out;
}

// ---- generation in chunks of 250 m (the mini-study, section 7) ---- The view is cut into a grid of CHUNK_M cells in
// local metres around the box's centre. A chunk's objects depend only on the input, the seed and the chunk, never on
// the other chunks or on the order they are made in, so a worker can make them one by one and the result is the same
// as making them here. The budgets are applied when the chunks are put together, the chunks nearest the centre first.
export const CHUNK_M = 250;
/** The project's seed (one place to change it): 0 keeps each object's own seed (its id or its place) as it is. */
export const NR_SEED = 0;
export interface NrChunk { i: number; j: number }
/** What one chunk holds. */
export interface NrPart { heights: InventedHeight[]; trees: InventedPoint[]; cars: InventedPoint[]; poles: InventedPoint[]; people: InventedPerson[]; furniture: InventedFurniture[]; flags: PlausibilityFlag[] }

type M = [number, number];
interface Bounds { x0: number; y0: number; x1: number; y1: number }
const boundsOf = (c: readonly (readonly number[])[]): Bounds => { const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const p of c) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]); } return b; };
const touches = (a: Bounds, b: Bounds, pad = 0) => a.x0 - pad <= b.x1 && a.x1 + pad >= b.x0 && a.y0 - pad <= b.y1 && a.y1 + pad >= b.y0;

/** The grid of a box: which chunk indices it covers (local metres around its centre). */
function gridOf(box: Box) {
  const o = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const a = toMeters([box[0], box[1]], o), b = toMeters([box[2], box[3]], o), cm = (v: number) => Math.round(v * 100) / 100;
  const i0 = Math.floor(cm(a[0]) / CHUNK_M), j0 = Math.floor(cm(a[1]) / CHUNK_M);
  const i1 = Math.max(i0, Math.ceil(cm(b[0]) / CHUNK_M) - 1), j1 = Math.max(j0, Math.ceil(cm(b[1]) / CHUNK_M) - 1);
  return { o, i0, j0, i1, j1 };
}

/** The chunks of a view, the nearest the centre first (so the budgets go to the middle of the picture). */
export function chunksOf(box: Box): NrChunk[] {
  const g = gridOf(box), out: NrChunk[] = [];
  for (let j = g.j0; j <= g.j1; j++) for (let i = g.i0; i <= g.i1; i++) out.push({ i, j });
  const d = (c: NrChunk) => Math.hypot(c.i + 0.5, c.j + 0.5);
  return out.sort((p, q) => d(p) - d(q) || p.j - q.j || p.i - q.i);
}

/** What every chunk of a view shares, made once (here or in the worker). */
export interface NrContext {
  input: NrInput; seed: number; o: number[]; grid: ReturnType<typeof gridOf>; kinds: ReadonlySet<InventedKind>;
  own: (x: number, y: number, c: NrChunk) => boolean;
  inBuilding: (x: number, y: number) => boolean;
  treeNear: (x: number, y: number, r: number) => boolean;
  known: Grid<{ x: number; y: number; h: number; kind: string }>;
  items: { b: NrBuilding; c: M }[];
  greens: { rings: M[][]; bounds: Bounds; gi: number; mapped: boolean | null; poly: [number, number][][] }[];
  streets: { s: NrStreet; cls: string; c: M[]; bounds: Bounds }[];
  point: (x: number, y: number, heading: number, kind: InventedKind, rule: string, guide: string) => InventedPoint;
  /** The share of the v1 walkers kept at a spot (1 without an hour and without places; PEOPLE_RULE). */
  footfall: (x: number, y: number) => number;
  sd: (s: string) => number;
  h01: (a: number, b: number) => number;
}

export function prepareFill(input: NrInput, seed: number = input.seed ?? NR_SEED, kinds: readonly InventedKind[] = FILL_KINDS_V1): NrContext {
  const { box } = input, grid = gridOf(box), o = grid.o;
  const sd = (s: string) => seedOf(seed ? `${seed}|${s}` : s);
  const h01 = (a: number, b: number) => hash01(a + seed * 0.131, b + seed * 0.713);
  const clampI = (v: number) => Math.min(grid.i1, Math.max(grid.i0, Math.floor(v / CHUNK_M))), clampJ = (v: number) => Math.min(grid.j1, Math.max(grid.j0, Math.floor(v / CHUNK_M)));
  const own = (x: number, y: number, c: NrChunk) => clampI(x) === c.i && clampJ(y) === c.j && inBox(fromMeters(x, y, o), box);
  // the masks: buildings and mapped trees, local metres
  const blocks = new Grid<M[]>(60), known = new Grid<{ x: number; y: number; h: number; kind: string }>(150);
  const items: NrContext['items'] = [], seen = new Set<string>();
  for (const b of input.buildings) {
    const r = (b.rings[0] ?? []).map((p) => toMeters(p, o));
    if (!r.length) continue;
    const c = centroid(r) as M;
    blocks.add(c[0], c[1], r);
    if (typeof b.h === 'number' && b.h > 0) known.add(c[0], c[1], { x: c[0], y: c[1], h: b.h, kind: b.kind ?? '' });
    // a building cut by the tiles comes more than once: its first piece in the box stands for it
    if (!seen.has(b.id) && inBox(centroid(b.rings[0]), box)) { seen.add(b.id); items.push({ b, c }); }
  }
  const mapped = new Grid<M>(20);
  for (const t of input.trees) { const p = toMeters(t, o); mapped.add(p[0], p[1], p); }
  // the places people go to, weighed by the hour's opening slot
  const steered = peopleSteered(input), R = PEOPLE_RULE, hour = Math.min(23, Math.max(0, Math.floor(input.hour ?? R.hour))), slot = (((input.day ?? R.day) % 7) + 7) % 7 * 48 + hour * 2;
  const places = new Grid<{ x: number; y: number; w: number }>(R.reach);
  for (const q of input.pois ?? []) {
    const [x, y] = toMeters(q.at, o), open = typeof q.oh === 'string' && q.oh.length === 336 ? (q.oh[slot] === '1' ? 1 : R.closed) : R.unknown;
    places.add(x, y, { x, y, w: Math.max(1, q.n) * open });
  }
  const footfall = (x: number, y: number) => {
    if (!steered) return 1;
    let f = input.hour === undefined ? 1 : R.hours[hour];
    if (input.pois?.length) { let sum = 0; for (const q of places.near(x, y, R.reach)) if (Math.hypot(q.x - x, q.y - y) <= R.reach) sum += q.w; f *= R.far + (R.near - R.far) * Math.min(1, sum / R.full); }
    return f;
  };
  return {
    input, seed, o, grid, own, known, items, sd, h01, footfall, kinds: new Set(kinds),
    inBuilding: (x, y) => blocks.near(x, y, 60).some((r) => inPolygon([x, y], [r])),
    treeNear: (x, y, r) => mapped.near(x, y, r).some((p) => Math.hypot(p[0] - x, p[1] - y) < r),
    greens: input.greens.map((poly, gi) => { const rings = poly.map((ring) => ring.map((p) => toMeters(p, o))); return { rings, bounds: boundsOf(rings[0] ?? []), gi, mapped: null, poly }; }).filter((g) => g.rings[0]?.length),
    streets: input.streets.map((s) => { const c = s.coords.map((p) => toMeters(p, o)); return { s, cls: roadClass(s.cls), c, bounds: boundsOf(c) }; }),
    point: (x, y, heading, kind, rule, guide) => {
      const [lng, lat] = fromMeters(x, y, o);
      return { kind, rule, guide, lng: round(lng, 1e7), lat: round(lat, 1e7), heading: round(heading, 1e4), seed: round(h01(round(lng, 1e5) * 1e3, round(lat, 1e5) * 1e3), 1e6) };
    },
  };
}

/** One building's invented height, or its flag (a real height over the cap), or nothing. */
function heightOf(ctx: NrContext, b: NrBuilding, c: M): { height?: InventedHeight; flag?: PlausibilityFlag } {
  const near = ctx.known.near(c[0], c[1], 150).filter((n) => Math.hypot(n.x - c[0], n.y - c[1]) <= 150);
  const any = median(near.map((n) => n.h));
  if (typeof b.h === 'number') {
    const cap = Number.isFinite(any) ? Math.max(HEIGHT_CAP.max, HEIGHT_CAP.neighbours * any) : HEIGHT_CAP.max * 2;
    return b.h > cap ? { flag: { id: b.id, h: b.h, median: round(any), note: `mapped height ${round(b.h)} m is over the cap (${round(cap)} m); drawn as mapped, check it` } } : {};
  }
  if (!unknownHeight(b)) return {};
  const seed = ctx.sd(b.id);
  const same = near.filter((n) => n.kind && n.kind === b.kind).map((n) => n.h);
  let h: number, rule: string, guide: string;
  if (typeof b.levels === 'number' && b.levels > 0) { h = b.levels * STOREY; rule = 'heights/levels-v1'; guide = 'osm building:levels'; }
  else if (same.length >= 3) { h = median(same) * (0.9 + 0.2 * seed); rule = 'heights/neighbours-v1'; guide = `${same.length} neighbours (${b.kind})`; }
  else if (near.length >= 3) { h = any * (0.9 + 0.2 * seed); rule = 'heights/neighbours-any-v1'; guide = `${near.length} neighbours`; }
  else { h = TYPE_HEIGHT[b.kind ?? ''] ?? DEFAULT_H; rule = 'heights/type-default-v1'; guide = b.kind ? `building=${b.kind}` : 'none'; }
  const capHi = Number.isFinite(any) ? Math.min(HEIGHT_CAP.max, HEIGHT_CAP.neighbours * any) : HEIGHT_CAP.max;
  h = Math.min(Math.max(HEIGHT_CAP.min, capHi), Math.max(HEIGHT_CAP.min, h));
  return { height: { kind: 'building-height', id: b.id, h: round(h), rule, seed: round(seed, 1e6), guide } };
}

/** Plausible heights for the buildings in the box whose height is unknown; the real ones are only checked against the
 *  caps (a flag, never a change). */
export function plausibleHeights(buildings: readonly NrBuilding[], box: Box): { heights: InventedHeight[]; flags: PlausibilityFlag[] } {
  const ctx = prepareFill({ box, buildings, greens: [], trees: [], parkings: [], streets: [] });
  const heights: InventedHeight[] = [], flags: PlausibilityFlag[] = [];
  for (const { b, c } of ctx.items) { const r = heightOf(ctx, b, c); if (r.height) heights.push(r.height); if (r.flag) flags.push(r.flag); }
  return { heights, flags };
}

const PEOPLE_STEP: Record<string, number> = { minor: 45, tertiary: 30, secondary: 25, primary: 18 };
const PATH_CLASSES = new Set(['path', 'footway', 'pedestrian']);

/** The points of a jittered lattice (the same for the same seed, whatever chunk asks) that may fall in a chunk and a shape's bounds. */
function lattice(cb: Bounds, b: Bounds, step: number, s: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const a0 = Math.floor(Math.max(cb.x0 - 1, b.x0) / step) - 1, a1 = Math.ceil(Math.min(cb.x1 + 1, b.x1) / step) + 1;
  const b0 = Math.floor(Math.max(cb.y0 - 1, b.y0) / step) - 1, b1 = Math.ceil(Math.min(cb.y1 + 1, b.y1) / step) + 1;
  for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) out.push([(i + (hash01(i + s, j * 1.7 + 0.31) - 0.5) * 0.8) * step, (j + (hash01(i * 1.3 + 0.77, j + s) - 0.5) * 0.8) * step, i, j]);
  return out;
}

/** The turn of a lamp's arm towards the nearest point of its street (the lamp model's arm points to -y: the turn of
 *  three/street-lamps-layer.ts), 0 when the lamp stands on the line. */
function towards(c: readonly M[], x: number, y: number): number {
  let best = Infinity, yaw = 0;
  for (let i = 1; i < c.length; i++) {
    const dx = c[i][0] - c[i - 1][0], dy = c[i][1] - c[i - 1][1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - c[i - 1][0]) * dx + (y - c[i - 1][1]) * dy) / l2));
    const cx = c[i - 1][0] + t * dx - x, cy = c[i - 1][1] + t * dy - y, d = cx * cx + cy * cy;
    if (d < best && d > 0.01) { best = d; yaw = Math.atan2(cx, -cy); }
  }
  return yaw;
}

/** Everything one chunk holds, before the budgets. */
export function fillChunk(ctx: NrContext, chunk: NrChunk): NrPart {
  const { own, inBuilding, treeNear, point, sd, h01, seed } = ctx;
  const mine = (x: number, y: number) => own(x, y, chunk);
  const cb: Bounds = { x0: chunk.i * CHUNK_M, y0: chunk.j * CHUNK_M, x1: (chunk.i + 1) * CHUNK_M, y1: (chunk.j + 1) * CHUNK_M };
  // an edge chunk also takes what lies on the box's border just past its cell
  const reach = (b: Bounds, pad: number) => touches(b, cb, pad + 1);
  const heights: InventedHeight[] = [], flags: PlausibilityFlag[] = [];
  for (const { b, c } of ctx.items) { if (!mine(c[0], c[1])) continue; const r = heightOf(ctx, b, c); if (r.height) heights.push(r.height); if (r.flag) flags.push(r.flag); }

  // trees: the green areas with no mapped tree (a jittered 9 m lattice, as core/scene-trees.ts scatterIn), then the alignment
  const trees: InventedPoint[] = [], STEP = 9;
  for (const g of ctx.greens) {
    if (!reach(g.bounds, STEP)) continue;
    g.mapped ??= ctx.input.trees.some((t) => inPolygon(t, g.poly));   // a mapped tree in it: the area keeps only its own
    if (g.mapped) continue;
    for (const [x, y] of lattice(cb, g.bounds, STEP, 19 + g.gi + seed)) {
      if (!mine(x, y) || !inPolygon([x, y], g.rings) || inBuilding(x, y)) continue;
      trees.push(point(x, y, 0, 'tree', 'area-trees/v1', 'green area (OSM), no mapped tree'));
    }
  }
  const streets = ctx.streets.filter((st) => reach(st.bounds, 20));
  for (const { s, cls, c } of streets) {
    if (!TREE_STREETS.has(cls)) continue;
    const half = (ROAD_METRES[cls] ?? 6) / 2, off = half + FOOTWAY_METRES * 0.75;
    for (const side of [1, -1]) for (const p of along(c, 10, off * side, 4 + 6 * sd(s.id + side))) {
      if (!mine(p.x, p.y) || inBuilding(p.x, p.y) || treeNear(p.x, p.y, 6)) continue;
      trees.push(point(p.x, p.y, 0, 'tree', 'street-trees/v1', `street class ${s.cls}`));
    }
  }

  // cars: the ground car parks, the kerbs, the lanes
  const cars: InventedPoint[] = [];
  for (const pk of ctx.input.parkings) {
    if (!inBox(pk.at, ctx.input.box) || !(pk.m2 > 0)) continue;
    const side = Math.sqrt(pk.m2), c0 = toMeters(pk.at, ctx.o);
    if (!reach({ x0: c0[0] - side / 2, y0: c0[1] - side / 2, x1: c0[0] + side / 2, y1: c0[1] + side / 2 }, 6)) continue;
    const rows = Math.max(1, Math.floor(side / 6)), cols = Math.max(1, Math.floor(side / 2.5));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = c0[0] - side / 2 + 1.25 + i * 2.5, y = c0[1] - side / 2 + 3 + j * 6;
      if (!mine(x, y) || h01(x * 0.37 + 1.1, y * 0.53 + 2.3) > 0.7 || inBuilding(x, y)) continue;
      cars.push(point(x, y, Math.PI / 2 + (j % 2 ? Math.PI : 0), 'car', 'parked-cars/v1', `car park ${pk.name ?? ''} (${Math.round(pk.m2)} m2, OSM)`.replace(' ()', '')));
    }
  }
  for (const { s, cls, c } of streets) {
    const share = KERB_SHARE[cls];
    if (share === undefined) continue;
    const half = (ROAD_METRES[cls] ?? 6) / 2, off = half - 1.1;
    for (const side of s.oneway ? [-1] : [1, -1]) for (const p of along(c, 6, off * side, 3 * sd(s.id + 'k' + side))) {
      if (!mine(p.x, p.y) || h01(p.x * 0.41 + 7.7, p.y * 0.29 + 3.1) > share || inBuilding(p.x, p.y)) continue;
      cars.push(point(p.x, p.y, p.heading + (side > 0 ? Math.PI : 0), 'car', 'kerb-cars/v1', `street class ${s.cls}`));
    }
    if (!LANE_STREETS.has(cls)) continue;
    const lanes = laneLayout(half);
    for (const side of s.oneway ? [-1] : [1, -1]) for (let k = 0; k < lanes.count; k++) {
      // the kerb lane is taken by the parked cars; the others carry the moving ones
      if (k === lanes.count - 1 && lanes.count > 1) continue;
      const off2 = (lanes.first + k * lanes.width) * side;
      for (const p of along(c, 25 + 35 * sd(`${s.id}l${k}${side}`), off2, 10 * sd(`${s.id}s${k}${side}`))) {
        if (!mine(p.x, p.y)) continue;
        cars.push(point(p.x, p.y, p.heading + (side > 0 ? Math.PI : 0), 'car', 'lane-cars/v1', `street class ${s.cls}, laneLayout`));
      }
    }
  }

  // poles: the street lamps model, on the same streets as the trees
  const poles: InventedPoint[] = [];
  for (const st of streets) {
    if (!TREE_STREETS.has(st.cls)) continue;
    const line: RoadLine = { coords: st.c, width: ROAD_METRES[st.cls] ?? 6, seed: sd(st.s.id) };
    for (const p of lampPoints([line], 30, 1e9)) if (mine(p.x, p.y) && !inBuilding(p.x, p.y)) poles.push(point(p.x, p.y, towards(st.c, p.x, p.y), 'pole', 'poles/v1', 'street class (OSM)'));
  }

  // people (asked for by name): walkers there and back on the footways, the footpaths and in the green areas
  const people: InventedPerson[] = [];
  if (ctx.kinds.has('person')) {
    const v = peopleSteered(ctx.input) ? 'v2' : 'v1', R = PEOPLE_RULE;
    const why = v === 'v2' ? `${ctx.input.pois?.length ? `; places (OSM) within ${R.reach} m` : ''}${ctx.input.hour === undefined ? '' : `; hour ${Math.min(23, Math.max(0, Math.floor(ctx.input.hour)))}`}` : '';
    const person = (ax: number, ay: number, bx: number, by: number, rule: string, guide: string) => {
      if (inBuilding(ax, ay) || inBuilding(bx, by)) return;
      const to = fromMeters(bx, by, ctx.o);
      people.push({ ...point(ax, ay, Math.atan2(by - ay, bx - ax), 'person', rule, guide), kind: 'person', to: [round(to[0], 1e7), round(to[1], 1e7)], phase: round(h01(ax * 0.23 + 5.1, ay * 0.19 + 9.3), 1e4) });
    };
    for (const { s, cls, c } of streets) {
      const path = PATH_CLASSES.has(cls), step = path ? 20 : PEOPLE_STEP[cls];
      if (step === undefined) continue;
      const half = (ROAD_METRES[cls] ?? 6) / 2;
      for (const side of path ? [0] : [1, -1]) for (const p of along(c, step, (half + FOOTWAY_METRES * 0.45) * side, step * sd(`${s.id}p${side}`))) {
        if (!mine(p.x, p.y) || h01(p.x * 0.31 + 2.9, p.y * 0.47 + 6.1) > 0.75 * ctx.footfall(p.x, p.y)) continue;
        const len = (15 + 30 * h01(p.x * 0.17 + 1.3, p.y * 0.13 + 4.7)) * (h01(p.x * 0.11 + 8.2, p.y * 0.21 + 0.4) > 0.5 ? 1 : -1);
        person(p.x, p.y, p.x + Math.cos(p.heading) * len, p.y + Math.sin(p.heading) * len, `${path ? 'path' : 'street'}-people/${v}`, `street class ${s.cls}${why}`);
      }
    }
    for (const g of ctx.greens) {
      if (!reach(g.bounds, 22)) continue;
      for (const [x, y] of lattice(cb, g.bounds, 22, 41 + g.gi + seed)) {
        if (!mine(x, y) || !inPolygon([x, y], g.rings) || h01(x * 0.27 + 3.3, y * 0.33 + 7.9) > 0.5 * ctx.footfall(x, y)) continue;
        const a = 2 * Math.PI * h01(x * 0.09 + 6.6, y * 0.15 + 2.2), len = 10 + 20 * h01(x * 0.19 + 0.8, y * 0.07 + 5.5), bx = x + Math.cos(a) * len, by = y + Math.sin(a) * len;
        if (inPolygon([bx, by], g.rings)) person(x, y, bx, by, `park-people/${v}`, `green area (OSM)${why}`);
      }
    }
  }

  // street furniture (asked for by name): benches and bins
  const furniture: InventedFurniture[] = [];
  if (ctx.kinds.has('furniture')) {
    // never on a carriageway: its own street's or one that crosses it
    const onRoad = (x: number, y: number) => streets.some(({ cls, c }) => {
      if (PATH_CLASSES.has(cls)) return false;
      const half = (ROAD_METRES[cls] ?? 6) / 2;
      for (let i = 0; i < c.length - 1; i++) {
        const dx = c[i + 1][0] - c[i][0], dy = c[i + 1][1] - c[i][1], l2 = dx * dx + dy * dy, t = l2 ? Math.min(1, Math.max(0, ((x - c[i][0]) * dx + (y - c[i][1]) * dy) / l2)) : 0;
        if (Math.hypot(x - c[i][0] - dx * t, y - c[i][1] - dy * t) < half) return true;
      }
      return false;
    });
    // a bench belongs to the chunk it stands in; its bin belongs to the bench (so no bin is left without one)
    const piece = (x: number, y: number, facing: number, model: InventedFurniture['model'], guide: string, owned = mine(x, y)): boolean => {
      if (!owned || inBuilding(x, y) || onRoad(x, y) || !inBox(fromMeters(x, y, ctx.o), ctx.input.box)) return false;
      furniture.push({ ...point(x, y, facing, 'furniture', model === 'bench' ? 'benches/v1' : 'bins/v1', guide), kind: 'furniture', model });
      return true;
    };
    for (const { s, cls, c } of streets) {
      if (!TREE_STREETS.has(cls)) continue;
      const half = (ROAD_METRES[cls] ?? 6) / 2, off = half + FOOTWAY_METRES * 0.9, side = sd(`${s.id}b`) > 0.5 ? 1 : -1;
      for (const p of along(c, 60, off * side, 15 + 30 * sd(`${s.id}f`))) {
        // facing the street: across the footway, towards the centre line (clockwise from north)
        const fx = Math.sin(p.heading) * side, fy = -Math.cos(p.heading) * side, facing = Math.atan2(fx, fy);
        const bench = piece(p.x, p.y, facing, 'bench', `street class ${s.cls}`);
        if (bench && p.n % 2 === 0) piece(p.x + Math.cos(p.heading) * 1.6, p.y + Math.sin(p.heading) * 1.6, facing, 'waste_basket', `street class ${s.cls}`, true);
      }
    }
    for (const g of ctx.greens) {
      if (!reach(g.bounds, 35)) continue;
      for (const [x, y, i, j] of lattice(cb, g.bounds, 35, 67 + g.gi + seed)) {
        if (!inPolygon([x, y], g.rings) || h01(x * 0.13 + 4.4, y * 0.29 + 1.7) > 0.6) continue;
        const facing = 2 * Math.PI * h01(x * 0.21 + 9.9, y * 0.05 + 3.8);
        const bench = piece(x, y, facing, 'bench', 'green area (OSM)');
        if (bench && (i + j) % 2 === 0 && inPolygon([x + 1.6, y], g.rings)) piece(x + 1.6, y, facing, 'waste_basket', 'green area (OSM)', true);
      }
    }
  }
  return { heights, trees, cars, poles, people, furniture, flags };
}

/** The chunks put together, in the order of chunksOf, under the budgets of the quality level. The street furniture
 *  shares the poles' budget (the mini-study's "furniture": 800 on the 610M); the two styles are records of the view
 *  (`water`: the view has mapped water to style). */
export function mergeChunks(box: Box, level: number, parts: readonly NrPart[], o: { kinds?: readonly InventedKind[]; water?: boolean } = {}): NoRulesFill {
  const all = <K extends keyof NrPart>(k: K) => parts.flatMap((p) => (p[k] ?? []) as unknown[]) as unknown as NrPart[K];
  const kinds = o.kinds ?? FILL_KINDS_V1, poles = all('poles').slice(0, budgetAt('poles', level));
  const styles: InventedStyle[] = [];
  if (kinds.includes('water') && o.water) styles.push({ kind: 'water', rule: 'water-style/v1', seed: 0, guide: 'water areas (OSM), geometry as mapped', preset: WATER_PRESET });
  if (kinds.includes('sky')) styles.push({ kind: 'sky', rule: 'sky-preset/v1', seed: 0, guide: 'none', preset: SKY_PRESET });
  return {
    box, level, heights: all('heights'), trees: all('trees').slice(0, budgetAt('trees', level)), cars: all('cars').slice(0, budgetAt('cars', level)), poles,
    people: all('people').slice(0, budgetAt('people', level)), furniture: all('furniture').slice(0, Math.max(0, budgetAt('poles', level) - poles.length)), styles, flags: all('flags'),
  };
}

/** Fill the gaps of a view, here and now. `level` is the quality level (core/gpu-tier.ts TIER_FLOOR; 0 for an
 *  export); `kinds` the kinds to make. */
export function noRulesFill(input: NrInput, level = 0, kinds: readonly InventedKind[] = FILL_KINDS_V1): NoRulesFill {
  const ctx = prepareFill(input, input.seed ?? NR_SEED, kinds);
  return mergeChunks(input.box, level, chunksOf(input.box).map((c) => fillChunk(ctx, c)), { kinds, water: (input.water?.length ?? 0) > 0 });
}

/** The "what was invented" list, counted from the records themselves (kind, rule, guide family). */
/** A fill with another sky preset chosen: its sky record (when the fill has one) names the preset and its rule.
 *  Nothing else of the fill changes. */
export function withSky<F extends Pick<NoRulesFill, 'styles'>>(fill: F, preset: SkyPresetName): F {
  return { ...fill, styles: fill.styles.map((x) => (x.kind === 'sky' ? { ...x, preset, rule: SKY_RULE[preset] } : x)) };
}
/** The sky preset a fill carries (null when it has no sky record). */
export const skyOf = (fill: Pick<NoRulesFill, 'styles'>): SkyPresetName | null => { const p = fill.styles.find((x) => x.kind === 'sky')?.preset; return isSkyPreset(p) ? p : null; };

/** The records of a fill, whatever else it carries. */
export type FillRecords = Pick<NoRulesFill, 'heights' | 'trees' | 'cars' | 'poles'> & Partial<Pick<NoRulesFill, 'people' | 'furniture' | 'styles'>>;
export function inventedList(fill: FillRecords, shown: Partial<Record<InventedKind, boolean>> = {}): InventedRow[] {
  const rows = new Map<string, InventedRow>();
  for (const r of [...fill.heights, ...fill.trees, ...fill.cars, ...fill.poles, ...(fill.people ?? []), ...(fill.furniture ?? []), ...(fill.styles ?? [])] as InventedRecord[]) {
    if (shown[r.kind] === false) continue;
    const key = `${r.kind}|${r.rule}`;
    const row = rows.get(key);
    if (row) row.count++; else rows.set(key, { kind: r.kind, rule: r.rule, guide: r.rule.startsWith('heights/') ? 'neighbours / type / levels' : r.guide.replace(/ \(.*$/, ''), count: 1, method: RULE_METHOD[r.rule] ?? r.rule });
  }
  return [...rows.values()].sort((a, b) => INVENTED_KINDS.indexOf(a.kind) - INVENTED_KINDS.indexOf(b.kind) || a.rule.localeCompare(b.rule));
}
export const inventedTotal = (rows: readonly InventedRow[]) => rows.reduce((s, r) => s + r.count, 0);

// ---- the "invented values" list (the mini-study, section 5) ----
// Separate from the plausibility flags, which are about REAL values over a cap: this list is every value the mode made
// up. Two kinds of value: a height in metres given to a real building whose height is unknown (one value per building),
// and a count (how many objects a rule placed where no data says how many there are).
export interface InventedValueRow {
  kind: InventedKind; rule: string; method: string;
  value: 'height' | 'count';
  unit: 'm' | 'objects';
  /** How many values the rule invented: the buildings given a height, or 1 (the count itself). */
  n: number;
  /** A height row: the smallest, the median and the largest invented height (m). A count row: the count, three times. */
  min: number; median: number; max: number;
}
/** One invented height: which building, how many metres, by which rule, guided by what. */
export interface InventedHeightValue { id: string; h: number; rule: string; guide: string }
export interface InventedValues { rows: InventedValueRow[]; heights: InventedHeightValue[]; /** Every invented value: the heights plus one count per count row. */ total: number }

/** Every invented value of a fill, per kind and rule, under the same switches as the "what was invented" list. */
export function inventedValues(fill: FillRecords, shown: Partial<Record<InventedKind, boolean>> = {}): InventedValues {
  const rows: InventedValueRow[] = [];
  const heights: InventedHeightValue[] = shown['building-height'] === false ? [] : fill.heights.map((h) => ({ id: h.id, h: h.h, rule: h.rule, guide: h.guide }));
  for (const rule of [...new Set(heights.map((h) => h.rule))].sort()) {
    const v = heights.filter((h) => h.rule === rule).map((h) => h.h).sort((a, b) => a - b);
    rows.push({ kind: 'building-height', rule, method: RULE_METHOD[rule] ?? rule, value: 'height', unit: 'm', n: v.length, min: v[0], median: round(median(v)), max: v[v.length - 1] });
  }
  for (const r of inventedList(fill, shown)) {
    if (r.kind === 'building-height') continue;
    rows.push({ kind: r.kind, rule: r.rule, method: r.method, value: 'count', unit: 'objects', n: 1, min: r.count, median: r.count, max: r.count });
  }
  rows.sort((a, b) => INVENTED_KINDS.indexOf(a.kind) - INVENTED_KINDS.indexOf(b.kind) || a.rule.localeCompare(b.rule));
  return { rows, heights, total: rows.reduce((s, r) => s + r.n, 0) };
}

/** The metadata every output carries while the illustrative layer shows something. */
export interface IllustrativeMeta { illustrative: true; label: string; invented: InventedRow[]; total: number; box: Box; generator: string }
export function illustrativeMeta(rows: readonly InventedRow[], box: Box, realVisible = true): IllustrativeMeta {
  return { illustrative: true, label: realVisible ? ILLUSTRATIVE_LABEL_LONG : ILLUSTRATIVE_LABEL, invented: rows.map((r) => ({ ...r })), total: inventedTotal(rows), box, generator: 'MapTheClouds, No rules mode' };
}

/** An output's manifest with the illustrative metadata merged in; unchanged (the same object) when nothing invented shows. */
export function withIllustrative<T extends object>(manifest: T, rows: readonly InventedRow[] | null, box: Box | null): T | (T & IllustrativeMeta) {
  if (!rows || !box || inventedTotal(rows) === 0) return manifest;
  return { ...manifest, ...illustrativeMeta(rows, box) };
}

/** The export gate: an output with invented objects and no label in the frame fails (null = may go). */
export function exportGate(rows: readonly InventedRow[] | null, labelInFrame: boolean): string | null {
  return rows && inventedTotal(rows) > 0 && !labelInFrame ? `Export blocked: ${inventedTotal(rows)} invented objects are shown and the label "${ILLUSTRATIVE_LABEL}" is not in the frame.` : null;
}

/** The provenance.json written next to an output. `extra` adds to the illustrative part (the invented values list). */
export function provenanceJson(o: { output: string; kind: 'image' | 'clip' | 'story'; rows: readonly InventedRow[] | null; box: Box | null; at: string; sources: string[]; extra?: Record<string, unknown> }): string {
  const on = !!o.rows && !!o.box && inventedTotal(o.rows) > 0;
  const base = { output: o.output, kind: o.kind, generatedAt: o.at, mode: on ? 'no-rules' : 'default', layers: { data: o.sources } };
  return JSON.stringify(on ? { ...withIllustrative(base, o.rows, o.box), ...(o.extra ?? {}) } : base, null, 2) + '\n';
}

// ---- PNG text chunk (tEXt "Illustrative"), so the metadata travels inside the image ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b: Uint8Array): number { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** The PNG with a tEXt chunk (Latin-1 keyword and text) right after its IHDR. */
export function pngWithText(png: Uint8Array, keyword: string, text: string): Uint8Array {
  const enc = (s: string) => Uint8Array.from([...s].map((ch) => { const c = ch.charCodeAt(0); return c < 256 ? c : 63; }));
  const data = new Uint8Array([...enc(keyword), 0, ...enc(text)]);
  const type = enc('tEXt'), chunk = new Uint8Array(12 + data.length), dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length); chunk.set(type, 4); chunk.set(data, 8);
  dv.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  const at = 8 + 25;   // signature + IHDR (4 length + 4 type + 13 data + 4 crc)
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, at)); out.set(chunk, at); out.set(png.subarray(at), at + chunk.length);
  return out;
}

/** The tEXt chunks of a PNG, keyword -> text. */
export function pngTexts(png: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {}, dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let i = 8; i + 8 <= png.length;) {
    const len = dv.getUint32(i), type = String.fromCharCode(...png.subarray(i + 4, i + 8));
    if (type === 'tEXt') { const d = png.subarray(i + 8, i + 8 + len), z = d.indexOf(0); out[String.fromCharCode(...d.subarray(0, z))] = String.fromCharCode(...d.subarray(z + 1)); }
    i += 12 + len;
  }
  return out;
}
