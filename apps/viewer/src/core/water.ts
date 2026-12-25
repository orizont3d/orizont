// fx.waterMirror: the real
// water as a bright mirror of the sky of the moment and the city, its reflection bent by the waves (three/water-mirror.ts,
// drawn by three/reflection-layer.ts inside the basemap's water polygons only). Off unless a story or theme turns it on.
// The geometry helpers here are pure (tested in water.test.ts): the near-water box, the mirrored walls, the local level,
// the terrain height map's box.
export interface WaterLook {
  enabled: boolean;
  /** The sky the water mirrors: the zenith and the horizon (the story's hour). */
  skyTop: string; skyHorizon: string;
  /** The water's own colour, seen straight down. */
  color: string;
  /** The low sun's glint on the waves. */
  sun: string;
  /** 0..1: how much the water mirrors at a grazing view. */
  reflect: number;
  /** The reflection's shift by the wave normals (a share of the frame). */
  distortion: number;
  /** 0..1: the cloud streaks in the mirrored sky. */
  clouds: number;
  /** The wave field's scale (as fx.reflections.rippleScale). */
  scale: number;
  /** The mirrored facades: at their foot and their top. */
  facadeLow: string; facadeHigh: string;
  opacity: number;
  /** The city appears in the mirror from this zoom on (the close frames); farther out the mirror holds the sky, the
   *  clouds and the glints only (the river is a few pixels wide there, rule: details on close frames only). */
  cityFromZoom: number;
  /** Only the buildings within `near` metres of the water are mirrored, the nearest `max` of them. */
  near: number; max: number;
  /** 0..1: how much the waves blur the mirrored city (the target's mip levels, by the wave field's unresolved slope). */
  blur: number;
  /** Evening (the flat mirror of the first try: every mirrored wall one colour, so the dense bank read as one
   *  field): how the mirrored facades are shaded so the city reads upside down. `facadeShade` 0..1 a side light by the
   *  wall's direction towards the sun's azimuth; `facadeGradient` 0..1 darker at the foot (the map's own vertical
   *  gradient); `roofLine` 0..1 a dark band at the mirrored top, so each volume ends; `windows` 0..1 the share of lit
   *  windows (procedural, the night), in `windowColor`. All at 0 give the flat mirror back. */
  facadeShade: number; facadeGradient: number; roofLine: number; windows: number; windowColor: string;
  /** The sky of the moment and the clouds painted into the mirror per pixel (the mirrored ray from the eye) before
   *  the city, with the cloud layer's own field when it is on (the same clouds as in the sky); off, the surface's own
   *  gradient and streaks stand in. */
  mirrorSky: boolean;
  /**  (a step whose clock runs from the golden hour into the night): where the mirror's sky colours come
   *  from. 'look' = `skyTop` / `skyHorizon` as written, fixed over the step; 'moment' = the sky the map draws at the
   *  clock's sun (map/atmosphere.ts skyFor: the twilight sky by the sun's depth, else the theme's day / golden / night
   *  palette), set on every clock tick, so the water darkens with the sky above it. */
  sky: 'look' | 'moment';
  /** Small capillary ripples on top of the LEAN waves, their strength 0..1 and their size in metres. */
  ripple: number; rippleSize: number;
  /** The water fades out where the drawn terrain rises above its level (the map's terrain height map, a
   *  depth fade with the DEM as the depth): the fade's width in metres, 0 = the polygon's hard edge. */
  shoreFade: number;
  /** The water's level is the mean height of the water vertices within this many metres of the view's centre (0 = all
   *  the loaded water: a river that drops 3 m/km put the mirror's plane metres off the frame's reach). */
  levelRadius: number;
  /** Night (the frame of the Somes: the mirror held the sky but no building, rightly: a building of h metres
   *  standing d metres from the water's edge reaches the water only when d < h / tan(view elevation), ~2 h at pitch
   *  62, and the park's bank stands farther): the mirrored heights stretched by this factor (1 = true heights), so the
   *  city reaches the water; exaggerated by choice, the frame's label says so. */
  facadeStretch: number;
  /** 'target' shows the mirror's texture raw on the water (magenta where it is empty), 'alpha' its coverage as grey
   *  (white = content, black = nothing): what reaches the surface. */
  debug: 'off' | 'target' | 'alpha';
  /** The mirror's target, a share of the canvas's width and height (0.5 when absent; core/quality-tiers.ts lowers it). */
  targetScale?: number;
  /** False = no mirror render outside an export (the integrated card reset its GPU on it); the shader's sky shows. */
  liveMirror?: boolean;
  /** The shallow colour, the depth (m, exaggerated) over which it turns deep, the foam (0..1) and its width (m). Need
   * the terrain height map (shoreFade > 0). */
  shallow?: string; depthRange?: number; foam?: number; foamWidth?: number;
  wetAdd?: number; absorb?: number;
  /** The mapped lamps' heads (three/street-lamps-layer.ts,
   *  fx.streetLamps) drawn into the mirror as warm points under the water's level, as bright as the hour lets them glow;
   *  `lampsNear` m from the water (the rest would never reach it). Off = the mirror as before. */
  lamps?: boolean; lampsNear?: number;
  reachCull?: boolean;
  /** How bright the mirrored facades are. 'look' = their colour as written (as before); 'moment' = the colour the map
   *  paints the buildings with at the clock's tick, under a neutral light that follows the real sun's altitude
   *  (`momentFacadeLight`: no tint, only dimmer at night), so the mirror is never brighter than the city above it. */
  facadeLight?: 'look' | 'moment';
  /** How fast the surface moves, a share of the shared clock (1 = as before; the Somes at Grigorescu is slow,
   *  0.33). */
  flow?: number;
  /** The surface drawn inside ONE official extent of the place's `flood-anar` source (the return period, how much its
   *  depth classes tint the water) instead of the basemap's water, as core/official-flood.ts extentLook makes it:
   *  flat, semi-transparent, nothing mirrored but the sky. Without the source or without a polygon of that scenario
   *  nothing is drawn. */
  extent?: import('./official-flood').WaterExtent | null;
  /** The share of the waves' slope the surface keeps (1 when absent; 0 = a flat, still surface). */
  calm?: number;
  flood?: import('./flood-water').FloodSurface | null;
  /** The ids of the Three layers whose scenes are drawn in the mirror too, each by its own `drawMirror`
   *  (three/mirror-source.ts): the procedural trees ('three:park-trees', 'three:street-trees') and the mapped trees as
   *  balls ('three:tree-balls'), with the frame's matrix reflected in the water's plane (reflectZ), into the same
   *  target, after the sky and the facades. Empty = nothing but the city (the default); a layer that is not on the map
   *  or has no `drawMirror` is skipped. */
  layers?: string[];
}
export const WATER: WaterLook = { enabled: false, skyTop: '#2d3e63', skyHorizon: '#e8a46f', color: '#1d3442', sun: '#ffd6a0', reflect: 0.9, distortion: 0.018, clouds: 0.5, scale: 0.02, facadeLow: '#3a3f4a', facadeHigh: '#c9a98a', opacity: 0.96, cityFromZoom: 14.5, near: 400, max: 1500, blur: 0.6,
  facadeShade: 0.6, facadeGradient: 0.45, roofLine: 0.5, windows: 0, windowColor: '#ffd28a', mirrorSky: true, sky: 'look', ripple: 0.35, rippleSize: 1.6, shoreFade: 0, levelRadius: 1200, facadeStretch: 1, debug: 'off', layers: [],
  // The fixes that lived only in the realism-today themes, now the defaults: true heights in the mirror and the
  // mirrored facades never brighter than the city
  reachCull: true, facadeLight: 'moment' };

