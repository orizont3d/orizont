// The footbridges over the Someș in the Grigorescu street view, after street-level photos, simplified. The second
// footbridge in the frame (OSM footway, 56 m, no reference) the same way. Geometry only, no texture taken from any
// photo. A three.js custom layer in MapLibre's own WebGL context, the ends seated on the terrain
// (queryTerrainElevation) so the deck meets the banks.
import { groundAt } from './terrain-ground';
import { DRAPE_FLAG } from '../core/drape-flag';
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';
import { stepSecondNow } from '../map/node-click';
import { dataUrl } from '@orizont3d/data/data';
import { loadStreetSim, simPhaseAt, simTauAt, type StreetSim } from '../core/street-sim';

export const FOOTBRIDGE_LAYER_ID = 'three:footbridges';

export interface FootbridgeSpec {
  /** The bridge's line, as OSM maps it (lng, lat), from one bank to the other. */
  coords: [number, number][];
  /** Deck width (m), the rise of the arch at mid-span as a share of the span, the bow in plan (m, to the left). */
  width?: number; rise?: number; bow?: number;
}
/** A fuel station's price totem (a pole and a lit panel, no logo), at its OSM place. */
export interface TotemSpec { at: [number, number]; height?: number }
/** The posts under a fuel station's canopy (the canopy itself is the OSM footprint, floated on them). */
export interface PoleSpec { at: [number, number]; height: number }
export interface RoundaboutFurniture { at: [number, number]; island: number; outer: number; grass?: number; entries?: { bearing: number; width: number }[] }
export interface CrossingSpec { at: [number, number]; bearing: number; width: number; depth?: number; refuge?: boolean; signals?: boolean }
/** Where the demolished low buildings stood: a bus stop's glass shelters with benches, a green patch (grass, shrubs,
 *  a few trees). Positions along the boulevard from its OSM / SUMO line; shapes generic. */
export interface StopSpec { shelters?: { at: [number, number]; bearing: number }[]; grass?: [number, number][][]; shrubs?: [number, number][]; trees?: [number, number][] }
/** The north bank by Podul Rozelor, from OSM's own ways: the paved promenade (`paths`, a line drawn `width` m wide,
 *  or an `area` filled) and the granite steps (`steps`: `count` steps up along the line). */
export interface BankSpec { paths?: { line: [number, number][]; width?: number; area?: boolean; color?: string }[]; steps?: { line: [number, number][]; count: number; width?: number }[] }
/** Paint from the lane store: a broken line between an entry's two lanes, an arrow on each lane. */
export type PaintSpec = { kind: 'dashes'; line: [number, number][] } | { kind: 'arrow'; at: [number, number]; bearing: number };
/** A signalled crossing's three lamps (red, amber, green), lit by the street simulation's phase. */
interface Lamps { red: THREE.MeshBasicMaterial[]; amber: THREE.MeshBasicMaterial[]; green: THREE.MeshBasicMaterial[] }
const LAMP_ON = { red: '#ff3b2a', amber: '#ffb21f', green: '#36e27a' }, LAMP_OFF = { red: '#2b1513', amber: '#2b2213', green: '#132b1b' };
export interface FootbridgesLook { /** The street simulation's table (core/street-sim.ts): its crossing's lamps show its signal's phase; `simShift` s added to the step second (a cut that starts later) */ signalSim?: string; simShift?: number; /** The table's own mapping for this cut */ simTau?: string; enabled: boolean; bridges: FootbridgeSpec[]; totems?: TotemSpec[]; poles?: PoleSpec[]; roundabout?: RoundaboutFurniture; crossings?: CrossingSpec[]; stop?: StopSpec; bank?: BankSpec; paint?: PaintSpec[]; fromZoom?: number }

const DECK = '#c9c6bf', EDGE = '#a9a59d', RAIL = '#8a9098';
const CORNER = 0.75, SEG = 32, DECK_T = 0.45, RAIL_H = 1.1, BAR = 0.03, BAR_STEP = 0.14;

