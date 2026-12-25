// The cells the grid does not hold are not drawn. ("more organic, made of particles", then "like a fog, very small
// and many particles, not big like balls"): the same shape as a fog of fine grains (form 'particles', the default),
// one GL point each, a pixel or two across: each reads the smoothed levels at its own place, so the height is
// continuous; they fill the column, most of them near the surface; more where it is loud, few and faint at the edges;
// all in their level's colour, the 5 dB lines as sparse brighter grains of the same colour. The sheet stays as form
// 'surface'. Then: the sheet's form and height, the matter of the low haze of the steps before (form 'haze', the
// default): the same mesh as a veil in the blanket's band colours (core/sound-blanket.ts BLANKET_BANDS, their edges
// soft and wisped by the noise, so no terraces), thin near the floor and denser on the crests, torn a little by a
// slow value noise that drifts on the clip's clock, no sun (only a faint lift toward the top), no depth written,
// three sheets deep (core HAZE_SHEETS) so it reads as a volume, and a few 1 px grains riding the top sheet.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { keyShift, type NoiseGrid, type SoundAnim } from '../core/noise-volume';
import { soundNow } from '../core/sound-clip';
import { BLANKET_BANDS } from '../core/sound-blanket';
import { ESTIMATE_BANDS } from '../core/sound-legend';
import { animProgress, animShift } from '../core/sound-particles';
import { gridSize, HAZE_SHEETS, LINE_DOT_DB, LINE_DOT_SHARE, PARTICLE_DEPTH, reliefIndex, reliefParticles, reliefRasters, soundReliefNow, soundReliefState, type SoundReliefLook } from '../core/sound-relief';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const VERT = /* glsl */ `
attribute float aRoad; attribute float aOther;
uniform float uShift; uniform float uFloor; uniform float uTop; uniform float uCap; uniform float uHeight; uniform float uRise;
uniform float uTime; uniform float uWave; uniform float uWaveK; uniform float uWaveW;
varying float vDb; varying vec3 vWorld;
void main() {
  float db = 10.0 * log(pow(10.0, (aRoad + uShift) / 10.0) + pow(10.0, aOther / 10.0)) / log(10.0);
  float d = min(db, uCap);
  float h = d <= uFloor ? 0.0 : uRise * uHeight * (d - uFloor) / max(0.001, uTop - uFloor);
  vec3 p = position;
  float s = (sin(uWaveK * (0.8 * p.x + 0.6 * p.y) + uWaveW * uTime) + 0.5 * sin(1.7 * uWaveK * (0.6 * p.y - 0.8 * p.x) - 1.3 * uWaveW * uTime)) / 1.5;
  p.z = h + uWave * smoothstep(0.0, 40.0, h) * s;
  vDb = db; vWorld = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float uOpacity; uniform float uLines; uniform float uRise; uniform float uFloor;
uniform float uBandDb[7]; uniform vec3 uBandRgb[7]; uniform vec3 uLine; uniform vec3 uSun; uniform float uSoftBands; uniform float uSoftLight;
varying float vDb; varying vec3 vWorld;
void main() {
  float shown = smoothstep(uBandDb[0], uBandDb[0] + 2.0, vDb);
  if (shown <= 0.001) discard;
  // The legend's bands, their edges one pixel soft.
  float e = max(max(fwidth(vDb) * 0.75, 0.02), uSoftBands * 0.5);
  vec3 c = uBandRgb[0];
  for (int i = 1; i < 7; i++) c = mix(c, uBandRgb[i], smoothstep(-e, e, vDb - uBandDb[i]));
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float lit = mix(0.62 + 0.5 * max(0.0, dot(n, uSun)), 0.85 + 0.2 * max(0.0, dot(n, uSun)), uSoftLight);
  // A line on every 5 dB from the floor up.
  float k = vDb / 5.0, f = fract(k), w = fwidth(k) * 1.2;
  float line = uLines * (1.0 - smoothstep(0.0, w, min(f, 1.0 - f))) * step(uFloor - 2.5, vDb);
  // The flat sheet before the rise and the fringe under the floor: faint, so the rise is what fills the city.
  float a = uOpacity * shown * mix(0.3, 1.0, uRise) * mix(0.45, 1.0, smoothstep(uFloor - 1.0, uFloor + 2.0, vDb));
  vec3 col = mix(c * lit, uLine, 0.8 * line);
  // The surface may be see-through, its 5 dB lines stay solid
  gl_FragColor = vec4(col, clamp(max(a, line * shown), 0.0, 1.0));
}`;