export type XY = [number, number];
export type Box = [number, number, number, number];

/** The bounds of each ring, grown by `pad` metres (the buildings a mirror can show stand near its water). */
export function paddedBounds(rings: XY[][], pad: number): Box[] {
  const out: Box[] = [];
  for (const r of rings) {
    if (!r.length) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    out.push([x0 - pad, y0 - pad, x1 + pad, y1 + pad]);
  }
  return out;
}

export function inBounds([x, y]: XY, boxes: Box[]): boolean {
  for (const [x0, y0, x1, y1] of boxes) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
  return false;
}

/** One box round every ring, grown by `pad` metres (the terrain height map's reach); null without rings. */
export function unionBox(rings: XY[][], pad: number): Box | null {
  const boxes = paddedBounds(rings, pad);
  if (!boxes.length) return null;
  let [x0, y0, x1, y1] = boxes[0];
  for (const b of boxes) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
  return [x0, y0, x1, y1];
}

/** The water's level near the view: the mean of the finite heights whose point lies within `radius` metres of the
 *  local origin (the view's centre); all of them when none is that near or `radius` is 0; 0 without any. */
export function localLevel(points: { x: number; y: number; z: number }[], radius: number): number {
  let near = 0, n = 0, all = 0, na = 0;
  for (const p of points) {
    if (!Number.isFinite(p.z)) continue;
    all += p.z; na++;
    if (radius > 0 && Math.hypot(p.x, p.y) <= radius) { near += p.z; n++; }
  }
  return n ? near / n : na ? all / na : 0;
}

