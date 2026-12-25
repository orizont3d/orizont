// The ramp down to the underground car park under the new park (core/park-ramp.ts), illustrative, in the map's
// WebGL context. One merged geometry and one material, built in the ramp's own frame (x along it from the outline,
// y across, z up from the ground at the entrance): the concrete floor down the slope with its markings (a solid
// centre line, two arrows a lane), the side walls with a parapet and its cap, the portal at the bottom (its lintel,
// the dark mouth, the roof slab with the lawn on it) and a small blue "P" sign at the entrance. Below the ground it
// shows only through the open trench: a fragment under the ground is kept when the ray from the eye to it crosses
// the ground inside the trench (the car lift's way, three/car-lift-layer.ts). The plan comes from the loaded tiles
// (the transportation layer's ways crossing the footprint's outline), found again when they change.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { planRamp, setParkRamp, type ParkRampLook, type RampPlan, type RoadLine } from '../core/park-ramp';
import { finestFeatures, linesOf } from '../core/tiles';
import { vectorSource } from '../map/streets';
import { cameraFromMatrix } from './globe-math';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';

type Pt = [number, number];
/** The colours: the floor, its markings, the walls, the parapet's cap, the portal's mouth, the lawn, the sign. */
export const RAMP_COLORS = { floor: '#70757b', mark: '#eef1f4', wall: '#a8a49c', cap: '#c9c5bc', mouth: '#0c0f12', grass: '#5c9a4c', sign: '#1f5fbf' };

function tag(g: THREE.BufferGeometry, color: string, onSlope: number, slope: number, length: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  // lie on the floor: each vertex down by the floor's depth under it
  if (onSlope) for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - Math.max(0, Math.min(length, p.getX(i))) * slope);
  geo.computeVertexNormals();
  const c = new THREE.Color(color), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/** A box from (x0, y0, z0) to (x1, y1, z1). */
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** The ramp's geometry in its own frame (pure numbers from the plan). */
export function rampStructure(p: Pick<RampPlan, 'width' | 'length' | 'slope' | 'tunnel' | 'wall' | 'parapet'>): THREE.BufferGeometry {
  const C = RAMP_COLORS, W = p.width / 2, t = p.wall, L = p.length, D = L * p.slope, T = p.tunnel, H = 2.5;
  const s = (g: THREE.BufferGeometry, col: string) => tag(g, col, 1, p.slope, L);
  const f = (g: THREE.BufferGeometry, col: string) => tag(g, col, 0, p.slope, L);
  // the floor: a strip subdivided along the slope (so it bends at the portal), then flat under the roof
  const floor = new THREE.PlaneGeometry(L + T, 2 * W, 24, 1).translate((L + T) / 2, 0, 0);
  // an arrow along +x (a shaft and a head) at (x, y), turned to `dir`
  const arrow = (x: number, y: number, dir: 1 | -1) => {
    const shaft = new THREE.PlaneGeometry(2.2, 0.18).translate(-0.6, 0, 0);
    const head = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.5, -0.45, 0, 1.4, 0, 0, 0.5, 0.45, 0]), 3));
    head.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    head.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    return [shaft, head].map((g) => s(g.rotateZ(dir === 1 ? 0 : Math.PI).translate(x, y, 0.025), C.mark));
  };
  const parts: THREE.BufferGeometry[] = [
    s(floor, C.floor),
    // the solid centre line, and the edge lines
    s(new THREE.PlaneGeometry(L - 1, 0.15, 12, 1).translate(L / 2 + 0.5, 0, 0.02), C.mark),
    ...[-1, 1].map((k) => s(new THREE.PlaneGeometry(L, 0.12, 12, 1).translate(L / 2, k * (W - 0.25), 0.02), C.mark)),
    // the arrows: going down on the right of the way in (y < 0), coming up on the other lane
    ...arrow(L * 0.3, -W / 2, 1), ...arrow(L * 0.72, -W / 2, 1), ...arrow(L * 0.3, W / 2, -1), ...arrow(L * 0.72, W / 2, -1),
    // the side walls (down to the floor's lowest place), the parapet over the ground, its lighter cap
    ...[-1, 1].map((k) => f(box(0, k * W, -D - 0.3, L + 0.3, k * (W + t), p.parapet), C.wall)),
    ...[-1, 1].map((k) => f(box(-0.05, k * (W - 0.05), p.parapet, L + 0.3, k * (W + t + 0.05), p.parapet + 0.08), C.cap)),
    // the portal: its lintel over the mouth, the dark mouth, the roof slab and the lawn on it
    f(box(L, -W - t, -D + H, L + 0.45, W + t, 0.35), C.wall),
    f(box(L + 0.45, -W, -D - 0.1, L + 0.5, W, -D + H), C.mouth),
    f(box(L + 0.45, -W - t - 0.4, 0, L + T, W + t + 0.4, 0.3), C.wall),
    f(box(L + 0.6, -W - t - 0.3, 0.3, L + T, W + t + 0.3, 0.42), C.grass),
    // the "P" sign at the entrance, right of the way in, facing the cars coming: a post, the blue plate, the letter
    f(box(-1.6, -W - t - 1.05, 0, -1.48, -W - t - 0.93, 2.2), C.cap),
    f(box(-1.66, -W - t - 1.4, 2.0, -1.6, -W - t - 0.6, 2.8), C.sign),
    f(box(-1.7, -W - t - 1.18, 2.15, -1.66, -W - t - 1.06, 2.65), C.mark),
    f(box(-1.7, -W - t - 1.06, 2.55, -1.66, -W - t - 0.84, 2.65), C.mark),
    f(box(-1.7, -W - t - 1.06, 2.36, -1.66, -W - t - 0.84, 2.46), C.mark),
    f(box(-1.7, -W - t - 0.88, 2.46, -1.66, -W - t - 0.8, 2.55), C.mark),
  ];
  return mergeGeometries(parts.map((g) => { if (!g.getAttribute('normal')) g.computeVertexNormals(); return g; }))!;
}

