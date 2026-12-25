// The realistic facade on the buildings' volumes (three/volumes-layer.ts), one
// surface for the wall, its openings, the windows' light at night, the plants and the roof gardens. Pure values and
// the tested twins of the shader's small formulas; no Three.js here.

export interface FacadeRealLook {
  enabled: boolean;
  /** How much of the realistic facade shows over MapLibre's flat look, 0..1. */
  strength: number;
  /** The warm light bounced inside the street canyon, on the sides out of the sun. */
  bounce: number;
  /** The canyon's occlusion from the height alone: darkness at the foot (0..1) ... */
  ao: number;
  /** ... gone by this height (m): the city's own, Cluj-Napoca's blocks are ~30 m. */
  aoHeight: number;
  /** The window's recess (m) that casts the lintel's and the jamb's shadow into the opening, by the real sun. */
  recess: number;
  /** How much the material's own colour (brick, concrete, stone, glass) replaces the theme's, 0..1; illustrative. */
  materialMix: number;
  /** How much the flat roofs darken from the wall's colour towards a membrane grey. */
  roofTone: number;
  /** The openings drawn by day (the dark panes with the sky in them); the night's lit windows do not depend on it. */
  dayWindows: boolean;
  /** The city's own glow on the walls at night, as a share of the theme's night light (fx.light.nightColor x intensity). */
  nightFloor: number;
  /** The contact shadow at the foot of every wall, 0..1. */
  contact: number;
  /** The tall buildings in glass from this height (m), day and night; 0 = fx.extrusion.glass.fromH decides. */
  glassFromH: number;
  /** The night's reflections in the glass (the city's glow in two colours), 0..1. */
  glassNight: number;
  neonA: string;
  neonB: string;
  /** A building whose height the data lacks is drawn as a 9 m prism (UNKNOWN_H, a convention): with this on, its
   *  DAY openings and planters go up that prism; the night's lit windows keep the ground floor only. */
  unknownFull: boolean;
  /** The closest detail only on the buildings whose height source (h_src) is listed, the others matte
   *  (empty: all); with onlyDated, only the buildings with a year are drawn. */
  onlySources: string[]; onlyDated: boolean;
  /** Facades by recorded use (core/facade-mix.ts) instead of every tall one in glass; off = unchanged. */
  typeMix: boolean;
  /** With typeMix: the share of the glass candidates in glass, and of the 15 m+ homes in prefab panels. */
  glassShare: number;
  panelShare: number;
  /** The ground floor's
   *  height (m; 0 = the storey grid as before, identical output): the first storey is stretched to it, the grid above
   *  shifted down by the difference, so the first windows sit higher, as on a block with shops or a raised ground floor. */
  groundFloor: number;
  /** A plinth (socle) band at the foot of the wall, 0..1 its strength, `plinthHeight` m tall, in `plinthColor`; 0 = none. */
  plinth: number; plinthHeight: number; plinthColor: string;
  /** Cornices: a light band at the top of the ground floor and one under the roof, 0..1; 0 = none. */
  cornice: number;
}
// The canyon's occlusion and the contact shadow lighter and lower, so the first storeys seen from
// the road are not a dark band.
export const FACADE_REAL: FacadeRealLook = { enabled: false, strength: 1, bounce: 0.2, ao: 0.3, aoHeight: 25, recess: 0.18, materialMix: 0.6, roofTone: 0.3, dayWindows: true, nightFloor: 0.55, contact: 0.2, glassFromH: 0, glassNight: 0.8, neonA: '#ff4fb0', neonB: '#3fd8ff', unknownFull: true, onlySources: [] as string[], onlyDated: false, typeMix: false, glassShare: 0.45, panelShare: 0.35, groundFloor: 0, plinth: 0, plinthHeight: 0.9, plinthColor: '#6e665c', cornice: 0 };

