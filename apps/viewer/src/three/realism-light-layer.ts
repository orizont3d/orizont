// The realism themes' light on the map, the part that needs the GPU, after slop-newyork (MIT),
// js/lighting.js. One layer per map, drawing nothing on the frame itself:
// - the physical sky (three.js Sky, examples/jsm/objects/Sky.js: Preetham's atmosphere with its clouds), set from the
//   moment's light (core/realism-light.ts: turbidity, Rayleigh, Mie, exposure, night share), the REAL Sun's direction
//   and the weather's cloud cover, baked without the Sun's disc into an environment (PMREM) whenever one of them moves;
//   every layer on the map reads that one texture for its reflections, its ambient light and its haze;
// - the Sun's shadows on two cascades (core/sun-cascades.ts): the layers that have volumes hand their geometry over
//   (registerRlCaster), it is drawn as packed depth from the Sun into two 2048 px maps round the point the view looks
//   at, and the same layers read them back (three/realism-light-glsl.ts rlShadow).
// Both are made before the map's frame (prerender) with this layer's own renderer on the map's context, and reach the
// other layers' renderers as the context's own textures (THREE.ExternalTexture). Either failing costs that part only:
// the sky falls back to its two colours, the shadows to the height field (the errors are kept in window.__odLight).
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { CSM, NIGHT_SKY, realismLightAtLevel, skyClouds, skyExposureFor, type RealismLight, type RealismLightLook } from '../core/realism-light';
import { cascadeBias, cascadePlan, cascadeRadii, casterReach, fitCascade, plannedRadii, type Cascade, type CascadePlan } from '../core/sun-cascades';
import { qualityLevel } from '../map/quality';
import { eyeOf } from './height-fog-layer';
import { localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { ENV_SIZE, RL_DEPTH_FRAG, RL_DEPTH_VERT, rlShared, type RlUniforms } from './realism-light-glsl';

/** What a layer hands over to cast shadows: its geometry (only `position` and the index are read), its origin (local
 *  metres to the map's world) and a number that changes when the geometry does. */
export interface RlCaster { geometry: THREE.BufferGeometry; origin: THREE.Matrix4; version: number }
const casters = new WeakMap<object, Map<string, () => RlCaster | null>>();
export function registerRlCaster(map: object, key: string, source: (() => RlCaster | null) | null) {
  const reg = casters.get(map) ?? new Map<string, () => RlCaster | null>();
  casters.set(map, reg);
  if (source) reg.set(key, source); else reg.delete(key);
}

/** The cascades of the frame, for the layers that read them: local metres of the light's layer to each clip space. */
interface CsmFrame { on: boolean; m0: THREE.Matrix4; m1: THREE.Matrix4; inverseOrigin: THREE.Matrix4 }
const frames = new WeakMap<object, CsmFrame>();
const T = new THREE.Matrix4();
/** Sets a layer's two cascade matrices for its own origin (call before the layer draws). */
export function setRlCsm(map: object | undefined, origin: THREE.Matrix4, u: { uRlCsmMat0: { value: THREE.Matrix4 }; uRlCsmMat1: { value: THREE.Matrix4 } }) {
  const f = map && frames.get(map);
  if (!f || !f.on) return;
  T.multiplyMatrices(f.inverseOrigin, origin);
  u.uRlCsmMat0.value.multiplyMatrices(f.m0, T);
  u.uRlCsmMat1.value.multiplyMatrices(f.m1, T);
}

/** What the light did last, readable as `window.__odLight` on a Play (counters only). */
export const lightDiag = { bakes: 0, env: false, envError: '', csmDraws: 0, csm: false, csmError: '', casters: 0, triangles: 0, radii: [0, 0] as [number, number], altitude: 0, cover: -1, level: 0, cascades: 0, size: 0 };
if (typeof window !== 'undefined') (window as unknown as { __odLight: typeof lightDiag }).__odLight = lightDiag;

/** The highest roof and the longest shadow the cascades reach for (m): the shadows' own cap in these themes. */
const MAX_CASTER_H = 150, MAX_SHADOW_M = 600;
/** The view moved this far from the light's own origin: a new one (metres stay small numbers). */
const RECENTRE_M = 8000;

export class RealismLightLayer implements CustomLayerInterface {
  readonly id = 'three:realism-light';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private u?: RlUniforms;
  private look: RealismLightLook;
  private light?: RealismLight;
  private sun: [number, number, number] = [0, 0, 1];
  private cover: number | null = null;
  // the sky and its bake
  private sky = new Sky();
  private envScene = new THREE.Scene();
  private pmrem?: THREE.PMREMGenerator;
  private envTarget?: THREE.WebGLRenderTarget;
  private envTex?: THREE.ExternalTexture;
  private envKey = '';
  private envFailed = false;
  // the cascades
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private centre: [number, number] = [0, 0];
  private targets: THREE.WebGLRenderTarget[] = [];
  private csmTex: THREE.ExternalTexture[] = [];
  private casterScene = new THREE.Scene();
  private casterCam = new THREE.Camera();
  private depthMat = new THREE.ShaderMaterial({ vertexShader: RL_DEPTH_VERT, fragmentShader: RL_DEPTH_FRAG, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false });
  private meshes = new Map<string, { mesh: THREE.Mesh; version: number }>();
  private csmKey = '';
  private csmFailed = false;
  private inv = new THREE.Matrix4();
  private frame: CsmFrame = { on: false, m0: new THREE.Matrix4(), m1: new THREE.Matrix4(), inverseOrigin: new THREE.Matrix4() };

  constructor(look: RealismLightLook) {
    this.look = look;
    // his dome: the cloud field's scale, drift and height as he sets them; the exposure and the night share are folded
    // into the sky's own shader (his colorNode does the same over SkyMesh)
    const su = this.sky.material.uniforms;
    su.cloudScale.value = 0.00018; su.cloudSpeed.value = 0.000015; su.cloudElevation.value = 0.52; su.showSunDisc.value = 0;
    su.uSkyExposure = { value: 0.148 }; su.uNightFactor = { value: 0 }; su.uNightSky = { value: new THREE.Color(NIGHT_SKY) };
    this.sky.material.fragmentShader = this.sky.material.fragmentShader
      .replace('uniform float time;', 'uniform float time; uniform float uSkyExposure; uniform float uNightFactor; uniform vec3 uNightSky;')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( mix( texColor * uSkyExposure, uNightSky, uNightFactor ), 1.0 );');
    this.sky.scale.setScalar(10000);
    this.envScene.add(this.sky);
  }

  /** The moment: the light (his presets by the real Sun's elevation), the Sun's direction (local: east, north, up),
   *  the cloud cover of the hour's weather (null = none known: the look's neutral cover). */
  setMoment(light: RealismLight, sun: [number, number, number], cover: number | null, look: RealismLightLook) {
    this.light = light; this.sun = sun; this.cover = cover; this.look = look;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl, false);
    this.u = rlShared(map);
    this.envKey = ''; this.csmKey = ''; this.envFailed = false; this.csmFailed = false;
    frames.set(map, this.frame);
    this.recentre();
  }

  onRemove() {
    if (this.u) { this.u.uRlEnvOn.value = 0; this.u.uRlCsmOn.value = 0; }
    this.frame.on = false;
    if (this.map) frames.delete(this.map);
    for (const { mesh } of this.meshes.values()) mesh.geometry.dispose();
    this.meshes.clear();
    for (const t of this.targets) t.dispose();
    this.targets = []; this.csmTex = [];
    this.envTarget?.dispose(); this.envTarget = undefined; this.envTex = undefined;
    this.pmrem?.dispose(); this.pmrem = undefined;
    this.depthMat.dispose(); this.sky.geometry.dispose(); this.sky.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
    lightDiag.env = false; lightDiag.csm = false;
  }

  private recentre() {
    const m = this.map; if (!m) return;
    const c = m.getCenter();
    this.centre = [c.lng, c.lat];
    this.toLocal = localFrame(c, this.origin);
    this.frame.inverseOrigin.copy(this.origin).invert();
    this.csmKey = '';
    for (const e of this.meshes.values()) e.version = -1;
  }

  /** The sky baked into the environment when the Sun, the light or the cover moved (a quarter of a degree, 2 % of
   *  cover): his bakeEnvironmentMap, the Sun's disc left out (the Sun itself is the direct light). */
  private bake(r: THREE.WebGLRenderer, u: RlUniforms, l: RealismLight) {
    const clouds = skyClouds(this.cover, l);
    const alt = Math.asin(Math.max(-1, Math.min(1, this.sun[2]))) * 180 / Math.PI, az = Math.atan2(this.sun[0], this.sun[1]) * 180 / Math.PI;
    const key = `${(Math.round(alt * 4) / 4).toFixed(2)}|${(Math.round(az * 4) / 4).toFixed(2)}|${clouds.coverage.toFixed(2)}|${this.look.anchors.join(',')}`;
    if (key === this.envKey) return;
    this.envKey = key;
    const su = this.sky.material.uniforms;
    su.turbidity.value = l.turbidity; su.rayleigh.value = l.rayleigh; su.mieCoefficient.value = l.mieCoefficient; su.mieDirectionalG.value = l.mieDirectionalG;
    su.cloudCoverage.value = clouds.coverage; su.cloudDensity.value = clouds.density;
    // the sky's frame: x east, y up, z south
    su.sunPosition.value.set(this.sun[0], this.sun[2], -this.sun[1]);
    // his exposure, scaled for the real Sun's height (his are set for his own Sun heights)
    su.uSkyExposure.value = skyExposureFor(l, this.sun); su.uNightFactor.value = l.nightFactor;
    this.pmrem ??= new THREE.PMREMGenerator(r);
    r.resetState();
    const next = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, { size: ENV_SIZE });
    r.setRenderTarget(null);
    r.resetState();
    const raw = (r.properties.get(next.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!raw) throw new Error('the baked sky has no texture');
    if (this.envTex) this.envTex.sourceTexture = raw; else this.envTex = new THREE.ExternalTexture(raw);
    this.envTarget?.dispose();
    this.envTarget = next;
    u.uRlEnv.value = this.envTex; u.uRlEnvOn.value = 1;
    lightDiag.bakes++; lightDiag.env = true; lightDiag.altitude = alt; lightDiag.cover = clouds.coverage;
  }

  /** The casters' meshes follow what the layers hand over; true when one changed. */
  private syncCasters(): boolean {
    const reg = (this.map && casters.get(this.map)) ?? new Map<string, () => RlCaster | null>();
    let changed = false, triangles = 0;
    for (const [key, entry] of this.meshes) {
      if (reg.has(key) && reg.get(key)!()) continue;
      this.casterScene.remove(entry.mesh); entry.mesh.geometry.dispose(); this.meshes.delete(key); changed = true;
    }
    for (const [key, source] of reg) {
      const c = source();
      if (!c) continue;
      let entry = this.meshes.get(key);
      if (!entry) {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.depthMat);
        mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
        this.casterScene.add(mesh);
        entry = { mesh, version: -1 };
        this.meshes.set(key, entry);
      }
      if (entry.version !== c.version) {
        // the layer's own position buffer, read by this renderer too (no copy on the CPU)
        entry.mesh.geometry.dispose();
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', c.geometry.getAttribute('position'));
        if (c.geometry.index) g.setIndex(c.geometry.index);
        entry.mesh.geometry = g;
        entry.mesh.matrix.multiplyMatrices(this.frame.inverseOrigin, c.origin);
        entry.mesh.matrixWorld.copy(entry.mesh.matrix);
        entry.version = c.version; changed = true;
      }
      const pos = entry.mesh.geometry.getAttribute('position');
      triangles += (entry.mesh.geometry.index ? entry.mesh.geometry.index.count : pos ? pos.count : 0) / 3;
    }
    lightDiag.casters = this.meshes.size; lightDiag.triangles = Math.round(triangles);
    return changed;
  }

  /** The two cascades round the point the view looks at, redrawn when the Sun, the view or a caster changed. */
  // The cascades by quality level (core/sun-cascades.ts cascadePlan): 2 x 2048 at level 0 (and in an export), 1 x
  // 1024 at level 1; from level 2 the look falls back to the height field (realismLightAtLevel).
  private shadows(r: THREE.WebGLRenderer, u: RlUniforms, args: CustomRenderMethodInput, plan: CascadePlan = { cascades: CSM.cascades, size: CSM.size }) {
    const m = this.map!;
    const c = m.getCenter();
    if (c.distanceTo({ lng: this.centre[0], lat: this.centre[1] } as never) > RECENTRE_M) this.recentre();
    const changed = this.syncCasters();
    if (!this.meshes.size || !this.toLocal) { u.uRlCsmOn.value = 0; this.frame.on = false; lightDiag.csm = false; return; }
    const [fx, fy] = this.toLocal(c.lng, c.lat);
    const fz = m.getTerrain() ? (m.queryTerrainElevation(c) ?? 0) : 0;
    const eye = eyeOf(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, this.origin, this.inv);
    const distance = eye ? Math.hypot(eye.x - fx, eye.y - fy, eye.z - fz) : 500;
    const radii = cascadeRadii(distance, 4), reach = casterReach(this.sun, MAX_CASTER_H, MAX_SHADOW_M);
    const cs: Cascade[] = plannedRadii(radii, plan).map((radius) => fitCascade([fx, fy, fz], radius, this.sun, plan.size, reach));
    const key = `${plan.cascades}x${plan.size}|${this.sun.map((v) => v.toFixed(4)).join(',')}|${cs.map((k) => `${k.radius.toFixed(1)}:${k.centre.map((v) => v.toFixed(2)).join(',')}`).join('|')}`;
    if (changed || key !== this.csmKey) {
      this.csmKey = key;
      r.resetState();
      for (let i = 0; i < cs.length; i++) {
        if (this.targets[i] && this.targets[i].width !== plan.size) { this.targets[i].dispose(); delete this.targets[i]; }
        this.targets[i] ??= new THREE.WebGLRenderTarget(plan.size, plan.size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
        this.casterCam.projectionMatrix.fromArray(cs[i].matrix);
        this.casterCam.projectionMatrixInverse.copy(this.casterCam.projectionMatrix).invert();
        r.setRenderTarget(this.targets[i]);
        r.setClearColor(0xffffff, 1);
        r.clear(true, true, false);
        r.render(this.casterScene, this.casterCam);
        const raw = (r.properties.get(this.targets[i].texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
        if (!raw) throw new Error('a cascade has no texture');
        if (this.csmTex[i]) this.csmTex[i].sourceTexture = raw; else this.csmTex[i] = new THREE.ExternalTexture(raw);
      }
      r.setRenderTarget(null);
      r.resetState();
      lightDiag.csmDraws++;
    }
    // one cascade: the far slot reads the same map (the shader tries the near one first)
    const far = cs[cs.length - 1], farTex = this.csmTex[cs.length - 1];
    this.frame.m0.fromArray(cs[0].matrix); this.frame.m1.fromArray(far.matrix); this.frame.on = true;
    const b0 = cascadeBias(cs[0], CSM.normalBias), b1 = cascadeBias(far, CSM.normalBias);
    u.uRlCsm0.value = this.csmTex[0]; u.uRlCsm1.value = farTex;
    u.uRlCsmBias.value.set(b0.normal, b1.normal, b0.depth, b1.depth);
    u.uRlCsmTexel.value = 1 / plan.size;
    u.uRlCsmOn.value = 1;
    lightDiag.csm = true; lightDiag.radii = [cs[0].radius, far.radius]; lightDiag.cascades = cs.length; lightDiag.size = plan.size;
  }

  prerender(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer, u = this.u, l = this.light;
    if (!r || !u || !l || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // the sky: a failure costs the baked environment only (the layers read the sky's two colours instead)
    if (this.look.env && !this.envFailed) {
      try { this.bake(r, u, l); } catch (e) { this.envFailed = true; u.uRlEnvOn.value = 0; lightDiag.env = false; lightDiag.envError = String(e); try { r.setRenderTarget(null); r.resetState(); } catch { /* the context is the map's */ } }
    } else if (!this.look.env) { u.uRlEnvOn.value = 0; lightDiag.env = false; }
    // the shadows: only while the Sun is up; a failure leaves the height field
    const up = this.sun[2] > Math.sin((0.5 * Math.PI) / 180) && l.sunDirect > 0;
    const level = qualityLevel(this.map), look = realismLightAtLevel(this.look, level), plan = cascadePlan(level);
    lightDiag.level = level;
    if (look.shadows === 'csm' && plan && up && !this.csmFailed) {
      try { this.shadows(r, u, args, plan); } catch (e) { this.csmFailed = true; u.uRlCsmOn.value = 0; this.frame.on = false; lightDiag.csm = false; lightDiag.csmError = String(e); try { r.setRenderTarget(null); r.resetState(); } catch { /* the context is the map's */ } }
    } else { u.uRlCsmOn.value = 0; this.frame.on = false; lightDiag.csm = false; }
  }

  render() { /* nothing on the frame: the other layers read what prerender made */ }
}
