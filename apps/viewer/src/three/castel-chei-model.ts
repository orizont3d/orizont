// "Castelul" in Cheile Aiudului as a stylized low-poly model in the tourist map's style: warm stone walls, a darker
// base band, muted terracotta roofs, sepia-ink edges, flat tones (no lights: the shade of a face is a fixed function of its
// normal, so every frame of an export is the same). Built from the OpenStreetMap footprints (castel-chei-data.ts) in
// true metres: x east, y north, z up, the origin at the main body's centre on the ground.
//
// What is real: the plan (a U-shaped body around a court open to the north, four round corner towers, a small
// outbuilding to the west, two open pavilions in front), its place and its orientation. What is ESTIMATED FROM A
// PHOTO: every height, the roof shapes and pitch, the crenellated parapet with the upper floor set back behind it, the
// row of dormers. They are listed in CASTEL_ASSUMED and written into the model's userData (and so into the GLB's
// extras); nothing here is a survey.
import * as THREE from 'three';
import { CASTEL_PARTS, CASTEL_SOURCE, type CastelPart } from './castel-chei-data';
import { castelCentre } from './castel-chei-centre';

export type { XY } from './castel-chei-centre';
import type { XY } from './castel-chei-centre';

export const CASTEL_COLORS = { wall: '#c9bfae', wallLight: '#d8cfbf', base: '#a89c88', roof: '#a8471f', ink: '#4a3f35' } as const;
/** Dimensions in metres estimated from the proportions of one photo (not measured): two stone floors up to a
 *  crenellated parapet, a third floor set back behind it under a steep hipped roof, the towers a little taller. */
export const CASTEL_ASSUMED = {
  /** The top of the stone walls (the parapet's foot); `bodyEave` keeps its name for the callers. */
  bodyEave: 9, merlon: 0.8, merlonWidth: 1.1, merlonGap: 1.1, setBack: 1.6, upperEave: 12, upperPitchDeg: 48, dormers: 8,
  towerEave: 12.5, towerCone: 8.5, outbuildingEave: 3.5, pavilionEave: 3, roofPitchDeg: 30, baseBand: 1.1,
  /** The walls go this far under the ground point, so a sloping ground never shows a gap. */
  plinth: 4,
} as const;

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

// The anchor without three.js (three/castel-chei-centre.ts), so the map's label of the castle does not load it
export { castelCentre, ringCentre } from './castel-chei-centre';

/** A ring in metres around `centre` (x east, y north), open (no repeated last point), counter-clockwise. */
export function ringToLocal(ring: XY[], centre: XY): XY[] {
  const k = mLng(centre[1]);
  let out = ring.map(([lng, lat]) => [(lng - centre[0]) * k, (lat - centre[1]) * M_LAT] as XY);
  const a = out[0], b = out[out.length - 1];
  if (out.length > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) out = out.slice(0, -1);
  if (ringArea(out) < 0) out.reverse();
  return out;
}

/** Signed area in square metres (positive = counter-clockwise). */
export function ringArea(r: XY[]): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length]; s += x0 * y1 - x1 * y0; }
  return s / 2;
}

/** The plan's orientation: the direction of its longest edge, as an angle in (-45, 45] degrees from the axes
 *  (counter-clockwise positive), so a frame turned by it has the walls along u and v. */
export function ringOrientation(r: XY[]): number {
  let best = 0, ang = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length], L = Math.hypot(x1 - x0, y1 - y0);
    if (L > best) { best = L; ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI; }
  }
  ang = ((ang % 90) + 90) % 90;
  return ang > 45 ? ang - 90 : ang;
}

const rot = ([x, y]: XY, deg: number): XY => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };

export interface Rect { u0: number; u1: number; v0: number; v1: number }
/** The wings of a U-shaped plan, as rectangles in the frame turned by `angle`: the body's bounding box minus the
 *  court (the notch cut into one side). With no court, the whole box as one wing. */
