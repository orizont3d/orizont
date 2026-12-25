import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CustomLayerInterface, CustomRenderMethodInput, LngLatLike, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { balloonColors, envelopeProfile, liveBalloons, pruneBalloons, releasePlaces, seedOfIndex, type Balloon, type BalloonsLook } from '../core/balloons';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aPart;     // 0 the envelope, 1 the basket
attribute vec3 aColA;
attribute vec3 aColB;
attribute float aAlpha;
varying vec3 vColA;
varying vec3 vColB;
varying float vLight;
varying float vAlpha;
varying vec2 vAround;
varying float vPart;
void main() {
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  // One soft light from high in the south-west, the same for every balloon (decoration: it does not follow the sun).
  vLight = 0.62 + 0.38 * max(dot(n, normalize(vec3(-0.5, -0.6, 0.65))), 0.0);
  vAround = position.xy;   // the angle round the axis is taken per fragment (no seam where it wraps)
  vPart = aPart; vAlpha = aAlpha; vColA = aColA; vColB = aColB;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform float uStripes;
uniform vec3 uBasket;
varying vec3 vColA;
varying vec3 vColB;
varying float vLight;
varying float vAlpha;
varying vec2 vAround;
varying float vPart;
void main() {
  float gore = floor((atan(vAround.y, vAround.x) / 6.2831853 + 0.5) * uStripes);
  vec3 c = vPart > 0.5 ? uBasket : (mod(gore, 2.0) < 0.5 ? vColA : vColB);
  gl_FragColor = vec4(c * vLight * vAlpha, vAlpha);   // premultiplied
}`;

/** One balloon, height 1 from the mouth to the crown (z up), the basket hanging under the mouth. */
export function balloonGeometry(): THREE.BufferGeometry {
  const env = new THREE.LatheGeometry(envelopeProfile(24).map(([r, h]) => new THREE.Vector2(r, h)), 24).rotateX(Math.PI / 2).toNonIndexed();
  const basket = new THREE.BoxGeometry(0.11, 0.11, 0.09).translate(0, 0, -0.16).toNonIndexed();
  const part = (g: THREE.BufferGeometry, v: number) => g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(v), 1));
  part(env, 0); part(basket, 1);
  return mergeGeometries([env, basket])!;
}

export class BalloonsLayer implements CustomLayerInterface {
  readonly id = 'three:balloons';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private mesh?: THREE.InstancedMesh;
  private capacity = 0;
  private list: Balloon[] = [];
  private launched = 0;
  private released = '';
  private uniforms = { uStripes: { value: 8 }, uBasket: { value: new THREE.Color('#6b4a2b') } };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  private reducedMotion = prefersReducedMotion();
  private look: BalloonsLook;

  constructor(look: BalloonsLook) { this.look = look; }

  /** How many balloons are in the air now. */
  get count() { return liveBalloons(this.list, animSeconds(), this.look, this.reducedMotion).length; }

  setLook(look: BalloonsLook) {
    this.look = look;
    this.uniforms.uStripes.value = Math.max(2, Math.round(look.stripes));
    if (this.mesh && this.capacity < look.max) this.makeMesh();
    this.release();
    this.map?.triggerRepaint();
  }

  /** The look's own release (a clip has no clicks): once per value of `release`, around the view's center. */
  private release() {
    const key = this.look.release > 0 ? `${this.look.release}:${this.look.releaseRadius}` : '';
    if (key === this.released || !this.map || !this.toLocal) { if (!key) this.released = ''; return; }
    this.released = key;
    const c = this.map.getCenter(), [cx, cy] = this.toLocal(c.lng, c.lat);
    const z0 = this.map.getTerrain() ? this.map.queryTerrainElevation(c) ?? 0 : 0;
    for (const p of releasePlaces(this.look.release, this.look.releaseRadius, animSeconds(), this.reducedMotion)) this.list.push({ x: cx + p.x, y: cy + p.y, z0, t0: p.t0, seed: p.seed });
  }

  /** One balloon let go from a place on the map (a click, or the button at the view's center). */
  launch(at: LngLatLike) {
    if (!this.map || !this.toLocal) return;
    const ll = Array.isArray(at) ? { lng: at[0], lat: at[1] } : (at as { lng: number; lat: number; lon?: number });
    const [x, y] = this.toLocal(ll.lng, ll.lat);
    const z0 = this.map.getTerrain() ? this.map.queryTerrainElevation(at) ?? 0 : 0;
    this.list.push({ x, y, z0, t0: animSeconds(), seed: seedOfIndex(++this.launched + 100) });
    this.list = pruneBalloons(this.list, animSeconds(), this.look, this.reducedMotion);
    this.map.triggerRepaint();
  }

  private makeMesh() {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); }
    this.capacity = Math.max(1, Math.floor(this.look.max));
    const g = balloonGeometry();
    g.setAttribute('aColA', new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3));
    g.setAttribute('aColB', new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3));
    g.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(this.capacity), 1));
    this.mesh = new THREE.InstancedMesh(g, this.material, this.capacity);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.toLocal = localFrame(map.getCenter(), this.origin);
    this.uniforms.uStripes.value = Math.max(2, Math.round(this.look.stripes));
    this.makeMesh();
    this.release();
  }

  onRemove() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.dispose(); }
    this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
    this.list = []; this.released = '';
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // not on the globe
    const t = animSeconds();
    const live = liveBalloons(this.list, t, this.look, this.reducedMotion).slice(-this.capacity);
    this.mesh.count = live.length;
    if (!live.length) { if (this.list.some((b) => b.t0 > t)) this.map?.triggerRepaint(); return; }
    const m = new THREE.Matrix4(), a = this.mesh.geometry.getAttribute('aColA') as THREE.InstancedBufferAttribute, b2 = this.mesh.geometry.getAttribute('aColB') as THREE.InstancedBufferAttribute, al = this.mesh.geometry.getAttribute('aAlpha') as THREE.InstancedBufferAttribute;
    const col = new THREE.Color();
    live.forEach(({ b, s }, i) => {
      const k = this.look.size * s.scale;
      this.mesh!.setMatrixAt(i, m.makeScale(k, k, k).setPosition(s.x, s.y, s.z));
      const [ca, cb] = balloonColors(b.seed, this.look);
      col.set(ca); a.setXYZ(i, col.r, col.g, col.b);
      col.set(cb); b2.setXYZ(i, col.r, col.g, col.b);
      al.setX(i, s.alpha);
    });
    this.mesh.instanceMatrix.needsUpdate = true; a.needsUpdate = true; b2.needsUpdate = true; al.needsUpdate = true;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    // While anything is in the air the map keeps drawing (with reduced motion too: the balloon must leave on time).
    this.map?.triggerRepaint();
  }
}
