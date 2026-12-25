// Real geometry on the buildings' volumes (three/volumes-layer.ts), on
// top of the facade the shader already paints (fx.realFacade): a parapet on the flat roofs and a cornice ledge, both
// swept along the footprint's rings (the courtyards' inner rings too); a plaster colour per building; small objects
// on the flat roofs. Pure values and geometry, no Three.js here.
//
// Honesty ("null over wrong"): what comes from the data is the footprint, its inner rings, the height, the roof's
// shape where tagged (`roof`), the tagged colours (`colour`, `roof_colour`) and the recorded use (`kind`). Everything
// else in this file is DECORATIVE and named so: the parapet's and the cornice's sizes (conventions), a parapet on a
// roof whose shape is not tagged (mode 'flat'), the plaster palette, the rooftop objects. The steps that turn it on
// carry the "illustrative" label (fx/sources.ts, key buildingDetail). Prior art for the approach (no code taken):
// OSM2World (parapets and roof ledges swept along the outline), Streets GL (roof extras placed on a grid inside the
// footprint), slop-newyork.
import { drawnRoof, historicBuilding } from './building-look';
import { familyOfUse } from './building-use';

export interface BuildingDetailLook {
  enabled: boolean;
  /** 'tagged': only on a roof OSM tags flat (roof:shape=flat). 'flat': on every roof drawn flat, the untagged ones
   *  too (decorative there: the shape is not known). 'off': none. Never on a roof with a drawn shape. */
  parapet: 'off' | 'tagged' | 'flat';
  /** The parapet's height and thickness (m): conventions, not data. */
  parapetHeight: number; parapetWidth: number;
  /** The cornice ledge under the roof line: how far it stands out (m; 0 = none) and how tall it is. Decorative. */
  cornice: number; corniceHeight: number;
  /** 'real': a building takes its tagged building:colour, the rest stay as the theme draws them. 'decorative': the
   *  tagged colour first, else a plaster from a small palette by the building's era and recorded use. 'off': unchanged. */
  palette: 'off' | 'real' | 'decorative';
  /** Decorative rooftop objects (stair heads, vents, small units) on the flat roofs, 0..1 their density; 0 = none. */
  clutter: number;
  /** The geometry (parapet, cornice, objects) only on this many of the buildings nearest the view's centre, and only
   *  from this zoom: the far city keeps its plain prisms (the budget). The palette is on every building. */
  near: number; minZoom: number;
}
export const BUILDING_DETAIL: BuildingDetailLook = { enabled: false, parapet: 'flat', parapetHeight: 0.9, parapetWidth: 0.3, cornice: 0.25, corniceHeight: 0.35, palette: 'decorative', clutter: 0.5, near: 1500, minZoom: 15.5 };

export type Pt2 = [number, number];
/** A profile swept along a ring: points [offset, dz], offset in metres out of the wall (negative = into the building),
 *  dz in metres above the wall's top. Drawn in order; the face of each segment looks to its right-hand side turned
 *  a quarter clockwise (so (0,0) -> (0,1) looks outward, as the wall does). */
export type Profile = Pt2[];

/** The parapet: up the outer face, across its top, down its inner face. */
export const parapetProfile = (h: number, w: number): Profile => [[0, 0], [0, h], [-w, h], [-w, 0]];
/** The cornice: its underside, its face, its top (ending on the wall at the roof line). */
export const corniceProfile = (out: number, h: number): Profile => [[0, -h], [out, -h], [out, 0], [0, 0]];

/** Whether a building takes a parapet: never under a drawn roof shape; a tagged flat roof in both modes; a roof whose
 *  shape the data lacks only in 'flat' (decorative), and never a historic one. The result says which, for the count
 *  the layer reports. */
export function parapetOn(p: Record<string, unknown>, mode: BuildingDetailLook['parapet']): 'data' | 'decorative' | null {
  if (mode === 'off' || drawnRoof(p.roof)) return null;
  if (p.roof === 'flat') return 'data';
  if (typeof p.roof === 'string' && p.roof) return null; // a tagged shape we do not draw: not ours to cap
  // A historic building (the pipeline's flag, a church, a year before 1900) almost never has a flat roof: a parapet
  // and roof units on it would be wrong, not merely unknown, so it keeps its plain top until its roof is tagged.
  if (historicBuilding(p)) return null;
  return mode === 'flat' ? 'decorative' : null;
}