/** The ring's signed area (positive counter-clockwise in x east / y north): the walls' outward side. */
export function ringArea(ring: XY[]): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return a / 2;
}

/** The per-vertex attributes of the mirrored walls beside their positions: how far under the surface (`depth`, m), the
 *  wall's outward normal (`normal`, x y), the distance along the ring and the height above the foot (`uv`, m: the
 *  windows' grid), and the building's height (`h`, m: the foot-to-top gradient). */
export interface WallAttrs { depth: number[]; normal: number[]; uv: number[]; h: number[] }

/** The walls of one footprint mirrored in the water's plane `z0`: a building whose foot stands at `base` and whose top
 *  is at `top` (both absolute, metres) appears from 2 z0 - base down to 2 z0 - top. Two triangles per edge into `pos`
 *  (x, y, z) and, per vertex, how far under the surface it lies into `attrs.depth` (0 at the surface); with the other
 *  attributes when asked. Both sides are drawn, so the winding does not matter; edges under 5 cm are skipped. `u0`
 *  starts the along-ring distance (one running metre count across the city keeps each wall's windows its own). */
export function mirroredWalls(ring: XY[], base: number, top: number, z0: number, pos: number[], attrs: number[] | WallAttrs, u0 = 0): number {
  const zf = 2 * z0 - base, zt = 2 * z0 - top;
  const df = Math.max(0, z0 - zf), dt = Math.max(0, z0 - zt);
  const a = Array.isArray(attrs) ? { depth: attrs } : attrs;
  const out = ringArea(ring) >= 0 ? 1 : -1; // counter-clockwise: the outward normal is the edge turned clockwise
  const h = top - base;
  let u = u0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.05) continue;
    pos.push(x0, y0, zf, x1, y1, zf, x1, y1, zt, x0, y0, zf, x1, y1, zt, x0, y0, zt);
    a.depth.push(df, df, dt, df, dt, dt);
    if (!Array.isArray(attrs)) {
      const nx = ((y1 - y0) / len) * out || 0, ny = ((x0 - x1) / len) * out || 0; // || 0: never -0
      for (let k = 0; k < 6; k++) attrs.normal.push(nx, ny);
      const u1 = u + len;
      attrs.uv.push(u, 0, u1, 0, u1, h, u, 0, u1, h, u, h);
      for (let k = 0; k < 6; k++) attrs.h.push(h);
    }
    u += len;
  }
  return u;
}

/** The terrain height map's box: the water's local box as Mercator bounds [minX, minY, maxX, maxY] (y grows south,
 *  hence the flip) for the map's renderTerrainHeightMap, from the layer's origin `o` (Mercator) and `s` (Mercator
 *  units per metre there); and the same box in local metres with its inverse size, for the surface's lookup. */
export function heightMapBox(box: Box, o: { x: number; y: number }, s: number): { bounds: Box; local: Box } {
  const [x0, y0, x1, y1] = box;
  return { bounds: [o.x + x0 * s, o.y - y1 * s, o.x + x1 * s, o.y - y0 * s], local: [x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)] };
}

/** The distance from a point to the nearest edge of the water's rings (metres; Infinity without rings). Edges whose
 *  both ends lie farther than `reach` from the point on one axis are skipped (a river's ring has thousands). */
export function distanceToWater([px, py]: XY, rings: XY[][], reach = Infinity): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
      if (Math.min(x0, x1) - px > reach || px - Math.max(x0, x1) > reach || Math.min(y0, y1) - py > reach || py - Math.max(y0, y1) > reach) continue;
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2)) : 0;
      const d = Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
      if (d < best) best = d;
    }
  }
  return best;
}

/** A footprint's distance to the water: its nearest vertex's (at most `sample` of them, evenly picked). */
export function footprintToWater(ring: XY[], rings: XY[][], reach = Infinity, sample = 8): number {
  const step = Math.max(1, Math.ceil((ring.length - 1) / sample));
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i += step) best = Math.min(best, distanceToWater(ring[i], rings, reach));
  return best;
}

/** The share (0..1) of a building's height that shows in the water: `h` metres high, standing `d` metres from the
 *  water's edge, seen at `elevationDeg` above the horizontal. The image of the point at height z falls z / tan(elevation)
 *  from the facade's foot, so only the part above d tan(elevation) passes the bank. */