export class FootbridgeLayer implements CustomLayerInterface {
  readonly id = FOOTBRIDGE_LAYER_ID;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  private look: FootbridgesLook;
  private key = '';

  constructor(look: FootbridgesLook) { this.look = look; this.setLook(look); }

  private sim: StreetSim | null = null;
  private simUrl = '';
  private lamps: Lamps | null = null;
  setLook(look: FootbridgesLook) {
    this.look = look; this.key = '';
    if (look.signalSim && look.signalSim !== this.simUrl) { const u = look.signalSim; this.simUrl = u; this.sim = null; void loadStreetSim(dataUrl(u)).then((f) => { if (this.simUrl === u) { this.sim = f; this.key = ''; this.build(); this.map?.triggerRepaint(); } }); }
    else if (!look.signalSim) { this.simUrl = ''; this.sim = null; }
    this.build(); this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.scene.add(this.group);
    this.scene.add(new THREE.HemisphereLight('#9fb4d8', '#2a2430', 0.9));
    const sun = new THREE.DirectionalLight('#ffffff', 0.5); sun.position.set(-0.4, -0.6, 1); this.scene.add(sun);
    this.build();
  }

  onRemove() { disposeScene(this.scene); this.scene.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build() {
    const m = this.map;
    if (!m) return;
    const b0 = this.look.bridges[0]?.coords[0];
    if (!b0) return;
    // Re-seated once the terrain under the ends is in (the key changes with it). Hidden while a deck's end has no DEM
    // yet (MapLibre answers 0 there: the deck under the relief), not drawn at 0 (behind core/drape-flag.ts: off,
    // MapLibre's answer as before, always shown)
    const ground = DRAPE_FLAG.enabled ? (c: [number, number]) => groundAt(m, c[0], c[1]) ?? 0 : (c: [number, number]) => m.queryTerrainElevation(c) ?? 0;
    if (DRAPE_FLAG.enabled) this.group.visible = !this.look.bridges.some((b) => b.coords.some((c) => groundAt(m, c[0], c[1]) === null));
    const key = JSON.stringify(this.look.bridges) + JSON.stringify(this.look.poles ?? []) + JSON.stringify(this.look.totems ?? []) + JSON.stringify(this.look.roundabout ?? null) + JSON.stringify(this.look.crossings ?? []) + JSON.stringify(this.look.stop ?? null) + JSON.stringify(this.look.bank ?? null) + JSON.stringify(this.look.paint ?? []) + (this.sim ? 'sim' : '') + this.look.bridges.map((b) => b.coords.map((c) => Math.round(ground(c))).join(',')).join('|');
    if (key === this.key) return;
    this.key = key;
    disposeScene(this.group); this.group.clear();
    const toLocal = localFrame(b0, this.origin);
    for (const b of this.look.bridges) this.group.add(bridgeMesh(b, toLocal, ground));
    for (const t of this.look.totems ?? []) this.group.add(totemMesh(t, toLocal, ground));
    if (this.look.roundabout) this.group.add(roundaboutMesh(this.look.roundabout, toLocal, ground));
    this.lamps = null;
    for (const c of this.look.crossings ?? []) {
      const own = !!this.sim && c.signals && Math.abs(c.at[0] - this.sim.signal.at[0]) < 5e-5 && Math.abs(c.at[1] - this.sim.signal.at[1]) < 5e-5;
      if (own) this.lamps = { red: [], amber: [], green: [] };
      this.group.add(crossingMesh(c, toLocal, ground, own ? this.lamps! : undefined));
    }
    if (this.look.stop) this.group.add(stopMesh(this.look.stop, toLocal, ground));
    if (this.look.bank) this.group.add(bankMesh(this.look.bank, toLocal, ground));
    if (this.look.paint?.length) this.group.add(paintMesh(this.look.paint, toLocal, ground));
    for (const p of this.look.poles ?? []) { const [x, y] = toLocal(...p.at), z = ground(p.at); const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, p.height), new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.5, metalness: 0.3 })); pole.position.set(x, y, z + p.height / 2); this.group.add(pole); }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map) return;
    if (this.map.getZoom() < (this.look.fromZoom ?? 15)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.build();
    // The lamps of the simulated signal at this frame's step second (by the simulated clock)
    if (this.sim && this.lamps) {
      const ph = simPhaseAt(this.sim, simTauAt(this.sim, (stepSecondNow() ?? 0) + (this.look.simShift ?? 0), this.look.simTau));
      const on = { red: ph === 'red' || ph === 'redamber', amber: ph === 'amber' || ph === 'redamber', green: ph === 'green' };
      for (const k of ['red', 'amber', 'green'] as const) for (const mt of this.lamps[k]) mt.color.set(on[k] ? LAMP_ON[k] : LAMP_OFF[k]);
    }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}