const MITRE_MAX = 3; // a mitre longer than 3 x the offset (a corner sharper than ~39 degrees) is squared off

/** Sweeps a profile along a closed ring (first point repeated last; the outer ring counter-clockwise, a hole
 *  clockwise, as core/tile-merge orients them, so "out of the wall" is the right of the direction of travel on both).
 *  Corners are mitred; an edge flagged in `cut` (a tile's clip line) or shorter than 5 cm is skipped and its
 *  neighbours end square on it. Returns triangles: `pos` x, y, dz and `nrm` unit normals, 3 numbers per vertex, and
 *  `along` the metres from the edge's start per vertex (for the facade's uv). */
export function sweepRing(ring: Pt2[], profile: Profile, cut?: boolean[]): { pos: number[]; nrm: number[]; along: number[] } {
  const pos: number[] = [], nrm: number[] = [], along: number[] = [];
  const n = ring.length - 1;
  if (n < 3 || profile.length < 2) return { pos, nrm, along };
  const normals: (Pt2 | null)[] = [];
  for (let i = 0; i < n; i++) {
    const dx = ring[i + 1][0] - ring[i][0], dy = ring[i + 1][1] - ring[i][1], len = Math.hypot(dx, dy);
    normals.push(len < 0.05 || cut?.[i] ? null : [dy / len, -dx / len]);
  }
  const mitre = (a: Pt2 | null, b: Pt2): Pt2 => {
    if (!a) return b;
    const k = 1 + a[0] * b[0] + a[1] * b[1];
    if (k < 2 / (MITRE_MAX * MITRE_MAX)) return b;
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  };
  for (let i = 0; i < n; i++) {
    const ne = normals[i];
    if (!ne) continue;
    const m0 = mitre(normals[(i - 1 + n) % n], ne), m1 = mitre(normals[(i + 1) % n], ne);
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let j = 0; j < profile.length - 1; j++) {
      const [oa, za] = profile[j], [ob, zb] = profile[j + 1];
      const so = ob - oa, sz = zb - za, sl = Math.hypot(so, sz);
      if (sl < 1e-6) continue;
      const fo = sz / sl, fz = -so / sl; // the segment's direction turned a quarter clockwise, in (offset, z)
      const nx = ne[0] * fo, ny = ne[1] * fo;
      const a0 = [x0 + m0[0] * oa, y0 + m0[1] * oa, za], a1 = [x1 + m1[0] * oa, y1 + m1[1] * oa, za];
      const b0 = [x0 + m0[0] * ob, y0 + m0[1] * ob, zb], b1 = [x1 + m1[0] * ob, y1 + m1[1] * ob, zb];
      for (const [v, s] of [[a0, 0], [a1, len], [b1, len], [a0, 0], [b1, len], [b0, 0]] as [number[], number][]) { pos.push(v[0], v[1], v[2]); nrm.push(nx, ny, fz); along.push(s); }
    }
  }
  return { pos, nrm, along };
}

// --- the palette (decorative unless the colour is tagged) ---

/** Plasters by the kind of building, picked per building by its seed. Decorative: none of them is a surveyed colour.
 *  `centre`: the ochres, creams and pale pastels of a Central European old town; `blocks`: the greys and beiges of the
 *  prefab blocks and the pastels of their thermal rehabilitation; `houses`: whites and creams; `works`: the greys of
 *  halls and depots; `stone`: churches and the like. */
export const DETAIL_PLASTERS = {
  centre: ['#e9d6a3', '#e3c88f', '#efe2bf', '#e8cfae', '#dfc6a0', '#e6d9c2', '#d9c9a8', '#e2b98c', '#d7d9b8', '#e8c9b4', '#f0e6cf', '#d2c2a6'],
  blocks: ['#d8d4cc', '#cfcac0', '#e2dccf', '#c9c6c0', '#e6d8b8', '#e3cfa8', '#d5dcc8', '#e4cdb8', '#d0d6dc'],
  houses: ['#f0ebe0', '#ebe3d1', '#e8dcc0', '#f2ead6', '#e2d6c4', '#ece0cc'],
  works: ['#c4c4c0', '#b8bab8', '#cfcdc6', '#bfc3c6'],
  stone: ['#d9cfb8', '#cfc4aa', '#e0d6c0'],
} as const;
export type PlasterFamily = keyof typeof DETAIL_PLASTERS;

