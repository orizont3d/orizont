// Pure: the layout (a roof's outline in local metres to the list of module rectangles), the rows' entrance on the
// clip's clock, the look from the theme. three/solar-panels-layer.ts draws it, map/solar-panels.ts puts it on the
// map, pipeline/sources/hero_roof.py picks the roof and writes the same layout's count into hero-roof.geojson.
//
// ILLUSTRATIVE, not a design: the real roof's structure, obstacles and shading are unknown. The layout gives a count
// of modules and the share of the roof under glass; the pipeline turns that count into an ESTIMATE of energy with its
// assumptions written next to it (PVGIS at 12 degrees, 430 Wp per module, 3 % row shading), never a measured figure.
//
// The rules of the layout (a flat roof, the common ballasted system):
//  - a module of 1.722 x 1.134 m (a 108 half-cell monocrystalline module), landscape, facing south (azimuth 180),
//    tilted 12 degrees;
//  - rows running east to west, their pitch such that a row does not shade the next between 10:00 and 14:00 solar
//    time on the winter solstice (the usual design rule; at Cluj-Napoca the sun stands 14.7 degrees high at 10:00,
//    28 degrees off the south): pitch = depth cos(tilt) + depth sin(tilt) cos(azimuth off south) / tan(altitude),
//    `depth` the module's side up the slope; 1.9 m here. The looser rule (noon only: 19.8 degrees, 1.76 m) is kept
//    as an option;
//  - a maintenance aisle of 0.7 m after every 10 rows;
//  - every module whole inside the roof, at least 1 m from each of its edges (the outline's and its courtyards');
//  - nothing known about the roof's obstacles: none avoided.
// The alternative (orientation 'east-west'): modules in pairs back to back, tilted 10 degrees to the east and to the
// west, their ridges running north to south, a walking gap between two pairs: more modules on the roof, a flatter
// day's curve. Off by default; the pipeline's count is the south layout's.
import { UNKNOWN_H } from './building-look';
import type { Story } from './stories';

/** The module (m): across the row, up the slope, its thickness; the aluminium frame's face; the half-cells across
 *  and up (108 of 182 x 91 mm). */
export const SOLAR_MODULE = { w: 1.722, l: 1.134, thickness: 0.035, frame: 0.02, cellsAcross: 18, cellsUp: 6 } as const;
/** The mounting: degrees of tilt, the gap between two modules of a row and the distance kept from the roof's edges (m),
 *  the lower edge's height over the roof (m). */
export const SOLAR_LAYOUT = { tilt: 12, gap: 0.02, setback: 1, clearance: 0.12, aisle: 0.7, aisleEvery: 10, ewTilt: 10, ewRidge: 0.02, ewValley: 0.3 } as const;
/** The hours of solar time on the winter solstice between which no row may shade the next (the default rule), and
 *  the looser one (noon only). */
export const SHADE_FREE: Record<'window' | 'noon', [number, number]> = { window: [10, 14], noon: [12, 12] };
/** Assumed, not data: the power of one such module (W peak; typical 420 to 440 for 1.722 x 1.134 m, 108 half-cells). */
export const MODULE_WP = 430;
/** The layer's height over the roof (m): over the extrusion's top, clear of z-fighting. */
export const SOLAR_LIFT = 0.3;
const OBLIQUITY = 23.44;
const rad = (d: number) => (d * Math.PI) / 180;

/** The sun's altitude at noon on the winter solstice (degrees). */
export const winterNoonAltitude = (lat: number) => 90 - Math.abs(lat) - OBLIQUITY;

/** The sun on the winter solstice at an hour of solar time (12 = noon): its altitude and its azimuth off the south
 *  (degrees; positive to the west). From the latitude and the declination, no table. */
export function solsticeSun(lat: number, solarHour: number): { altitude: number; offSouth: number } {
  const phi = rad(lat), dec = rad(-OBLIQUITY), h = rad(15 * (solarHour - 12));
  const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h);
  const alt = Math.asin(sinAlt);
  const off = Math.atan2(Math.cos(dec) * Math.sin(h), Math.cos(phi) * Math.sin(dec) * -1 + Math.sin(phi) * Math.cos(dec) * Math.cos(h));
  return { altitude: (alt * 180) / Math.PI, offSouth: (off * 180) / Math.PI };
}

/** The length of a shadow towards the north, per metre of height, at its longest between the two hours of solar time
 *  on the winter solstice (for a row running east to west only this part of the shadow reaches the next row). */