export function bodyWings(local: XY[], angle = ringOrientation(local)): { angle: number; box: Rect; court: Rect | null; wings: Rect[]; front?: 'v0' | 'v1' | 'u0' | 'u1' } {
  const p = local.map((q) => rot(q, -angle));
  const box: Rect = { u0: Math.min(...p.map((q) => q[0])), u1: Math.max(...p.map((q) => q[0])), v0: Math.min(...p.map((q) => q[1])), v1: Math.max(...p.map((q) => q[1])) };
  // The court's inner corners: the vertices far (5 m) from every side of the box.
  const inner = p.filter(([u, v]) => u - box.u0 > 5 && box.u1 - u > 5 && v - box.v0 > 5 && box.v1 - v > 5);
  if (inner.length < 2) return { angle, box, court: null, wings: [box] };
  const iu0 = Math.min(...inner.map((q) => q[0])), iu1 = Math.max(...inner.map((q) => q[0]));
  const iv0 = Math.min(...inner.map((q) => q[1])), iv1 = Math.max(...inner.map((q) => q[1]));
  // The court opens to the side its inner corners are farthest from... i.e. it is cut from the opposite side:
  // here from v1 (north) when the corners sit in the lower part of the box, else from v0; the same along u.
  const alongV = iu1 - iu0 >= iv1 - iv0;
  if (alongV) {
    const fromTop = box.v1 - iv1 > iv0 - box.v0 ? true : false;
    const vIn = (iv0 + iv1) / 2;
    const court: Rect = fromTop ? { u0: iu0, u1: iu1, v0: vIn, v1: box.v1 } : { u0: iu0, u1: iu1, v0: box.v0, v1: vIn };
    const back: Rect = fromTop ? { ...box, v1: vIn } : { ...box, v0: vIn };
    return { angle, box, court, wings: [back, { ...box, u1: iu0 }, { ...box, u0: iu1 }], front: fromTop ? 'v0' : 'v1' };
  }
  const fromRight = box.u1 - iu1 > iu0 - box.u0;
  const uIn = (iu0 + iu1) / 2;
  const court: Rect = fromRight ? { u0: uIn, u1: box.u1, v0: iv0, v1: iv1 } : { u0: box.u0, u1: uIn, v0: iv0, v1: iv1 };
  const back: Rect = fromRight ? { ...box, u1: uIn } : { ...box, u0: uIn };
  return { angle, box, court, wings: [back, { ...box, v1: iv0 }, { ...box, v0: iv1 }], front: fromRight ? 'u0' : 'u1' };
}

// ---- geometry -------------------------------------------------------------------------------------------------