const frac = (x: number) => x - Math.floor(x);

/** The palette's family for a building, from what the data records: historic (the pipeline's flag, a church by kind,
 *  a year before 1900) -> stone for worship, else centre; industry -> works; a home (or an unrecorded use) of 15 m or
 *  5 storeys and more -> blocks; a house, or a low building with an inferred gable -> houses; else centre for a
 *  building with any recorded use, blocks for a tall unrecorded one, houses for the rest. */
export function plasterFamily(p: Record<string, unknown>): PlasterFamily {
  const fam = familyOfUse(typeof p.kind === 'string' ? p.kind : null);
  if (fam === 'worship') return 'stone';
  if (historicBuilding(p)) return 'centre';
  if (fam === 'industry') return 'works';
  const levels = typeof p.levels === 'number' ? p.levels : 0;
  const tall = (typeof p.h === 'number' && p.h >= 15) || levels >= 5; // the data's own height, never the drawn 9 m
  if (tall && (fam === 'home' || fam === null)) return 'blocks';
  if (fam === 'home' || (fam === null && drawnRoof(p.roof))) return 'houses';
  return fam === null ? 'houses' : 'centre';
}

/** A building's wall colour: its tagged building:colour first ('data'); else, in 'decorative', a plaster of its
 *  family by its seed; else null (the theme's colour stays). */
export function detailColour(p: Record<string, unknown>, seed: number, mode: BuildingDetailLook['palette']): { color: string; src: 'data' | 'decorative' } | null {
  if (mode === 'off') return null;
  if (typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour)) return { color: p.colour, src: 'data' };
  if (mode !== 'decorative') return null;
  const list = DETAIL_PLASTERS[plasterFamily(p)];
  return { color: list[Math.floor(frac(seed * 17.13 + 0.29) * list.length) % list.length], src: 'decorative' };
}

/** A pitched roof's colour varied per building (decorative): the theme's roof colour made up to 12 % lighter or
 *  darker by the building's seed, so a street of tiled roofs is not one flat tone. `#rrggbb` in, `#rrggbb` out. */
/** A roof's colour varied round `color` by the building's
 *  seed, deterministic (the same at every render and in the export): lightness +-9 %, hue +-3.5 degrees, saturation
 *  +-8 %, all times `k` (0 none, 1 the full spread). Pure. */
export function roofVary(color: string, seed: number, k = 1): string {
  if (!/^#[0-9a-f]{6}$/i.test(color) || !(k > 0)) return color;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d > 1e-9) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  // a sine hash (an integer seed times a constant repeats after ten values)
  const u = (o: number) => frac(Math.sin(seed * 12.9898 + o * 78.233) * 43758.5453) * 2 - 1;
  const H = (h + 3.5 * k * u(0.13) + 360) % 360, S = Math.min(1, Math.max(0, s * (1 + 0.08 * k * u(0.41)))), L = Math.min(1, Math.max(0, l * (1 + 0.09 * k * u(0.77))));
  const C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs(((H / 60) % 2) - 1)), m = L - C / 2;
  const [r1, g1, b1] = H < 60 ? [C, X, 0] : H < 120 ? [X, C, 0] : H < 180 ? [0, C, X] : H < 240 ? [0, X, C] : H < 300 ? [X, 0, C] : [C, 0, X];
  return '#' + [r1, g1, b1].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

export function roofTint(color: string, seed: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const k = 0.88 + 0.24 * frac(seed * 31.7 + 0.61);
  return '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
}

// --- the rooftop objects (decorative) ---

export interface RoofBox { x: number; y: number; /** along the roof's axis, across it, up (m) */ w: number; d: number; h: number; angle: number; kind: 'stair' | 'unit' | 'vent' }
export const ROOF_BOX_COLOURS: Record<RoofBox['kind'], string> = { stair: '', unit: '#b9bcbd', vent: '#8d8a84' }; // '' = the building's own plaster

const hash2 = (a: number, b: number, s: number) => frac(Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453);
/** The distance from a point to the nearest edge of any ring, and whether it is inside the footprint (even-odd over
 *  all the rings, so a courtyard is outside). */
export function insideRings(rings: Pt2[][], x: number, y: number): { inside: boolean; edge: number } {
  let inside = false, edge = Infinity;
  for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
    const [x0, y0] = r[i], [x1, y1] = r[i + 1];
    if ((y0 > y) !== (y1 > y) && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2)) : 0;
    edge = Math.min(edge, Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy)));
  }
  return { inside, edge };
}