/** One footbridge: the deck (a box swept along the arched, bowed line), its edge darker, and the railing on both sides. */
function bridgeMesh(b: FootbridgeSpec, toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  const a = toLocal(...b.coords[0]), z0 = ground(b.coords[0]);
  const e = toLocal(...b.coords[b.coords.length - 1]), z1 = ground(b.coords[b.coords.length - 1]);
  const dx = e[0] - a[0], dy = e[1] - a[1], span = Math.hypot(dx, dy) || 1;
  const ux = dx / span, uy = dy / span, nx = -uy, ny = ux;
  const w = b.width ?? 3.5, rise = (b.rise ?? 0.045) * span, bow = b.bow ?? 2.0;
  // The centre line: straight between the banks' ends, a low arch in height, a gentle bow in plan.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, arch = 4 * t * (1 - t);
    pts.push(new THREE.Vector3(a[0] + dx * t + nx * bow * arch, a[1] + dy * t + ny * bow * arch, z0 + (z1 - z0) * t + rise * arch + 0.2));
  }
  // The deck: for each pair of centre points, a quad strip on top and bottom and the two edges.
  const pos: number[] = [], col: number[] = [];
  const cTop = new THREE.Color(DECK), cEdge = new THREE.Color(EDGE);
  const side = (i: number, s: number, dz: number) => {
    const p = pts[i], q = pts[Math.min(SEG, i + 1)], r = pts[Math.max(0, i - 1)];
    const tx = q.x - r.x, ty = q.y - r.y, L = Math.hypot(tx, ty) || 1;
    return new THREE.Vector3(p.x - (ty / L) * s * w / 2, p.y + (tx / L) * s * w / 2, p.z + dz);
  };
  const quad = (A: THREE.Vector3, B: THREE.Vector3, C: THREE.Vector3, D: THREE.Vector3, c: THREE.Color) => {
    for (const v of [A, B, C, A, C, D]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  };
  // The deck's corners rounded in plan (radius CORNER m), the deck sampled finer at its ends: the half width at a
  // distance d from an end is w/2 - r + sqrt(r^2 - (r - d)^2) within r of it.
  const centre = (t: number) => { const f = t * SEG, i = Math.min(SEG - 1, Math.floor(f)), u = f - i; return { i, u }; };
  const r = Math.min(CORNER, w / 2), rt = r / span;
  const ts: number[] = [];
  for (let j = 0; j <= 8; j++) ts.push((rt * j) / 8);
  for (let i = 1; i < SEG; i++) if (i / SEG > rt && i / SEG < 1 - rt) ts.push(i / SEG);
  for (let j = 8; j >= 0; j--) ts.push(1 - (rt * j) / 8);
  const sideAt = (t: number, s: number, dz: number) => {
    const { i, u } = centre(t), A = side(i, s, dz), B = side(i + 1, s, dz);
    const c = pts[i].clone().lerp(pts[i + 1], u); c.z += dz;
    const p = A.lerp(B, u), d = Math.min(t, 1 - t) * span;
    const k = d >= r ? 1 : (w / 2 - r + Math.sqrt(Math.max(0, r * r - (r - d) * (r - d)))) / (w / 2);
    return c.lerp(p, Math.max(0.02, k));
  };
  for (let j = 0; j < ts.length - 1; j++) {
    const ta = ts[j], tb = ts[j + 1];
    const lt0 = sideAt(ta, 1, 0), rt0 = sideAt(ta, -1, 0), lt1 = sideAt(tb, 1, 0), rt1 = sideAt(tb, -1, 0);
    const lb0 = sideAt(ta, 1, -DECK_T), rb0 = sideAt(ta, -1, -DECK_T), lb1 = sideAt(tb, 1, -DECK_T), rb1 = sideAt(tb, -1, -DECK_T);
    quad(lt0, rt0, rt1, lt1, cTop);         // top
    quad(lb1, rb1, rb0, lb0, cEdge);        // underside
    quad(lb0, lt0, lt1, lb1, cEdge);        // left edge, the visible concrete edge
    quad(rt0, rb0, rb1, rt1, cEdge);        // right edge
  }
  // The two end faces (the deck's ends were open).
  { const e0 = [sideAt(0, 1, 0), sideAt(0, -1, 0), sideAt(0, -1, -DECK_T), sideAt(0, 1, -DECK_T)], e1 = [sideAt(1, -1, 0), sideAt(1, 1, 0), sideAt(1, 1, -DECK_T), sideAt(1, -1, -DECK_T)];
    quad(e0[0], e0[1], e0[2], e0[3], cEdge); quad(e1[0], e1[1], e1[2], e1[3], cEdge); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide })));
  // The railing: thin vertical bars every BAR_STEP m on both edges, and a top rail.
  const bars = Math.floor(span / BAR_STEP);
  const barGeo = new THREE.BoxGeometry(BAR, BAR, RAIL_H);
  const railMat = new THREE.MeshStandardMaterial({ color: RAIL, roughness: 0.5, metalness: 0.6 });
  const inst = new THREE.InstancedMesh(barGeo, railMat, bars * 2);
  const mtx = new THREE.Matrix4();
  let k = 0;
  // The railing follows the deck's rounded corners, curving in at both ends.
  const at = (t: number, s: number) => sideAt(t, s, 0);
  for (const s of [1, -1]) for (let j = 0; j < bars; j++) {
    const p = at((j + 0.5) / bars, s * 0.96);
    mtx.makeTranslation(p.x, p.y, p.z + RAIL_H / 2); inst.setMatrixAt(k++, mtx);
  }
  inst.count = k;
  g.add(inst);
  for (const s of [1, -1]) {
    const line = ts.map((t) => sideAt(t, s * 0.96, RAIL_H));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, false, 'centripetal'), SEG * 3, 0.035, 6, false);
    g.add(new THREE.Mesh(tube, railMat));
  }
  return g;
}

