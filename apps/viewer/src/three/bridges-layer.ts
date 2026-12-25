// Bridges with volume in the map's WebGL context: for the OSM bridge lines around the view, a deck (a box per
// segment) raised at its level, generic piers down to the terrain, and two thin rails on rail decks: a low parapet
// along both edges of the road, path and tram decks when fx.bridges.parapets asks. Rebuilt round the view's centre
// when the map comes to rest; from zoom 13.
import * as THREE from 'three';
import { gpuTime } from './gpu-timer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { BRIDGE_KIND, deckLift, hasParapet, lineLength, PARAPET, piersAlong, trussMembers, trussOn, type BridgeKind, type BridgesLook } from '../core/bridges';
import { drawLayer, localFrame } from './layer-camera';
import { bridgeProfile, terrainKey } from '../core/drape';
import { groundAt, TerrainRevision } from './terrain-ground';
import { DRAPE_FLAG } from '../core/drape-flag';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { PODURI_FLAG } from '../core/poduri-flag';
import { absorbCompanions, bridgeParts, lodOfZoom, type Beam, type Box, type Lod } from '../core/bridge-model';
import { clujBridgeParams } from '../core/bridges-cluj';

export interface BridgeLine { kind: BridgeKind; level: number; structure: string | null; name?: string | null; coords: [number, number][]; id?: string | null; lanes?: string | null; tracks?: string | null }

const MIN_ZOOM = 13;
const DECK = 1.2, PIER = 1.4, MEMBER = 0.45;
/** ?f=poduri: at most this many boxes in view; past it the detail level steps down (AMD 610M budget). */
const REAL_CAP = 30000;

export class BridgesLayer implements CustomLayerInterface {
  readonly id = 'three:bridges';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private decks?: THREE.InstancedMesh;
  private piers?: THREE.InstancedMesh;
  private parapets?: THREE.InstancedMesh;
  private rails?: THREE.LineSegments;
  // ?f=poduri (core/poduri-flag.ts): every part of every bridge in view, one box each, coloured per instance (one draw)
  private real?: THREE.InstancedMesh;
  private realMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  private truss?: THREE.InstancedMesh; // The truss girders over the long bridges (fx.bridges.truss; a generic drawing)
  private trussMat = new THREE.MeshLambertMaterial({ color: '#4d5560' });
  private mat = new THREE.MeshLambertMaterial({ color: '#8d8a83' });
  private railMat = new THREE.LineBasicMaterial({ color: '#3a3833' });
  private lastKey = '';
  private revision = new TerrainRevision();
  private lines: BridgeLine[];
  private look: BridgesLook;

