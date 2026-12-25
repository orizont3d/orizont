// Simplified maquettes of landmarks: volumes from places/<id>/maquettes.json (the OSM outline and published
// dimensions, every estimate listed in the file), as triangles in local metres: a prism with a gabled, hipped,
// pyramidal or flat roof, a drum with a dome, or a shaft with a spire (a cone over a round one); `sides` turns a drum
// into a polygon (an octagonal turret, a column). Pure geometry, tested; the roofs come from roofs.ts, the spire is
// built here.
import { allInDisc, inDisc, type Disc } from '../core/disc-clip';
import { buildWalls, type Ring } from './walls';
import { buildRoof, flatRoof, rectFrame, type Frame, type RoofBuffers } from './roofs';
import type { ToLocal } from './layer-camera';

export interface Volume {
  ring?: [number, number][]; centre?: [number, number]; radius?: number;
  base: number; top: number;
  roof: 'flat' | 'gabled' | 'hipped' | 'pyramidal' | 'dome' | 'spire';
  roofPitch?: number; roofShare?: number;
  /** centre + radius: the number of sides (32, a circle, when missing; 8 an octagon). A side under 0.5 m gets no wall
   *  (buildWalls), so a thin column is a hexagon of radius 0.55 m or more. */
  sides?: number;
  /** The volume's own colours (a placeholder's bronze and stone, a field detail's hedge), over the theme's and
   *  the plaster; `fine`: edges under 0.5 m keep their walls (a bollard, a planter). */
  color?: string; roofColor?: string; fine?: boolean;
  /** Tall pointed windows drawn on the walls (no geometry): one every
   *  `every` m along the wall, `width` m wide, from `from` to `to` m above the volume's base; illustrative. */
  windows?: { every: number; width: number; from: number; to: number };
  /** The walls as
   *  vertical bars `bars` m apart with two rails, open between them (no geometry per bar). */
  bars?: number;
  /** A clock face on each side of a square shaft `side` m wide, its
   *  centre `height` m above the base, `radius` m; the hands at the clip's hour. Illustrative. */
  clock?: { height: number; radius: number; side: number };
  /** A jet, rising and falling on the clip's clock (`phase`, s). */
  jet?: { phase: number };
  /** Marks the volume as a portal (the west porch of St Michael's), for the file's readers. */
  portal?: boolean;
  /** Marks a dormer on a roof's slope (St Michael's), for the file's readers. */
  dormer?: boolean;
}
export interface Maquette { id: string; osm: string; hide: string[]; name: Record<'ro' | 'en', string>; sources: { what: string; url: string }[]; estimated: Record<'ro' | 'en', string>; volumes: Volume[];
  /** The real outline (lng, lat) when it is not the first volume's ring. */
  outline?: [number, number][];
  /** Drawn only where a look asks for it by id, not with every realism theme. */
  optIn?: boolean;
  /** What it is on the frame's note and the sources ('illustrative placeholder', 'field-mapped, approximate'). */
  label?: Record<'ro' | 'en', string> }

/** A circle of `n` points around a centre in local metres, closed. */
export function circle(cx: number, cy: number, r: number, n = 32): Ring {
  const out: Ring = [];
  for (let i = 0; i <= n; i++) { const a = (2 * Math.PI * (i % n)) / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}

/** A spire over a closed ring: one face from every edge up to the point above the ring's middle (kind 0, a roof);
 *  uvs along the eave and up the face, in metres. */
export function spire(ring: Ring, eave: number, top: number, out: RoofBuffers): RoofBuffers {
  const n = ring.length - 1;
  if (n < 3 || top <= eave) return out;
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += ring[i][0] / n; cy += ring[i][1] / n; }
  for (let i = 0; i < n; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1];
    const edge = Math.hypot(bx - ax, by - ay);
    const slant = Math.hypot(top - eave, Math.hypot((ax + bx) / 2 - cx, (ay + by) / 2 - cy));
    out.positions.push(ax, ay, eave, bx, by, eave, cx, cy, top);
    out.kinds.push(0, 0, 0);
    out.uvs.push(0, 0, edge, 0, edge / 2, slant);
  }
  return out;
}