/** Triangles with one flat color each, shaded by the face normal against a fixed light (from the north-west, above). */
class Tris {
  pos: number[] = [];
  col: number[] = [];
  private static L = new THREE.Vector3(-0.5, 0.55, 0.67).normalize();
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const k = 0.8 + 0.2 * Math.max(0, n.dot(Tris.L));
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.col.push(color.r * k, color.g * k, color.b * k); }
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  /** The walls of a counter-clockwise ring between two heights (outward normals). */
  walls(ring: XY[], z0: number, z1: number, color: THREE.Color) {
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length];
      this.quad(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z0), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x0, y0, z1), color);
    }
  }
  /** A flat cap over a ring at height z, facing up. */
  cap(ring: XY[], z: number, color: THREE.Color) {
    const pts = ring.map(([x, y]) => new THREE.Vector2(x, y));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) {
      this.tri(new THREE.Vector3(ring[a][0], ring[a][1], z), new THREE.Vector3(ring[b][0], ring[b][1], z), new THREE.Vector3(ring[c][0], ring[c][1], z), color);
    }
  }
  /** A hipped roof over a rectangle of the turned frame: eaves at z, the ridge along its longer side. */
  hip(r: Rect, angle: number, z: number, pitchDeg: number, color: THREE.Color) {
    const w = r.u1 - r.u0, d = r.v1 - r.v0, half = Math.min(w, d) / 2, rise = half * Math.tan((pitchDeg * Math.PI) / 180);
    const P = (u: number, v: number, zz: number) => { const [x, y] = rot([u, v], angle); return new THREE.Vector3(x, y, zz); };
    const a = P(r.u0, r.v0, z), b = P(r.u1, r.v0, z), c = P(r.u1, r.v1, z), e = P(r.u0, r.v1, z);
    const alongU = w >= d;
    const r0 = alongU ? P(r.u0 + half, r.v0 + half, z + rise) : P(r.u0 + half, r.v0 + half, z + rise);
    const r1 = alongU ? P(r.u1 - half, r.v0 + half, z + rise) : P(r.u0 + half, r.v1 - half, z + rise);
    if (alongU) { this.quad(a, b, r1, r0, color); this.tri(b, c, r1, color); this.quad(c, e, r0, r1, color); this.tri(e, a, r0, color); }
    else { this.tri(a, b, r0, color); this.quad(b, c, r1, r0, color); this.tri(c, e, r1, color); this.quad(e, a, r0, r1, color); }
    return rise;
  }
  /** A cone over a ring (a tower's roof), its tip over the ring's centre. */
  cone(ring: XY[], z: number, rise: number, color: THREE.Color) {
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const tip = new THREE.Vector3(cx, cy, z + rise);
    for (let i = 0; i < ring.length; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length]; this.tri(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z), tip, color); }
  }
  /** The four walls of a rectangle of the turned frame between two heights. */
  rectWalls(r: Rect, angle: number, z0: number, z1: number, color: THREE.Color) {
    this.walls(([[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]] as XY[]).map((q) => rot(q, angle)), z0, z1, color);
  }
  /** Merlons along the straight walls of a counter-clockwise ring: blocks `w` wide every `w + gap`, set on the wall. */
  merlons(ring: XY[], z: number, h: number, w: number, gap: number, color: THREE.Color): number {
    let n = 0;
    const t = 0.45;
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 4) continue;
      const dx = (x1 - x0) / L, dy = (y1 - y0) / L, nx = -dy, ny = dx, count = Math.floor((L - gap) / (w + gap)), start = (L - (count * (w + gap) - gap)) / 2;
      for (let k = 0; k < count; k++) {
        const s = start + k * (w + gap);
        const P = (a: number, b: number): XY => [x0 + dx * a + nx * b, y0 + dy * a + ny * b];
        const r = [P(s, 0), P(s + w, 0), P(s + w, t), P(s, t)];
        this.walls(r, z, z + h, color); this.cap(r, z + h, color); n++;
      }
    }
    return n;
  }
  /** Gabled dormers in a row on the roof slope that rises from the `v0` (or `v1`) eave of a rectangle. */
  dormers(r: Rect, angle: number, zEave: number, pitchDeg: number, n: number, side: 'v0' | 'v1', wallColor: THREE.Color, roofColor: THREE.Color) {
    const tan = Math.tan((pitchDeg * Math.PI) / 180), sg = side === 'v0' ? 1 : -1, ve = side === 'v0' ? r.v0 : r.v1;
    const half = Math.min(r.u1 - r.u0, r.v1 - r.v0) / 2, w = 1.5, wallH = 1.0, gable = 0.9, front = 1.0;
    const P = (u: number, d: number, z: number) => { const [x, y] = rot([u, ve + sg * d], angle); return new THREE.Vector3(x, y, z); };
    const zf = zEave + front * tan, zw = zf + wallH, zr = zw + gable, dW = (zw - zEave) / tan, dR = (zr - zEave) / tan;
    const span = r.u1 - r.u0 - 2 * half - w;
    for (let i = 0; i < n; i++) {
      const uc = r.u0 + half + w / 2 + (n > 1 ? (span * i) / (n - 1) : span / 2), a = uc - (sg * w) / 2, b = uc + (sg * w) / 2;
      this.quad(P(a, front, zf), P(b, front, zf), P(b, front, zw), P(a, front, zw), wallColor);
      this.tri(P(a, front, zw), P(b, front, zw), P(uc, front, zr), wallColor);
      this.tri(P(a, front, zf), P(a, front, zw), P(a, dW, zw), wallColor);
      this.tri(P(b, front, zw), P(b, front, zf), P(b, dW, zw), wallColor);
      this.quad(P(a, front, zw), P(uc, front, zr), P(uc, dR, zr), P(a, dW, zw), roofColor);
      this.quad(P(uc, front, zr), P(b, front, zw), P(b, dW, zw), P(uc, dR, zr), roofColor);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** The upper floor's wings: the plan's wings set back by `d` from the outer walls and from the court. */
export function setBackWings(w: { box: Rect; court: Rect | null; front?: string }, d: number): Rect[] {
  const b: Rect = { u0: w.box.u0 + d, u1: w.box.u1 - d, v0: w.box.v0 + d, v1: w.box.v1 - d }, c = w.court;
  if (!c) return [b];
  if (w.front === 'v0') return [{ ...b, v1: c.v0 - d }, { ...b, u1: c.u0 - d }, { ...b, u0: c.u1 + d }];
  if (w.front === 'v1') return [{ ...b, v0: c.v1 + d }, { ...b, u1: c.u0 - d }, { ...b, u0: c.u1 + d }];
  if (w.front === 'u0') return [{ ...b, u1: c.u0 - d }, { ...b, v1: c.v0 - d }, { ...b, v0: c.v1 + d }];
  return [{ ...b, u0: c.u1 + d }, { ...b, v1: c.v0 - d }, { ...b, v0: c.v1 + d }];
}

/** A round tower's ring as a regular polygon of `n` sides with the same centre and area (fewer, cleaner edges). */
export function towerRing(local: XY[], n = 12): XY[] {
  const cx = local.reduce((s, p) => s + p[0], 0) / local.length, cy = local.reduce((s, p) => s + p[1], 0) / local.length;
  const r = Math.sqrt((2 * Math.abs(ringArea(local))) / (n * Math.sin((2 * Math.PI) / n)));
  return Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i * 2 * Math.PI) / n), cy + r * Math.sin((i * 2 * Math.PI) / n)] as XY);
}

export interface CastelModel { group: THREE.Group; centre: XY; triangles: number; angle: number }

