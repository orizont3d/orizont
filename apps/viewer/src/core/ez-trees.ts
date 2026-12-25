// Procedural trees (ez-tree, vendored in vendor/ez-tree, MIT) for the garden city, illustrative. The new park on the
// hero car park, trees on a jittered grid inside its footprint. (the street rows): trees in rows on both sides of the
// streets around the car park, every `spacing` metres. Nothing here is a planting plan or a count of real trees: the
// step's text says "illustrative". A few tree variants are grown once from fixed seeds and drawn instanced
// (three/ez-trees-layer.ts); here only where they stand, a pure function of the geometry and the look (a hash, never
// Math.random), so every render places the same trees (N7).
import { HERO_PARK } from './car-lift';
import { ALLEYS, alleyTrees, alleysIn, localOf } from './park-alleys';

type Pt = [number, number];
export interface TreeLookBase {
  enabled: boolean;
  /** Their heights [low, high], metres. */
  height: [number, number];
  /** The most trees drawn (thinned evenly beyond). */
  max: number;
  /** The variants' presets (vendor/ez-tree/presets) and the seed they grow from. */
  variants: string[];
  seed: number;
  /** Leaves' and bark's colours. */
  leaf: string;
  bark: string;
  /** The wind's sway, 0 = still (and always still under reduced motion). */
  wind: number;
  /** Realism. 'full': the near trees as their preset was made (every section, the leaves as crossed cards);
   *  'lite' (the default): lighter, for hundreds of trees without the LOD. */
  detail?: 'lite' | 'full';
  /** The season of the species' leaves (three/trees/species.ts), 0 summer .. 1 early November; each tree a little
   *  earlier or later by its hash. Only for species variants (tei, artar, castan, mesteacan, plop). */
  autumn?: number;
  /** 0..1 towards a fresh spring green (#9ccf5a), after the season. */
  lighten?: number;
  /** How much paler (0-1, added to `lighten`) the leaves of the trees estimated from the canopy model (`real:
   *  'canopy'`) are than the mapped ones, so the two read apart in 3D too */
  estimated?: number;
  /** The illustrative rows along another layer's lines instead of the streets (`source` a place source, `layer` its
   *  tile layer, kept where `prop` is one of `values`; the row's class from `classProp`), e.g. the top class of the
   *  missing-trees layer. Illustrative: never a planting plan. */
  rowsFrom?: { source: string; layer: string; prop: string; values: (number | string)[]; classProp?: string };
  /** The leaf colour of the illustrative rows (not of the trees the data has), so they read apart from the real ones. */
  rowLeaf?: string;
  /** The illustrative rows kept but not drawn on this step (a state of the same layer: no reload between steps). */
  rowsHidden?: boolean;
  /** 'scene': the trees lit by the scene's sun at the clip's clock (azimuth, altitude, its warm colour low down) and
   *  the light through the leaves against it; 'fixed' (the default): the light from the south-west as before. */
  light?: 'scene' | 'fixed';
  /** The trees rise from the ground to their height over this many seconds
   *  from the layer's first drawn frame, on the clip's clock; absent or 0, or under reduced motion: at their height at once. */
  grow?: number;
  /** Each variant's own seed (by its index in `variants`), so a species
   *  grows the same tree whichever other models are on the map; absent: `seed` + the variant's index, as before. */
  seeds?: number[];
  /** How much the trees of a species differ in color, 0..1: 1 (the default) each a little earlier or later in the
   *  season and a shade lighter or darker by its hash, as before; 0 every tree exactly its species' color at `autumn`. */
  spread?: number;
  /** The fixed light's strengths. With `ambient` set the ambient light is neutral
   *  white at that strength (no tint) and the sun white at `sun` (default 1); absent: the blue-white 0.85 and the white 1 of
   *  before. */
  ambient?: number;
  sun?: number;
  /** The leaves' occlusion relaxed and a soft fill added (the shader's uLift), without turning their color towards the
   *  spring green as `lighten` does; absent: `lighten`. */
  lift?: number;
  /** 17:34 ("the small trees are sticks without a crown"): the far leaf cards keep their crown (their alpha
   *  raised with the texture's mip level, three/ez-trees-layer.ts LEAF_KEEP); absent: as before. */
  keepLeaves?: boolean;
}
/** A variant's seed: its own (look.seeds) or the look's seed plus its index. */
export const variantSeed = (look: Pick<TreeLookBase, 'seed' | 'seeds'>, i: number) => look.seeds?.[i] ?? look.seed + i;
/** The fixed light of a tree layer (no scene sun): the sun's direction (local frame, x east, y north, z up), color and strength,
 *  the ambient's color and strength. The map's layer and the legend's pictures of the trees light them with this. */
