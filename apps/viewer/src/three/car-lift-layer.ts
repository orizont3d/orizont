// The landing pad and the car lift (core/car-lift.ts) in the map's WebGL context. Two meshes:
// - the structure, one merged geometry and one material: the shaft (its inner wall, three light bands, its floor), the
//   collar round the opening, the pad (concrete, a white circle and H, twelve guide lights on its rim) and the two
//   grass-covered halves of the lid; which part a vertex is (aPart) moves it in the vertex shader (the pad down by
//   uPad, the halves across by uLid), so the frame changes two uniforms, never a matrix;
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { carLiftFrame, liftAt, type CarLiftLook, type LiftFrame } from '../core/car-lift';
import { nextFrame } from '../map/frame-cap';
import { gpuTime } from './gpu-timer';
import { BLOOM_LAYER, bloomSources, type BloomSource } from './bloom-layer';
import { buildFlyingCars, type FlyingCarParts } from './flying-car-model';
import type { FlyingCarsMoment } from './flying-cars-layer';
import { cameraFromMatrix } from './globe-math';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';

/** The colours: concrete, the markings, the collar, the shaft, the grass, the lights (Cirrus' cyan). */
export const LIFT_COLORS = { pad: '#8c949d', mark: '#e9eef3', collar: '#5d656e', wall: '#3a4048', floor: '#14181d', grass: '#5c9a4c', light: '#22D3EE' };
/** The guide lights' multiplier [day, night] on #22D3EE (luminance 0.53 at 1): 0.9 = 0.48 under the threshold 0.55,
 *  1.45 = 0.77 over it (the cars' waist line). The shaft's bands a little dimmer. */
export const LIFT_EMISSIVE = { guide: [0.9, 1.45] as [number, number], shaft: [0.7, 1.2] as [number, number] };

/** Parts: 0 fixed, 1 the pad, 2 / 3 the lid's west / east halves. Glow: 0 lit surface, 1 guide light, 2 shaft light. */
function tag(g: THREE.BufferGeometry, color: string, part: number, glow = 0, inward = false): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const p = geo.getAttribute('position') as THREE.BufferAttribute, nr = geo.getAttribute('normal') as THREE.BufferAttribute;
  if (inward) {
    // the shaft's inner wall: each triangle's winding turned and its normals reversed, so it faces the axis
    for (let i = 0; i < p.count; i += 3) for (const a of [p, nr]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z);
    }
    for (let i = 0; i < nr.count; i++) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
  }
  const n = p.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  return geo;
}
const zUp = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);

/** The structure for a pad of radius `r` over a shaft `depth` deep (z up, the ground at 0, the pad's top at 0). */
export function liftStructure(r: number, depth: number): THREE.BufferGeometry {
  const R = r + 0.3, C = LIFT_COLORS, L = R + 0.6; // the opening; the lid's half covers [0, L] x [-L, L]
  const parts: THREE.BufferGeometry[] = [
    // the shaft: its inner wall, three bands of light down it, the floor under the pad's lowest place
    tag(zUp(new THREE.CylinderGeometry(R, R, depth + 1, 40, 1, true)).translate(0, 0, -(depth + 1) / 2), C.wall, 0, 0, true),
    ...[0.25, 0.55, 0.85].map((k) => tag(zUp(new THREE.CylinderGeometry(R - 0.02, R - 0.02, 0.18, 40, 1, true)).translate(0, 0, -k * depth), C.light, 0, 2, true)),
    tag(new THREE.CircleGeometry(R, 40).translate(0, 0, -depth - 1), C.floor, 0),
    // the collar round the opening (a ring a little over the grass)
    tag(new THREE.RingGeometry(R, R + 0.6, 48, 1).translate(0, 0, 0.06), C.collar, 0),
    // the pad: a disc 0.4 thick, its top at 0; the white circle and the H on its top; the guide lights on its rim
    tag(zUp(new THREE.CylinderGeometry(r, r, 0.4, 48)).translate(0, 0, -0.2), C.pad, 1),
    tag(new THREE.RingGeometry(r * 0.62, r * 0.7, 48, 1).translate(0, 0, 0.01), C.mark, 1),
    tag(new THREE.PlaneGeometry(0.35, r * 0.7).translate(-r * 0.22, 0, 0.012), C.mark, 1),
    tag(new THREE.PlaneGeometry(0.35, r * 0.7).translate(r * 0.22, 0, 0.012), C.mark, 1),
    tag(new THREE.PlaneGeometry(r * 0.44, 0.3).translate(0, 0, 0.012), C.mark, 1),
    ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return tag(new THREE.BoxGeometry(0.35, 0.35, 0.08).translate(Math.cos(a) * (r - 0.35), Math.sin(a) * (r - 0.35), 0.04), C.light, 1, 1); }),
    // the lid's halves, grass on top, closed over the opening (moved apart by uLid in the shader)
    tag(new THREE.BoxGeometry(L, 2 * L, 0.25).translate(-L / 2, 0, 0.13), C.grass, 2),
    tag(new THREE.BoxGeometry(L, 2 * L, 0.25).translate(L / 2, 0, 0.13), C.grass, 3),
  ];
  return mergeGeometries(parts)!;
}