export function shadeReach(lat: number, hours: [number, number] = SHADE_FREE.window, facing = 0): number {
  let reach = 0;
  for (const hr of [hours[0], hours[1], Math.min(Math.max(12, hours[0]), hours[1])]) {
    const s = solsticeSun(lat, hr);
    reach = Math.max(reach, Math.cos(rad(s.offSouth - facing)) / Math.tan(rad(Math.max(1, s.altitude))));
  }
  return reach;
}

/** South edge to south edge of two rows (m), so that a row's top does not shade the next row's foot between the two
 *  hours of solar time on the winter solstice (by default 10:00 to 14:00; [12, 12] = at noon only). */
/** `facing`: the rows' facing off the south (degrees, + west), the shadow taken along their normal. */
export function rowPitch(lat: number, tilt: number = SOLAR_LAYOUT.tilt, depth: number = SOLAR_MODULE.l, hours: [number, number] = SHADE_FREE.window, facing = 0): number {
  const t = rad(tilt);
  return depth * Math.cos(t) + depth * Math.sin(t) * shadeReach(lat, hours, facing);
}

// The local frame: MapLibre's Mercator metres around a centre (three/layer-camera.ts localFrame), without MapLibre.
const CIRC = 2 * Math.PI * 6371008.8;
const mercY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
/** Lng / lat to metres around `centre` (x east, y north). */
export function toLocalMetres(lng: number, lat: number, centre: [number, number]): [number, number] {
  const k = CIRC * Math.cos(rad(centre[1]));
  return [((lng - centre[0]) / 360) * k, (mercY(centre[1]) - mercY(lat)) * k];
}
/** The way back: metres around `centre` to lng / lat. */
export function fromLocalMetres(x: number, y: number, centre: [number, number]): [number, number] {
  const k = CIRC * Math.cos(rad(centre[1]));
  const my = mercY(centre[1]) - y / k;
  return [centre[0] + (x / k) * 360, (360 / Math.PI) * Math.atan(Math.exp(((180 - my * 360) * Math.PI) / 180)) - 90];
}

export type Ring = [number, number][];
/** A ring's signed area (m2; positive counter-clockwise). An open ring (its first point not repeated). */
export function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length]; a += x0 * y1 - x1 * y0; }
  return a / 2;
}
/** The roof's area: its outline less its holes. */
export const roofArea = (rings: Ring[]) => Math.abs(ringArea(rings[0])) - rings.slice(1).reduce((s, r) => s + Math.abs(ringArea(r)), 0);

function inside(x: number, y: number, rings: Ring[]): boolean {
  let c = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, d = dx * dx + dy * dy;
  const t = d === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / d));
  const ex = ax + t * dx - px, ey = ay + t * dy - py;
  return ex * ex + ey * ey;
}

/** True when the rectangle is inside the roof and at least `setback` from every one of its edges. */
export function rectClear(x0: number, y0: number, x1: number, y1: number, rings: Ring[], setback: number): boolean {
  if (!inside((x0 + x1) / 2, (y0 + y1) / 2, rings)) return false;
  const s2 = setback * setback;
  const corners: Ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if (Math.max(ax, bx) < x0 - setback || Math.min(ax, bx) > x1 + setback || Math.max(ay, by) < y0 - setback || Math.min(ay, by) > y1 + setback) continue;
    // an end of the edge inside the rectangle, or closer than the setback to it
    for (const [qx, qy] of [[ax, ay], [bx, by]]) {
      const ddx = Math.max(x0 - qx, 0, qx - x1), ddy = Math.max(y0 - qy, 0, qy - y1);
      if (ddx * ddx + ddy * ddy < s2) return false;
    }
    for (const [qx, qy] of corners) if (segDist2(qx, qy, ax, ay, bx, by) < s2) return false;
    // the edge crossing the rectangle without an end in it
    for (let k = 0; k < 4; k++) {
      const c = corners[k], d = corners[(k + 1) % 4];
      const o1 = (bx - ax) * (c[1] - ay) - (by - ay) * (c[0] - ax), o2 = (bx - ax) * (d[1] - ay) - (by - ay) * (d[0] - ax);
      const o3 = (d[0] - c[0]) * (ay - c[1]) - (d[1] - c[1]) * (ax - c[0]), o4 = (d[0] - c[0]) * (by - c[1]) - (d[1] - c[1]) * (bx - c[0]);
      if ((o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0)) return false;
    }
  }
  return true;
}