// The haze: the sheet's vertices (a sheet may be lower or lifted), a veil's fragment.
const HAZE_VERT = /* glsl */ `
attribute float aRoad; attribute float aOther;
uniform float uShift; uniform float uFloor; uniform float uTop; uniform float uCap; uniform float uHeight; uniform float uRise;
uniform float uTime; uniform float uWave; uniform float uWaveK; uniform float uWaveW; uniform float uSheetScale; uniform float uSheetLift;
varying float vDb; varying vec3 vWorld; varying float vTall;
void main() {
  float db = 10.0 * log(pow(10.0, (aRoad + uShift) / 10.0) + pow(10.0, aOther / 10.0)) / log(10.0);
  float d = min(db, uCap);
  float h = d <= uFloor ? 0.0 : uRise * uHeight * (d - uFloor) / max(0.001, uTop - uFloor);
  vec3 p = position;
  float s = (sin(uWaveK * (0.8 * p.x + 0.6 * p.y) + uWaveW * uTime) + 0.5 * sin(1.7 * uWaveK * (0.6 * p.y - 0.8 * p.x) - 1.3 * uWaveW * uTime)) / 1.5;
  float on = smoothstep(0.0, 40.0, h);
  p.z = h * uSheetScale + (uWave * s + uSheetLift) * on + 1.0;
  vDb = db; vWorld = p; vTall = h / max(1.0, uHeight);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const HAZE_FRAG = /* glsl */ `