/** The objects on one flat roof: a grid of `cell` metres in the roof's own frame (core/facade-real.ts buildingFrame:
 *  origin, angle, size), a share of the cells by `density` and the building's seed, each object jittered in its cell,
 *  kept only if it stands on the roof at least 1.2 m from every edge (the courtyards' too). One stair head at most,
 *  on a roof of 150 m2 and more. Deterministic: the same building, the same objects, at every zoom and render. */
export function roofClutter(rings: Pt2[][], frame: { angle: number; origin: Pt2; size: Pt2 }, seed: number, density: number, max = 12, cell = 7): RoofBox[] {
  const out: RoofBox[] = [];
  if (!(density > 0) || frame.size[0] < 4 || frame.size[1] < 4) return out;
  const c = Math.cos(frame.angle), s = Math.sin(frame.angle);
  const nu = Math.min(24, Math.ceil(frame.size[0] / cell)), nv = Math.min(24, Math.ceil(frame.size[1] / cell));
  let stair = frame.size[0] * frame.size[1] < 150;
  for (let iu = 0; iu < nu && out.length < max; iu++) for (let iv = 0; iv < nv && out.length < max; iv++) {
    const r = hash2(iu, iv, seed * 91.7);
    if (r > density * 0.45) continue;
    const u = (iu + 0.25 + 0.5 * hash2(iu + 0.5, iv, seed * 13.1)) * cell, v = (iv + 0.25 + 0.5 * hash2(iu, iv + 0.5, seed * 29.3)) * cell;
    const x = frame.origin[0] + u * c - v * s, y = frame.origin[1] + u * s + v * c;
    const at = insideRings(rings, x, y);
    const pick = hash2(iu + 0.3, iv + 0.7, seed * 51.9);
    const box: RoofBox = !stair && at.edge >= 2.5 ? { x, y, w: 3.2, d: 2.4, h: 2.5, angle: frame.angle, kind: 'stair' }
      : pick < 0.6 ? { x, y, w: 1.1, d: 0.8, h: 0.8, angle: frame.angle, kind: 'unit' }
      : { x, y, w: 0.6, d: 0.6, h: 1.3, angle: frame.angle, kind: 'vent' };
    if (!at.inside || at.edge < 1.2 + Math.max(box.w, box.d) / 2) continue;
    if (box.kind === 'stair') stair = true;
    out.push(box);
  }
  return out;
}

/** A box as triangles (its four sides and its top, no bottom): `pos` x, y, dz above the roof and `nrm`, 3 per vertex. */
export function boxTriangles(b: RoofBox): { pos: number[]; nrm: number[] } {
  const c = Math.cos(b.angle), s = Math.sin(b.angle), hw = b.w / 2, hd = b.d / 2;
  const corner = (u: number, v: number): Pt2 => [b.x + u * c - v * s, b.y + u * s + v * c];
  const q = [corner(-hw, -hd), corner(hw, -hd), corner(hw, hd), corner(-hw, hd)]; // counter-clockwise
  const pos: number[] = [], nrm: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % 4], len = Math.hypot(x1 - x0, y1 - y0);
    const nx = (y1 - y0) / len, ny = -(x1 - x0) / len;
    for (const [x, y, z] of [[x0, y0, 0], [x1, y1, 0], [x1, y1, b.h], [x0, y0, 0], [x1, y1, b.h], [x0, y0, b.h]]) { pos.push(x, y, z); nrm.push(nx, ny, 0); }
  }
  for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k][0], q[k][1], b.h); nrm.push(0, 0, 1); }
  return { pos, nrm };
}

/** What the geometry costs: the triangles a ring's sweep adds (2 per profile segment per edge). */
export const sweepTriangles = (edges: number, profile: Profile) => edges * (profile.length - 1) * 2;