/** A module on the roof: its footprint (m; x east, y north: [x, y] its south-west corner, w its extent east to west,
 *  d north to south), the way its glass faces, the row it stands in (0 = the first with a module) and its place in
 *  the row. Facing south: w the module's long side, d = l cos(tilt); facing east or west: w = l cos(tilt), d the
 *  long side. */
export interface ModuleRect { x: number; y: number; w: number; d: number; face: 'S' | 'E' | 'W'; row: number; col: number }
export interface SolarLayout { modules: ModuleRect[]; rows: number; pitch: number; depth: number; tilt: number; orientation: 'south' | 'east-west'; /** The modules are in a frame turned this many degrees (counter-clockwise) from the real one; 0 / absent = the real frame */ rotation?: number }
export interface LayoutOptions {
  /** 'south' (the default): rows facing south. 'east-west': pairs back to back, tilted SOLAR_LAYOUT.ewTilt. */
  /** 'south': single rows facing the side nearest the south; on a roof with a `rotation` (hero-roof.geojson rotation_deg,
   * ) that is the roof's own facing (TheOffice: 154.3, SSE), laid in the turned frame. 'east-west': pairs back to back. */
  orientation?: 'south' | 'east-west';
  /** The modules' tilt facing south (degrees). */
  tilt?: number;
  /** The hours of solar time on the winter solstice with no shade between the rows (SHADE_FREE.window by default). */
  shadeFree?: [number, number];
  /** A maintenance aisle of `aisle` m after every `aisleEvery` rows (0 = none). */
  aisle?: number; aisleEvery?: number;
  /** The rows' facing off the south (degrees, + west), for their spacing (the layout itself is in the turned frame). */
  facing?: number;
  setback?: number; gap?: number; moduleW?: number; moduleL?: number;
}

/**
 * The modules on a flat roof. `rings`: the roof in local metres (x east, y north), its outline first, then its holes;
 * rings open (the first point not repeated). `lat`: the roof's latitude (the winter sun that spaces the rows).
 * Facing south: rows run east to west from the south edge, `rowPitch` apart, an aisle after every tenth. East-west:
 * rows run south to north from the west edge, in pairs (the first facing west, the second east, a ridge between
 * them), a walking gap between two pairs. A module is kept when its whole footprint is inside the roof less the
 * setback. Pure and deterministic: the same roof gives the same list, in the same order (row by row).
 */
export function layoutModules(rings: Ring[], lat: number, o: LayoutOptions = {}): SolarLayout {
  const orientation = o.orientation ?? 'south', ew = orientation === 'east-west';
  const tilt = ew ? SOLAR_LAYOUT.ewTilt : o.tilt ?? SOLAR_LAYOUT.tilt, setback = o.setback ?? SOLAR_LAYOUT.setback, gap = o.gap ?? SOLAR_LAYOUT.gap;
  const aisle = o.aisle ?? SOLAR_LAYOUT.aisle, every = o.aisleEvery ?? SOLAR_LAYOUT.aisleEvery;
  const w = o.moduleW ?? SOLAR_MODULE.w, l = o.moduleL ?? SOLAR_MODULE.l;
  const depth = l * Math.cos(rad(tilt));
  const pitch = ew ? 2 * depth + SOLAR_LAYOUT.ewRidge + SOLAR_LAYOUT.ewValley : rowPitch(lat, tilt, l, o.shadeFree ?? SHADE_FREE.window, o.facing ?? 0);
  const out: ModuleRect[] = [];
  if (!rings.length || rings[0].length < 3) return { modules: out, rows: 0, pitch, depth, tilt, orientation };
  // the rows' own frame: u along a row, v from one row to the next (south: u east, v north; east-west: u north, v east)
  const uv = ew ? rings.map((ring) => ring.map(([x, y]) => [y, x] as [number, number])) : rings;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [u, v] of uv[0]) { uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); vMin = Math.min(vMin, v); vMax = Math.max(vMax, v); }
  const step = w + gap;
  const rowAt = (r: number) => (ew ? Math.floor(r / 2) * pitch + (r % 2) * (depth + SOLAR_LAYOUT.ewRidge) : r * pitch) + (every > 0 ? Math.floor(r / every) * aisle : 0);
  let rows = 0;
  for (let r = 0; ; r++) {
    const v0 = vMin + setback + rowAt(r);
    if (v0 + depth > vMax - setback) break;
    let inRow = 0;
    for (let c = 0; ; c++) {
      const u0 = uMin + setback + c * step;
      if (u0 + w > uMax - setback) break;
      if (!rectClear(u0, v0, u0 + w, v0 + depth, uv, setback)) continue;
      out.push(ew ? { x: v0, y: u0, w: depth, d: w, face: r % 2 ? 'E' : 'W', row: rows, col: inRow } : { x: u0, y: v0, w, d: depth, face: 'S', row: rows, col: inRow });
      inRow++;
    }
    if (inRow) rows++;
  }
  return { modules: out, rows, pitch, depth, tilt, orientation };
}