export function fixedLight(look: Pick<TreeLookBase, 'ambient' | 'sun'>) {
  const neutral = look.ambient !== undefined;
  return { dir: [-0.4, -0.5, 1] as [number, number, number], sunColor: '#ffffff', sun: look.sun ?? 1, ambientColor: neutral ? '#ffffff' : '#dfe6ff', ambient: neutral ? look.ambient! : 0.85 };
}
/** The leaves' lift (the shader's uLift): the look's `lift`, else its `lighten`, 0..1. */
export const leafLift = (look: Pick<TreeLookBase, 'lift' | 'lighten'>) => Math.max(0, Math.min(1, look.lift ?? look.lighten ?? 0));
export interface ParkTreesLook extends TreeLookBase {
  /** The park's footprint (GeoJSON, a data path). */
  src: string;
  /** The grid's step, metres. */
  spacing: number;
  /** 'alleys' lines gravel alleys with trees and
   *  leaves lawn clearings and a few groups (core/park-alleys.ts); 'grid' (the default) the jittered grid. */
  layout?: 'grid' | 'alleys' | 'plan';
  /** Layout 'plan', core/park-plan.ts, its look over PARK_PLAN. */
  plan?: Partial<import('./park-plan').ParkPlanLook>;
  /** The alleys' look (core/park-alleys.ts ALLEYS) over its defaults. */
  alleys?: Partial<import('./park-alleys').AlleyLook>;
}
export interface StreetTreesLook extends TreeLookBase {
  /** Keep only the mapped trees within this many metres of a dated building's footprint (data/<place>/dated-buildings.geojson) */
  nearDated?: number;
  /** Around this point [lng, lat], within `radius` metres. */
  centre: Pt;
  radius: number;
  /** Along the street, metres between two trees; and out from the street's axis, metres, on both sides. */
  spacing: number;
  side: number;
  /** The street classes (the streets archive's `class`) that get rows. */
  classes: string[];
  /** Realism: the row's distance from the axis by the street's class (its half width plus the pavement), metres;
   *  a class not listed keeps `side`. */
  sideBy?: Record<string, number>;
  /** The trees the data has, kept where they stand: 'osm' the mapped trees (sources.trees, natural=tree, OpenStreetMap
   *  ODbL), 'canopy' also the treetops of the canopy height model (sources['trees-canopy'], their height too). The
   *  illustrative rows then skip `gap` metres around each. */
  real?: ('osm' | 'canopy')[];
  gap?: number;
  /** No illustrative tree inside a building's footprint (sources.buildings) or within `clear` metres of one. */
  avoidBuildings?: boolean;
  /** No row and no fill tree
   *  inside the new park (`avoid`, fx.parkTrees.src) or within this many metres of its edge (default 8); the park keeps
   *  only its own fx.parkTrees. */
  parkMargin?: number;
  /** A canopy treetop within a carriageway's half width plus `roadMargin` (1 m) moves its trunk off it, at most
   *  `roadShift` (3 m), else is left out (offCarriageway); OSM's mapped trees never move. */
  roadMargin?: number;
  roadShift?: number;
  clear?: number;
  /** The open green ground within the radius (sources.utopia `green`,
   *  OpenStreetMap parks and woods) filled on a jittered grid `spacing` metres apart, at most `max` (thinned evenly),
   *  none in a building, on a street's band (`street` metres from its axis) or within `gap` of a tree the data has.
   *  Illustrative, as the rows. */
  fill?: { spacing: number; max: number; street?: number };
}
const BASE = { height: [9, 15] as [number, number], variants: ['oak_small', 'ash_small', 'aspen_medium'], seed: 8, leaf: '#6fa04a', bark: '#6b5844', wind: 0.6 };
export const PARK_TREES: ParkTreesLook = { enabled: false, ...BASE, src: 'data/cluj-napoca/utopia-hero.geojson', spacing: 13, max: 140 };
export const STREET_TREES: StreetTreesLook = { enabled: false, ...BASE, height: [8, 12], centre: HERO_PARK, radius: 320, spacing: 12, side: 8, max: 180,
  classes: ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'] };

export const parkTreesLook = (fx: Record<string, unknown> | undefined): ParkTreesLook => ({ ...PARK_TREES, ...((fx?.parkTrees ?? {}) as Partial<ParkTreesLook>) });
export const streetTreesLook = (fx: Record<string, unknown> | undefined): StreetTreesLook => ({ ...STREET_TREES, ...((fx?.streetTrees ?? {}) as Partial<StreetTreesLook>) });

export interface PlacedTree { lng: number; lat: number; variant: number; h: number; rot: number; /** Metres over the ground it stands on (a planter on a roof); 0 when absent */ z?: number; /** where the place comes from: the data (osm, canopy) or a rule (illustrative, absent) */ real?: 'osm' | 'canopy' }

/** A fixed hash of two integers and a seed, in [0, 1). */
export function hash01(a: number, b: number, seed: number): number {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

function inRing(p: Pt, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Inside a polygon (its outer ring, not in a hole). */
export const inPolygon = (p: Pt, poly: Pt[][]) => inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h));

export function tree(lng: number, lat: number, i: number, j: number, look: TreeLookBase): PlacedTree {
  const [lo, hi] = look.height;
  return { lng, lat, variant: Math.floor(hash01(i, j, look.seed + 1) * look.variants.length), h: lo + (hi - lo) * hash01(i, j, look.seed + 2), rot: hash01(i, j, look.seed + 3) * Math.PI * 2 };
}
/** At most `max`, thinned evenly (the same ones every time). */
const thin = <T>(a: T[], max: number) => (a.length <= max ? a : Array.from({ length: max }, (_, k) => a[Math.floor((k * a.length) / max)]));

/** Trees on a jittered grid inside the polygons, `spacing` apart, `margin` metres in from no edge test. */
export function parkTreesIn(polys: Pt[][][], look: ParkTreesLook): PlacedTree[] {
  const out: PlacedTree[] = [];
  for (const poly of polys) {
    const ring = poly[0]; if (!ring?.length) continue;
    const lngs = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
    const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2, kx = mLng(lat0), s = look.spacing;
    const x0 = Math.min(...lngs) * kx, x1 = Math.max(...lngs) * kx, y0 = Math.min(...lats) * M_LAT, y1 = Math.max(...lats) * M_LAT;
    for (let gy = Math.floor(y0 / s); gy * s <= y1; gy++) for (let gx = Math.floor(x0 / s); gx * s <= x1; gx++) {
      // jitter within the cell, a third of the step at most each way
      const x = (gx + 0.5 + (hash01(gx, gy, look.seed) - 0.5) * 0.66) * s, y = (gy + 0.5 + (hash01(gy, gx, look.seed) - 0.5) * 0.66) * s;
      const p: Pt = [x / kx, y / M_LAT];
      if (inPolygon(p, poly)) out.push(tree(p[0], p[1], gx, gy, look));
    }
  }
  return thin(out, look.max);
}

/** A tree the data has: its place, its height when the data gives one (the canopy model), where it comes from. */
export interface RealTree { lng: number; lat: number; h?: number; kind: 'osm' | 'canopy' }

/** Distance in metres from p to the segment ab (all in local metres). */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** The carriageway's width by the streets archive's class
 *  (sources.streets `ways`), metres, the same defaults as three/roads.ts ROAD_METRES and pipeline blocks_osm CLASS_M. */
export const CARRIAGEWAY_M: Record<string, number> = { motorway: 14, trunk: 12, primary: 12, secondary: 8, tertiary: 7, unclassified: 5.5, residential: 5.5,
  living_street: 5.5, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 5.5, tertiary_link: 5.5, service: 3.5 };

/** A canopy treetop on a carriageway (its half width plus `margin`): the trunk moved straight out to the nearest point
 *  off it (and off every other carriageway) when that is at most `maxShift` metres away; null when farther (the middle
 *  of the road: the point is left out). Off every carriageway: the point as it is. All in local metres; `segs` the
 *  carriageways' axes as [ax, ay, bx, by, halfWidth]. Pure. */
export function offCarriageway(x: number, y: number, segs: number[][], margin = 1, maxShift = 3): Pt | null {
  const hit = (px: number, py: number) => {
    let best: { over: number; nx: number; ny: number } | null = null;
    for (const [ax, ay, bx, by, hw] of segs) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
      const qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(px - qx, py - qy), over = hw + margin - d;
      if (over > 1e-9 && (!best || over > best.over)) best = { over, nx: d > 1e-9 ? (px - qx) / d : 0, ny: d > 1e-9 ? (py - qy) / d : 0 };
    }
    return best;
  };
  let px = x, py = y;
  // a few steps (a corner between two carriageways may need a second push); never past maxShift in all
  for (let k = 0; k < 4; k++) {
    const h = hit(px, py);
    if (!h) return Math.hypot(px - x, py - y) <= maxShift + 1e-9 ? [px, py] : null;
    if (h.nx === 0 && h.ny === 0) return null;
    px += h.nx * (h.over + 0.01); py += h.ny * (h.over + 0.01);
    if (Math.hypot(px - x, py - y) > maxShift + 1e-9) return null;
  }
  return hit(px, py) ? null : [px, py];
}

