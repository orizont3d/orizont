// The buildings the water reaches drawn as a coloured WIREFRAME (their vertical corners and their roof outline), in
// the colour of the scenario that first reaches each one, in place of coloured walls. Thick lines (three's
// LineSegments2, a few pixels); each scenario's group shows once the water has reached it.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { drawnHeight, drawnRoof, wallTopOf } from '../core/building-look';
import { finestFeatures } from '../core/tiles';

export const FLOOD_WIRE = 'three:flood-wire';
/** The wireframe looks for newly arrived building tiles at every this-many idle events (not at each one). */
export const WIRE_CHECK_EVERY = 10;
export interface WireBuilding { ring: [number, number][]; h: number; rp: number; wall?: number; roofH?: number; roof?: string; id?: string }

/** The edges of one prism: the bottom and top rings and the vertical corners, as segment pairs [x,y,z, x,y,z]. Pure. */
export function prismEdges(ring: [number, number][], z0: number, z1: number): number[] {
  const out: number[] = [];
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    out.push(ax, ay, z1, bx, by, z1);   // the roof outline
    out.push(ax, ay, z0, bx, by, z0);   // the foot
    out.push(ax, ay, z0, ax, ay, z1);   // the corner
  }
  return out;
}

/** A pitched roof's edges over the walls' top z1 to the ridge at z2 (local metres): 'gabled' = a ridge along the
 *  longest side's direction through the centroid, each corner to the nearer ridge end (the two gable triangles);
 *  otherwise (hipped, pyramidal...) each corner to the apex over the centroid. Pure. */
export function roofEdges(ring: [number, number][], z1: number, z2: number, kind: string): number[] {
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (pts.length < 3) return [];
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const out: number[] = [];
  if (kind === 'gabled') {
    let ux = 1, uy = 0, best = -1;
    for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; const l = Math.hypot(bx - ax, by - ay); if (l > best) { best = l; ux = (bx - ax) / l; uy = (by - ay) / l; } }
    const proj = pts.map(([x, y]) => (x - cx) * ux + (y - cy) * uy), lo = Math.min(...proj), hi = Math.max(...proj);
    const ends: [number, number][] = [[cx + ux * lo, cy + uy * lo], [cx + ux * hi, cy + uy * hi]];
    out.push(ends[0][0], ends[0][1], z2, ends[1][0], ends[1][1], z2);
    pts.forEach(([x, y], i) => { const e = proj[i] - lo < hi - proj[i] ? ends[0] : ends[1]; out.push(x, y, z1, e[0], e[1], z2); });
  } else {
    for (const [x, y] of pts) out.push(x, y, z1, cx, cy, z2);
  }
  return out;
}