/** The modules of a roof with prudent fields (the pipeline's `fields`): each field filled with no setback of its
 *  own (its edges are the rules'), south to north then west to east as the pipeline orders them; the rows numbered on.
 *  A roof without fields: the whole roof as before. */
/** A point turned `deg` counter-clockwise around the origin. */
export const turn = ([x, y]: [number, number], deg: number): [number, number] => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [x * c - y * s, x * s + y * c]; };
export function layoutRoof(roof: Pick<HeroRoof, 'rings' | 'center' | 'fields' | 'rotation'>, o: LayoutOptions = {}): SolarLayout {
  if (!roof.fields?.length) return layoutModules(roof.rings, roof.center[1], o);
  const rot = roof.rotation ?? 0;
  const box = (f: Ring[]) => { let x = Infinity, y = Infinity; for (const [a, b] of f[0]) { x = Math.min(x, a); y = Math.min(y, b); } return [x, y]; };
  const fields = rot ? roof.fields.map((f) => f.map((r) => r.map((q) => turn(q as [number, number], rot)))) : roof.fields;
  const order = [...fields].sort((a, b) => { const [ax, ay] = box(a), [bx, by] = box(b); return Math.round(ay * 1000) - Math.round(by * 1000) || Math.round(ax * 1000) - Math.round(bx * 1000); });
  let rows = 0; const out: ModuleRect[] = []; let last: SolarLayout | null = null;
  for (const f of order) {
    const one = layoutModules(f, roof.center[1], { ...o, setback: 0, facing: rot });
    for (const m of one.modules) out.push({ ...m, row: m.row + rows });
    rows += one.rows; last = one;
  }
  const any = last ?? layoutModules(roof.rings, roof.center[1], o);
  return { modules: out, rows, pitch: any.pitch, depth: any.depth, tilt: any.tilt, orientation: any.orientation, ...(rot ? { rotation: rot } : {}) };
}

/** 13:40: their opacity at a map zoom, 1 while a module is a few pixels or more, fading to 0 between PANEL_FADE[1] and
 *  PANEL_FADE[0]. Monotone in the zoom. */
export const PANEL_FADE: [number, number] = [15.2, 16.4];
export const panelFade = (zoom: number) => Math.min(1, Math.max(0, (zoom - PANEL_FADE[0]) / (PANEL_FADE[1] - PANEL_FADE[0])));

/** The share of the roof under glass: the modules' own area over the roof's (0..1). */
export const layoutCover = (count: number, areaM2: number, w: number = SOLAR_MODULE.w, l: number = SOLAR_MODULE.l) => (areaM2 > 0 ? (count * w * l) / areaM2 : 0);

/** The roof file (hero-roof.geojson): its rings in metres around its own centre, with what the pipeline wrote. */
export interface HeroRoof { id: string; name: string | null; center: [number, number]; h: number | null; rings: Ring[]; modules: number | null; coverPct: number | null;
  /** The parts of the roof the modules may fill (each its rings, local metres); absent = the whole roof. */
  fields?: Ring[][];
  /** The frame the rows are laid in, turned from the real one (degrees, counter-clockwise; = the PVGIS aspect). */
  rotation?: number;
  /** The terrace with small trees (lng / lat rings, as written) and its trees (lng / lat). */
  terrace?: [number, number][][] | null; trees?: [number, number][];
  /** The parapet on this building only (lng / lat polygons) and its height over the roof (m). */
  parapet?: [number, number][][][]; parapetH?: number }
