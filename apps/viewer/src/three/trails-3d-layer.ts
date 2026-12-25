// MapLibre has no elevation on lines, so the marked trails are fat lines (three.js Line2) in MapLibre's own WebGL
// context, raised a few metres over the terrain (queryTerrainElevation, so the relief's exaggeration is in), each in
// the color of its mark on a white casing, the zone's trails wider; and an X-ray pass (depthFunc GREATER, 35 %,
// dashed) so a trail behind a ridge still reads, as FATMAP and Komoot draw theirs. Rebuilt when the terrain under the
// view has loaded.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';
import type { TrailProgress } from '../core/video-timeline/trail-progress-at';

export interface Trail3D { coords: [number, number][][]; color: string; zones: string[]; id?: string; main?: boolean; shape?: string }
/** The trail the text is about, in cyan (no animation anywhere). */
export const TALKED_ABOUT = '#00b8d9';
const ANIMATE_OFF = true as boolean;
const RAISE_M = 4;
const NO_MARK = '#6b7682';
// The marks' colors clear and alive, no dark edge.
const SATURATE: Record<string, string> = { '#d94b3c': '#e5322d', '#3d7fd9': '#2f7fe0', '#e3b52b': '#f2b705' };

/** Douglas-Peucker in metres (~4 m), then two Chaikin passes: the line smooth before it is laid on the relief. */
function smoothLine(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const k = 111320 * Math.cos((pts[0][1] * Math.PI) / 180), M = 110540, tol = 4;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!; let best = -1, bi = -1;
    const ax = pts[a][0] * k, ay = pts[a][1] * M, bx = pts[b][0] * k, by = pts[b][1] * M, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] * k - ax) * dy - (pts[i][1] * M - ay) * dx) / L; if (d > best) { best = d; bi = i; } }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  let out = pts.filter((_, i) => keep[i]);
  for (let it = 0; it < 2; it++) {
    const n: [number, number][] = [out[0]];
    for (let i = 0; i < out.length - 1; i++) { const [x0, y0] = out[i], [x1, y1] = out[i + 1]; n.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1], [0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]); }
    n.push(out[out.length - 1]); out = n;
  }
  return out;
}

export class Trails3DLayer implements CustomLayerInterface {
  readonly id = 'three:trails-3d';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private trails: Trail3D[] = [];
  private zone = '';
  private highlight: string[] = [];

  setHighlight(ids: string[]) {
    if (ids.join() === this.highlight.join()) return;
    this.highlight = ids;
    this.rebuild();
  }
  private mats: LineMaterial[] = [];
  /** The dashed lines' materials and their width in px: their dashes follow the zoom (multiples of the width). */
  private dashed: { m: LineMaterial; px: number }[] = [];
  private walk = new THREE.Group();
  private walkMats: LineMaterial[] = [];
  private walkLine: [number, number][] | null = null;
  private walkAlt: number[] = [];

