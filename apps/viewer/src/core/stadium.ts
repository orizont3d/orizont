// The model is drawn once in "model metres" (the bowl's outer radius is OUTER) and each stadium stretches it to its
// own footprint: the length along its axis, the width across, turned to its bearing. A model, said so on screen: the
// shape is not the building's; its place, direction and size are. Pure: the numbers; the Three layer is
// three/stadiums-layer.ts.

/** What the pipeline's stadiums step writes for each stadium (stadiums.geojson properties). */
export interface StadiumFootprint { id: string; name: string; name_en?: string | null; center: [number, number]; bearing: number; bearing_src?: string; length_m: number; width_m: number; pitch_length_m?: number | null; pitch_width_m?: number | null }

export interface StadiumsLook {
  enabled: boolean;
  grass?: string;
  /** The stands and the roof (a pale, bright stadium); the seats a shade into `seat`. */
  color: string;
  seat: string;
  /** The roof ring: drawn, and how see-through. */
  roof: boolean;
  roofOpacity: number;
  /** The bright rim on the roof's inner edge, and how much the model glows on its own (0 = lit by the scene only). */
  rim: boolean;
  glow: number;
  /** The model's height as a share of the reference's (1 = a 46 m roof for a 260 m stand, scaled with the footprint). */
  heightScale: number;
  /** A ceiling for the roof's height in metres (0 = none). */
  maxHeight: number;
  /** The four floodlight masts of the reference model: off, since OSM maps none here. */
  masts: boolean;
  /** The buildings under a stadium's footprint taken out of the buildings layer (the model stands in their place). */
  hideBuildings: boolean;
}

export const STADIUMS: StadiumsLook = { enabled: false, color: '#eef3ff', seat: '#bcd0ff', roof: true, roofOpacity: 0.6, rim: true, glow: 0.55, heightScale: 1, maxHeight: 0, masts: false, hideBuildings: true, grass: '' };

/** The model's own sizes, in model metres (the reference's lathe profiles): radius, height. */
export const OUTER = 130;
export const BOWL_PROFILE: [number, number][] = [[78, 0], [80, 4], [104, 18], [106, 21], [126, 38], [130, 40], [130, 0]];
export const SEATS_PROFILE: [number, number][] = [[84, 6], [102, 17], [108, 23], [124, 36]];
export const ROOF = { inner: 92, outer: 136, y: 46, rim: 1.6 };
/** The reference pitch (model metres) and the bowl's inner radius it must stay inside. */
export const PITCH = { length: 112, width: 72, y: 1.2 };
export const INNER = 78;
export const FIT = 0.98;
export const MIN_DEPTH = 0.35;

export interface StadiumPlacement {
  center: [number, number];
  /** Radians, the turn about the vertical that lays the model's long axis (x) on the footprint's bearing; the layer's
   *  frame is x east, y north, z up, and a bearing is clockwise from north. */
  rotation: number;
  /** Model metres to metres: along the axis, across it, and up. */
  sx: number; sz: number; sy: number;
  /** The stands' depth as a share of the reference's, MIN_DEPTH..1: under 1 the bowl's opening is widened (the outer
   *  edge stays on the footprint) so the mapped pitch fits inside it (`standRadius`). */
  depth: number;
  /** The mapped one when known, else the reference's, stretched with the bowl; shrunk only when even the thinnest
   *  stands leave no room for it. */
  pitch: [number, number];
  pitchMapped: boolean;
  /** The roof's height above the ground, metres. */
  top: number;
}

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** The placement of the model on a footprint; null when the footprint has no usable size (nothing is drawn). */
export function placeStadium(f: StadiumFootprint, look: Pick<StadiumsLook, 'heightScale' | 'maxHeight'> = STADIUMS): StadiumPlacement | null {
  if (!f || !Array.isArray(f.center) || !finite(f.center[0]) || !finite(f.center[1]) || !finite(f.length_m) || !finite(f.width_m) || f.length_m <= 0 || f.width_m <= 0 || !finite(f.bearing)) return null;
  // The roof ring is the model's widest part: it is what must fit the footprint.
  const sx = f.length_m / (2 * ROOF.outer), sz = f.width_m / (2 * ROOF.outer);
  let sy = Math.min(sx, sz) * Math.max(0, look.heightScale);
  if (look.maxHeight > 0 && ROOF.y * sy > look.maxHeight) sy = look.maxHeight / ROOF.y;
  const mapped = finite(f.pitch_length_m) && finite(f.pitch_width_m) && f.pitch_length_m > 0 && f.pitch_width_m > 0;
  const want: [number, number] = mapped ? [f.pitch_length_m as number, f.pitch_width_m as number] : [PITCH.length * sx, PITCH.width * sz];
  const corner = Math.hypot(want[0] / 2 / sx, want[1] / 2 / sz) / FIT;
  const depth = corner <= INNER ? 1 : Math.max(MIN_DEPTH, (OUTER - corner) / (OUTER - INNER));
  const opening = standRadius(INNER, depth);
  const k = corner > opening ? opening / corner : 1;
  return { center: [f.center[0], f.center[1]], rotation: ((90 - f.bearing) * Math.PI) / 180, sx, sz, sy, depth, pitch: [want[0] * k, want[1] * k], pitchMapped: mapped && k === 1, top: ROOF.y * sy };
}

/** A radius of the reference model with the stands at `depth` of their own: the outer edge (OUTER) stays, everything
 *  inside it moves outward in proportion (depth 1 = the reference). */
export const standRadius = (r: number, depth: number): number => OUTER - (OUTER - r) * depth;

/** The usable footprints of a stadiums file, in its order. */
export function stadiumsOf(fc: { features?: { properties?: Partial<StadiumFootprint> | null }[] } | null | undefined): StadiumFootprint[] {
  return (fc?.features ?? []).map((x) => x.properties as StadiumFootprint).filter((p) => !!p && !!placeStadium(p));
}

/** Point in ring (lng/lat pairs, ray casting). */
export function inRing(ring: [number, number][], p: [number, number]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[j];
    if ((y0 > p[1]) !== (y1 > p[1]) && p[0] < ((x1 - x0) * (p[1] - y0)) / (y1 - y0) + x0) hit = !hit;
  }
  return hit;
}

/** The ids of the buildings whose anchor point lies inside one of the stadiums' rings (no repeats). */
export function idsUnder(buildings: { id: string; at: [number, number] }[], rings: [number, number][][]): string[] {
  return [...new Set(buildings.filter((b) => rings.some((r) => inRing(r, b.at))).map((b) => b.id))];
}
