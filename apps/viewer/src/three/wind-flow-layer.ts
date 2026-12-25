// The wind's particles (core/wind-flow-particles.ts) in the map's WebGL context. Every frame the core gives the
// particles of the whole viewport for the story time (a pure function of it), and this layer writes them into one
// dynamic buffer: a ribbon per trail, an optional second ribbon (the manga style's spot color: in the ink's place or
// beside it, core/wind-flow-tint.ts tintStrokes) and a small quad for
// the head's dot. The ribbons are widened in the vertex shader in SCREEN pixels, so a line is as wide at the far edge
// of a tilted view as at the near one, and at an export size as on a laptop. A comet is drawn twice from the same
// buffer: first a soft halo in the backdrop's color, then the ink, with ordinary alpha blending (premultiplied), so
// it reads on light paper; nothing is additive. No textures, no render targets, no post-processing.
// The time is the export clock while a clip is recorded (animSeconds), the seconds since the layer started otherwise.
// Reduced motion: static arrows over the view (tinted near the emitters), the particles frozen, or nothing (the look's
// choice); an export still moves.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { levelOf, metersPerPixel, type Dominant, type WindFlowLook, type WindHour } from '../core/wind-flow';
import { arrowsAt, newParticle, particlesAt, setupOf, type FlowSetup, type Particle } from '../core/wind-flow-particles';
import { gridArrowsAt, gridParticlesAt } from '../core/wind-flow-grid';
import { fieldOf, type WindField, type WindGrid } from '../core/wind-grid';
import type { TintField } from '../core/wind-flow-tint';
import type { FlowView } from '../core/wind-flow-view';
import { nextFrame } from '../map/frame-cap';
import { qualityLevel } from '../map/quality';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { discOf } from '../core/disc-clip';
import { mapRenderer, releaseMapRenderer } from './renderers';

// aExt = (corner x, corner y, half width in px, sideways shift in px): a ribbon vertex has corner (-1 or 1, 0) and is
// pushed along the screen normal of its tangent; a dot vertex has corner (-1 or 1, -1 or 1) and is pushed in both.
const VERT = /* glsl */ `
attribute vec2 aTan;
attribute vec4 aExt;
attribute vec2 aMisc;
attribute vec4 aCol;
uniform vec2 uViewport;
uniform float uPx;
uniform float uGrow;
uniform float uStep;
varying vec4 vCol;
varying vec2 vCorner;
varying vec3 vShape;
varying vec2 vMisc;
varying vec2 vXY;
void main() {
  vXY = position.xy;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 c2 = projectionMatrix * modelViewMatrix * vec4(position + vec3(aTan * uStep, 0.0), 1.0);
  vec2 d = (c2.xy / max(c2.w, 0.000001) - c.xy / max(c.w, 0.000001)) * uViewport;
  float l = length(d);
  vec2 t = l > 0.000001 ? d / l : vec2(1.0, 0.0);
  vec2 n = vec2(-t.y, t.x);
  float isDot = step(0.5, abs(aExt.y));
  float grown = aExt.z + uGrow + 0.75;
  vec2 off = mix(n * (aExt.x * grown + aExt.w), aExt.xy * grown, isDot) * uPx;
  c.xy += off * 2.0 / uViewport * c.w;
  vCol = aCol;
  vCorner = aExt.xy;
  vShape = vec3(aExt.z, grown, isDot);
  vMisc = aMisc;
  gl_Position = c;
}`;
// Premultiplied, as the arcs' ribbons are (blend ONE, ONE_MINUS_SRC_ALPHA over what the map drew).
const FRAG = /* glsl */ `
uniform float uHalo;
uniform vec3 uHaloColor;
uniform float uGrow;
uniform vec2 uDiscC;
uniform float uDiscR;
uniform float uFade;
varying vec4 vCol;
varying vec2 vCorner;
varying vec3 vShape;
varying vec2 vMisc;
varying vec2 vXY;
void main() {
  // No trail beyond the disc's radius (local metres, 0 = no disc)
  if (uDiscR > 0.0 && length(vXY - uDiscC) > uDiscR) discard;
  // The distance from the stroke's axis (or the dot's center), in px.
  float dist = (vShape.z > 0.5 ? length(vCorner) : abs(vCorner.x)) * vShape.y;
  float a = vCol.a;
  vec3 color = vCol.rgb;
  if (uHalo > 0.0) {
    a *= uHalo * (1.0 - smoothstep(vShape.x * 0.5, vShape.x + uGrow + 0.5, dist));
    color = uHaloColor;
  } else {
    a *= clamp(vShape.x + 0.5 - dist, 0.0, 1.0);
  }
  if (vMisc.y > 0.5) a *= step(fract(vMisc.x * (vMisc.y - 0.5)), 0.66);
  a *= uFade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(color * a, a);
}`;