uniform float uOpacity; uniform float uLines; uniform float uRise; uniform float uFloor; uniform float uTime;
uniform float uHazeDensity; uniform float uHazeNoise; uniform float uSheetAlpha; uniform float uSheetSeed;
uniform vec3 uHazeRgb[8];
varying float vDb; varying vec3 vWorld; varying float vTall;
float hHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float hNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hHash(i), hHash(i + vec2(1.0, 0.0)), f.x), mix(hHash(i + vec2(0.0, 1.0)), hHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  // A slow noise in the ground's metres (three octaves, 260 m the largest), drifting east on the clock; each sheet its own.
  vec2 q = (vWorld.xy + vec2(6.0 * uTime, 2.5 * uTime)) / 260.0 + uSheetSeed;
  float n = 0.5 * hNoise(q) + 0.3 * hNoise(q * 2.3 + 7.1) + 0.2 * hNoise(q * 5.1 + 3.7);
  // The bands' edges wander with it (up to a dB and a half) and are 3 dB soft: colours of the haze, no terraces.
  float db = vDb + uHazeNoise * 3.0 * (n - 0.5);
  vec3 c = uHazeRgb[0];
  for (int i = 1; i < 8; i++) c = mix(c, uHazeRgb[i], smoothstep(-1.5, 1.5, db - (45.0 + 5.0 * float(i))));
  // How much haze: none where the level nears the floor from below, thin at the floor, full 20 dB over it.
  float edge = smoothstep(uFloor - 3.0, uFloor + 2.0, vDb);
  float body = edge * (0.25 + 0.75 * smoothstep(uFloor, uFloor + 20.0, vDb));
  // No sun: only a faint lift toward the top, and a sheet seen along its slope a little thinner (no walls).
  vec3 nrm = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  c *= 0.86 + 0.24 * clamp(vTall, 0.0, 1.0);
  float a = uOpacity * uHazeDensity * uSheetAlpha * body * mix(0.3, 1.0, uRise) * mix(0.72, 1.0, abs(nrm.z)) * (1.0 - uHazeNoise * 0.75 * (1.0 - smoothstep(0.25, 0.75, n)));
  // The 5 dB lines, if asked: faint and soft, in the haze's own colour.
  float k = vDb / 5.0, f = fract(k), w = fwidth(k) * 2.5;
  float line = uLines * (1.0 - smoothstep(0.0, w, min(f, 1.0 - f))) * step(uFloor - 2.5, vDb) * edge;
  if (a + line <= 0.003) discard;
  gl_FragColor = vec4(mix(c, min(c * 1.3, vec3(1.0)), line), clamp(a + 0.22 * line * uOpacity * uSheetAlpha, 0.0, 1.0));
}`;

// The particles: one GL point each, `uPx` device pixels across (a fog of fine grains: "very small
// and many, not big like balls"), a soft gaussian with no rim. Every grain in its level's colour, the lines' dots too
// (white is for lights, never for data).
const P_VERT = /* glsl */ `
attribute vec3 iData;
uniform float uShift; uniform float uFloor; uniform float uTop; uniform float uCap; uniform float uHeight; uniform float uRise;
uniform float uTime; uniform float uWave; uniform float uWaveK; uniform float uWaveW;
uniform float uOpacity; uniform float uLines; uniform float uPx; uniform float uRide; uniform float uGrain;
uniform float uBandDb[7]; uniform vec3 uBandRgb[7];
varying vec4 vColour;
void main() {
  float db = 10.0 * log(pow(10.0, (iData.x + uShift) / 10.0) + pow(10.0, iData.y / 10.0)) / log(10.0);
  // Diffuse edges: nothing under the first band, thin up to the floor.
  float shown = smoothstep(uBandDb[0], uFloor + 2.0, db);
  if (shown <= 0.002 || uOpacity <= 0.0) { vColour = vec4(0.0); gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // A dot of a 5 dB line: one grain in ${Math.round(1 / LINE_DOT_SHARE)} of those within ${LINE_DOT_DB} dB of the line, on the surface at the line's own height
  // (they fade in with the lines; until then those grains are part of the body).
  float near = floor(db / 5.0 + 0.5) * 5.0;
  float dotted = step(0.001, uLines) * step(abs(db - near), ${LINE_DOT_DB.toFixed(2)}) * step(uFloor - 0.5, near) * step(fract(iData.z * 7.31), ${LINE_DOT_SHARE.toFixed(2)}) * (1.0 - uRide);
  float lvl = mix(db, near, dotted);
  float d = min(lvl, uCap);
  float h = d <= uFloor ? 0.0 : uRise * uHeight * (d - uFloor) / max(0.001, uTop - uFloor);
  // (the haze's grains ride its top sheet: uRide)
  float rank = mix(position.z, 0.0, max(dotted, uRide));
  float s = (sin(uWaveK * (0.8 * position.x + 0.6 * position.y) + uWaveW * uTime) + 0.5 * sin(1.7 * uWaveK * (0.6 * position.y - 0.8 * position.x) - 1.3 * uWaveW * uTime)) / 1.5;
  // Each grain bobs a little on its own phase (with the swell: none when it is off, still when the clock is).
  float bob = 0.5 * sin(0.7 * uWaveW * uTime + 6.2831853 * iData.z);
  float z = h * (1.0 - ${PARTICLE_DEPTH.toFixed(2)} * rank * rank) + uWave * smoothstep(0.0, 40.0, h) * (s + bob);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, max(z, 1.0), 1.0);
  // The quad is 1.6 times the grain, for the gaussian's foot; grains differ a little in size.
  gl_PointSize = max(1.0, uPx * 1.6 * (0.8 + 0.4 * iData.z) * mix(1.0, 1.3, dotted));
  vec3 col = uBandRgb[0];
  for (int i = 1; i < 7; i++) col = mix(col, uBandRgb[i], smoothstep(-1.5, 1.5, db - uBandDb[i]));
  // The body deep under the surface a little darker, so the top reads as lit; a line's dot is its band's colour, brighter.
  col *= 1.0 - 0.25 * rank;
  col = mix(col, min(col * 1.35, vec3(1.0)), dotted);
  // One grain is faint; together they are a fog in the relief's shape.
  float a = uOpacity * shown * mix(0.3, 1.0, uRise) * uGrain;
  vColour = vec4(col, mix(a, min(1.0, 2.0 * a) * uLines, dotted));
}`;

const P_FRAG = /* glsl */ `
varying vec4 vColour;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 >= 1.0 || vColour.a <= 0.0) discard;
  gl_FragColor = vec4(vColour.rgb, vColour.a * exp(-3.0 * r2) * (1.0 - r2));
}`;

export class SoundReliefLayer implements CustomLayerInterface {
  readonly id = 'three:sound-relief';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private meshes: (THREE.Mesh | THREE.Points)[] = [];
  private uniforms = {
    uShift: { value: 0 }, uFloor: { value: 50 }, uTop: { value: 75 }, uCap: { value: 85 }, uHeight: { value: 500 }, uRise: { value: 0 },
    uTime: { value: 0 }, uWave: { value: 0 }, uWaveK: { value: 0.012 }, uWaveW: { value: 1.25 }, uOpacity: { value: 0.94 }, uLines: { value: 0 },
    uBandDb: { value: ESTIMATE_BANDS.map(([d]) => d) }, uBandRgb: { value: ESTIMATE_BANDS.map(([, c]) => new THREE.Color(c)) },
    uSoftBands: { value: 0 }, uSoftLight: { value: 0 }, uLine: { value: new THREE.Color('#ffffff') }, uSun: { value: new THREE.Vector3(-0.5, 0.5, 0.707).normalize() },
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: true, side: THREE.DoubleSide });
  /** The particles share the surface's uniforms (the same clock, levels and colours) and add their own. */
  private partU = { ...this.uniforms, uPx: { value: 2 }, uRide: { value: 0 }, uGrain: { value: 0.5 } };
  private partMat = new THREE.ShaderMaterial({ vertexShader: P_VERT, fragmentShader: P_FRAG, uniforms: this.partU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending });
  /** The haze: what its sheets share; each sheet's material adds its own scale, lift, alpha and noise seed. */
  private hazeU = { ...this.uniforms, uHazeDensity: { value: 0.55 }, uHazeNoise: { value: 0.5 }, uHazeRgb: { value: BLANKET_BANDS.map((c) => new THREE.Color(c)) } };
  private hazeMats = HAZE_SHEETS.map((sh, i) => new THREE.ShaderMaterial({ vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG, uniforms: { ...this.hazeU, uSheetScale: { value: sh.scale }, uSheetLift: { value: sh.lift }, uSheetAlpha: { value: sh.alpha }, uSheetSeed: { value: 17.3 * i } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending }));
  private grid: NoiseGrid;
  private centre: [number, number];
  private look: SoundReliefLook;
  private anim: SoundAnim | null = null;
  private hourOf: () => number | null;
  /** The live clock's start (no clip driving): the step's arrival. */
  private t0 = animSeconds();
  private warned = false;

  constructor(grid: NoiseGrid, centre: [number, number], look: SoundReliefLook, dark: boolean, anim: SoundAnim | null, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.look = look; this.hourOf = hourOf;
    this.setLook(look, dark, anim);
  }

  setLook(look: SoundReliefLook, dark: boolean, anim: SoundAnim | null) {
    const rebuild = look.blur !== this.look.blur || look.form !== this.look.form || look.particleDensity !== this.look.particleDensity || look.hazeSparkles !== this.look.hazeSparkles;
    if (JSON.stringify(anim) !== JSON.stringify(this.anim) || look.delay !== this.look.delay || look.seconds !== this.look.seconds) this.t0 = animSeconds();
    this.look = look; this.anim = anim;
    const u = this.uniforms;
    u.uFloor.value = look.floorDb; u.uTop.value = look.topDb; u.uCap.value = look.capDb; u.uHeight.value = look.height; u.uOpacity.value = look.opacity; u.uSoftBands.value = look.softBands; u.uSoftLight.value = look.softLight;
    u.uWave.value = look.wave; u.uWaveK.value = (2 * Math.PI) / Math.max(1, look.waveLength); u.uWaveW.value = (2 * Math.PI) / Math.max(0.1, look.wavePeriod);
    u.uLine.value.set(dark ? '#ffffff' : '#1b2430');
    this.hazeU.uHazeDensity.value = look.hazeDensity; this.hazeU.uHazeNoise.value = Math.min(1, Math.max(0, look.hazeNoise));
    // The haze's grains: 1 px, on its top sheet, faint; the particle form's: the look's size, through the column.
    const haze = look.form === 'haze';
    this.partU.uRide.value = haze ? 1 : 0; this.partU.uGrain.value = haze ? 0.45 : 0.5;
    if (rebuild && this.meshes.length) { this.clear(); this.build(); }
    this.map?.triggerRepaint();
  }

  /** The step came again (the live clock starts over). */
  restart() { this.t0 = animSeconds(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  private clear() { for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); } this.meshes = []; }

  onRemove() { this.clear(); this.mat.dispose(); this.partMat.dispose(); this.hazeMats.forEach((m) => m.dispose()); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** The grid as a mesh in metres around the place's centre; the quads no held cell touches are left out. */
  private build() {
    const g = this.grid, { cols, rows } = gridSize(g);
    if (cols < 2 || rows < 2) return;
    const { road, other, held } = reliefRasters(g, cols, rows, this.look.blur);
    const toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    const add = (m: THREE.Mesh | THREE.Points, order: number) => { m.frustumCulled = false; m.renderOrder = order; this.scene.add(m); this.meshes.push(m); };
    const haze = this.look.form === 'haze';
    const grains = haze ? this.look.hazeSparkles : this.look.form === 'particles' ? this.look.particleDensity : 0;
    if (grains > 0) {
      const p = reliefParticles({ road, other, held }, cols, rows, g.cell, grains), n = p.count;
      const pos = new Float32Array(n * 3), iData = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        const [lx, ly] = toLocal(g.origin[0] + p.x[k] / g.kx, g.origin[1] + p.y[k] / g.ky);
        pos[k * 3] = lx; pos[k * 3 + 1] = ly; pos[k * 3 + 2] = p.rank[k];
        iData[k * 3] = p.road[k]; iData[k * 3 + 1] = p.other[k]; iData[k * 3 + 2] = p.seed[k];
      }
      const points = new THREE.BufferGeometry();
      points.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      points.setAttribute('iData', new THREE.BufferAttribute(iData, 3));
      console.info(`sound relief: ${n} ${haze ? 'grains on the haze' : `particles of ${this.look.particleSize} px (density ${this.look.particleDensity})`}, ${((n * 24) / 1048576).toFixed(1)} MB of vertices`);
      add(new THREE.Points(points, this.partMat), 14);
    }
    if (this.look.form === 'particles') return;
    const pos = new Float32Array(cols * rows * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const [lx, ly] = toLocal(g.origin[0] + ((x + 0.5) * g.cell) / g.kx, g.origin[1] + ((y + 0.5) * g.cell) / g.ky);
      const at = (y * cols + x) * 3; pos[at] = lx; pos[at + 1] = ly;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
    geom.setAttribute('aOther', new THREE.BufferAttribute(other, 1));
    geom.setIndex(new THREE.BufferAttribute(reliefIndex(held, cols, rows), 1));
    // The haze: the same mesh three times (the body, the surface, the veil over it), drawn in that order.
    if (haze) this.hazeMats.forEach((m, i) => add(new THREE.Mesh(geom, m), 10 + i));
    else add(new THREE.Mesh(geom, this.mat), 10);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.meshes.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) { if (!this.warned) { this.warned = true; console.info(`sound relief: not drawn, the globe projection is on (transition ${args.defaultProjectionData.projectionTransition.toFixed(2)})`); } return; }
    // On the clip's clock when a clip drives it (the Play preview and the export), on the browser's from the step's
    // arrival otherwise; under reduced motion the risen sea, its lines on, the swell still.
    const still = prefersReducedMotion() && !exporting();
    const clip = soundReliefNow();
    const live = animSeconds() - this.t0;
    const s = soundReliefState(clip ?? live, this.look, still);
    const u = this.uniforms;
    u.uRise.value = s.rise; u.uLines.value = s.lines; u.uTime.value = s.time;
    if (this.anim) u.uShift.value = animShift(this.anim, soundNow()?.cloudK ?? animProgress(live, this.anim.seconds, still));
    else { const hour = this.hourOf(); u.uShift.value = hour === null ? 0 : keyShift(hour); }
    if (this.look.form !== 'surface') {
      // A grain's size in device pixels: the look's CSS pixels (1 on the haze) times the frame's pixel ratio.
      const w = _gl.drawingBufferWidth;
      this.partU.uPx.value = (this.look.form === 'haze' ? 1 : this.look.particleSize) * (w / Math.max(1, this.map?.getCanvas().clientWidth || w));
    }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (clip === null && !still && !exporting()) this.map?.triggerRepaint();
  }
}