/** A totem: a gray pole and a white-lit panel on top (unlit colour, bright at night), seated on the ground. */
function totemMesh(t: TotemSpec, toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  const [x, y] = toLocal(...t.at), z = ground(t.at), h = t.height ?? 6;
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, h - 2.2), new THREE.MeshStandardMaterial({ color: '#6d727a', roughness: 0.6, metalness: 0.4 }));
  pole.position.set(x, y, z + (h - 2.2) / 2);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 2.2), new THREE.MeshBasicMaterial({ color: '#f4f6f8', toneMapped: false }));
  panel.position.set(x, y, z + h - 1.1);
  g.add(pole, panel);
  return g;
}

const LIFT = 0.16; // over the street surface (SURFACE_LIFT 0.12): the paint and the island's foot on top of the asphalt
const PAINT = new THREE.MeshBasicMaterial({ color: '#e9e6df', toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

/** A flat ring between radii a and b round (x, y) at height z, `seg` segments; `dash` (0..1) keeps that share of each
 *  of `dashes` pieces (0 = whole). */
function flatRing(x: number, y: number, z: number, a: number, b: number, seg = 96, dashes = 0, dash = 0.5): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < seg; i++) {
    if (dashes && ((i / seg) * dashes) % 1 > dash) continue;
    const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (r: number, t: number) => [x + Math.cos(t) * r, y + Math.sin(t) * r, z];
    pos.push(...p(a, t0), ...p(b, t0), ...p(b, t1), ...p(a, t0), ...p(b, t1), ...p(a, t1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}

function roundaboutMesh(r: RoundaboutFurniture, toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  const [x, y] = toLocal(...r.at), z = ground(r.at) + LIFT;
  // The island: a granite kerb, white gravel inside, tall ornamental grasses (tufts of thin blades, seeded).
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r.island, r.island, 0.18, 64, 1, true).rotateX(Math.PI / 2).translate(x, y, z + 0.09), new THREE.MeshStandardMaterial({ color: '#b4b1aa', roughness: 0.8, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(new THREE.CircleGeometry(r.island - 0.05, 64).translate(x, y, z + 0.17), new THREE.MeshStandardMaterial({ color: '#d9d6ce', roughness: 1 })));
  const blades = r.grass ?? 70, blade = new THREE.ConeGeometry(0.05, 1, 3).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: '#9c8f5a', roughness: 0.9 }), blades * 7);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const rnd = (i: number) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  let n = 0;
  for (let i = 0; i < blades; i++) {
    const t = rnd(i) * Math.PI * 2, rr = Math.sqrt(rnd(i + 99)) * (r.island - 0.6), tx = x + Math.cos(t) * rr, ty = y + Math.sin(t) * rr;
    for (let b = 0; b < 7; b++) {
      e.set((rnd(i * 7 + b) - 0.5) * 0.7, (rnd(i * 7 + b + 50) - 0.5) * 0.7, 0); q.setFromEuler(e);
      m.compose(ps.set(tx, ty, z + 0.17), q, sc.set(1, 1, 0.7 + rnd(i * 3 + b) * 0.6)); grass.setMatrixAt(n++, m);
    }
  }
  grass.count = n; g.add(grass);
  // The ring's edge lines (by the island and by the outer kerb) and, at each entry, the give-way line (broken) with
  // its triangles, across the entry's lane just outside the ring.
  g.add(new THREE.Mesh(flatRing(x, y, z, r.island + 0.25, r.island + 0.4), PAINT));
  g.add(new THREE.Mesh(flatRing(x, y, z, r.outer - 0.4, r.outer - 0.25, 96, 48, 0.55), PAINT));
  for (const en of r.entries ?? []) {
    const th = (en.bearing * Math.PI) / 180, ux = Math.sin(th), uy = Math.cos(th), nx = uy, ny = -ux, d = r.outer + 0.6;
    for (let k = -en.width / 2 + 0.25; k < en.width / 2; k += 0.6) {
      const cx = x + ux * d + nx * k, cy = y + uy * d + ny * k;
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3).rotateZ(-th).translate(cx, cy, z), PAINT));
    }
    for (let k = -en.width / 2 + 0.7; k < en.width / 2 - 0.4; k += 1.4) {
      const cx = x + ux * (d + 1.6) + nx * k, cy = y + uy * (d + 1.6) + ny * k;
      const tri = new THREE.Shape(); tri.moveTo(-0.45, -0.6); tri.lineTo(0.45, -0.6); tri.lineTo(0, 0.6); tri.closePath(); // the apex towards the driver coming in
      g.add(new THREE.Mesh(new THREE.ShapeGeometry(tri).rotateZ(-th).translate(cx, cy, z), PAINT));
    }
    // E10: the splitter between the arm's way in and way out: a hatched triangle on the axis from the ring's edge
    // outwards (its outline and chevrons), a kerbed island on its wide end; and the arrow on the way in (its lane right
    // of the incoming driver), ~22 m before the ring.
    const at = (along: number, across: number): [number, number] => [x + ux * along + nx * across, y + uy * along + ny * across];
    const a0 = r.outer + 0.4, a1 = r.outer + 14, half = 1.4;
    const quad = (p: [number, number], q: [number, number], w: number) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ex = (-dy / L) * w / 2, ey = (dx / L) * w / 2;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([p[0] + ex, p[1] + ey, z, p[0] - ex, p[1] - ey, z, q[0] + ex, q[1] + ey, z, q[0] + ex, q[1] + ey, z, p[0] - ex, p[1] - ey, z, q[0] - ex, q[1] - ey, z], 3));
      return new THREE.Mesh(geo, PAINT);
    };
    const tip = at(a1, 0), l = at(a0, half), rr2 = at(a0, -half);
    g.add(quad(l, tip, 0.15), quad(rr2, tip, 0.15), quad(l, rr2, 0.15));
    for (let s2 = 1; s2 <= 5; s2++) { const f = s2 / 6, along = a0 + (a1 - a0) * f, w2 = half * (1 - f); g.add(quad(at(along - 0.7, w2), at(along + 0.3, 0), 0.2), quad(at(along - 0.7, -w2), at(along + 0.3, 0), 0.2)); }
    const isl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.0, 0.16).rotateZ(-th), new THREE.MeshStandardMaterial({ color: '#b4b1aa', roughness: 0.8 }));
    const ic = at(a0 + 2.6, 0); isl.position.set(ic[0], ic[1], z + 0.08); g.add(isl);
    // (the lane arrows now come from the lane store: `paint`, one on each entry lane)
  }
  return g;
}

