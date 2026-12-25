// fx.grass (core/grass.ts): wind in the grass of a park, in the map's WebGL context. One instanced blade (a strip in
// SEGMENTS rows, narrowing to its tip) stands on every foot of the polygons; the vertex shader turns each blade by its
// own hash, bends it along a wind that is a smooth noise of its place and of the animation clock (more towards the
// tip), and grows it with the park (core/park-grow.ts `hero`: 0 none, 1 grown). The clock is the export's frame time
// while exporting (core/anim-clock.ts), so a render is the same every time; still under reduced motion.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { dataUrl } from '@orizont3d/data/data';
import { BLADE_INSET, bladeFeet, hash01, KERB, kerbRibbon, lawnCells, type GrassLook } from '../core/grass';
import { parkGrowNow } from '../core/park-grow';
import { prefersReducedMotion } from '../core/motion';
import { nextFrame } from '../map/frame-cap';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { screenSpan } from './trees/tree-lod';
import { gpuTime } from './gpu-timer';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';

const SEGMENTS = 4;

/** The blades only while the park's sphere spans at least this many CSS pixels
 *  (a blade is then about a pixel wide or more); under it the lawn and the kerb alone, no wind frames asked. */
export const GRASS_BLADES_MIN_PX = 160;
/** Whether the blades are drawn for the park's on-screen span (px, screenSpan's diameter; Infinity with the eye in it). */
export const grassBladesShown = (px: number) => px >= GRASS_BLADES_MIN_PX;

/** Whether the blades' sphere touches the frame (or the eye stands inside it). */
export const grassInFrame = (vp: ArrayLike<number>, s: { r: number; z: number }, w: number, h: number) => s.r <= 0 || screenSpan(vp, 0, 0, s.z, s.r, w, h).inView;

/** One blade: SEGMENTS + 1 rows of two vertices, `hp` the height share of the row, `side` -1 left / 1 right. */
function bladeGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [], hp: number[] = [], side: number[] = [], idx: number[] = [];
  for (let r = 0; r <= SEGMENTS; r++) for (const s of [-1, 1]) { pos.push(0, 0, 0); hp.push(r / SEGMENTS); side.push(s); }
  for (let r = 0; r < SEGMENTS; r++) { const a = r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('hp', new THREE.Float32BufferAttribute(hp, 1));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  return g;
}