export function heroRoofOf(fc: unknown): HeroRoof | null {
  const f = (fc as { features?: { geometry?: { type?: string; coordinates?: number[][][] }; properties?: Record<string, unknown> }[] } | null)?.features?.[0];
  const coords = f?.geometry?.type === 'Polygon' ? f.geometry.coordinates : null;
  const p = f?.properties ?? {};
  const centre = p.center as [number, number] | undefined;
  if (!coords?.length || !Array.isArray(centre) || centre.length !== 2) return null;
  const rings = coords.map((ring) => {
    const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
    return open.map(([lng, lat]) => toLocalMetres(lng, lat, centre));
  });
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const open = (ring: number[][]) => (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring);
  const fields = Array.isArray(p.fields) ? (p.fields as number[][][][]).map((f) => f.map((ring) => open(ring).map(([lng, lat]) => toLocalMetres(lng, lat, centre)))) : undefined;
  const terrace = Array.isArray(p.terrace) ? (p.terrace as [number, number][][]) : null;
  const trees = Array.isArray(p.trees) ? (p.trees as [number, number][]) : [];
  const rotation = num(p.rotation_deg);
  const parapet = Array.isArray(p.parapet) ? (p.parapet as [number, number][][][]) : undefined, parapetH = num(p.parapet_h) ?? undefined;
  return { id: String(p.id ?? ''), name: typeof p.name === 'string' ? p.name : null, center: [centre[0], centre[1]], h: num(p.h), rings, modules: num(p.modules), coverPct: num(p.cover_pct), ...(fields ? { fields } : {}), ...(rotation ? { rotation } : {}), ...(parapet?.length ? { parapet, parapetH } : {}), terrace, trees };
}

/** The module nearest a point of the roof (local metres), by its centre; null on a roof with none. */
export function nearestModule(layout: SolarLayout, p: [number, number]): ModuleRect | null {
  let best: ModuleRect | null = null, d2 = Infinity;
  // A turned layout's modules are in its own frame: the point is turned into it
  const [px, py] = layout.rotation ? turn(p, layout.rotation) : p;
  for (const m of layout.modules) { const dx = m.x + m.w / 2 - px, dy = m.y + m.d / 2 - py, q = dx * dx + dy * dy; if (q < d2) { d2 = q; best = m; } }
  return best;
}

/** One module's place, for a camera: the centre of its glass (lng / lat) and its height over the ground at the
 *  building (m: the roof's height, the layer's lift, the mount, half the module's rise). */
export interface ModuleSpot { lng: number; lat: number; height: number; row: number; col: number }
/** The module nearest `near` (lng / lat; the roof's centre if not given) in the layout drawn on that roof. */
export function moduleSpot(roof: HeroRoof, layout: SolarLayout, near?: [number, number]): ModuleSpot | null {
  const m = nearestModule(layout, near ? toLocalMetres(near[0], near[1], roof.center) : [0, 0]);
  if (!m) return null;
  const [cx, cy] = layout.rotation ? turn([m.x + m.w / 2, m.y + m.d / 2], -layout.rotation) : [m.x + m.w / 2, m.y + m.d / 2];
  const [lng, lat] = fromLocalMetres(cx, cy, roof.center);
  const height = (roof.h ?? UNKNOWN_H) + SOLAR_LIFT + SOLAR_LAYOUT.clearance + SOLAR_MODULE.thickness + (SOLAR_MODULE.l * Math.sin(rad(layout.tilt))) / 2;
  return { lng, lat, height, row: m.row, col: m.col };
}

/** MapLibre's camera: its vertical field of view (degrees) and its tiles' size (px). */
const FOV = 36.87, TILE = 512;
/**
 * A story camera `[lng, lat, zoom, bearing, pitch]` that holds one module in the middle of the frame, `share` of the
 * frame's width across. The map's centre is on the ground, the module on a roof: the centre is moved forward along
 * the bearing by height x tan(pitch), so the line of sight passes through the module, and the zoom counts the
 * camera's distance to the module, not to the ground. `viewH`: the frame's height in CSS pixels (the zoom that gives
 * a framing depends on it), `aspect` its width over its height.
 */
export function moduleCam(spot: ModuleSpot, o: { bearing: number; pitch: number; share?: number; aspect?: number; viewH?: number }): [number, number, number, number, number] {
  const share = o.share ?? 0.4, aspect = o.aspect ?? 16 / 9, viewH = o.viewH ?? 1080, p = rad(Math.min(80, Math.max(0, o.pitch))), b = rad(o.bearing);
  const focal = viewH / 2 / Math.tan(rad(FOV / 2));
  const toModule = (focal * SOLAR_MODULE.w) / (share * aspect * viewH);
  const distance = toModule + spot.height / Math.cos(p);
  const ahead = spot.height * Math.tan(p);
  const [lng, lat] = fromLocalMetres(ahead * Math.sin(b), ahead * Math.cos(b), [spot.lng, spot.lat]);
  const zoom = Math.log2((CIRC * Math.cos(rad(lat)) * focal) / (TILE * distance));
  const r = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
  return [r(lng, 6), r(lat, 6), r(zoom, 2), o.bearing, o.pitch];
}