  /** The walked part of the followed trail lit behind the figure (warm glow, the mark's color, wider), the rest of it
   *  faint; a start marker (white disc) and an end marker (dark disc). */
  /** The walked line's geometries freed with it (Line2 / circles / rings), not only taken out of the group. */
  private disposeWalk() {
    this.walk.traverse((o) => { const g = (o as { geometry?: { dispose?: () => void } }).geometry; g?.dispose?.(); });
    this.walk.clear();
  }
  setProgress(p: TrailProgress | null) {
    const m = this.map, to = this.toLocal;
    if (!m || !to) return;
    if (ANIMATE_OFF && !p?.reveal) { if (!this.walk.children.length && !this.walkMats.length) return; for (const x of this.walkMats) x.dispose(); this.walkMats = []; this.disposeWalk(); m.triggerRepaint(); return; }
    for (const x of this.walkMats) x.dispose();
    this.walkMats = [];
    this.disposeWalk();
    if (!p) { m.triggerRepaint(); return; }
    if (p.line !== this.walkLine) { this.walkLine = p.line; this.walkAlt = p.line.map(([lng, lat]) => (m.queryTerrainElevation([lng, lat]) ?? 0) + RAISE_M + 1); }
    const pts = p.line, cum = [0];
    for (let i = 1; i < pts.length; i++) { const k = 111320 * Math.cos((pts[i][1] * Math.PI) / 180); cum.push(cum[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * k, (pts[i][1] - pts[i - 1][1]) * 110540)); }
    const pos: number[] = [];
    for (let i = 0; i < pts.length && cum[i] <= p.metres; i++) { const [x, y] = to(pts[i][0], pts[i][1]); pos.push(x, y, this.walkAlt[i]); }
    const j = cum.findIndex((c) => c > p.metres);
    if (j > 0) { const f = (p.metres - cum[j - 1]) / (cum[j] - cum[j - 1] || 1); const [x, y] = to(pts[j - 1][0] + f * (pts[j][0] - pts[j - 1][0]), pts[j - 1][1] + f * (pts[j][1] - pts[j - 1][1])); pos.push(x, y, this.walkAlt[j - 1] + f * (this.walkAlt[j] - this.walkAlt[j - 1])); }
    const res = new THREE.Vector2(m.getCanvas().width, m.getCanvas().height);
    const mat = (o: ConstructorParameters<typeof LineMaterial>[0]) => { const x = new LineMaterial({ worldUnits: false, ...o }); x.resolution.copy(res); this.walkMats.push(x); return x; };
    if (pos.length >= 6) {
      const geo = new LineGeometry(); geo.setPositions(pos);
      // The ridden part in cyan ("what we are talking about"), 3.5 px on a cream halo, over the relief.
      const lit = new Line2(geo, mat({ color: '#fbf6ea', linewidth: 6, depthTest: false, depthWrite: false })); lit.renderOrder = 5;
      const core = new Line2(geo, mat({ color: TALKED_ABOUT, linewidth: 3.5, depthTest: false, depthWrite: false })); core.renderOrder = 6;
      for (const l of [lit, core]) { l.frustumCulled = false; this.walk.add(l); }
    }
    // A white disc with an ink ring (no tail, no start / end marks).
    const end = pos.length >= 3 ? pos.slice(-3) : null;
    if (end) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, depthWrite: false }));
      d.position.set(end[0], end[1], end[2] + 1); d.renderOrder = 8; d.frustumCulled = false; this.walk.add(d);
      const r = new THREE.Mesh(new THREE.RingGeometry(9, 12, 32), new THREE.MeshBasicMaterial({ color: '#4a3f35', side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
      r.position.set(end[0], end[1], end[2] + 1.2); r.renderOrder = 8; r.frustumCulled = false; this.walk.add(r);
    }
    m.triggerRepaint();
  }

  setTrails(trails: Trail3D[], centre: [number, number]) {
    this.trails = trails;
    this.toLocal = localFrame(centre, this.origin);
    this.rebuild();
  }

  setZone(zone: string) {
    if (zone === this.zone) return;
    this.zone = zone;
    this.rebuild();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.rebuild();
  }

  onRemove() {
    disposeScene(this.scene);
    for (const m of this.mats) m.dispose();
    for (const m of this.walkMats) m.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The lines again from the terrain now loaded under them (a point with no terrain yet sits at 0 + the raise). */
  rebuild() {
    const m = this.map, to = this.toLocal;
    if (!m || !to) return;
    disposeScene(this.scene);
    for (const mt of this.mats) mt.dispose();
    this.mats = [];
    this.dashed = [];
    this.scene.clear();
    this.scene.add(this.walk);
    const res = new THREE.Vector2(m.getCanvas().width, m.getCanvas().height);
    const mat = (o: ConstructorParameters<typeof LineMaterial>[0]) => { const x = new LineMaterial({ worldUnits: false, ...o }); x.resolution.copy(res); this.mats.push(x); return x; };
    for (const t of this.trails) {
      const hot = !!t.id && this.highlight.includes(t.id);
      // With no zone, only the main routes, in the brick accent (the marks' colors inside a zone).
      if (!this.zone && !hot && !t.main) continue;
      const on = hot || !this.zone || t.zones.includes(this.zone);
      const color = hot ? TALKED_ABOUT : SATURATE[t.color] ?? t.color ?? NO_MARK;
      // 15:27: the marks' colors full and opaque, thinner: in the zone stripe 2.6 / cross 2.2 / triangle, dot 2.0
      // (dashed); the zone's other trails 1.4; from afar 1.5; a cream halo of 1 px (0.8 from afar).
      const zw = t.shape === 'band' ? 2.6 : t.shape === 'cross' ? 2.2 : 2.0;
      const core = hot ? 4.5 : !this.zone ? 1.5 : on ? zw : 1.4, casing = core + (hot ? 3 : this.zone ? 2 : 1.6), dash = t.shape === 'triangle' || t.shape === 'dot';
      for (const raw of t.coords) {
        if (raw.length < 2) continue;
        const part = smoothLine(raw);
        const pos: number[] = [];
        // No height yet (terrain tiles not loaded): skip the part until the next rebuild, never draw it under the ground.
        let missing = false;
        for (const [lng, lat] of part) { const e = m.queryTerrainElevation([lng, lat]); if (e == null) { missing = true; break; } const [x, y] = to(lng, lat); pos.push(x, y, e + RAISE_M); }
        if (missing) continue;
        const geo = new LineGeometry(); geo.setPositions(pos);
        // The heights read from the loaded tiles can sit under the finer relief, so the line hid and only an X-ray
        // showed; the line and its halo now draw over the relief, opaque, always.
        const cs = new Line2(geo, mat({ color: '#fbf6ea', linewidth: casing, transparent: !on, opacity: on ? 1 : 0.35, depthTest: false, depthWrite: false }));
        cs.renderOrder = 2;
        // The mark's color full, opaque (no alphaToCoverage: without MSAA it frayed them). 15:58 (the cartography
        // check): yellow keeps a thin ink edge under it (1.59:1 alone on the paper).
        if (color === '#f2b705') { const ed = new Line2(geo, mat({ color: '#4a3f35', linewidth: core + 1.2, transparent: !on, opacity: on ? 1 : 0.35, depthTest: false, depthWrite: false })); ed.renderOrder = 2.5; ed.frustumCulled = false; this.scene.add(ed); }
        const cr = new Line2(geo, mat({ color, linewidth: core, transparent: !on, opacity: on ? 1 : 0.35, depthTest: false, depthWrite: false, dashed: dash, dashSize: 1, gapSize: 0.5 }));
        if (dash) { cr.computeLineDistances(); this.dashed.push({ m: cr.material as LineMaterial, px: core }); }
        cr.renderOrder = 3;
        for (const l of [cs, cr]) { l.frustumCulled = false; this.scene.add(l); }
      }
    }
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.trails.length) return;
    // From afar the flat trails draw them (modules/trasee-tur), the 3D lines from zoom 11.
    if ((this.map?.getZoom() ?? 0) < 10.8 && !this.walk.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const c = this.map!.getCanvas();
    for (const mt of this.mats) mt.resolution.set(c.width, c.height);
    for (const mt of this.walkMats) mt.resolution.set(c.width, c.height);
    // Dashes in multiples of the line's width, re-sized to the zoom (metres per screen pixel at the centre).
    if (this.dashed.length) { const ctr = this.map!.getCenter(), mpp = (40075016.7 * Math.cos((ctr.lat * Math.PI) / 180)) / (512 * 2 ** this.map!.getZoom()) * (c.width / this.map!.getCanvas().clientWidth || 1) / (window.devicePixelRatio || 1);
      for (const d of this.dashed) { d.m.dashSize = 4 * d.px * mpp; d.m.gapSize = 2 * d.px * mpp; } }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
