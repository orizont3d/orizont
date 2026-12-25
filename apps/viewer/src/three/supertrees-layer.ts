// The Supertrees (core/supertrees.ts) in the map's WebGL context, two draw calls whatever their number: one
// instanced mesh for the trees (a merged geometry: planted trunk, steel ribs, funnel canopy of radial ribs and
// rings, vertex colours) and one Points for every rim light, twinkling in the shader from the clip's clock
// (animSeconds; steady under reduced motion). Built once per look; per frame only the ground and two uniforms
// move.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { lightPhase, supertreesOf, type SupertreesLook } from '../core/supertrees';
import { nextFrame } from '../map/frame-cap';
import { drawLayer, localFrame } from './layer-camera';
import { gpuTime } from './gpu-timer';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';

/** The model's height: one tree of H0 metres, scaled to each tree's own. */
export const H0 = 40;
const RIBS = 12;
/** Lights per tree: on the canopy's rim and on its middle ring. */
export const LIGHTS = RIBS * 3;

function painted(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), n = geo.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv');
  return geo;
}
const zUp = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
/** A thin beam from a to b (z up). */
function strut(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 4, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return painted(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color);
}

/** The canopy: from its neck at `neck` metres up to its rim at H0, `rim` metres across (radius). */
const NECK = 0.68 * H0, RIM = 0.36 * H0;
/** The rim's lights and the middle ring's, metres in the model (z up). */
export function lightPoints(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < RIBS * 2; i++) { const a = (i / (RIBS * 2)) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(a) * RIM, Math.sin(a) * RIM, H0 + 0.3)); }
  const midR = 2.2 + (RIM - 2.2) * 0.55, midZ = NECK + (H0 - NECK) * 0.55;
  for (let i = 0; i < RIBS; i++) { const a = ((i + 0.5) / RIBS) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(a) * midR, Math.sin(a) * midR, midZ)); }
  return out;
}

/** One Supertree, H0 metres, z up, its foot at the origin. */
export function supertreeGeometry(look: Pick<SupertreesLook, 'trunk' | 'planting' | 'canopy'>): THREE.BufferGeometry {
  // the planted trunk: wide foot, narrow waist, widening into the canopy's neck
  // The trunk 1.6x as wide, the struts, ribs and rings thicker.
  const profile = [[5.0, 0], [4.2, 2], [2.8, 0.3 * H0], [2.4, 0.5 * H0], [3.2, NECK]].map(([r, z]) => new THREE.Vector2(r, z));
  const parts = [painted(zUp(new THREE.LatheGeometry(profile, 10)), look.planting)];
  // steel ribs up the trunk, slightly proud of the planting
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (let k = 0; k < profile.length - 1; k++) {
      const p = profile[k], q = profile[k + 1];
      parts.push(strut(new THREE.Vector3(c * (p.x + 0.15), s * (p.x + 0.15), p.y), new THREE.Vector3(c * (q.x + 0.15), s * (q.x + 0.15), q.y), 0.26, look.trunk));
    }
  }
  // the funnel: radial ribs from the neck to the rim, two rings, a faint inner skin
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    parts.push(strut(new THREE.Vector3(c * 2.2, s * 2.2, NECK), new THREE.Vector3(c * RIM, s * RIM, H0), 0.4, look.canopy));
  }
  parts.push(painted(zUp(new THREE.TorusGeometry(RIM, 0.55, 4, RIBS * 2)).rotateX(-Math.PI / 2).translate(0, 0, H0), look.canopy));
  const midR = 2.2 + (RIM - 2.2) * 0.55, midZ = NECK + (H0 - NECK) * 0.55;
  parts.push(painted(zUp(new THREE.TorusGeometry(midR, 0.35, 4, RIBS * 2)).rotateX(-Math.PI / 2).translate(0, 0, midZ), look.canopy));
  const skin = zUp(new THREE.CylinderGeometry(RIM * 0.97, 2.2, H0 - NECK, RIBS * 2, 1, true)).translate(0, 0, (NECK + H0) / 2);
  parts.push(painted(skin, look.planting));
  return mergeGeometries(parts)!;
}