/** A crossing: a red band across the road (`bearing` the road's), white bars along the walk, a refuge island in the
 *  middle; with `signals`, a pole with an arm and a lamp box at each kerb. */
function crossingMesh(c: CrossingSpec, toLocal: ToLocal, ground: (c: [number, number]) => number, lamps?: Lamps): THREE.Group {
  const g = new THREE.Group();
  const [x, y] = toLocal(...c.at), z = ground(c.at) + LIFT - 0.02, th = (c.bearing * Math.PI) / 180, depth = c.depth ?? 4;
  const red = new THREE.Mesh(new THREE.PlaneGeometry(c.width, depth).rotateZ(-th).translate(x, y, z), new THREE.MeshBasicMaterial({ color: '#8e2a2a', toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  g.add(red);
  const ux = Math.sin(th), uy = Math.cos(th), nx = uy, ny = -ux; // along the road, across it
  for (let k = -c.width / 2 + 0.4; k < c.width / 2 - 0.2; k += 1.0) {
    if (c.refuge && Math.abs(k) < 1.0) continue;
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, depth * 0.8).rotateZ(-th).translate(x + nx * k, y + ny * k, z + 0.01), PAINT));
  }
  if (c.refuge) {
    const isl = new THREE.Mesh(new THREE.BoxGeometry(1.6, depth + 2.4, 0.16).rotateZ(-th).translate(x, y, z + 0.08), new THREE.MeshStandardMaterial({ color: '#b4b1aa', roughness: 0.8 }));
    g.add(isl);
  }
  if (c.signals) {
    const mat = new THREE.MeshStandardMaterial({ color: '#5d636b', roughness: 0.5, metalness: 0.5 });
    for (const side of [1, -1]) {
      const px = x + nx * side * (c.width / 2 + 0.5) - ux * (depth / 2 + 0.6), py = y + ny * side * (c.width / 2 + 0.5) - uy * (depth / 2 + 0.6);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8).rotateX(Math.PI / 2).translate(px, py, z + 2.6), mat));
      const armL = Math.min(4, c.width / 2);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, armL, 0.08), mat);
      arm.position.set(px - nx * side * armL / 2, py - ny * side * armL / 2, z + 5.0); arm.rotation.z = -th - Math.PI / 2; g.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.9), new THREE.MeshStandardMaterial({ color: '#202327', roughness: 0.6 }));
      box.position.set(px - nx * side * armL, py - ny * side * armL, z + 4.5); g.add(box);
      if (lamps) {
        // Red, amber and green, top to bottom, facing the traffic; lit by the simulation's phase
        for (const [k, dz] of [['red', 4.8], ['amber', 4.5], ['green', 4.2]] as const) {
          const mt = new THREE.MeshBasicMaterial({ color: LAMP_OFF[k], toneMapped: false });
          lamps[k].push(mt);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mt);
          lamp.position.set(px - nx * side * armL - ux * 0.17, py - ny * side * armL - uy * 0.17, z + dz); g.add(lamp);
        }
      } else {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3b2a', toneMapped: false }));
        lamp.position.set(px - nx * side * armL - ux * 0.17, py - ny * side * armL - uy * 0.17, z + 4.8); g.add(lamp);
      }
    }
  }
  return g;
}