function grassMaterial(look: GrassLook, time: { value: number }, grow: { value: number }, sun: { value: THREE.Vector3 }, lowSun: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthTest: true, depthWrite: true,
    uniforms: { uTime: time, uGrow: grow, uH: { value: look.height }, uW: { value: look.width }, uWind: { value: look.wind }, uBase: { value: new THREE.Color(look.base) }, uTip: { value: new THREE.Color(look.tip) },
      // The occlusion at the foot and the low Sun through the tips
      uAo: { value: look.ao ?? 0 }, uBack: { value: look.backscatter ?? 0 }, uSun: sun, uLowSun: lowSun },
    vertexShader: /* glsl */ `
      attribute float hp; attribute float side; attribute vec3 foot; attribute vec4 rnd; attribute float room;
      uniform float uTime; uniform float uGrow; uniform float uH; uniform float uW; uniform float uWind;
      uniform vec3 uSun;
      varying float vH; varying float vShade; varying float vAcross;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
      void main() {
        float height = uH * mix(0.7, 1.3, rnd.y) * uGrow;
        float width = uW * mix(0.8, 1.2, rnd.w) * (1.0 - hp * 0.9);
        float a = rnd.x * 6.2831853;
        vec2 across = vec2(cos(a), sin(a)) * side * width * 0.5;
        // The wind: its direction drifts slowly over the park, its strength gusts along it; a blade bends with the
        // square of its height share (the foot stays put), plus its own slight lean.
        float dir = 0.6 + (vnoise(foot.xy * 0.01 + uTime * 0.03) - 0.5) * 1.2;
        float gust = vnoise(foot.xy * 0.08 - vec2(cos(dir), sin(dir)) * uTime * 1.6);
        float bend = (uWind * (0.15 + 0.85 * gust) + rnd.z * 0.25) * hp * hp;
        vec2 lean = vec2(cos(dir), sin(dir)) * bend * height * 0.55;
        // The tip stays inside the outline (core/grass.ts
        // bladeReach): the lean no longer than the foot's room minus half the blade's width
        float reach = max(0.0, room - 0.05 - width * 0.5), L = length(lean);
        if (L > reach) lean *= reach / max(L, 1e-4);
        vec3 p = vec3(foot.xy + across + lean, foot.z + hp * height * (1.0 - 0.25 * bend));
        vH = hp; vShade = 0.8 + 0.4 * rnd.w - 0.15 * gust * hp;
        // how much the blade stands across the Sun's light (its face towards the Sun): 1 facing, 0 edge-on
        vAcross = abs(dot(normalize(vec2(cos(a), sin(a))), normalize(uSun.xy + vec2(1e-4, 0.0))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase; uniform vec3 uTip; uniform float uAo; uniform float uBack; uniform float uLowSun;
      varying float vH; varying float vShade; varying float vAcross;
      void main() {
        vec3 col = mix(uBase, uTip, vH) * vShade;
        // Quick_Grass (MIT): ambient occlusion by height, dark at the foot of a dense lawn, none at the tip
        float ao = mix(mix(1.0, 0.25, uAo), 1.0, vH * vH);
        // the low Sun through the blades (translucence): a warm gain at the tips, more on the blades across the light
        float back = uBack * uLowSun * vH * vH * (0.4 + 0.6 * vAcross);
        col = col * ao + uTip * vec3(1.0, 0.85, 0.55) * back * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export class GrassLayer implements CustomLayerInterface {
  readonly id = 'three:grass';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private lawn?: THREE.Mesh;
  private kerb?: THREE.Mesh;
  private time = { value: 0 };
  private grow = { value: 0 };
  /** The Sun's local direction and its low share (core/grass.ts lowSunShare), set by map/three-layers.ts setGrass. */
  private sun = { value: new THREE.Vector3(0, 0, 1) };
  private lowSun = { value: 0 };
  private still = prefersReducedMotion();
  private look: GrassLook;
  private built = '';
  /** The blades' sphere in local metres (around the polygons' centre), to skip the layer off-frame. */
  private sphere = { r: 0, z: 0 };

  constructor(look: GrassLook) { this.look = look; }

  setSun(dir: [number, number, number], lowSunShare: number) { this.sun.value.set(dir[0], dir[1], dir[2]); this.lowSun.value = lowSunShare; this.map?.triggerRepaint(); }

  setLook(look: GrassLook) { const again = JSON.stringify(look) !== JSON.stringify(this.look); this.look = look; if (again) { this.built = ''; void this.build(); } }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl;
    this.renderer = sharedMapRenderer(map, gl);
    void this.build();
  }

  onRemove() {
    // The lawn and the kerb let go too, and all three taken off the scene (a re-add built new ones
    // next to the old, which stayed drawn and held)
    for (const x of [this.mesh, this.lawn, this.kerb]) if (x) { this.scene.remove(x); x.geometry.dispose(); (x.material as THREE.Material).dispose(); }
    releaseSharedRenderer(this.gl);
    // built again when added again (a new style): before, `built` kept the source and the grass never came back
    this.mesh = undefined; this.lawn = undefined; this.kerb = undefined; this.renderer = undefined; this.gl = undefined; this.map = undefined; this.built = '';
  }

  private async build() {
    const m = this.map, look = this.look;
    if (!m || !look.src || this.built === look.src) return;
    this.built = look.src;
    const gj = await fetch(dataUrl(look.src)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!gj || this.map !== m || this.look.src !== look.src) return;
    const geoms = (gj.features ?? []).map((f: { geometry: { type: string; coordinates: unknown } }) => f.geometry).filter(Boolean);
    const lnglat: number[][][][] = geoms.flatMap((g: { type: string; coordinates: unknown }) => (g.type === 'Polygon' ? [g.coordinates as number[][][]] : g.type === 'MultiPolygon' ? (g.coordinates as number[][][][]) : []));
    if (!lnglat.length) return;
    const ring0 = lnglat[0][0], c = ring0.reduce((a, p) => [a[0] + p[0] / ring0.length, a[1] + p[1] / ring0.length], [0, 0]);
    const toLocal = localFrame({ lng: c[0], lat: c[1] }, this.origin);
    const polys = lnglat.map((poly) => poly.map((ring) => ring.map(([x, y]) => toLocal(x, y) as number[])));
    const feet = bladeFeet(polys, look.spacing, look.max, BLADE_INSET);
    const ground = m.queryTerrainElevation?.([c[0], c[1]]) ?? 0;
    // Every foot at its own ground (a 4 m grid of samples), not the
    // centre's: on the slope half the blades stood under the relief.
    const kx = 111320 * Math.cos((c[1] * Math.PI) / 180), cell = 4, zs = new Map<string, number>();
    const zAt = (x: number, y: number) => {
      const i = Math.round(x / cell), j = Math.round(y / cell), key = `${i},${j}`;
      let z = zs.get(key);
      if (z === undefined) { z = m.queryTerrainElevation?.([c[0] + (i * cell) / kx, c[1] + (j * cell) / 110540]) ?? ground; zs.set(key, z); }
      return z;
    };
    this.sphere = { r: feet.reduce((a, [x, y]) => Math.max(a, Math.hypot(x, y)), 0) + look.height, z: ground + look.height / 2 };
    const g = bladeGeometry();
    const foot = new Float32Array(feet.length * 3), rnd = new Float32Array(feet.length * 4), room = new Float32Array(feet.length);
    feet.forEach(([x, y, rm], i) => {
      foot.set([x, y, zAt(x, y)], i * 3); room[i] = rm;
      const k = Math.round(x * 10), l = Math.round(y * 10);
      rnd.set([hash01(k, l), hash01(l + 11, k), hash01(k + 23, l + 5), hash01(l + 37, k + 3)], i * 4);
    });
    g.setAttribute('foot', new THREE.InstancedBufferAttribute(foot, 3));
    g.setAttribute('rnd', new THREE.InstancedBufferAttribute(rnd, 4));
    g.setAttribute('room', new THREE.InstancedBufferAttribute(room, 1));
    g.instanceCount = feet.length;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
    this.mesh = new THREE.Mesh(g, grassMaterial(look, this.time, this.grow, this.sun, this.lowSun));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    // the lawn under the blades: 2 m cells inside the polygon, each corner on its own ground, in the blades' base colour
    // (the basemap's car park pattern no longer shows through at any zoom): the cells on the outline clipped to
    // it (core/grass.ts lawnCells), so the lawn ends on the outline, and a light grey kerb along it (KERB)
    if (this.lawn) { this.scene.remove(this.lawn); this.lawn.geometry.dispose(); (this.lawn.material as THREE.Material).dispose(); }
    if (this.kerb) { this.scene.remove(this.kerb); this.kerb.geometry.dispose(); (this.kerb.material as THREE.Material).dispose(); }
    const pos: number[] = [], step = 2, lift = 0.12;
    const v = (x: number, y: number, dz = 0) => [x, y, zAt(x, y) + lift + dz];
    for (const poly of polys) {
      const { quads, edges } = lawnCells(poly, step);
      for (const [x, y] of quads) { const a = v(x, y), b = v(x + step, y), cc = v(x + step, y + step), d = v(x, y + step); pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); }
      for (const piece of edges) {
        let tris: number[][] = [];
        try { tris = THREE.ShapeUtils.triangulateShape(piece.map(([x, y]) => new THREE.Vector2(x, y)), []); } catch { tris = []; }
        for (const t of tris) for (const k of t) pos.push(...v(piece[k][0], piece[k][1]));
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    this.lawn = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(look.base, THREE.SRGBColorSpace), side: THREE.DoubleSide, transparent: true, opacity: 1 }));
    this.lawn.frustumCulled = false; this.lawn.renderOrder = -1;
    this.scene.add(this.lawn);
    const kp: number[] = [];
    for (const poly of polys) for (const [a, b, c2, d] of kerbRibbon(poly)) { const A = v(a[0], a[1], 0.03), B = v(b[0], b[1], 0.03), C = v(c2[0], c2[1], 0.03), D = v(d[0], d[1], 0.03); kp.push(...A, ...B, ...C, ...A, ...C, ...D); }
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(kp), 3));
    this.kerb = new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(KERB.color, THREE.SRGBColorSpace), side: THREE.DoubleSide, transparent: true, opacity: 1 }));
    this.kerb.frustumCulled = false;
    this.scene.add(this.kerb);
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.grow.value = parkGrowNow()?.hero ?? 0;
    if (this.lawn) (this.lawn.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.grow.value);
    if (this.kerb) (this.kerb.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.grow.value);
    if (this.grow.value <= 0.001) return;
    const r = this.renderer;
    // The whole park off the frame: no draw, and no frames asked for the wind
    const vp = setLayerCamera(this.camera, args, this.origin).elements, cv = r.domElement;
    const vw = cv.clientWidth || cv.width, vh = cv.clientHeight || cv.height;
    if (!grassInFrame(vp, this.sphere, vw, vh)) return;
    const blades = this.sphere.r <= 0 || grassBladesShown(screenSpan(vp, 0, 0, this.sphere.z, this.sphere.r, vw, vh).px);
    this.mesh.visible = blades;
    this.time.value = this.still ? 0 : animSeconds();
    if (!this.still && blades) nextFrame(this.map);
    gpuTime(this.gl, this.id, () => drawLayer(r, this.scene, this.camera, args, this.origin));
  }
}
