// The sea of sound as a cloud of particles: soft sprites over the city in the street noise layer's colours at the same
// dB, thin and low over the quiet neighbourhoods, dense and high over the loud streets, no single particle showing.
// What it draws is decided in core/sound-particles.ts (which cells, how many, what shows at an hour, the night to day
// animation, the field that moves them); this file only draws it.
//
// What was wrong before, and what holds now ("not finished, and not everywhere"):
//  - the particles were counted per 50 m block: a quiet block held ONE sprite of 20-38 m (a gaussian of about 6 m)
//    somewhere in its 50 m, so most of the quiet city was dots with bare ground between them, and at night 7 % of
//    the cells still at 50 dB or more had no sprite at all (shown by rank, a lone sprite waited for half the level):
//    now every 25 m cell of the grid holds a covering particle about three cells wide that shows whenever the cell
//    is at or over the floor (core/sound-particles.test.ts counts it on the real grid: 100 % at every hour);
//  - they were GL points: a point whose centre leaves the screen is dropped whole (a band of cloud missing along the
//    edges), its size is capped by the driver (the cloud thinned close up) and was measured along the map's east axis
//    (smaller as the map turned): now they are instanced quads sized in metres in clip space, any size, any bearing;
//  - the sprite's gaussian was cut at its rim and far sprites shrank to bright 1 px dots: now the falloff reaches zero
//    at the rim and a sprite under 2 px stays 2 px wide and dims instead;
//  - they were drawn in the grid's order: now far to near for the view's bearing (eight fixed orders), so the alpha
//    blending piles near over far. Plain alpha blending, as before: a pile thickens towards its own colour, never white.
//
// Cost (Cluj-Napoca, 101,003 cells): 160,000 particles (core SOUND_PARTICLE_CAP; ~294,000 uncapped), ONE draw call
// (one instanced quad, 640,000 vertices), 5.1 MB of instance data. The vertex shader runs the level, the ramp and the
// field (about 50 lattice hashes) per vertex; the fragment shader is one exp. Not measured here (written with no GPU
// at hand): the estimate is 1-3 ms on a desktop GPU for the whole city at zoom 13.8 (sprites of ~20-40 px, about
// 70-260 Mpx of blended fill), several times that on an integrated one. The far-to-near order is re-sent only when
// the bearing crosses into another of the eight directions (a counting sort, ~5 ms once per direction, then cached).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { keyShift, VOLUME_STOPS, type NoiseGrid, type NoiseVolumeLook, type SoundAnim } from '../core/noise-volume';
import { animProgress, animShift, buildParticles, drawOrder, FIELD_GLSL, FLOOR_FADE_DB, nextBucket, planParticles, RANK_FADE, SOUND_FLOOR_DB, type ParticleBuffers } from '../core/sound-particles';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';

const VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iLevel; attribute vec2 iMeta;
uniform float uBase; uniform float uPerDb; uniform float uShift; uniform float uTime; uniform float uDrift; uniform float uSize; uniform float uCover;
uniform float uMin; uniform float uMax; uniform float uOpacity; uniform vec2 uK; uniform float uHalfWidth;
uniform float uStopDb[6]; uniform vec3 uStopRgb[6];
varying vec2 vQ; varying vec4 vColour;
${FIELD_GLSL}
void main() {
  vQ = position.xy;
  float db = 10.0 * log(pow(10.0, (iLevel.x + uShift) / 10.0) + pow(10.0, iLevel.y / 10.0)) / log(10.0);
  float rank = iMeta.x, u = iPos.z;
  float share = clamp((db - ${SOUND_FLOOR_DB.toFixed(1)}) / max(iLevel.z - ${SOUND_FLOOR_DB.toFixed(1)}, 0.001), 0.0, 1.0);
  float vis = smoothstep(uMin - ${FLOOR_FADE_DB.toFixed(2)}, uMin, db) * step(db, uMax) * (rank <= 0.0 ? 1.0 : smoothstep(rank - ${RANK_FADE}, rank + ${RANK_FADE}, share));
  if (vis <= 0.002) { vColour = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float lvl = clamp((db - ${SOUND_FLOOR_DB.toFixed(1)}) / 30.0, 0.0, 1.0);
  vec3 move = sMotion(iPos.xy, u, db, uTime, uDrift);
  // The height is the level alone: uPerDb metres per dB over uBase, the particle at its share u of it.
  float h = max(0.0, db - uBase) * uPerDb;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(iPos.xy + move.xy, 2.0 + u * h * move.z, 1.0);
  // Metres across: the covering particle wide enough to melt into its neighbours, the stacked ones larger where
  // louder and smaller near the top (wisps). In clip space a metre is uK whatever the depth, so the size on screen
  // falls with the distance by the projection itself.
  float size = rank <= 0.0 ? uCover : uSize * (0.6 + 0.4 * lvl) * (1.0 - 0.45 * u);
  float px = size * uK.x * uHalfWidth / max(c.w, 0.000001);
  float grow = max(1.0, 2.0 / max(px, 0.0001));
  c.xy += position.xy * 0.5 * size * grow * uK;
  gl_Position = c;
  vec3 col = uStopRgb[0];
  for (int i = 1; i < 6; i++) col = mix(col, uStopRgb[i], clamp((db - uStopDb[i - 1]) / (uStopDb[i] - uStopDb[i - 1]), 0.0, 1.0));
  vColour = vec4(col, uOpacity * vis * (0.35 + 0.65 * lvl) * (1.0 - 0.35 * u) / (grow * grow));
}`;

const FRAG = /* glsl */ `
uniform float uSoft;
varying vec2 vQ; varying vec4 vColour;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 >= 1.0 || vColour.a <= 0.0) discard;
  // A gaussian that reaches zero at the rim (no ring where sprites pile up), eased once more by (1 - r2).
  float rim = exp(-uSoft);
  float f = (exp(-r2 * uSoft) - rim) / (1.0 - rim) * (1.0 - r2);
  gl_FragColor = vec4(vColour.rgb, vColour.a * f);
}`;

/** A number in [0, 1) from an integer (a small integer hash: the same everywhere). */
export function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export class SoundFogLayer implements CustomLayerInterface {
  readonly id = 'three:noise-volume';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private off?: () => void;
  private reduced = prefersReducedMotion();
  private uniforms = {
    uBase: { value: 48 }, uPerDb: { value: 3 }, uShift: { value: 0 }, uTime: { value: 0 }, uDrift: { value: 1 }, uSize: { value: 64 }, uCover: { value: 80 },
    uK: { value: new THREE.Vector2(1, 1) }, uHalfWidth: { value: 640 },
    uMin: { value: 50 }, uMax: { value: 95 }, uOpacity: { value: 0.2 }, uSoft: { value: 3.2 },
    uStopDb: { value: VOLUME_STOPS.map(([d]) => d) }, uStopRgb: { value: VOLUME_STOPS.map(([, c]) => new THREE.Color(c)) },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending });
  private grid: NoiseGrid;
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;
  /** The particles in the grid's frame and in the layer's local metres (x, y), before any ordering. */
  private parts?: ParticleBuffers;
  private local?: Float32Array;
  private orders = new Map<number, Uint32Array>();
  private bucket: number | null = null;
  /** The night to day animation and the clip second it started at. */
  private anim: SoundAnim | null = null;
  private animKey = '';
  private animStart = 0;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, dark: boolean, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look, dark);
  }

  setLook(look: NoiseVolumeLook, dark: boolean) {
    const rebuild = this.look.perDb !== look.perDb;
    this.look = look;
    this.uniforms.uBase.value = look.base; this.uniforms.uPerDb.value = look.metresPerDb; this.uniforms.uOpacity.value = look.opacity; this.uniforms.uSize.value = look.size; this.uniforms.uSoft.value = Math.max(0.5, look.softness);
    // The covering particle: never narrower than about three cells, or the 25 m grid shows as a pattern of blobs.
    this.uniforms.uCover.value = Math.max(look.size * 1.25, this.grid.cell * 3);
    this.uniforms.uDrift.value = this.reduced ? 0 : 1;
    // Plain alpha blending on both themes: piled sprites thicken towards their own colour, not towards white.
    void dark;
    // The animation starts when a step first asks for it (or asks for another one), on the clip clock.
    const anim = look.anim ?? null, key = anim ? `${anim.from}|${anim.to}|${anim.seconds}` : '';
    if (key !== this.animKey) { this.animKey = key; this.animStart = animSeconds(); }
    this.anim = anim;
    if (rebuild && this.map) this.build();
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
    const apply = (r: [number, number]) => { this.uniforms.uMin.value = r[0]; this.uniforms.uMax.value = r[1]; map.triggerRepaint(); };
    apply(volumeRange());
    this.off = onVolumeRange(apply);
  }

  onRemove() { this.off?.(); this.mesh?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** One quad, instanced once per particle of the plan (every cell of the grid, thinned evenly to the cap). */
  private build() {
    const g = this.grid;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    const toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    const b = buildParticles(g, planParticles(g, this.look)), n = b.count;
    const local = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { const [x, y] = toLocal(g.origin[0] + b.x[k] / g.kx, g.origin[1] + b.y[k] / g.ky); local[k * 2] = x; local[k * 2 + 1] = y; }
    this.parts = b; this.local = local; this.orders.clear(); this.bucket = null;
    const geom = new THREE.InstancedBufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geom.setIndex([0, 1, 2, 0, 2, 3]);
    geom.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    geom.setAttribute('iLevel', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    geom.setAttribute('iMeta', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
    geom.instanceCount = n;
    this.mesh = new THREE.Mesh(geom, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
  }

  /** The instances written far to near for the view's bearing; only when the bearing enters another direction. */
  private sortFor(bearing: number) {
    const b = this.parts, local = this.local, geom = this.mesh?.geometry;
    if (!b || !local || !geom) return;
    const bucket = nextBucket(bearing, this.bucket);
    if (bucket === this.bucket) return;
    this.bucket = bucket;
    let order = this.orders.get(bucket);
    if (!order) { order = drawOrder(b, bucket, this.grid.cell); this.orders.set(bucket, order); }
    const pos = geom.getAttribute('iPos') as THREE.InstancedBufferAttribute, level = geom.getAttribute('iLevel') as THREE.InstancedBufferAttribute, meta = geom.getAttribute('iMeta') as THREE.InstancedBufferAttribute;
    const p = pos.array as Float32Array, l = level.array as Float32Array, m = meta.array as Float32Array;
    for (let at = 0; at < order.length; at++) {
      const k = order[at];
      p[at * 3] = local[k * 2]; p[at * 3 + 1] = local[k * 2 + 1]; p[at * 3 + 2] = b.u[k];
      l[at * 3] = b.road[k]; l[at * 3 + 1] = b.other[k]; l[at * 3 + 2] = b.top[k];
      m[at * 2] = b.rank[k]; m[at * 2 + 1] = b.seed[k];
    }
    pos.needsUpdate = true; level.needsUpdate = true; meta.needsUpdate = true;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const now = animSeconds();
    if (this.anim) {
      // Night to day: from the profile at the first hour to the profile at the last, over the step's seconds.
      this.uniforms.uShift.value = animShift(this.anim, animProgress(now - this.animStart, this.anim.seconds, this.reduced));
    } else {
      const hour = this.hourOf();
      this.uniforms.uShift.value = hour === null ? 0 : keyShift(hour);
    }
    this.uniforms.uTime.value = this.reduced ? 0 : now;
    this.sortFor(this.map.getBearing());
    // Clip units per metre across the screen: the first row of the matrix (clip x) without its part along the view
    // (the fourth row, clip w), so an off-centre projection (the map's padding) does not count; the same for any
    // bearing and pitch. Down the screen it is that times the frame's aspect, so a sprite is round.
    const e = setLayerCamera(this.camera, args, this.origin).elements;
    const wn = Math.hypot(e[3], e[7], e[11]) || 1, along = (e[0] * e[3] + e[4] * e[7] + e[8] * e[11]) / wn;
    const kx = Math.hypot(e[0] - (along * e[3]) / wn, e[4] - (along * e[7]) / wn, e[8] - (along * e[11]) / wn);
    this.uniforms.uK.value.set(kx, (kx * gl.drawingBufferWidth) / Math.max(1, gl.drawingBufferHeight));
    this.uniforms.uHalfWidth.value = gl.drawingBufferWidth / 2;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.reduced) this.map.triggerRepaint();
  }
}