const VERT = /* glsl */ `varying vec3 vC; varying vec3 vN; varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = color; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */ `uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uO; uniform vec2 uDir; uniform vec2 uHole;
varying vec3 vC; varying vec3 vN; varying vec3 vW;
void main() {
  // under the ground: only through the open trench (x in [0, length], |y| <= half width with the walls)
  if (vW.z < uO.z - 0.02) {
    float k = (uCam.z - uO.z) / max(uCam.z - vW.z, 1e-4);
    vec2 q = uCam.xy + (vW.xy - uCam.xy) * k - uO.xy;
    vec2 r = vec2(dot(q, uDir), dot(q, vec2(-uDir.y, uDir.x)));
    if (r.x < -0.05 || r.x > uHole.x || abs(r.y) > uHole.y) discard;
  }
  vec3 N = normalize(vN);
  float deep = clamp((uO.z - vW.z) / 4.0, 0.0, 1.0);
  vec3 col = vC * (0.95 * max(dot(N, uSun), 0.0) * (1.0 - 0.6 * deep) + mix(0.55, 0.3, deep));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class ParkRampLayer implements CustomLayerInterface {
  readonly id = 'three:park-ramp';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private plan: RampPlan | null = null;
  private mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, vertexColors: true,
    uniforms: { uCam: { value: new THREE.Vector3(0, -60, 40) }, uSun: { value: new THREE.Vector3(0.3, -0.4, 0.86).normalize() }, uO: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector2(1, 0) }, uHole: { value: new THREE.Vector2(1, 1) } },
  });

  private look: ParkRampLook;
  private polys: Pt[][][];
  constructor(look: ParkRampLook, polys: Pt[][][]) { this.look = look; this.polys = polys; }

  setLook(look: ParkRampLook) { this.look = look; this.find(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl; this.renderer = sharedMapRenderer(map, gl);
    map.on('idle', this.find);
    this.find();
  }
  onRemove() {
    this.map?.off('idle', this.find);
    setParkRamp(null);
    this.mesh?.geometry.dispose(); this.mat.dispose();
    releaseSharedRenderer(this.gl); this.renderer = undefined; this.gl = undefined;
  }

  /** The plan from the loaded ways round the footprint; the geometry built again only when it changes. */
  private find = () => {
    const m = this.map;
    if (!m) return;
    const src = vectorSource(m);
    if (!src) return;
    const roads: RoadLine[] = [];
    for (const f of finestFeatures(m, src, 'transportation')) {
      const cls = String(f.properties?.class ?? '');
      if (f.properties?.brunnel === 'tunnel') continue;
      for (const part of linesOf(f.geometry)) if (part.length >= 2) roads.push({ cls, coords: part as Pt[] });
    }
    const plan = planRamp(this.polys, roads, this.look);
    if (!plan) return; // keep the last plan while the tiles load
    if (plan.key === this.plan?.key) return;
    this.plan = plan;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.mesh = new THREE.Mesh(rampStructure(plan), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.rotation.set(0, 0, plan.angle);
    this.scene.add(this.mesh);
    localFrame(plan.at, this.origin);
    this.mat.uniforms.uDir.value.set(Math.cos(plan.angle), Math.sin(plan.angle));
    this.mat.uniforms.uHole.value.set(plan.length, plan.width / 2 + plan.wall);
    setParkRamp(plan);
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, plan = this.plan;
    if (!this.renderer || !m || !plan || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const g = m.queryTerrainElevation?.(plan.at) ?? 0;
    this.mesh.position.set(0, 0, g); this.mesh.updateMatrixWorld(true);
    this.mat.uniforms.uO.value.set(0, 0, g);
    setLayerCamera(this.camera, args, this.origin);
    this.mat.uniforms.uCam.value.set(...cameraFromMatrix(this.camera.projectionMatrixInverse.elements));
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