/** Trees in rows on both sides of the lines, within `radius` of `centre`, none inside `avoid` (the park).
 *  Realism: `opts.classOf[i]` the class of line i (the row's distance from the axis by `look.sideBy`, so a row
 *  stands on the pavement, not on the carriageway); `opts.real` the trees the data has, kept where they stand (with
 *  `look.gap` metres free around each for the rows); `opts.buildings` the footprints no row tree stands in or within
 *  `look.clear` metres of. The real trees are never thinned; the rows are, to `max`. */
export function streetTreesAlong(lines: Pt[][], look: StreetTreesLook, avoid: Pt[][][] = [], opts: { classOf?: string[]; real?: RealTree[]; buildings?: Pt[][][]; green?: Pt[][][]; roads?: { lines: Pt[][]; classOf: string[] }; water?: Pt[][][] } = {}): PlacedTree[] {
  const [c0, c1] = look.centre, kx = mLng(c1);
  const local = (p: Pt): Pt => [(p[0] - c0) * kx, (p[1] - c1) * M_LAT];
  const seen = new Set<string>(), out: PlacedTree[] = [], cell = look.spacing * 0.6;
  // the real trees first, each with its cell taken (the rows keep `gap` from them)
  const realOut: PlacedTree[] = [], gap = look.gap ?? 4, taken = new Set<string>(), gk = (x: number, y: number) => `${Math.floor(x / gap)}:${Math.floor(y / gap)}`;
  // The carriageways near the centre (opts.roads), for the canopy treetops that fall on them; OSM's mapped trees
  // stay exactly where they are
  const segs: number[][] = [];
  opts.roads?.lines.forEach((line, li) => {
    const hw = (CARRIAGEWAY_M[opts.roads!.classOf[li]] ?? 0) / 2;
    if (!hw) return;
    for (let k = 1; k < line.length; k++) { const a = local(line[k - 1]), b = local(line[k]); if (Math.min(Math.hypot(a[0], a[1]), Math.hypot(b[0], b[1])) < look.radius + 500) segs.push([a[0], a[1], b[0], b[1], hw]); }
  });
  for (const r of opts.real ?? []) {
    let [x, y] = local([r.lng, r.lat]);
    if (Math.hypot(x, y) > look.radius) continue;
    let lng = r.lng, lat = r.lat;
    if (r.kind === 'canopy' && segs.length) {
      // the carriageways whose box (grown by their half width, the margin and the shift) holds the point
      const reach = (look.roadMargin ?? 1) + (look.roadShift ?? 3) + 0.1;
      const near = segs.filter((g) => x > Math.min(g[0], g[2]) - g[4] - reach && x < Math.max(g[0], g[2]) + g[4] + reach && y > Math.min(g[1], g[3]) - g[4] - reach && y < Math.max(g[1], g[3]) + g[4] + reach);
      const q = offCarriageway(x, y, near, look.roadMargin ?? 1, look.roadShift ?? 3);
      if (!q) continue;
      if (q[0] !== x || q[1] !== y) { [x, y] = q; lng = c0 + x / kx; lat = c1 + y / M_LAT; }
    }
    const i = Math.round(x * 10), j = Math.round(y * 10), t = tree(lng, lat, i, j, look);
    realOut.push({ ...t, h: r.h && r.h > 2 ? r.h : t.h, real: r.kind });
    taken.add(gk(x, y));
  }
  const nearReal = (x: number, y: number) => { if (!taken.size) return false; const gx = Math.floor(x / gap), gy = Math.floor(y / gap); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (taken.has(`${gx + a}:${gy + b}`)) return true; return false; };
  // the buildings near the centre, in local metres, with their boxes
  const clear = look.clear ?? 1.5;
  const blds = (opts.buildings ?? []).map((poly) => poly.map((ring) => ring.map(local))).map((poly) => {
    const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]);
    return { poly, box: [Math.min(...xs) - clear, Math.min(...ys) - clear, Math.max(...xs) + clear, Math.max(...ys) + clear] };
  }).filter((b) => b.poly[0].length > 2 && Math.hypot(Math.max(Math.abs(b.box[0]), Math.abs(b.box[2])), Math.max(Math.abs(b.box[1]), Math.abs(b.box[3]))) < look.radius * 2 + 200);
  const inBuilding = (x: number, y: number) => blds.some((b) => x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3] && (inPolygon([x, y], b.poly) || b.poly.some((ring) => ring.some((p, k) => k > 0 && segDist(x, y, ring[k - 1][0], ring[k - 1][1], p[0], p[1]) < clear))));
  // the park (avoid) in local metres with its box grown by the margin: inside, or within the margin of an edge
  const margin = Math.max(0, look.parkMargin ?? 8);
  const parks = avoid.map((poly) => poly.map((ring) => ring.map(local))).filter((poly) => (poly[0]?.length ?? 0) > 2).map((poly) => {
    const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]);
    return { poly, box: [Math.min(...xs) - margin, Math.min(...ys) - margin, Math.max(...xs) + margin, Math.max(...ys) + margin] };
  });
  const inPark = (x: number, y: number) => parks.some((b) => x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3] && (inPolygon([x, y], b.poly) || (margin > 0 && b.poly.some((ring) => ring.some((p, k) => k > 0 && segDist(x, y, ring[k - 1][0], ring[k - 1][1], p[0], p[1]) < margin)))));
  lines.forEach((line, li) => {
    const cls = opts.classOf?.[li], side = (cls ? look.sideBy?.[cls] : undefined) ?? look.side;
    // A line of a class the look does not list has no row (`classes: []`: the data's trees only)
    if (cls !== undefined && !look.classes.includes(cls)) return;
    let carry = look.spacing / 2;
    for (let k = 1; k < line.length; k++) {
      const a = local(line[k - 1]), b = local(line[k]), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = -dy / len, ny = dx / len;
      let d = carry;
      for (; d <= len; d += look.spacing) {
        const x = a[0] + (dx * d) / len, y = a[1] + (dy * d) / len;
        for (const sg of [1, -1]) {
          // Where a building stands at the row's distance, the tree tries nearer the kerb (0.8, then 0.65 of it)
          for (const off of [side, side * 0.8, side * 0.65]) {
            const px = x + nx * sg * off, py = y + ny * sg * off;
            if (Math.hypot(px, py) > look.radius) break;
            const key = `${Math.round(px / cell)}:${Math.round(py / cell)}`;
            if (seen.has(key)) break;
            const p: Pt = [c0 + px / kx, c1 + py / M_LAT];
            if (inPark(px, py) || nearReal(px, py)) break;
            if (inBuilding(px, py)) continue;
            seen.add(key);
            out.push(tree(p[0], p[1], li * 4096 + k, Math.round(d) * 2 + (sg > 0 ? 1 : 0), look));
            break;
          }
        }
      }
      carry = d - len;
    }
  });
  // The open green ground filled (look.fill), clear of the streets' bands, the buildings and the real trees
  const fillOut: PlacedTree[] = [];
  const f = look.fill;
  if (f && f.spacing > 0 && f.max > 0 && opts.green?.length) {
    const band = f.street ?? 6, segCell = 20, segs = new Map<string, number[]>(), S: number[] = [];
    for (const line of lines) for (let k = 1; k < line.length; k++) {
      const a = local(line[k - 1]), b = local(line[k]), id = S.length / 4;
      S.push(a[0], a[1], b[0], b[1]);
      const gx0 = Math.floor((Math.min(a[0], b[0]) - band) / segCell), gx1 = Math.floor((Math.max(a[0], b[0]) + band) / segCell), gy0 = Math.floor((Math.min(a[1], b[1]) - band) / segCell), gy1 = Math.floor((Math.max(a[1], b[1]) + band) / segCell);
      if ((gx1 - gx0) * (gy1 - gy0) > 400) continue;
      for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) { const key = `${gx}:${gy}`; const l = segs.get(key); if (l) l.push(id); else segs.set(key, [id]); }
    }
    const onStreet = (x: number, y: number) => (segs.get(`${Math.floor(x / segCell)}:${Math.floor(y / segCell)}`) ?? []).some((id) => segDist(x, y, S[id * 4], S[id * 4 + 1], S[id * 4 + 2], S[id * 4 + 3]) < band);
    const s = f.spacing, fillSeen = new Set<string>();
    const rowsNear = (x: number, y: number) => { const gx = Math.round(x / cell), gy = Math.round(y / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (seen.has(`${gx + a}:${gy + b}`)) return true; return false; };
    for (const poly of opts.green) {
      const lp = poly.map((ring) => ring.map(local));
      const ring = lp[0]; if (!ring || ring.length < 3) continue;
      const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
      const x0 = Math.max(Math.min(...xs), -look.radius), x1 = Math.min(Math.max(...xs), look.radius), y0 = Math.max(Math.min(...ys), -look.radius), y1 = Math.min(Math.max(...ys), look.radius);
      for (let gy = Math.floor(y0 / s); gy * s <= y1; gy++) for (let gx = Math.floor(x0 / s); gx * s <= x1; gx++) {
        const x = (gx + 0.5 + (hash01(gx, gy, look.seed + 21) - 0.5) * 0.7) * s, y = (gy + 0.5 + (hash01(gy, gx, look.seed + 22) - 0.5) * 0.7) * s;
        if (fillSeen.has(`${gx}:${gy}`) || Math.hypot(x, y) > look.radius || !inPolygon([x, y], lp)) continue;
        if (rowsNear(x, y) || nearReal(x, y) || onStreet(x, y) || inBuilding(x, y)) continue;
        const p: Pt = [c0 + x / kx, c1 + y / M_LAT];
        if (inPark(x, y)) continue;
        fillSeen.add(`${gx}:${gy}`);
        fillOut.push(tree(p[0], p[1], gx * 7919 + 1, gy * 7919 + 3, look));
      }
    }
  }
  // No tree on the water (the river, the lakes): neither one the data has (a canopy top from the winter imagery over
  // the bank's reflection) nor a drawn one (a row along a bridge). A tree on the bank stays.
  const all = [...realOut, ...thin(out, look.max), ...thin(fillOut, f?.max ?? 0)];
  return opts.water?.length ? withoutWater(all, opts.water) : all;
}