/** Plants on the storeys: a planter
 *  along the slab of a share of the bays, foliage rising above it in clumps and trailing below; a look for the utopia
 *  steps, not a survey. */
export interface FacadePlantsLook { enabled: boolean; /** Share of the bays with a planter per storey, 0..1. */ share: number; /** The foliage's size (m): the clumps rise up to ~1.2 x this, the trail hangs up to ~0.7 x this. */ trail: number; /** 0..1, how dense the trailing foliage is. */ density: number; /** Real 3D planters and bushes on the same windows, on close views (three/facade-plants-layer.ts). */ real3d: boolean }
export const FACADE_PLANTS: FacadePlantsLook = { enabled: false, share: 0.55, trail: 1.2, density: 0.85, real3d: false };

/** Gardens on the roofs that could carry them: exactly the pipeline's `green_roof_ha` selection (core/green-roof.ts
 *  greenRoof: a flat roof or a footprint of at least 0.05 ha), so what is seen is the figure on the screen. */
export interface RoofGardenLook { enabled: boolean; /** 0..1, how much of the roof the lawn covers (the rest stays membrane). */ cover: number;
  /** Small trees and shrubs (1.5-3 m) on the green (core/roof-trees.ts); 0..1 their density, 0 none. */ trees: number;
  /** The map's zoom from which they stand (under it only the lawn's texture). */ treesFromZoom: number }
export const ROOF_GARDEN: RoofGardenLook = { enabled: false, cover: 0.85, trees: 1, treesFromZoom: 16 };

/** Rooftop solar: rows of PV modules facing south (azimuth 180) on a share of the SAME
 *  roofs as the gardens (greenRoof, the green_roof_ha selection). The roof is split, never shared: ~12 m blocks picked
 *  by a hash per building go to the panels, the rest stays the garden's (its own rule unchanged). Illustrative; no
 *  energy figure is drawn from it (there is no model). */
export interface RoofSolarLook { enabled: boolean; /** 0..1, the mean share of a flagged roof's blocks under panels (varied +-20 % per building). */ share: number; /** Row pitch north-south (m): the module's footprint plus the gap its shadow needs. */ pitch: number }
export const ROOF_SOLAR: RoofSolarLook = { enabled: false, share: 0.45, pitch: 2.4 };

/** The share of a building's roof blocks under panels: the step's share, varied by the building's hash (0..1), clamped. Pure
 *  twin of the shader's `uSolar * (0.8 + 0.4 * hh(...))`. */
export function solarShare(share: number, h: number): number { return Math.min(1, Math.max(0, share * (0.8 + 0.4 * h))); }

export interface RoofFrame { angle: number; origin: [number, number]; size: [number, number] }
export function roofFrame(ring: [number, number][]): RoofFrame {
  const pts = ring.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  const span = (a: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of hull) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    return { u0, u1, v0, v1, area: (u1 - u0) * (v1 - v0) };
  };
  let best = 0, bestArea = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const [x0, y0] = hull[i], [x1, y1] = hull[(i + 1) % hull.length];
    if (Math.hypot(x1 - x0, y1 - y0) < 1e-6) continue;
    const a = Math.atan2(y1 - y0, x1 - x0), area = span(a).area;
    if (area < bestArea - 1e-9) { bestArea = area; best = a; }
  }
  const q = Math.PI / 2;
  let angle = best - q * Math.round(best / q); // into [-45, 45] degrees
  if (angle <= -Math.PI / 4 + 1e-9) angle += q;  // (-45, 45]
  const b = span(angle);
  if (!isFinite(b.u0)) return { angle: 0, origin: [0, 0], size: [0, 0] };
  const c = Math.cos(angle), s = Math.sin(angle);
  return { angle, origin: [b.u0 * c - b.v0 * s, b.u0 * s + b.v0 * c], size: [b.u1 - b.u0, b.v1 - b.v0] };
}
/** One frame for a whole building: from every ring of all its pieces at once, so a building cut by tile edges or made
 *  of several polygons has one axis and one corner. The axis is the walls' own direction (the direction, folded into
 *  90 degrees, along which the most wall length runs, within 3 degrees) when at least 40% of the walls follow it;
 *  else the minimum-area rectangle's, as roofFrame. Edges inside one ring only, and none flagged in `cuts` (a tile's
 *  clip line, core/tile-merge.ts). */