/** The bus stop and the green patch (E10, part 3). */
function stopMesh(st: StopSpec, toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: '#a9c4d6', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const frame = new THREE.MeshStandardMaterial({ color: '#4a4f56', roughness: 0.5, metalness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5a3c', roughness: 0.8 });
  for (const sh of st.shelters ?? []) {
    const [x, y] = toLocal(...sh.at), z = ground(sh.at) + LIFT, th = (sh.bearing * Math.PI) / 180;
    const o = new THREE.Group();
    // 3.6 m along the kerb (local y), 1.5 m deep (local x), 2.5 m high: a glass back and sides, a thin roof, a bench.
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.6, 2.2), glass); back.position.set(0.7, 0, 1.2); o.add(back);
    for (const sy of [-1.8, 1.8]) { const side = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 2.2), glass); side.position.set(0, sy, 1.2); o.add(side); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.9, 0.08), frame); roof.position.set(0, 0, 2.45); o.add(roof);
    for (const [px, py] of [[0.7, -1.8], [0.7, 1.8], [-0.7, -1.8], [-0.7, 1.8]]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.45), frame); post.position.set(px, py, 1.22); o.add(post); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.4, 0.06), wood); bench.position.set(0.4, 0, 0.45); o.add(bench);
    o.rotation.z = -th; o.position.set(x, y, z); g.add(o);
  }
  const grassMat = new THREE.MeshStandardMaterial({ color: '#3d5a32', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const ring of st.grass ?? []) {
    const pts = ring.map((c) => toLocal(...c)), z = ground(ring[0]) + LIFT - 0.03;
    const shape = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(shape).translate(0, 0, z), grassMat));
  }
  const shrub = new THREE.MeshStandardMaterial({ color: '#2f4a2a', roughness: 1 });
  for (const at of st.shrubs ?? []) { const [x, y] = toLocal(...at); const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), shrub); b.scale.set(1, 1, 0.75); b.position.set(x, y, ground(at) + LIFT + 0.45); g.add(b); }
  const bark = new THREE.MeshStandardMaterial({ color: '#4b3a2c', roughness: 1 }), leaves = new THREE.MeshStandardMaterial({ color: '#36502e', roughness: 1 });
  for (const at of st.trees ?? []) {
    const [x, y] = toLocal(...at), z = ground(at) + LIFT;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 3, 8).rotateX(Math.PI / 2), bark); trunk.position.set(x, y, z + 1.5); g.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), leaves); crown.scale.set(1, 1, 1.2); crown.position.set(x, y, z + 4.4); g.add(crown);
  }
  return g;
}