const VERT = /* glsl */ `attribute float aPart; attribute float aGlow; uniform float uPad; uniform float uLid;
varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vGlow; varying float vPart; varying vec2 vLocal;
void main() {
  vec3 p = position;
  if (aPart > 0.5 && aPart < 1.5) p.z += uPad;
  else if (aPart > 1.5 && aPart < 2.5) p.x -= uLid;
  else if (aPart > 2.5) p.x += uLid;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz; vC = color; vGlow = aGlow; vPart = aPart; vLocal = position.xy;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec4 uHole; uniform float uLightsOnly;
uniform float uGuide; uniform float uShaft; uniform vec3 uCyan; uniform float uOver; uniform float uHoverGlow;
varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vGlow; varying float vPart; varying vec2 vLocal;
void main() {
  // under the ground: only through the opening
  if (vW.z < uHole.w - 0.02) {
    float k = (uCam.z - uHole.w) / max(uCam.z - vW.z, 1e-4);
    if (length(uCam.xy + (vW.xy - uCam.xy) * k - uHole.xy) > uHole.z) discard;
  }
  float g1 = step(0.5, vGlow) * step(vGlow, 1.5), g2 = step(1.5, vGlow);
  vec3 emis = vC * (g1 * uGuide + g2 * uShaft);
  float lm = g1 + g2;
  if (uLightsOnly > 0.5) {
    gl_FragColor = vec4(emis * lm, 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec3 N = normalize(vN);
  // the shaft's walls in their own shade: less sky the deeper they are
  float deep = clamp(-(vW.z - uHole.w) / 10.0, 0.0, 1.0);
  vec3 col = vC * (uSunCol * max(dot(N, uSun), 0.0) * (1.0 - deep) + uSky * mix(0.6, 0.15, deep));
  // the car's hover light on the pad's top, stronger the lower it is
  if (vPart > 0.5 && vPart < 1.5 && N.z > 0.5) col += uCyan * uHoverGlow * exp(-dot(vLocal, vLocal) / 9.0) / (1.0 + uOver * uOver / 36.0);
  col = mix(col, emis, lm);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class CarLiftLayer implements CustomLayerInterface {
  readonly id = 'three:car-lift';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private still = prefersReducedMotion();
  private look: CarLiftLook;
  private structure: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private car: FlyingCarParts;
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private zAxis = new THREE.Vector3(0, 0, 1);
  private bloomSource?: BloomSource;
  private moment: () => FlyingCarsMoment | null;
  private lastMoment = '';

  constructor(look: CarLiftLook, moment: () => FlyingCarsMoment | null = () => null) {
    this.look = look;
    this.moment = moment;
    const c = (hex: string) => new THREE.Color(hex);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, vertexColors: true,
      uniforms: {
        uPad: { value: 0.3 }, uLid: { value: 0 }, uCam: { value: new THREE.Vector3(0, -60, 40) }, uSun: { value: new THREE.Vector3(0.3, -0.4, 0.86).normalize() },
        uSunCol: { value: c('#fff6e8').multiplyScalar(0.9) }, uSky: { value: c('#8ea3c6') }, uHole: { value: new THREE.Vector4(0, 0, look.pad + 0.3, 0) }, uLightsOnly: { value: 0 },
        uGuide: { value: LIFT_EMISSIVE.guide[0] }, uShaft: { value: LIFT_EMISSIVE.shaft[0] }, uCyan: { value: c(LIFT_COLORS.light) }, uOver: { value: 99 }, uHoverGlow: { value: 0.25 },
      },
    });
    this.structure = new THREE.Mesh(liftStructure(look.pad, look.depth), this.mat);
    this.structure.frustumCulled = false;
    this.structure.layers.enable(BLOOM_LAYER);
    this.structure.onBeforeRender = (_r, _s, cam) => { this.mat.uniforms.uLightsOnly.value = cam.layers.isEnabled(0) ? 0 : 1; };
    this.car = buildFlyingCars(1);
    this.car.ground.geometry.dispose(); (this.car.ground.material as THREE.Material).dispose(); // its light is on the pad here
    this.scene.add(this.structure, this.car.body);
    this.setLook(look);
  }

  setLook(look: CarLiftLook) {
    const rebuild = look.pad !== this.look.pad || look.depth !== this.look.depth;
    this.look = look;
    localFrame(look.at, this.origin);
    if (rebuild) { this.structure.geometry.dispose(); this.structure.geometry = liftStructure(look.pad, look.depth); }
    this.map?.triggerRepaint();
  }

  /** Draw calls and triangles at its busiest (the car over the open shaft). */
  stats() {
    const tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    return { draws: 2, triangles: tri(this.structure.geometry) + tri(this.car.body.geometry) };
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl; this.renderer = sharedMapRenderer(map, gl);
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
  }
  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    this.structure.geometry.dispose(); this.mat.dispose(); this.car.dispose();
    releaseSharedRenderer(this.gl); this.renderer = undefined; this.gl = undefined;
  }

  /** The frame: the clip's, else (no clip: the lab, a live view) a loop of the sequence with a 2 s pause. */
  private frame(): LiftFrame {
    const f = carLiftFrame();
    if (f) return f;
    const seconds = this.look.seconds ?? 6;
    return liftAt(animSeconds() % (seconds + 2), { ...this.look, seconds }, this.still);
  }

  private place(f: LiftFrame) {
    const m = this.map, L = this.look;
    if (!m) return;
    const g = m.queryTerrainElevation?.(L.at) ?? 0;
    // The structure turned to the car park's edge (look.angle): the lid's halves slide apart along it
    this.structure.position.set(0, 0, g); this.structure.rotation.set(0, 0, L.angle ?? 0); this.structure.updateMatrixWorld(true);
    const R = L.pad + 0.3;
    this.mat.uniforms.uPad.value = f.pad;
    this.mat.uniforms.uLid.value = (1 - f.lid) * (R + 0.6);
    this.mat.uniforms.uOver.value = f.over;
    this.mat.uniforms.uHole.value.set(0, 0, R, g);
    const k = L.scale;
    this.q.setFromAxisAngle(this.zAxis, f.car.yaw);
    this.car.body.setMatrixAt(0, this.mtx.compose(new THREE.Vector3(f.car.x, f.car.y, g + f.car.z), this.q, new THREE.Vector3(k, k, k)));
    this.car.body.count = f.car.shown ? 1 : 0;
    this.car.body.instanceMatrix.needsUpdate = true;
    this.car.setHole({ x: 0, y: 0, r: R, z: g });
    const mo = this.moment();
    if (mo && mo.key !== this.lastMoment) {
      this.lastMoment = mo.key;
      this.car.setMoment(mo);
      const at = (p: [number, number]) => p[0] + (p[1] - p[0]) * mo.lit;
      this.mat.uniforms.uSun.value.set(mo.sun[0], mo.sun[1], Math.max(mo.sun[2], 0.05)).normalize();
      this.mat.uniforms.uSunCol.value.set(mo.sunColor).multiplyScalar(mo.sunK);
      this.mat.uniforms.uSky.value.set(mo.horizon);
      this.mat.uniforms.uGuide.value = at(LIFT_EMISSIVE.guide);
      this.mat.uniforms.uShaft.value = at(LIFT_EMISSIVE.shaft);
      this.mat.uniforms.uHoverGlow.value = 0.12 + 0.3 * mo.lit;
    }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.place(this.frame());
    setLayerCamera(this.camera, args, this.origin);
    const eye = cameraFromMatrix(this.camera.projectionMatrixInverse.elements);
    this.mat.uniforms.uCam.value.set(...eye);
    this.car.setCamera(...eye);
    const r = this.renderer;
    gpuTime(this.gl, this.id, () => drawLayer(r, this.scene, this.camera, args, this.origin));
    if (!this.still && !carLiftFrame()) nextFrame(m);
  }
}