/** A volume's footprint in local metres (its ring, or its drum's circle), or null when it has neither. */
export function volumeRing(v: Volume, toLocal: ToLocal): Ring | null {
  if (v.ring) return v.ring.map(([x, y]) => toLocal(x, y));
  if (v.centre && v.radius) { const [cx, cy] = toLocal(v.centre[0], v.centre[1]); return circle(cx, cy, v.radius, Math.max(3, Math.round(v.sides ?? 32))); }
  return null;
}

/**  (after slop-newyork, MIT, landmarks.js: a landmark's boxes fitted to its OSM outline, at most 1.06
 *  times as wide): the margin a maquette's volumes may reach past the real outline. */
export const OUTLINE_MARGIN = 1.06;

/** The real outline of a maquette: its `outline` when the file gives one, else its first ring (the file's rule: the
 *  first volume stands on the OSM outline itself). Null when it has none (a maquette of drums alone). */
export function maquetteInDisc(m: Pick<Maquette, 'volumes' | 'outline'>, disc: Disc | null | undefined): boolean {
  if (!disc) return true;
  if (m.outline && !allInDisc(disc, m.outline)) return false;
  if (!m.volumes.length) return false;
  return m.volumes.every((v) => (v.ring ? allInDisc(disc, v.ring) : v.centre ? allInDisc(disc, [v.centre]) && inDisc({ centre: disc.centre, radius: disc.radius - (v.radius ?? 0) }, v.centre[0], v.centre[1]) : false));
}

export function outlineOf(m: Pick<Maquette, 'volumes' | 'outline'>): [number, number][] | null {
  return m.outline ?? m.volumes.find((v) => v.ring)?.ring ?? null;
}

/** How far a footprint reaches in the outline's frame, as a multiple of the outline's own half length and half width
 *  (1 = exactly to the outline's box, 1.06 = the rule's limit). */
export function reach(ring: Ring, frame: Frame): { along: number; across: number } {
  let along = 0, across = 0;
  for (const [x, y] of ring) {
    const dx = x - frame.cx, dy = y - frame.cy;
    along = Math.max(along, Math.abs(dx * frame.ux + dy * frame.uy));
    across = Math.max(across, Math.abs(-dx * frame.uy + dy * frame.ux));
  }
  return { along: frame.L > 0 ? along / frame.L : Infinity, across: frame.W > 0 ? across / frame.W : Infinity };
}

export interface WidthCheck { id: string; volume: number; along: number; across: number; ok: boolean }
/** The rule as a check: no volume of a maquette is wider or longer than its real outline plus the margin
 *  (measured in the outline's own frame, the smallest rectangle around it). One row per volume; a maquette without an
 *  outline gives one failing row (volume -1), so a file cannot skip the rule by leaving the outline out. */
export function widthCheck(m: Pick<Maquette, 'id' | 'volumes' | 'outline'>, toLocal: ToLocal, margin = OUTLINE_MARGIN): WidthCheck[] {
  const outline = outlineOf(m);
  if (!outline) return [{ id: m.id, volume: -1, along: Infinity, across: Infinity, ok: false }];
  const frame = rectFrame(outline.map(([x, y]) => toLocal(x, y)));
  return m.volumes.map((v, i) => {
    const ring = volumeRing(v, toLocal);
    const r = ring ? reach(ring, frame) : { along: Infinity, across: Infinity };
    return { id: m.id, volume: i, along: r.along, across: r.across, ok: r.along <= margin + 1e-9 && r.across <= margin + 1e-9 };
  });
}

/** The fit itself (fx.maquettes.fit): a footprint that reaches past the outline's box times `margin` is scaled about
 *  its own centre until it is no longer or wider than allowed, then moved back inside; one already inside is returned
 *  as it is. Heights are never touched. */