/** The model: a group in metres (x east, y north, z up), ground at z = 0, with the walls going `plinth` under it. */
export function buildCastel(parts: CastelPart[] = CASTEL_PARTS): CastelModel {
  const A = CASTEL_ASSUMED, C = CASTEL_COLORS;
  const wall = new THREE.Color(C.wall), light = new THREE.Color(C.wallLight), base = new THREE.Color(C.base), roof = new THREE.Color(C.roof);
  const centre = castelCentre(parts);
  const walls = new Tris(), roofs = new Tris();
  let angle = 0;
  for (const p of parts) {
    const ring = ringToLocal(p.ring, centre);
    if (p.role === 'body') {
      const w = bodyWings(ring);
      angle = w.angle;
      walls.walls(ring, -A.plinth, A.baseBand, base);
      walls.walls(ring, A.baseBand, A.bodyEave, wall);
      // The terrace behind the parapet, the merlons on the walls, the third floor set back, its steep hipped roof.
      walls.cap(ring, A.bodyEave, base);
      walls.merlons(ring, A.bodyEave, A.merlon, A.merlonWidth, A.merlonGap, wall);
      const upper = setBackWings(w, A.setBack);
      for (const r of upper) { walls.rectWalls(r, w.angle, A.bodyEave, A.upperEave, light); roofs.hip(r, w.angle, A.upperEave, A.upperPitchDeg, roof); }
      if (w.front === 'v0' || w.front === 'v1') roofs.dormers(upper[0], w.angle, A.upperEave, A.upperPitchDeg, A.dormers, w.front, light, roof);
    } else if (p.role === 'tower') {
      const t = towerRing(ring);
      walls.walls(t, -A.plinth, A.baseBand, base);
      walls.walls(t, A.baseBand, A.towerEave, wall);
      roofs.cone(t, A.towerEave, A.towerCone, roof);
    } else if (p.role === 'pavilion') {
      // An open timber pavilion: four posts under a hipped roof.
      const w = bodyWings(ring), b = w.box, s = 0.35;
      for (const [u, v] of [[b.u0, b.v0], [b.u1 - s, b.v0], [b.u1 - s, b.v1 - s], [b.u0, b.v1 - s]]) walls.rectWalls({ u0: u, u1: u + s, v0: v, v1: v + s }, w.angle, -A.plinth, A.pavilionEave, base);
      roofs.hip({ u0: b.u0 - 0.4, u1: b.u1 + 0.4, v0: b.v0 - 0.4, v1: b.v1 + 0.4 }, w.angle, A.pavilionEave, A.roofPitchDeg, roof);
    } else {
      walls.walls(ring, -A.plinth, A.baseBand, base);
      walls.walls(ring, A.baseBand, A.outbuildingEave, wall);
      roofs.hip(bodyWings(ring).box, bodyWings(ring).angle, A.outbuildingEave, A.roofPitchDeg, roof);
    }
  }
  const group = new THREE.Group();
  group.name = 'Castelul (Cheile Aiudului)';
  const mat = () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const ink = () => new THREE.LineBasicMaterial({ color: C.ink });
  let triangles = 0;
  for (const [name, t] of [['walls', walls], ['roofs', roofs]] as const) {
    const g = t.geometry();
    triangles += g.getAttribute('position').count / 3;
    const m = new THREE.Mesh(g, mat()); m.name = name;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), ink()); e.name = `${name}-edges`;
    // The ink a hair in front of its faces (no z-fighting on the lines).
    (m.material as THREE.MeshBasicMaterial).polygonOffset = true;
    (m.material as THREE.MeshBasicMaterial).polygonOffsetFactor = 1;
    (m.material as THREE.MeshBasicMaterial).polygonOffsetUnits = 1;
    group.add(m, e);
  }
  group.userData = {
    name: 'Castelul Templul Cavalerilor (former garrison), Cheile Aiudului',
    centre_lng_lat: centre,
    footprint: { source: CASTEL_SOURCE.name, license: CASTEL_SOURCE.license, tier: CASTEL_SOURCE.tier, credit: CASTEL_SOURCE.credit, ways: parts.map((p) => p.way), read: CASTEL_SOURCE.read },
    heights_known: false,
    assumed: { ...A, note: 'Heights, roof shapes, pitch, parapet and dormers are estimated from one photo (6 Jun 2025): OpenStreetMap has no height or levels tags here. Not a survey.' },
    heights_source: 'estimated from a photo',
    units: 'metres',
  };
  return { group, centre, triangles, angle };
}

/** Where the model stands: the lowest ground under the body's corners (so it never floats), or null while the
 *  terrain under any of them has not loaded. `elevation` is the map's queryTerrainElevation. */
export function groundUnder(corners: XY[], elevation: (lngLat: XY) => number | null | undefined): number | null {
  let low = Infinity;
  for (const c of corners) { const e = elevation(c); if (e == null || !Number.isFinite(e)) return null; low = Math.min(low, e); }
  return Number.isFinite(low) ? low : null;
}