const LIGHT_VERT = /* glsl */ `
attribute float aPhase; attribute float aWhich;
uniform float uTime; uniform float uTwinkle; uniform float uSize; uniform vec3 uA; uniform vec3 uB;
varying vec3 vC;
void main() {
  float k = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * 1.7 + aPhase));
  vC = mix(uA, uB, aWhich) * k;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * 900.0 / max(1.0, gl_Position.w), 2.0, 22.0);
}`;
const LIGHT_FRAG = /* glsl */ `
varying vec3 vC;
void main() {
  vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0;
  float a = smoothstep(1.0, 0.0, r);
  gl_FragColor = vec4(vC * a, a);
}`;

export class SupertreesLayer implements CustomLayerInterface {
  readonly id = 'three:supertrees';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private still = prefersReducedMotion();
  private look: SupertreesLook;
  private group = new THREE.Group();
  private trees?: THREE.InstancedMesh;
  private lights?: THREE.Points;
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private lightMat = new THREE.ShaderMaterial({ vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uTwinkle: { value: 0 }, uSize: { value: 1.6 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } } });

  constructor(look: SupertreesLook) {
    this.look = look;
    const sun = new THREE.DirectionalLight('#ffffff', 1.0); sun.position.set(-0.4, -0.5, 1);
    this.scene.add(sun, new THREE.AmbientLight('#d8d0ff', 0.85), this.group);
    this.build();
  }

  setLook(look: SupertreesLook) {
    const same = JSON.stringify(look) === JSON.stringify(this.look);
    this.look = look;
    if (!same) this.build();
    this.map?.triggerRepaint();
  }

  private build() {
    const L = this.look;
    if (this.trees) { this.group.remove(this.trees); this.trees.geometry.dispose(); }
    if (this.lights) { this.group.remove(this.lights); this.lights.geometry.dispose(); }
    localFrame(L.centre, this.origin);
    const trees = supertreesOf(L), pts = lightPoints();
    this.trees = new THREE.InstancedMesh(supertreeGeometry(L), this.solid, trees.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
    const pos = new Float32Array(trees.length * pts.length * 3), phase = new Float32Array(trees.length * pts.length), which = new Float32Array(trees.length * pts.length);
    trees.forEach((t, i) => {
      const k = t.h / H0;
      m.compose(p.set(t.x, t.y, 0), q.setFromAxisAngle(z, i * 0.7), s.set(k, k, k));
      this.trees!.setMatrixAt(i, m);
      pts.forEach((v, j) => {
        const w = v.clone().applyMatrix4(m), o = i * pts.length + j;
        pos.set([w.x, w.y, w.z], o * 3); phase[o] = lightPhase(i, j); which[o] = j % 2;
      });
    });
    this.trees.frustumCulled = false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aWhich', new THREE.BufferAttribute(which, 1));
    this.lights = new THREE.Points(g, this.lightMat);
    this.lights.frustumCulled = false; this.lights.renderOrder = 2;
    this.group.add(this.trees, this.lights);
    (this.lightMat.uniforms.uA.value as THREE.Color).set(L.lights[0]);
    (this.lightMat.uniforms.uB.value as THREE.Color).set(L.lights[1]);
    this.lightMat.uniforms.uTwinkle.value = L.twinkle;
  }

  /** Draw calls and triangles (all trees) and the lights' count. */
  stats() {
    const g = this.trees!.geometry, per = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    return { draws: 2, triangles: per * this.trees!.count, trianglesPerTree: per, lights: this.lights!.geometry.getAttribute('position').count };
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.gl = gl; this.renderer = sharedMapRenderer(map, gl); }
  onRemove() { this.trees?.geometry.dispose(); this.lights?.geometry.dispose(); this.solid.dispose(); this.lightMat.dispose(); releaseSharedRenderer(this.gl); this.renderer = undefined; this.gl = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m || !this.trees) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // one ground for the group: the spiral is a few tens of metres across a flat car park
    this.group.position.z = m.queryTerrainElevation?.(this.look.centre) ?? 0;
    this.group.updateMatrixWorld(true);
    this.lightMat.uniforms.uTime.value = this.still ? 0 : animSeconds();
    this.lightMat.uniforms.uTwinkle.value = this.still ? 0 : this.look.twinkle;
    const r = this.renderer;
    gpuTime(this.gl, this.id, () => drawLayer(r, this.scene, this.camera, args, this.origin));
    if (!this.still && this.look.twinkle > 0) nextFrame(m);
  }
}