/** The paved promenade and the granite steps (E10, part 4). */
function bankMesh(b: BankSpec, toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  for (const pth of b.paths ?? []) {
    const mat = new THREE.MeshStandardMaterial({ color: pth.color ?? '#a39c90', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pts = pth.line.map((c) => { const [x, y] = toLocal(...c); return [x, y, ground(c) + LIFT - 0.04] as [number, number, number]; });
    if (pth.area) {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const z = pts.reduce((a, q) => a + q[2], 0) / pts.length;
      g.add(new THREE.Mesh(new THREE.ShapeGeometry(shape).translate(0, 0, z), mat));
      continue;
    }
    const w = (pth.width ?? 3.5) / 2, pos: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / L) * w, ny = ((bx - ax) / L) * w;
      pos.push(ax + nx, ay + ny, az, ax - nx, ay - ny, az, bx + nx, by + ny, bz, bx + nx, by + ny, bz, ax - nx, ay - ny, az, bx - nx, by - ny, bz);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, mat));
  }
  const granite = new THREE.MeshStandardMaterial({ color: '#9a958d', roughness: 0.75 });
  for (const st of b.steps ?? []) {
    const a = st.line[0], e = st.line[st.line.length - 1], [ax, ay] = toLocal(...a), [ex, ey] = toLocal(...e);
    const za = ground(a) + LIFT, ze = ground(e) + LIFT, L = Math.hypot(ex - ax, ey - ay) || 1, rise = Math.max(0.12, (ze - za) / st.count);
    const th = Math.atan2(ex - ax, ey - ay), depth = L / st.count, w = st.width ?? 3;
    for (let i = 0; i < st.count; i++) {
      const t = (i + 0.5) / st.count, h = (i + 1) * rise;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, depth, h).rotateZ(-th), granite);
      box.position.set(ax + (ex - ax) * t, ay + (ey - ay) * t, za + h / 2 - 0.02); g.add(box);
    }
  }
  return g;
}