// ---------------------------------------------------------------------------------------------------------------
// The look and the entrance.

export interface SolarPanelsLook {
  enabled: boolean;
  /** Seconds into the step before the first row comes. */
  delay: number;
  /** Seconds over which the rows come in, one after another, south to north. */
  seconds: number;
  /** The modules' tilt (degrees, facing south). The count in hero-roof.geojson holds for the default (12). */
  tilt: number;
  /** How much of the sky the glass gives back (0 matt .. 1 the most a dark glass does at a grazing angle). */
  reflection: number;
  /** The sun's highlight on the glass, where its reflection reaches the camera (0 none .. 2). */
  glint: number;
  /** The rows' spacing: no shade from 10:00 to 14:00 solar time on the winter solstice ('window'), or at noon only. */
  spacing: 'window' | 'noon';
  /** Rows facing south, or pairs facing east and west at 10 degrees. The file's count holds for 'south', 'window'. */
  orientation: 'south' | 'east-west';
}
export const SOLAR_PANELS: SolarPanelsLook = { enabled: false, delay: 0.6, seconds: 2.6, tilt: SOLAR_LAYOUT.tilt, reflection: 0.6, glint: 1, spacing: 'window', orientation: 'south' };
/** The layout a look asks for. */
export const lookLayout = (look: Pick<SolarPanelsLook, 'tilt' | 'spacing' | 'orientation'>): LayoutOptions => ({ tilt: look.tilt, shadeFree: SHADE_FREE[look.spacing], orientation: look.orientation });

/** The look from a theme's (or a step's merged) fx.solarPanels over the defaults. */
export function solarPanelsLook(theme?: { fx?: unknown }): SolarPanelsLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.solarPanels as Partial<SolarPanelsLook> | undefined;
  const v = { ...SOLAR_PANELS, ...(over ?? {}) };
  return { enabled: !!v.enabled, delay: Math.max(0, Number(v.delay) || 0), seconds: Math.max(0, Number(v.seconds) || 0), tilt: Math.min(35, Math.max(0, Number(v.tilt) || 0)), reflection: Math.min(1, Math.max(0, Number(v.reflection) || 0)),
    glint: Math.min(2, Math.max(0, Number(v.glint ?? SOLAR_PANELS.glint) || 0)), spacing: v.spacing === 'noon' ? 'noon' : 'window', orientation: v.orientation === 'east-west' ? 'east-west' : 'south' };
}

/** The share of the entrance one row takes; the rows' starts are spread over the rest. */
export const ROW_SHARE = 0.25;

/** The entrance's progress `u` seconds into the step (0 nothing yet .. 1 every row in); 1 under reduced motion or
 *  with no duration. */
export function appearProgress(u: number, look: Pick<SolarPanelsLook, 'delay' | 'seconds'>, reduced = false): number {
  if (reduced || !(look.seconds > 0)) return 1;
  return Math.min(1, Math.max(0, (u - look.delay) / look.seconds));
}

/** How far a row is in (0 not yet .. 1 standing) at the entrance's progress `k`; `order` the row's place (0 the first
 *  .. 1 the last). The shader's twin (three/solar-panels-layer.ts): a row starts at order (1 - ROW_SHARE) and takes
 *  ROW_SHARE of the entrance, eased out. */
export function rowAppear(k: number, order: number): number {
  if (k >= 1) return 1;
  const x = Math.min(1, Math.max(0, (k - order * (1 - ROW_SHARE)) / ROW_SHARE));
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

/** The seconds into a step that shows the panels (`fx.solarPanels.enabled`) at t of the clip; null elsewhere. As
 *  video-timeline.ts soundReliefAt: the Play preview and the export call it for each frame. */
export function solarPanelsAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    if (t < start + st.duration || i === s.steps.length - 1) {
      const d = (st.fx as { solarPanels?: { enabled?: boolean } } | undefined)?.solarPanels;
      return d?.enabled ? Math.max(0, t - start) : null;
    }
    start += st.duration;
  }
  return null;
}

let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the panels' step (null: no clip is driving them; the layer then runs from the step's arrival). */
export function setSolarPanels(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const solarPanelsNow = () => current;
export function onSolarPanels(fn: ((u: number) => void) | null) { listener = fn; }
