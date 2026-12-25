// The painted marks in the map's WebGL context: from the place's streets source in view (lane lines, turn arrows on
// the ways, zebras on the crossings tagged painted), flat on the road, in one colour, rebuilt when the map settles.
// Only what OpenStreetMap tags: a way without `lanes` has no lane lines, a crossing without markings no zebra.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { finestFeatures, linesOf } from '../core/tiles';
import { laneLines, marks, turnArrows, zebra, LANE_M, type Pt } from './nav-marks';
import { PULSE_GLSL } from './pattern-glsl';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

// A line thinner than 1.5 px is widened to it in the vertex shader and faded by the same factor, so it keeps its weight
// on screen instead of breaking up; dashes are cut per pixel, box-filtered (nav-marks.ts).
const VERT = /* glsl */ `
attribute vec2 aSide;
attribute vec3 aPaint;
uniform vec2 uViewport;
varying vec3 vPaint;
varying float vFade;
void main() {
  vec3 c = position - vec3(aSide, 0.0);
  float k = 1.0;
  if (dot(aSide, aSide) > 0.0) {
    vec4 pc = projectionMatrix * modelViewMatrix * vec4(c, 1.0);
    vec4 ps = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    if (pc.w > 0.0 && ps.w > 0.0) {
      float halfPx = length((ps.xy / ps.w - pc.xy / pc.w) * 0.5 * uViewport);
      k = clamp(0.75 / max(halfPx, 1e-4), 1.0, 16.0);
    }
  }
  vFade = 1.0 / k;
  vPaint = aPaint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c + vec3(aSide * k, 0.0), 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vPaint;
varying float vFade;
${PULSE_GLSL}
void main() {
  float paint = 1.0;
  if (vPaint.y > 0.0) { float t = vPaint.x / vPaint.y; paint = filteredPulse(t, 0.0, vPaint.z, fwidth(t)); }
  float a = uOpacity * vFade * paint;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

const CLASS_M: Record<string, number> = { motorway: 11, trunk: 10, primary: 10, secondary: 9, tertiary: 8, residential: 6, unclassified: 6, living_street: 5, service: 4 };

export interface NavMarksLook { color: string; opacity: number; lanes: boolean; zebras: boolean; arrows: boolean; minZoom: number }

export class NavMarksLayer implements CustomLayerInterface {
  readonly id = 'three:nav-marks';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private uniforms = { uColor: { value: new THREE.Color() }, uOpacity: { value: 1 }, uViewport: { value: new THREE.Vector2(1, 1) } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private lastKey = '';
  private tiles = 0;
  private rebuild = () => this.build();
  private onTile = (e: { sourceId?: string; tile?: unknown }) => { if (e.tile && e.sourceId === this.source) this.tiles++; };
  private source: string;
  private look: NavMarksLook;

  constructor(source: string, look: NavMarksLook) { this.source = source; this.look = look; this.apply(); }

  setLook(look: NavMarksLook) {
    const geo = look.lanes !== this.look.lanes || look.zebras !== this.look.zebras || look.arrows !== this.look.arrows;
    this.look = look; this.apply();
    if (geo) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  private apply() { this.uniforms.uColor.value.set(this.look.color); this.uniforms.uOpacity.value = this.look.opacity; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    this.build();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    this.mesh?.geometry.dispose();
    this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private build() {
    const m = this.map;
    if (!m || !m.getSource(this.source) || m.getZoom() < this.look.minZoom) { if (this.mesh) this.mesh.visible = false; return; }
    const c = m.getCenter();
    const key = `${c.lng.toFixed(4)},${c.lat.toFixed(4)},${Math.floor(m.getZoom())},${this.tiles}`;
    if (key === this.lastKey && this.mesh) { this.mesh.visible = true; return; }
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    const b = m.getBounds();
    const inView = (lng: number, lat: number) => lng > b.getWest() && lng < b.getEast() && lat > b.getSouth() && lat < b.getNorth();
    const flat = marks();
    const z: number[] = [];
    const terrain = !!m.getTerrain();
    const lift = (from: number, lng: number, lat: number) => {
      const h = (terrain ? m.queryTerrainElevation([lng, lat]) ?? 0 : 0) + 0.05;
      for (let i = from; i < flat.pos.length / 2; i++) z.push(h);
    };
    const segs: { a: Pt; b: Pt; w: number }[] = [];
    const seen = new Set<string>();
    for (const f of finestFeatures(m, this.source, 'ways')) {
      const p = f.properties ?? {};
      for (const part of linesOf(f.geometry)) {
        const first = part[0] as [number, number];
        if (!part.some((q) => inView(q[0], q[1]))) continue;
        const k = `${p.id}@${first[0].toFixed(6)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const pts = part.map(([x, y]) => toLocal(x, y));
        const lanes = typeof p.lanes === 'number' ? p.lanes : null;
        const width = lanes ? lanes * LANE_M : CLASS_M[String(p.class)] ?? 6;
        for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], w: width });
        const from = flat.pos.length / 2;
        if (this.look.lanes && lanes && lanes >= 2 && p.lane_markings !== 0) laneLines(pts, lanes, p.oneway === 1, flat);
        if (this.look.arrows && typeof p.turn_lanes === 'string') turnArrows(pts, p.turn_lanes, p.oneway === 1, p.reverse === 1, flat);
        lift(from, first[0], first[1]);
      }
    }
    if (this.look.zebras) {
      for (const f of finestFeatures(m, this.source, 'crossings')) {
        if (f.properties?.zebra !== 1 || f.geometry.type !== 'Point') continue;
        const [lng, lat] = f.geometry.coordinates as [number, number];
        if (!inView(lng, lat)) continue;
        const [x, y] = toLocal(lng, lat);
        // The road it crosses: the nearest segment, its direction and width.
        let best: { d: number; s: (typeof segs)[number] } | null = null;
        for (const s of segs) {
          const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (y - s.a[1]) * dy) / l2));
          const d = Math.hypot(s.a[0] + dx * t - x, s.a[1] + dy * t - y);
          if (d < 6 && (!best || d < best.d)) best = { d, s };
        }
        if (!best) continue;
        const from = flat.pos.length / 2;
        zebra(x, y, best.s.b[0] - best.s.a[0], best.s.b[1] - best.s.a[1], best.s.w, flat);
        lift(from, lng, lat);
      }
    }
    const n = flat.pos.length / 2;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = flat.pos[i * 2]; pos[i * 3 + 1] = flat.pos[i * 2 + 1]; pos[i * 3 + 2] = z[i] ?? 0.05; }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(flat.side), 2));
    geom.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(flat.paint), 3));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    m.triggerRepaint();
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh?.visible) return;
    this.uniforms.uViewport.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