export function fitRing(ring: Ring, frame: Frame, margin = OUTLINE_MARGIN): Ring {
  if (!(frame.L > 0) || !(frame.W > 0) || !ring.length) return ring;
  const uv = ring.map(([x, y]) => { const dx = x - frame.cx, dy = y - frame.cy; return [dx * frame.ux + dy * frame.uy, -dx * frame.uy + dy * frame.ux]; });
  const span = (k: number) => { let a = Infinity, b = -Infinity; for (const p of uv) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b]; };
  const [u0, u1] = span(0), [v0, v1] = span(1);
  const maxU = frame.L * margin, maxV = frame.W * margin;
  if (u0 >= -maxU - 1e-9 && u1 <= maxU + 1e-9 && v0 >= -maxV - 1e-9 && v1 <= maxV + 1e-9) return ring;
  const s = Math.min(1, u1 - u0 > 0 ? (2 * maxU) / (u1 - u0) : 1, v1 - v0 > 0 ? (2 * maxV) / (v1 - v0) : 1);
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const hu = ((u1 - u0) / 2) * s, hv = ((v1 - v0) / 2) * s;
  const mu = Math.max(-maxU + hu, Math.min(maxU - hu, cu)), mv = Math.max(-maxV + hv, Math.min(maxV - hv, cv));
  return uv.map(([u, v]) => {
    const a = mu + (u - cu) * s, b = mv + (v - cv) * s;
    return [frame.cx + a * frame.ux - b * frame.uy, frame.cy + a * frame.uy + b * frame.ux] as [number, number];
  });
}

/** One volume's walls and roof, appended to `out` (kind 0 = roof, 1 = wall); `footprint` replaces the volume's own
 *  */
export function volumeMesh(v: Volume, toLocal: ToLocal, out: RoofBuffers = { positions: [], kinds: [], uvs: [] }, footprint?: Ring): RoofBuffers {
  const ring = footprint ?? volumeRing(v, toLocal);
  if (!ring) return out;
  const height = v.top - v.base;
  let rise = 0;
  if (v.roof === 'gabled' || v.roof === 'hipped') rise = Math.min(height * 0.6, Math.tan(((v.roofPitch ?? 30) * Math.PI) / 180) * rectFrame(ring).W);
  else if (v.roof === 'pyramidal') rise = height * (v.roofShare ?? 0.4);
  else if (v.roof === 'spire') rise = height * (v.roofShare ?? 0.6);
  else if (v.roof === 'dome') rise = Math.min(height, rectFrame(ring).W);
  const eave = v.top - rise;
  const w = buildWalls([{ ring, height: eave, base: v.base, lit: 0, seed: 0, ...(v.fine ? { minEdge: 0.02 } : {}) }], 0);
  for (let i = 0; i < w.count; i++) { out.positions.push(w.positions[i * 3], w.positions[i * 3 + 1], w.positions[i * 3 + 2]); out.kinds.push(1); out.uvs.push(w.uvs[i * 2], w.uvs[i * 2 + 1]); }
  if (v.roof === 'flat') flatRoof(ring, v.top - 0.05, out);
  else if (v.roof === 'spire') spire(ring, eave, v.top, out);
  else buildRoof(ring, eave, rise, v.roof, out);
  return out;
}

/** A landmark's own maquette replaces the generic volume of the buildings it
 *  stands for, unless OpenStreetMap maps one of them in parts with their heights (the tiles' `parts` = 1, Simple 3D
 *  Buildings): mapped parts are better data than an estimated maquette, and win. `partsMapped(id)` says it for a
 *  building id; a building whose tile is not loaded is not known to be in parts (the maquette stays). Pure. */
export function maquettesToUse<T extends Pick<Maquette, 'hide'>>(list: T[], partsMapped: (id: string) => boolean): T[] {
  return list.filter((q) => !q.hide.some(partsMapped));
}