/** The polygons of a GeoJSON (Polygon and MultiPolygon features). */
export function polygonsOf(fc: { features?: { geometry?: { type: string; coordinates: unknown } | null }[] } | null): Pt[][][] {
  const out: Pt[][][] = [];
  for (const f of fc?.features ?? []) {
    const g = f.geometry; if (!g) continue;
    if (g.type === 'Polygon') out.push(g.coordinates as Pt[][]);
    else if (g.type === 'MultiPolygon') out.push(...(g.coordinates as Pt[][][]));
  }
  return out;
}

/** The park as alleys (look.layout 'alleys'): the trees lining them and in a few groups, none on the landing pad
 *  (`pad` [lng, lat], within look.alleys.padClear) nor within look.alleys.buildingClear of a building (`buildings`,
 *  [lng, lat] polygons). Also the alleys themselves ([lng, lat] lines) for the map's gravel strokes. Pure. */
export function parkAlleyTreesIn(polys: Pt[][][], look: ParkTreesLook, pad: Pt | null, buildings: Pt[][][] = []): { trees: PlacedTree[]; alleys: Pt[][] } {
  const all = polys.flatMap((p) => p[0] ?? []);
  if (all.length < 3) return { trees: [], alleys: [] };
  const o: Pt = [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length];
  const L = localOf(o), lp = polys.map((poly) => poly.map((r) => r.map(L.to)));
  const near = buildings.map((b) => b.map((r) => r.map(L.to))).filter((b) => b[0]?.some(([x, y]) => Math.hypot(x, y) < 600));
  const a = { ...ALLEYS, seed: look.seed, ...(look.alleys ?? {}) };
  const lines = alleysIn(lp, a);
  const placed = alleyTrees(lp, lines, a, pad ? L.to(pad) : null, near).map((t) => { const p = L.from([t.x, t.y]); return tree(p[0], p[1], t.i, t.j, look); });
  return { trees: thin(placed, look.max), alleys: lines.map((l) => l.map(L.from)) };
}

/** The trees not standing on water (`water`: polygons in lng / lat, holes kept: an island keeps its trees). */
export function withoutWater<T extends { lng: number; lat: number }>(trees: T[], water: Pt[][][]): T[] {
  const boxes = water.map((poly) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of poly[0] ?? []) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; });
  return trees.filter((t) => !water.some((poly, i) => { const bx = boxes[i]; return t.lng >= bx[0] && t.lng <= bx[2] && t.lat >= bx[1] && t.lat <= bx[3] && inPolygon([t.lng, t.lat], poly); }));
}
