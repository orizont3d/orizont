// The stylized trees of fx.sceneTrees (core/scene-trees.ts) in the map's own WebGL context: a ball crown in one flat
// color with a second flat tone on the side away from a fixed light (and, when asked, ink dots in that tone), an ink
// outline (the crown drawn once more, larger, back faces only) and an ink trunk. Three instanced meshes whatever the
// number of trees. The crown's colors are written as given (#rrggbb as is), so a data color on a crown is the legend's
// color. Each tree stands on the terrain (its height read when the map rests). A symbol: with `minPx` it keeps a
// least size on screen. The rise (`grow`) reads the export clock while a clip is recorded.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { growAt, symbolScale, type SceneTree, type SceneTreesLook } from '../core/scene-trees';
import { metersPerPixel } from '../core/wind-flow';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { groundAt, groundsGone, groundsKnown, groundsLive, readGrounds, TerrainRevision, type GroundUser } from './terrain-ground';

const VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  vec3 c = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  c = instanceColor;
  #endif
  vColor = c;
  mat4 im = mat4(1.0);
  #ifdef USE_INSTANCING
  im = instanceMatrix;
  #endif
  vNormal = normalize(mat3(im) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * im * vec4(position, 1.0);
}`;
// Two flat tones split by the light; in the far tone, optional ink dots on a screen grid (uCell 0 = none).
const FRAG = /* glsl */ `
uniform vec3 uLight;
uniform vec3 uInk;
uniform float uShade;
uniform float uCell;
varying vec3 vNormal;
varying vec3 vColor;
void main() {
  float lit = step(-0.12, dot(normalize(vNormal), uLight));
  vec3 col = vColor * mix(uShade, 1.0, lit);
  if (uCell > 0.5 && lit < 0.5) {
    vec2 g = fract(gl_FragCoord.xy / uCell) - 0.5;
    col = mix(col, uInk, step(length(g), 0.26));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const asIs = (target: THREE.Color, css: string) => target.setStyle(css, THREE.LinearSRGBColorSpace);

export interface SceneTreesDraw extends SceneTreesLook { /** The ink, resolved (outline, trunk, dots). */ ink: string }

export class SceneTreesLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private crowns?: THREE.InstancedMesh;
  private hulls?: THREE.InstancedMesh;
  private trunks?: THREE.InstancedMesh;
  private uniforms = { uLight: { value: new THREE.Vector3(-0.5, -0.4, 0.77).normalize() }, uInk: { value: new THREE.Color() }, uShade: { value: 0.82 }, uCell: { value: 0 } };
  private crownMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms });
  private hullMat = new THREE.MeshBasicMaterial({ color: '#161616', side: THREE.BackSide });
  private trunkMat = new THREE.MeshBasicMaterial({ color: '#161616' });
  private look: SceneTreesDraw;
  private trees: SceneTree[];
  /** Each tree's place in the layer's frame and its ground (null while the terrain has no DEM data there: not drawn). */
  private local: { lng: number; lat: number; x: number; y: number; ground: number | null }[] = [];
  /** The terrain's tile changes, and the count at the last read of the grounds (three/terrain-ground.ts). */
  private terrainRev = new TerrainRevision();
  private groundsAt = -1;
  /** The export asks before each frame whether every tree in view has its ground. */
  private groundUser: GroundUser = { ready: () => this.groundsReady() };
  private start = animSeconds();
  private still = prefersReducedMotion();
  /** What the instances were last written for (metres per pixel, whether every tree had finished rising). */
  private written = { mpp: NaN, done: false };
  private mtx = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();
  private q = new THREE.Quaternion();

  constructor(id: string, trees: SceneTree[], look: SceneTreesDraw) {
    this.id = id; this.trees = trees; this.look = look;
    this.tint();
  }

  private tint() {
    asIs(this.uniforms.uInk.value, this.look.ink);
    this.uniforms.uShade.value = Math.min(1, Math.max(0, this.look.shade));
    this.uniforms.uCell.value = Math.max(0, this.look.tonePx) * (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    this.hullMat.color.set(this.look.ink); this.trunkMat.color.set(this.look.ink);
  }

  /** New trees or a new look; `restart` starts the rise again (a step that turns the trees on). */
  set(trees: SceneTree[], look: SceneTreesDraw, restart = false) {
    this.trees = trees; this.look = look;
    if (restart) this.start = animSeconds();
    this.tint(); this.rebuild();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.start = animSeconds();
    map.on('idle', this.settle);
    this.terrainRev.watch(map);
    groundsLive(map, this.groundUser);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.settle);
    this.terrainRev.unwatch();
    if (this.map) groundsGone(this.map, this.groundUser);
    this.clear();
    this.crownMat.dispose(); this.hullMat.dispose(); this.trunkMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  private clear() {
    for (const x of [this.hulls, this.trunks, this.crowns]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    this.crowns = this.hulls = this.trunks = undefined;
  }

  /** The ground under each tree, read again when the map rests (the terrain's tiles may have arrived since). */
  private settle = () => this.readGroundsIfDue(true);

  /** The grounds read again before a frame when the terrain's tiles changed since the last read (all of them)
   *  or while some are unknown (those); nothing to do otherwise. Not only at 'idle', which a moving map never sends. */
  private readGroundsIfDue(force = false) {
    const m = this.map;
    if (!m || !this.local.length) return;
    const all = force || this.groundsAt !== this.terrainRev.value;
    if (!all && this.local.every((o) => o.ground !== null)) return;
    this.groundsAt = this.terrainRev.value;
    if (readGrounds(m, this.local, all)) { this.written.mpp = NaN; m.triggerRepaint(); }
  }

  /** Every tree in view has its ground (or the layer draws none now). */
  private groundsReady(): boolean {
    const m = this.map;
    if (!m || !this.crowns || m.getZoom() < this.look.minZoom || m.getLayoutProperty(this.id, 'visibility') === 'none') return true;
    this.readGroundsIfDue();
    const b = m.getBounds();
    return groundsKnown(this.local, (lng, lat) => b.contains([lng, lat]));
  }

  private rebuild() {
    const m = this.map;
    if (!m) return;
    this.clear();
    this.local = [];
    if (!this.trees.length) { m.triggerRepaint(); return; }
    // The frame is anchored to the trees themselves (their mean), so a camera move never rebuilds it.
    const home = { lng: this.trees.reduce((s, t) => s + t.lng, 0) / this.trees.length, lat: this.trees.reduce((s, t) => s + t.lat, 0) / this.trees.length };
    const toLocal = localFrame(home, this.origin);
    this.groundsAt = this.terrainRev.value;
    this.local = this.trees.map((t) => { const [x, y] = toLocal(t.lng, t.lat); return { lng: t.lng, lat: t.lat, x, y, ground: groundAt(m, t.lng, t.lat) }; });
    const n = this.trees.length;
    const ball = new THREE.IcosahedronGeometry(1, 1);
    this.crowns = new THREE.InstancedMesh(ball, this.crownMat, n);
    this.hulls = new THREE.InstancedMesh(ball.clone(), this.hullMat, n);
    this.trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2), this.trunkMat, n);
    const tone = new THREE.Color();
    this.trees.forEach((t, i) => this.crowns!.setColorAt(i, asIs(tone, this.look.groups[t.group]?.crown ?? '#ffffff')));
    if (this.crowns.instanceColor) this.crowns.instanceColor.needsUpdate = true;
    // The outline first, then the trunk, then the crown over both.
    for (const x of [this.hulls, this.trunks, this.crowns]) { x.frustumCulled = false; this.scene.add(x); }
    this.written.mpp = NaN;
    m.triggerRepaint();
  }

  /** Writes every instance for this scale and this moment of the rise. */
  private write(mpp: number, t: number, frozen: boolean) {
    const { mtx, pos, scl, q, look } = this;
    const line = Math.max(0, look.outlinePx) * mpp;
    // The symbols shrink away over the half zoom level above `minZoom`, so a pull-back never pops them off.
    const zf = Math.min(1, Math.max(0, ((this.map?.getZoom() ?? look.minZoom + 1) - look.minZoom) / 0.5)), fade = zf * zf * (3 - 2 * zf);
    let done = true;
    this.trees.forEach((tree, i) => {
      const at = this.local[i];
      // A clock before the step's own start (a cut that plays the step earlier than `startAt` says): the trees stand.
      const rise = frozen || t < 0 ? 1 : growAt(t, tree.seed, look);
      if (rise < 1) done = false;
      const k = symbolScale(tree.crown, look.minPx, mpp) * Math.max(0.0001, rise * fade);
      const r = tree.crown * k, trunk = tree.trunk * k;
      // The trunk never thinner than 1.5 px; the crown sits on it, a fifth of its radius down over the trunk's top.
      const tr = Math.max(0.09 * r, 0.75 * mpp * Math.min(1, rise * fade * 4));
      // A tree whose ground is not known yet is not drawn (null over wrong: not at 0, under the relief).
      if (at.ground === null) { mtx.makeScale(0, 0, 0); this.trunks!.setMatrixAt(i, mtx); this.crowns!.setMatrixAt(i, mtx); this.hulls!.setMatrixAt(i, mtx); return; }
      const cz = at.ground + trunk + r * 0.8;
      this.trunks!.setMatrixAt(i, mtx.compose(pos.set(at.x, at.y, at.ground + trunk / 2), q, scl.set(tr, tr, trunk)));
      this.crowns!.setMatrixAt(i, mtx.compose(pos.set(at.x, at.y, cz), q, scl.set(r, r, r)));
      const h = line > 0 ? r + line * Math.min(1, rise * fade * 4) : 0.0001;
      this.hulls!.setMatrixAt(i, mtx.compose(pos.set(at.x, at.y, cz), q, scl.set(h, h, h)));
    });
    for (const x of [this.crowns, this.hulls, this.trunks]) x!.instanceMatrix.needsUpdate = true;
    this.written = { mpp, done };
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m || !this.crowns) return;
    if (args.defaultProjectionData.projectionTransition > 0.01 || m.getZoom() < this.look.minZoom) return;
    const frozen = this.still && !exporting();
    const t = exporting() ? animSeconds() - this.look.startAt : animSeconds() - this.start;
    const mpp = metersPerPixel(m.getCenter().lat, m.getZoom());
    this.readGroundsIfDue();
    // In an export every frame is written from its own time; live, only while the scale changes or the trees rise.
    if (exporting() || !this.written.done || !(Math.abs(mpp - this.written.mpp) <= mpp * 0.002)) this.write(mpp, t, frozen);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.written.done && !frozen) m.triggerRepaint();
  }
}