  constructor(lines: BridgeLine[], look: BridgesLook, color: string) {
    this.lines = lines; this.look = look;
    this.mat.color.set(color); this.trussMat.color.set(look.trussColor || '#4d5560');
    const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(-0.5, -0.4, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 0.9));
  }

  setLook(look: BridgesLook, color: string) { this.look = look; this.mat.color.set(color); this.trussMat.color.set(look.trussColor || '#4d5560'); this.lastKey = ''; this.rebuild(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    if (DRAPE_FLAG.enabled) this.revision.watch(map);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.revision.unwatch();
    for (const x of [this.decks, this.piers, this.parapets, this.rails, this.truss, this.real]) x?.geometry.dispose();
    this.realMat.dispose(); this.trussMat.dispose(); this.mat.dispose(); this.railMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private rebuild = () => {
    const m = this.map;
    if (!m || m.getZoom() < MIN_ZOOM) return;
    const c = m.getCenter(), b = m.getBounds();
    // The terrain's exaggeration and its tiles are in the key (a clip's lift, a DEM tile come in: the decks re-seat).
    // Behind core/drape-flag.ts: off, the key, the ground and the level decks as before the change.
    const drape = DRAPE_FLAG.enabled;
    const key = drape ? `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${terrainKey(m.getTerrain())},${this.revision.value}` : `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const padX = (b.getEast() - b.getWest()) * 0.3, padY = (b.getNorth() - b.getSouth()) * 0.3;
    const near = (l: BridgeLine) => l.coords.some(([x, y]) => x > b.getWest() - padX && x < b.getEast() + padX && y > b.getSouth() - padY && y < b.getNorth() + padY);
    const toLocal = localFrame(c, this.origin);
    // The ground with the exaggeration; null where the DEM is not in yet (MapLibre answers 0 there, hundreds of metres under Cluj)
    const ground = drape ? (lng: number, lat: number) => groundAt(m, lng, lat) : (lng: number, lat: number): number | null => m.queryTerrainElevation?.([lng, lat]) ?? 0;
    let waiting = false;
    const deckM: THREE.Matrix4[] = [], pierM: THREE.Matrix4[] = [], parapetM: THREE.Matrix4[] = [], railP: number[] = [], trussM: THREE.Matrix4[] = [];
    const xAxis = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3();
    const ph = this.look.parapetHeight;
    const q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), pitch = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
    // ?f=poduri: the bridges by type (core/bridge-model.ts), their parts gathered here; off, nothing below changes
    const real = PODURI_FLAG.enabled, realParts: { boxes: Box[]; beams: Beam[]; colors: Record<string, string> }[] = [];
    const lod: Lod = lodOfZoom(m.getZoom());
    const list = this.lines.filter(near);
    // ?f=poduri: each line's sheet, and the sidewalk / cycle / tram ways OSM maps beside a road bridge taken in by it
    const sheets = real ? list.map((l) => { const p = l.coords.map(([lng, lat]) => toLocal(lng, lat)); return { pts: p, kind: l.kind, params: clujBridgeParams(l.id, { kind: l.kind, length: lineLength(p), lanes: l.lanes, tracks: l.tracks }) }; }) : [];
    const merged = real ? absorbCompanions(sheets.map((x) => ({ pts: x.pts, kind: x.kind, width: x.params.width, standalone: x.params.standalone }))) : null;
    for (const [li, l] of list.entries()) {
      if (merged?.absorbed[li]) continue;
      const pts = l.coords.map(([lng, lat]) => toLocal(lng, lat));
      const ends = l.coords[0], last = l.coords[l.coords.length - 1];
      // The deck runs straight from the ground at one end to the ground at the other (a sloped bridge does not cut
      // into the bank at its high end), raised by its lift; not drawn while an end has no ground yet.
      const lift = deckLift(l.kind, l.level, l.structure, this.look.levelHeight);
      // (flag off: one level deck at the mean of the two ends' ground, as before)
      const zs = drape ? bridgeProfile(pts, ground(ends[0], ends[1]), ground(last[0], last[1]), lift)
        : ((lvl) => pts.map(() => lvl))((ground(ends[0], ends[1])! + ground(last[0], last[1])!) / 2 + lift);
      if (!zs) { waiting = true; continue; }
      if (real) {
        const k = 111320 * Math.cos((c.lat * Math.PI) / 180);
        const params = { ...sheets[li].params, width: merged!.width[li] };
        const parts = bridgeParts(pts, zs, (px, py) => ground(c.lng + px / k, c.lat + py / 111320), params, lod);
        if (parts.waiting) waiting = true;
        realParts.push({ boxes: parts.boxes, beams: parts.beams, colors: params.colors });
        continue;
      }
      const deck = (zs[0] + zs[zs.length - 1]) / 2;
      const w = BRIDGE_KIND[l.kind].width;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], za = zs[i - 1], zb = zs[i], zm = (za + zb) / 2;
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 0.5) continue;
        // turned along the segment, then pitched by its slope (the box's width stays level)
        q.setFromAxisAngle(z, Math.atan2(by - ay, bx - ax));
        if (drape) q.multiply(pitch.setFromAxisAngle(yAxis, -Math.atan2(zb - za, len)));
        const len3 = Math.hypot(len, zb - za);
        deckM.push(new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, zm - DECK / 2), q, new THREE.Vector3(len3 + 0.4, w, DECK)));
        if (l.kind === 'rail' || l.kind === 'subway' || l.kind === 'tram') {
          const nx = -(by - ay) / len, ny = (bx - ax) / len;
          for (const s of [-0.75, 0.75]) railP.push(ax + nx * s, ay + ny * s, za + 0.15, bx + nx * s, by + ny * s, zb + 0.15);
        }
        if (this.look.parapets && hasParapet(l.kind)) {
          // A low wall on each edge of the deck, the same length as its segment, standing on the deck
          const nx = -(by - ay) / len, ny = (bx - ax) / len, off = w / 2 - PARAPET / 2;
          for (const s of [-off, off]) parapetM.push(new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2 + nx * s, (ay + by) / 2 + ny * s, zm + ph / 2), q.clone(), new THREE.Vector3(len3 + 0.4, PARAPET, ph)));
        }
      }
      // Each member a thin box turned along its segment, standing on the deck
      if (trussOn(l, lineLength(pts), this.look)) {
        for (const { a, b } of trussMembers(pts, w, this.look.trussHeight ?? 9)) {
          dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          const len = dir.length();
          if (len < 0.05) continue;
          trussM.push(new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, deck + (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(xAxis, dir.divideScalar(len)), new THREE.Vector3(len, MEMBER, MEMBER)));
        }
      }
      const [p0x, p0y] = pts[0], [pnx, pny] = pts[pts.length - 1], span2 = (pnx - p0x) ** 2 + (pny - p0y) ** 2;
      for (const [px, py] of piersAlong(pts, this.look.pierSpacing)) {
        const k = 111320 * Math.cos((c.lat * Math.PI) / 180);
        const g = ground(c.lng + px / k, c.lat + py / 111320);
        if (g === null) { waiting = true; continue; }
        // the deck's height over the pier, by where the pier falls between the two ends
        const t = span2 > 0 ? Math.min(1, Math.max(0, ((px - p0x) * (pnx - p0x) + (py - p0y) * (pny - p0y)) / span2)) : 0.5;
        const dz = zs[0] + (zs[zs.length - 1] - zs[0]) * t;
        const h = Math.max(0.5, dz - DECK - g);
        pierM.push(new THREE.Matrix4().compose(new THREE.Vector3(px, py, g + h / 2), new THREE.Quaternion(), new THREE.Vector3(PIER, PIER, h)));
      }
    }
    for (const x of [this.decks, this.piers, this.parapets, this.rails, this.truss]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    if (this.real) { this.scene.remove(this.real); this.real.geometry.dispose(); this.real = undefined; }
    if (real) this.real = realMesh(realParts, lod, this.realMat);
    const box = () => new THREE.BoxGeometry(1, 1, 1);
    this.decks = new THREE.InstancedMesh(box(), this.mat, Math.max(1, deckM.length)); this.decks.count = deckM.length;
    deckM.forEach((mm, i) => this.decks!.setMatrixAt(i, mm));
    this.piers = new THREE.InstancedMesh(box(), this.mat, Math.max(1, pierM.length)); this.piers.count = pierM.length;
    pierM.forEach((mm, i) => this.piers!.setMatrixAt(i, mm));
    this.parapets = new THREE.InstancedMesh(box(), this.mat, Math.max(1, parapetM.length)); this.parapets.count = parapetM.length;
    parapetM.forEach((mm, i) => this.parapets!.setMatrixAt(i, mm));
    this.rails = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(railP, 3)), this.railMat);
    this.truss = new THREE.InstancedMesh(box(), this.trussMat, Math.max(1, trussM.length)); this.truss.count = trussM.length;
    trussM.forEach((mm, i) => this.truss!.setMatrixAt(i, mm));
    for (const x of [this.decks, this.piers, this.parapets, this.rails, this.truss]) { x.frustumCulled = false; this.scene.add(x); }
    if (this.real) { this.real.frustumCulled = false; this.scene.add(this.real); }
    // a bridge or pier still waiting for its ground: read again on the next rest
    if (waiting) this.lastKey = '';
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.decks || !this.map || this.map.getZoom() < MIN_ZOOM) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
  }
}

/** ?f=poduri: one InstancedMesh of unit boxes for every part of the bridges in view, each box coloured by its bridge's
 *  sheet. Past REAL_CAP boxes the fine parts (posts, lamps, caps) are dropped: the decks, piers, arches and trusses stay. */
function realMesh(bridges: { boxes: Box[]; beams: Beam[]; colors: Record<string, string> }[], lod: Lod, mat: THREE.Material): THREE.InstancedMesh {
  const total = bridges.reduce((a, b) => a + b.boxes.length + b.beams.length, 0);
  const thin = total > REAL_CAP && lod > 0;
  const mats: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
  const q = new THREE.Quaternion(), pitch = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), y = new THREE.Vector3(0, 1, 0), x = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3();
  const color = new Map<string, THREE.Color>();
  const col = (c: string) => { let v = color.get(c); if (!v) { v = new THREE.Color(c); color.set(c, v); } return v; };
  for (const b of bridges) {
    for (const bx of b.boxes) {
      if (mats.length >= REAL_CAP) break;
      q.setFromAxisAngle(z, bx.yaw).multiply(pitch.setFromAxisAngle(y, -bx.pitch));
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(...bx.c), q, new THREE.Vector3(...bx.size)));
      cols.push(col(b.colors[bx.part]));
    }
    for (const bm of b.beams) {
      if (mats.length >= REAL_CAP || (thin && bm.t < 0.2)) continue;
      dir.set(bm.b[0] - bm.a[0], bm.b[1] - bm.a[1], bm.b[2] - bm.a[2]);
      const len = dir.length();
      if (len < 0.05) continue;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3((bm.a[0] + bm.b[0]) / 2, (bm.a[1] + bm.b[1]) / 2, (bm.a[2] + bm.b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(x, dir.divideScalar(len)), new THREE.Vector3(len, bm.t, bm.t)));
      cols.push(col(b.colors[bm.part]));
    }
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Math.max(1, mats.length));
  mesh.count = mats.length;
  mats.forEach((mm, i) => { mesh.setMatrixAt(i, mm); mesh.setColorAt(i, cols[i]); });
  return mesh;
}