const material = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, depthTest: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });

/** What the series' loader hands the layer: the hours, their dominant sector and the emitters' fields. */
export interface WindFlowData { hours: WindHour[]; dominant: Dominant | null; tint: TintField | null; /** A gridded set (fx.windFlow.grid): the particles follow it instead of the hours. */ grid?: WindGrid | null }

export class WindFlowLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private shared = { uViewport: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uStep: { value: 1 }, uDiscC: { value: new THREE.Vector2() }, uDiscR: { value: 0 }, uFade: { value: 1 } };
  private inkUniforms = { ...this.shared, uHalo: { value: 0 }, uHaloColor: { value: new THREE.Vector3() }, uGrow: { value: 0 } };
  private haloUniforms = { ...this.shared, uHalo: { value: 0.7 }, uHaloColor: { value: new THREE.Vector3(1, 1, 1) }, uGrow: { value: 2 } };
  private ink = material(this.inkUniforms);
  private halo = material(this.haloUniforms);
  private inkMesh?: THREE.Mesh;
  private haloMesh?: THREE.Mesh;
  private look: WindFlowLook;
  private data: WindFlowData;
  private home: [number, number];
  private themeInk: string;
  private setup?: FlowSetup;
  private field: WindField | null = null;
  private level = 0;
  /** Points per ribbon, ribbons per particle (2 when the manga style may draw its spot color) and the particles held. */
  private points = 0;
  private ribbons = 1;
  private capacity = 0;
  private scratch = newParticle(2);
  private start = animSeconds();
  private still = prefersReducedMotion();
  private written = 0;

  /** `home` is the origin of the layer's local metres (lng, lat); `themeInk` the theme's neutral ink. */
  constructor(home: [number, number], data: WindFlowData, look: WindFlowLook, themeInk: string, id = 'three:wind-flow') {
    this.home = home; this.data = data; this.look = look; this.themeInk = themeInk; this.id = id;
  }

  /** A new look, and with `data` a new series or new emitters: a new series starts the replay again. */
  // A step that changes the trails (window, colour, opacity) fades the old ones out over 0.5 s on the clip's clock,
  // then the new look comes in over 0.5 s (no colour or window jump in one frame).
  private pending: [WindFlowLook, [number, number], string, WindFlowData | undefined, boolean] | null = null;
  private fadeOutAt = -1;
  private fadeInAt = -1;
  setLook(look: WindFlowLook, home: [number, number], themeInk: string, data?: WindFlowData, restart = false) {
    const changed = this.look && JSON.stringify(this.look) !== JSON.stringify(look);
    if (changed && this.map && this.inkMesh) {
      // a second call while fading: the last look wins, the data and the restart of an earlier call are kept
      const was = this.pending;
      this.pending = [look, home, themeInk, data ?? was?.[3], restart || !!was?.[4]];
      if (!was) this.fadeOutAt = animSeconds();
      this.map.triggerRepaint(); return;
    }
    if (this.pending) { const was = this.pending; this.pending = null; this.applyLook(look, home, themeInk, data ?? was[3], restart || was[4]); return; }
    this.applyLook(look, home, themeInk, data, restart);
  }
  private fadeNow(): number {
    const t = animSeconds(), sm = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
    if (this.pending) {
      const k = (t - this.fadeOutAt) / 0.5;
      if (k < 1) return 1 - sm(k);
      const [l, h, ink, d, r] = this.pending; this.pending = null; this.applyLook(l, h, ink, d, r); this.fadeInAt = t; return 0;
    }
    return this.fadeInAt < 0 ? 1 : sm((t - this.fadeInAt) / 0.5);
  }
  private applyLook(look: WindFlowLook, home: [number, number], themeInk: string, data?: WindFlowData, restart = false) {
    this.look = look; this.home = home; this.themeInk = themeInk;
    if (data) this.data = data;
    if (restart) this.start = animSeconds();
    this.build();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() {
    this.inkMesh?.geometry.dispose(); this.ink.dispose(); this.halo.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  /** Arrows instead of particles: asked for by the look, or by reduced motion outside an export. */
  private arrows() { return this.look.mode === 'arrows' || (this.still && !exporting() && this.look.reducedMotion === 'arrows'); }
  private hidden() { return this.look.mode !== 'arrows' && this.still && !exporting() && this.look.reducedMotion === 'hide'; }
  private moving() { return !this.arrows() && !this.hidden() && (!this.still || exporting()); }

  private build() {
    const m = this.map;
    if (!m) return;
    this.level = levelOf(this.look.quality, qualityLevel(m));
    this.toLocal = localFrame({ lng: this.home[0], lat: this.home[1] }, this.origin);
    const c = this.look.center;
    this.setup = setupOf(this.look, this.data.hours, this.data.dominant, { level: this.level, tint: this.data.tint, ink: this.themeInk, box: c ? this.toLocal(c[0], c[1]) : [0, 0] });
    this.field = this.data.grid && this.look.grid && this.look.mode !== 'still' ? fieldOf(this.data.grid, this.toLocal) : null;
    const s = this.setup, points = Math.max(s.segments, 3) + 1, ribbons = s.look.style === 'manga' && s.tint ? 2 : 1;
    if (!this.inkMesh || points !== this.points || ribbons !== this.ribbons || s.cap !== this.capacity) this.allocate(points, ribbons, s.cap);
    this.haloUniforms.uHalo.value = Math.min(1, Math.max(0, s.look.halo));
    this.haloUniforms.uHaloColor.value.set(s.halo[0], s.halo[1], s.halo[2]);
    this.haloUniforms.uGrow.value = Math.max(1, s.look.width * 0.7);
    if (this.haloMesh) this.haloMesh.visible = s.look.halo > 0;
    m.triggerRepaint();
  }

  /** Vertices one particle takes: two per ribbon point, four for the dot. */
  private stride() { return this.ribbons * this.points * 2 + 4; }

  /** One buffer for every particle; the triangles never change. */
  private allocate(points: number, ribbons: number, capacity: number) {
    if (this.inkMesh) { this.scene.remove(this.inkMesh); this.inkMesh.geometry.dispose(); }
    if (this.haloMesh) this.scene.remove(this.haloMesh);
    this.points = points; this.ribbons = ribbons; this.capacity = capacity; this.written = 0;
    this.scratch = newParticle(points);
    const stride = this.stride(), verts = capacity * stride, geom = new THREE.BufferGeometry();
    const attr = (name: string, array: Float32Array | Uint8Array, size: number, normalized = false) => {
      const a = new THREE.BufferAttribute(array, size, normalized);
      a.setUsage(THREE.DynamicDrawUsage); geom.setAttribute(name, a);
    };
    attr('position', new Float32Array(verts * 3), 3); attr('aTan', new Float32Array(verts * 2), 2); attr('aExt', new Float32Array(verts * 4), 4);
    attr('aMisc', new Float32Array(verts * 2), 2); attr('aCol', new Uint8Array(verts * 4), 4, true);
    const quads = ribbons * (points - 1) + 1, index = new Uint32Array(capacity * quads * 6);
    let k = 0;
    const quad = (a: number, b: number, c: number, d: number) => { index[k++] = a; index[k++] = b; index[k++] = c; index[k++] = b; index[k++] = d; index[k++] = c; };
    for (let p = 0; p < capacity; p++) {
      const base = p * stride;
      for (let r = 0; r < ribbons; r++) for (let j = 0; j < points - 1; j++) { const a = base + (r * points + j) * 2; quad(a, a + 1, a + 2, a + 3); }
      const dot = base + ribbons * points * 2;
      quad(dot, dot + 1, dot + 2, dot + 3);
    }
    geom.setIndex(new THREE.BufferAttribute(index, 1));
    this.haloMesh = new THREE.Mesh(geom, this.halo); this.inkMesh = new THREE.Mesh(geom, this.ink);
    for (const mesh of [this.haloMesh, this.inkMesh]) { mesh.frustumCulled = false; this.scene.add(mesh); }
    this.haloMesh.renderOrder = 0; this.inkMesh.renderOrder = 1;
  }

  /** The map's camera as the core's pinhole: sizes in CSS pixels, the center where the map's padding puts it. */
  private view(m: MLMap): FlowView {
    const canvas = m.getCanvas(), center = m.getCenter(), at = m.project(center), local = this.toLocal!(center.lng, center.lat);
    return { width: canvas.clientWidth || canvas.width, height: canvas.clientHeight || canvas.height, cx: at.x, cy: at.y, pitch: m.getPitch(), bearing: m.getBearing(),
      fov: (m.getVerticalFieldOfView() * Math.PI) / 180, mpp: metersPerPixel(this.home[1], m.getZoom()), ox: local[0], oy: local[1] };
  }

  /** One particle into the buffer at slot `slot`. */
  private write(slot: number, p: Particle, z: number) {
    const g = this.inkMesh!.geometry, pos = g.getAttribute('position').array as Float32Array, tan = g.getAttribute('aTan').array as Float32Array;
    const ext = g.getAttribute('aExt').array as Float32Array, misc = g.getAttribute('aMisc').array as Float32Array, col = g.getAttribute('aCol').array as Uint8Array;
    const n = this.points, last = p.n - 1, base = slot * this.stride();
    const vertex = (v: number, x: number, y: number, tx: number, ty: number, cx: number, cy: number, hw: number, shift: number, along: number, dashes: number, r: number, gr: number, b: number, a: number) => {
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; tan[v * 2] = tx; tan[v * 2 + 1] = ty;
      ext[v * 4] = cx; ext[v * 4 + 1] = cy; ext[v * 4 + 2] = hw; ext[v * 4 + 3] = shift; misc[v * 2] = along; misc[v * 2 + 1] = dashes;
      col[v * 4] = Math.round(r * 255); col[v * 4 + 1] = Math.round(gr * 255); col[v * 4 + 2] = Math.round(b * 255); col[v * 4 + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    };
    for (let r = 0; r < this.ribbons; r++) {
      const side = r === 1, on = !side || p.side > 0;
      for (let j = 0; j < n; j++) {
        const q = Math.min(j, last), before = Math.max(0, q - 1), after = Math.min(last, q + 1);
        // The tangent points from the tail to the head; where the points coincide, the particle's own direction.
        let tx = p.x[before] - p.x[after], ty = p.y[before] - p.y[after];
        const len = Math.hypot(tx, ty);
        if (len > 1e-6) { tx /= len; ty /= len; } else { tx = p.dx; ty = p.dy; }
        const hw = on ? p.hw[q] * (side ? p.side : 1) : 0, a = on ? p.a[q] * (side ? p.sideAlpha : p.inkShare) : 0, v = base + (r * n + j) * 2, along = q / last;
        const cr = side ? p.tr : p.r, cg = side ? p.tg : p.g, cb = side ? p.tb : p.b, shift = side ? p.sideShift : 0;
        vertex(v, p.x[q], p.y[q], tx, ty, 1, 0, hw, shift, along, p.dashes, cr, cg, cb, a);
        vertex(v + 1, p.x[q], p.y[q], tx, ty, -1, 0, hw, shift, along, p.dashes, cr, cg, cb, a);
      }
    }
    // The dot is one mark: where the tint takes the ink's place, it takes the dot's color by the same share.
    const dot = base + this.ribbons * n * 2, da = p.dot > 0 ? p.dotAlpha : 0, k = 1 - p.inkShare;
    for (let c = 0; c < 4; c++) vertex(dot + c, p.x[0], p.y[0], p.dx, p.dy, c & 1 ? 1 : -1, c & 2 ? 1 : -1, p.dot, 0, 0, 0, p.r + (p.tr - p.r) * k, p.g + (p.tg - p.g) * k, p.b + (p.tb - p.b) * k, da);
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, mesh = this.inkMesh, s = this.setup;
    if (!this.renderer || !mesh || !m || !s || !this.toLocal || m.getZoom() < this.look.minZoom || this.hidden()) return;
    this.shared.uFade.value = this.fadeNow();
    if (this.shared.uFade.value < 1) m.triggerRepaint();
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // The map's quality level changed (the governor stepped): the particles follow it.
    if (this.look.quality === 'auto' && levelOf('auto', qualityLevel(m)) !== this.level) { this.build(); return; }
    const view = this.view(m);
    if (!(view.width > 0) || !(view.height > 0)) return;
    const clock = exporting() ? animSeconds() : animSeconds() - this.start;
    const t = this.still && !exporting() ? 0 : clock - this.look.startAt;
    const z = (m.queryTerrainElevation?.(m.getCenter()) ?? 0) + this.look.height;
    let count = 0;
    const sink = (p: Particle) => { if (count < this.capacity) this.write(count++, p, z); };
    // A gridded set that was asked for and could not be read draws nothing: it is not replaced by the one point wind.
    const field = this.field, gridAsked = !!this.look.grid && this.look.mode !== 'still';
    if (field) { if (this.arrows()) gridArrowsAt(s, field, view, t, sink, this.scratch); else gridParticlesAt(s, field, view, t, sink, this.scratch); }
    else if (!gridAsked) { if (this.arrows()) arrowsAt(s, view, sink, this.scratch); else particlesAt(s, view, t, sink, this.scratch); }
    const stride = this.stride(), quads = this.ribbons * (this.points - 1) + 1;
    for (const name of ['position', 'aTan', 'aExt', 'aMisc', 'aCol']) {
      const a = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
      a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(count, 1) * stride * a.itemSize); a.needsUpdate = true;
    }
    mesh.geometry.setDrawRange(0, count * quads * 6);
    this.written = count;
    this.shared.uViewport.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.shared.uPx.value = gl.drawingBufferWidth / view.width;
    this.shared.uStep.value = Math.max(0.01, view.mpp * 8);
    { const d = discOf(m); if (d) { const [dx, dy] = this.toLocal(d.centre[0], d.centre[1]); this.shared.uDiscC.value.set(dx, dy); this.shared.uDiscR.value = d.radius; } else this.shared.uDiscR.value = 0; }
    if (count > 0) drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (this.moving()) nextFrame(m);
  }

  /** How many particles the last frame drew (for a check from the console). */
  get drawn() { return this.written; }
}