export function mirrorShare(h: number, d: number, elevationDeg: number): number {
  if (!(h > 0)) return 0;
  const t = Math.tan((Math.max(0.5, Math.min(89.5, elevationDeg)) * Math.PI) / 180);
  return Math.max(0, Math.min(1, 1 - (Math.max(0, d) * t) / h));
}

/** The map pitch (degrees from straight down) from which a building of `h` metres standing `d` metres from the water
 *  shows `share` of its height in it (the frame's centre ray); 0 when any pitch does (the building at the edge). */
export function pitchForShare(h: number, d: number, share: number): number {
  if (!(h > 0) || !(d > 0)) return 0;
  const e = (Math.atan((h * (1 - Math.max(0, Math.min(0.99, share)))) / d) * 180) / Math.PI;
  return Math.max(0, 90 - e);
}

/** The view elevations of a frame (degrees above the horizontal): its centre ray's and its flattest ray's (the top of
 *  the frame), from the map's pitch and vertical field of view; the flattest never under `floor` degrees (at the
 *  horizon every building would reach the water). */
export function frameElevations(pitchDeg: number, fovDeg: number, floor = 3): { centre: number; flattest: number } {
  const centre = Math.max(floor, 90 - pitchDeg);
  return { centre, flattest: Math.max(floor, 90 - pitchDeg - fovDeg / 2) };
}

export interface ReachVerdict { kept: number; reaching: number; pitchForHalf: number }

export function reachVerdict(buildings: { h: number; d: number }[], pitchDeg: number, fovDeg: number, minShare = 0.25): ReachVerdict {
  const e = frameElevations(pitchDeg, fovDeg);
  const kept = buildings.filter((b) => mirrorShare(b.h, b.d, e.flattest) > 0);
  const reaching = kept.filter((b) => mirrorShare(b.h, b.d, e.centre) >= minShare).length;
  const need = kept.map((b) => pitchForShare(b.h, b.d, minShare)).sort((a, b) => a - b);
  return { kept: kept.length, reaching, pitchForHalf: need.length ? need[Math.floor((need.length - 1) / 2)] : 0 };
}

/** The neutral light on the mirrored facades at a solar altitude (degrees): full by day (from +2), the night's floor
 *  under -6 (the thresholds the buildings' own night / day colours use), smooth between; a factor, never a tint. */
export function momentFacadeLight(altitudeDeg: number, floor = 0.38): number {
  const t = Math.max(0, Math.min(1, (altitudeDeg + 6) / 8));
  return floor + (1 - floor) * t * t * (3 - 2 * t);
}

/** The cloud field's hash of core/clouds.ts, as the GLSL of three/water-mirror.ts computes it (unsigned 32-bit
 *  arithmetic): here in JS, so the test can hold the two to the same numbers. */
export function cloudHashAsGlsl(i: number, j: number, salt: number): number {
  const u = (v: number) => BigInt.asUintN(32, BigInt(v));
  let h = BigInt.asUintN(32, u(i) * 374761393n + u(j) * 668265263n + u(salt) * 2246822519n);
  h = BigInt.asUintN(32, (h ^ (h >> 13n)) * 1274126177n);
  h = h ^ (h >> 16n);
  return Number(h) / 4294967296;
}

/** How far over the water the mirror image of a building of `h` metres reaches, seen at `elevationDeg` above the
 *  horizontal (planar reflection: the image hangs h under the plane, the eye sees it h / tan(elevation) farther on). A
 *  building standing farther than that from the water's edge never shows in it. */
export function mirrorReach(h: number, elevationDeg: number): number {
  const t = Math.tan((Math.max(0.5, Math.min(89.5, elevationDeg)) * Math.PI) / 180);
  return h / t;
}


/** The band of water, in metres from the shore, that the mirror image of a tree (or anything) of `h` metres standing
 *  `d` metres back from the water's edge covers, seen at `elevationDeg`: its reach less the setback, never under 0. */
export function mirrorBand(h: number, d: number, elevationDeg: number): number {
  return Math.max(0, mirrorReach(h, elevationDeg) - Math.max(0, d));
}

/** The reflection in the plane z = `z0` (the water's level, local metres), as the 16 column-major elements of a 4x4
 *  matrix: (x, y, z) goes to (x, y, 2 z0 - z). The frame's matrix times this (in the layer's local frame) draws any
 *  geometry as its mirror image; the winding flips with it (three/mirror-source.ts turns the faces round). */
export function reflectZ(z0: number): number[] {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 2 * z0, 1];
}