/** The lane store's paint (phase A): broken lines (3 m on, 6 m off, 0.12 m wide) and lane arrows. */
function paintMesh(items: PaintSpec[], toLocal: ToLocal, ground: (c: [number, number]) => number): THREE.Group {
  const g = new THREE.Group();
  for (const it of items) {
    if (it.kind === 'arrow') {
      const [x, y] = toLocal(...it.at), z = ground(it.at) + LIFT, th = (it.bearing * Math.PI) / 180;
      const arr = new THREE.Shape(); arr.moveTo(-0.15, -1.6); arr.lineTo(0.15, -1.6); arr.lineTo(0.15, 0.6); arr.lineTo(0.5, 0.6); arr.lineTo(0, 1.6); arr.lineTo(-0.5, 0.6); arr.lineTo(-0.15, 0.6); arr.closePath();
      g.add(new THREE.Mesh(new THREE.ShapeGeometry(arr).rotateZ(-th).translate(x, y, z), PAINT));
      continue;
    }
    const pts = it.line.map((c) => { const [x, y] = toLocal(...c); return [x, y, ground(c) + LIFT] as [number, number, number]; });
    let acc = 0;
    const pos: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-3) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L, nx = uy * 0.06, ny = -ux * 0.06;
      for (let d = 0; d < L; d += 0.25) {
        const on = ((acc + d) % 9) < 3;
        if (!on) continue;
        const e = Math.min(L, d + 0.25), p0 = [ax + ux * d, ay + uy * d], p1 = [ax + ux * e, ay + uy * e];
        pos.push(p0[0] + nx, p0[1] + ny, az, p0[0] - nx, p0[1] - ny, az, p1[0] + nx, p1[1] + ny, az, p1[0] + nx, p1[1] + ny, az, p0[0] - nx, p0[1] - ny, az, p1[0] - nx, p1[1] - ny, az);
      }
      acc += L;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.add(new THREE.Mesh(geo, PAINT));
  }
  return g;
}