export class FloodWireLayer implements CustomLayerInterface {
  readonly id = FLOOD_WIRE;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private groups = new Map<number, LineSegments2>();
  private mats: LineMaterial[] = [];
  private reached = 0;
  private centre: [number, number]; private buildings: WireBuilding[]; private colors: Record<string, string>; private width: number;
  constructor(centre: [number, number], buildings: WireBuilding[], colors: Record<string, string>, width = 2.5) { this.centre = centre; this.buildings = buildings; this.colors = colors; this.width = width; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); this.build(); map.on('idle', this.rebuildOnce); }
  onRemove() { this.map?.off('idle', this.rebuildOnce); for (const g of this.groups.values()) g.traverse((o) => (o as LineSegments2).geometry?.dispose()); for (const m of this.mats) m.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }
  private built = false;
  private matched = -1;
  private idles = 0;
  private rebuildOnce = () => {
    const total = this.buildings.filter((b) => b.id).length;
    if (this.built && this.matched >= total) { this.map?.off('idle', this.rebuildOnce); return; }
    if (this.built && this.idles++ % WIRE_CHECK_EVERY !== 0) return;
    if (!this.built || this.countMatched() > this.matched) this.build();
  };
  private countMatched(): number { const m = this.map; if (!m) return 0; const src = Object.keys(m.getStyle()?.sources ?? {}).find((k) => k.endsWith('/buildings')); if (!src) return 0; const ids = new Set(this.buildings.map((b) => b.id)); let n = 0; for (const f of finestFeatures(m, src, 'buildings')) if (ids.has(String(f.properties?.id ?? ''))) n++; return n; }

  private build() {
    const m = this.map;
    if (!m) return;
    const toLocal = localFrame(this.centre, this.origin);
    // the drawn building's own heights (three/city-layer.ts: wallTopOf, drawnHeight, the inferred gable), read from the
    // map's building tiles by id; the pipeline's values only where the tile has not come yet
    const props = new Map<string, Record<string, unknown>>();
    const bsrc = Object.keys(m.getStyle()?.sources ?? {}).find((k) => k.endsWith('/buildings'));
    if (bsrc) for (const f of finestFeatures(m, bsrc, 'buildings')) { const id = String(f.properties?.id ?? ''); if (id && !props.has(id)) props.set(id, f.properties as Record<string, unknown>); }
    this.matched = this.buildings.filter((b) => b.id && props.has(b.id)).length;
    const per = new Map<number, number[]>();
    let ground = 0;
    for (const b of this.buildings) {
      // the building's foot at the lowest drawn terrain under its corners
      let g: number | null = null;
      for (const c of b.ring) { const e = m.queryTerrainElevation?.(c); if (e != null && (g === null || e < g)) g = e; }
      if (g === null) continue;
      ground++;
      const ring = b.ring.map(([lng, lat]) => toLocal(lng, lat) as [number, number]);
      const arr = per.get(b.rp) ?? [];
      const p = b.id ? props.get(b.id) : undefined;
      const top = p ? drawnHeight(p) : b.h, wall = p ? wallTopOf(p, true) : (b.wall ?? b.h);
      const kind = p ? (drawnRoof(p.roof) ? String(p.roof) : 'flat') : (b.roof ?? 'flat');
      const pitched = kind !== 'flat' && top - wall > 0.3;
      const wallTop = g + (pitched ? wall : top);
      arr.push(...prismEdges(ring, g, wallTop));
      if (pitched) arr.push(...roofEdges(ring, wallTop, g + top, kind));
      per.set(b.rp, arr);
    }
    if (!ground) return;
    for (const g of this.groups.values()) { this.scene.remove(g); g.traverse((o) => (o as LineSegments2).geometry?.dispose()); }
    this.groups.clear();
    for (const [rp, pos] of per) {
      const geo = new LineSegmentsGeometry(); geo.setPositions(pos);
      const mat = new LineMaterial({ color: new THREE.Color(this.colors[String(rp)] ?? '#ffffff').getHex(), linewidth: this.width, transparent: true, opacity: 0.95, depthTest: true });
      this.mats.push(mat);
      // a dark casing 1 px wider on each side under the line, drawn first
      const caseMat = new LineMaterial({ color: 0x0b1520, linewidth: this.width + 2, transparent: true, opacity: 0.9, depthTest: true });
      this.mats.push(caseMat);
      const casing = new LineSegments2(geo, caseMat); casing.renderOrder = 0; casing.frustumCulled = false;
      const line = new LineSegments2(geo, mat); line.renderOrder = 1; line.frustumCulled = false;
      const grp = new THREE.Group(); grp.add(casing, line); grp.visible = rp <= this.reached;
      this.groups.set(rp, grp as unknown as LineSegments2); this.scene.add(grp);
    }
    this.built = true;
    m.triggerRepaint();
  }

  /** The scenarios whose buildings show: every group at or under `rp` (0 = none). */
  setReached(rp: number) {
    if (rp === this.reached) return;
    this.reached = rp;
    for (const [k, g] of this.groups) g.visible = k <= rp;
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.groups.size) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const c = this.renderer.domElement;
    for (const mat of this.mats) mat.resolution.set(c.width, c.height);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