export function buildingFrame(rings: [number, number][][], cuts?: boolean[][]): RoofFrame {
  const pts = rings.flat();
  if (pts.length < 3) return { angle: 0, origin: [0, 0], size: [0, 0] };
  const q = Math.PI / 2, fold = (a: number) => ((a % q) + q) % q;
  const walls: { a: number; len: number }[] = [];
  let total = 0;
  for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
    const dx = r[i + 1][0] - r[i][0], dy = r[i + 1][1] - r[i][1], len = Math.hypot(dx, dy);
    if (len < 0.05 || cuts?.[rings.indexOf(r)]?.[i]) continue; // a tile's cut is no wall
    walls.push({ a: fold(Math.atan2(dy, dx)), len }); total += len;
  }
  const tol = (3 * Math.PI) / 180;
  const near = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(d, q - d) <= tol; };
  let bestA = 0, bestLen = 0;
  for (const w of walls) {
    let sum = 0, wsum = 0, ref = w.a;
    for (const o of walls) if (near(o.a, ref)) { let d = o.a - ref; if (d > q / 2) d -= q; if (d < -q / 2) d += q; sum += o.len; wsum += o.len * d; }
    if (sum > bestLen + 1e-9) { bestLen = sum; bestA = ref + wsum / sum; }
  }
  if (!(total > 0) || bestLen < 0.4 * total) return roofFrame(pts);
  let angle = bestA - q * Math.round(bestA / q);
  if (angle <= -Math.PI / 4 + 1e-9) angle += q;
  const c = Math.cos(angle), s = Math.sin(angle);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of pts) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  return { angle, origin: [u0 * c - v0 * s, u0 * s + v0 * c], size: [u1 - u0, v1 - v0] };
}
/** A point's metres in the roof's frame, from its rectangle's corner (pure twin of what the roof vertices carry). */
export function roofUv(f: RoofFrame, x: number, y: number): [number, number] {
  const c = Math.cos(f.angle), s = Math.sin(f.angle), dx = x - f.origin[0], dy = y - f.origin[1];
  return [dx * c + dy * s, -dx * s + dy * c];
}
/** The panel blocks' size along each axis: ~12 m, stretched so a whole number of them fills the rectangle (the 0.6 m
 *  walkway at their joints then runs along the roof's edges too). */
export function roofBlocks(size: [number, number], target = 12): [number, number] {
  return [size[0] / Math.max(1, Math.round(size[0] / target)), size[1] / Math.max(1, Math.round(size[1] / target))];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The sun's light on the facades by its altitude (degrees): its colour (white high up, amber at the horizon, the
 *  golden hour between) and its strength (0 once it is set, full above 8 degrees), as the shader multiplies them. */
export function sunTint(altitudeDeg: number): { color: [number, number, number]; strength: number } {
  const w = smooth(0, 25, altitudeDeg);
  const amber: [number, number, number] = [1.0, 0.62, 0.36], white: [number, number, number] = [1.0, 0.97, 0.92];
  return { color: amber.map((v, i) => v + (white[i] - v) * w) as [number, number, number], strength: smooth(-1, 8, altitudeDeg) };
}

/** The ground floor's remap of the metres up a wall (the pure twin of the shader's line): under `ground` the
 *  first storey is stretched from `storey` to `ground` metres, above it the grid is shifted down; `ground` 0 = y. */
export function groundFloorY(y: number, storey: number, ground: number): number {
  if (!(ground > 0)) return y;
  return y < ground ? (y * storey) / ground : y - (ground - storey);
}
