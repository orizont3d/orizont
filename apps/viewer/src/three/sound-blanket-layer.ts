// The noise blanket. Close to the streets: a low coloured haze with small bright points twinkling in it. From above:
// one surface that stands as high as the noise, undulating slowly, with the isophones drawn on it every 5 dB. The
// map's zoom alone decides how much of each shows (core/sound-blanket.ts blanketMix: the haze alone from zoom 16.5,
// the surface alone up to 15, a smooth crossfade between), so a zoom out turns the haze into the surface with no cut.
// What it draws is decided in core/sound-blanket.ts and core/sound-particles.ts; this file only draws it.
//
// What is the estimate and what is decoration: the COLOUR (the stepped 5 dB bands of the clip's legend, never a
// smooth ramp; under 50 dB a muted green at low opacity), the COVER (the cells at or over the floor at the hour) and
// the HEIGHT (the surface: metresPerDb per dB over the base; the haze: 3 m to 25 m by the level) come from the cell's
// level, which is the road-class estimate moved by the illustrative hourly profile: not traffic counts, not a
// measurement. The haze's shapes and drift, the surface's undulation and the points' twinkle are decoration. All of
// it runs on the clip clock (animSeconds), nothing random: an export repeats frame for frame. With reduced motion
// the haze and the surface stand still and the points do not twinkle.
//
// Three parts, one draw call each, and a part at zero share is not drawn at all (so at most two of the three large
// ones in a frame, and only during the crossfade):
//  - the surface: the grid as a mesh, one vertex per 25 m cell (the sea's own rasters, three/sound-sea-layer.ts),
//    the band read from the interpolated level per fragment, so the band edges are the isophones;
//  - the haze: the particle cloud of three/sound-fog-layer.ts (instanced quads, a covering particle per cell, drawn
//    far to near, moved by the same curl-of-fBm field), kept low and coloured by the cell's band;
//  - the sparkles: instanced quads of 2 to 4 px, at most 40,000 (core SPARKLE_CAP), more and brighter where louder.
// Plus the ruler at the centre (12 vertices) while the surface shows.
//
// Cost (Cluj-Napoca, 101,003 cells in a 763 x 490 raster; counted on the real grid): the surface is 373,870 vertices
// and 2.24 M indices, the haze 129,843 instanced quads (BLANKET_FOG_CAP 130,000; ~294,000 uncapped; 519,372 vertices,
// 4.2 MB of instance data), the sparkles 39,359 instanced quads (60,135 uncapped; 157,436 vertices, 0.9 MB). No loop in any shader: the band is one array read. The haze's vertex
// shader runs the field (about 50 lattice hashes) per vertex, its fragment shader one exp; the surface's fragment
// shader is two derivatives and a smoothstep; a sparkle is one sin per vertex and about 30 px of fill.
// Not measured here (written with no GPU at hand), an estimate for a desktop GPU: the surface alone (zoom <= 15)
// about 0.5-1 ms (one layer of blended fill over the screen); the haze with the sparkles (zoom >= 16.5) 1-2 ms
// (sprites of 80 m are 130 px and more at that zoom, about 8 deep over the part of the city in view); both during the
// crossfade, 2-3 ms. Several times that on an integrated GPU. The far-to-near order of the haze is re-sent only when
// the bearing enters another of the eight directions (a counting sort, about 5 ms once per direction, then cached).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { columnHeight, keyShift, type NoiseGrid, type NoiseVolumeLook, type SoundAnim } from '../core/noise-volume';
import { animProgress, animShift, buildParticles, drawOrder, FIELD_GLSL, FLOOR_FADE_DB, nextBucket, planParticles, RANK_FADE, SOUND_FLOOR_DB, type ParticleBuffers } from '../core/sound-particles';
import { BAND_GLSL, BLANKET_BANDS, blanketMix, FOG_HIGH, FOG_LOW, planSparkles, sparkleZoomK, SWELL_M, TWINKLE_GLSL } from '../core/sound-blanket';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { localFrame, setLayerCamera, drawLayer } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { seaRasters } from './sound-sea-layer';
import { onVolumeRange, volumeRange } from '../map/noise-volume-data';

/** The most particles the haze draws: every cell's covering particle, then the stacked ones shared by level. */
export const BLANKET_FOG_CAP = 130_000;

const FLOOR = SOUND_FLOOR_DB.toFixed(1);
const DB_GLSL = (road: string, other: string) => `10.0 * log(pow(10.0, (${road} + uShift) / 10.0) + pow(10.0, ${other} / 10.0)) / log(10.0)`;

// The surface. The undulation is core waveSwell (kept at or over the ground).
const WAVE_VERT = /* glsl */ `
attribute float aRoad; attribute float aOther;
uniform float uBase; uniform float uPerDb; uniform float uShift; uniform float uTime; uniform float uSwell;
varying float vDb; varying vec3 vWorld;
void main() {
  float db = ${DB_GLSL('aRoad', 'aOther')};
  float h = max(0.0, db - uBase) * uPerDb;
  vec3 p = position;
  float lvl = clamp((db - uBase) / 30.0, 0.0, 1.0);
  float swell = uSwell * (0.3 + 0.7 * lvl) * (0.6 * sin(0.011 * p.x + 0.013 * p.y + uTime * 0.5) + 0.4 * sin(0.023 * p.x - 0.017 * p.y - uTime * 0.31));
  p.z = h > 0.0 ? max(0.0, h + swell) : 0.0;
  vDb = db; vWorld = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const WAVE_FRAG = /* glsl */ `
uniform float uOpacity; uniform float uBase; uniform float uMin; uniform float uMax; uniform vec3 uEye;
varying float vDb; varying vec3 vWorld;
${BAND_GLSL}
void main() {
  float shown = smoothstep(uBase, uBase + 3.0, vDb) * step(uMin, vDb) * step(vDb, uMax);
  if (shown <= 0.001 || uOpacity <= 0.0) discard;
  vec4 band = bBand(vDb);
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float fres = 1.0 - abs(dot(n, normalize(uEye - vWorld)));
  // Isophones every 5 dB, on the band edges: a thin line, the same width on screen at any distance.
  float k = vDb / 5.0, f = fract(k), w = fwidth(k) * 1.2;
  float iso = 1.0 - smoothstep(0.0, w, min(f, 1.0 - f));
  float dense = clamp((vDb - uBase) / 26.0, 0.2, 1.0);
  float a = uOpacity * shown * (band.a * dense * (0.55 + 0.6 * fres * fres) + 0.55 * iso);
  gl_FragColor = vec4(band.rgb * (1.0 + 0.5 * iso + 0.3 * fres), clamp(a, 0.0, 0.9));
}`;

// The haze: the fog layer's particles, low (the top at FOG_LOW..FOG_HIGH metres by the level), in the band's colour.
const FOG_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iLevel; attribute vec2 iMeta;
uniform float uShift; uniform float uTime; uniform float uDrift; uniform float uSize; uniform float uCover;
uniform float uMin; uniform float uMax; uniform float uOpacity; uniform vec2 uK; uniform float uHalfWidth; uniform float uTopPerDb; uniform float uRise;
varying vec2 vQ; varying vec4 vColour;
${FIELD_GLSL}
${BAND_GLSL}
void main() {
  vQ = position.xy;
  float db = ${DB_GLSL('iLevel.x', 'iLevel.y')};
  float rank = iMeta.x, u = iPos.z;
  float share = clamp((db - ${FLOOR}) / max(iLevel.z - ${FLOOR}, 0.001), 0.0, 1.0);
  float vis = smoothstep(uMin - ${FLOOR_FADE_DB.toFixed(2)}, uMin, db) * step(db, uMax) * (rank <= 0.0 ? 1.0 : smoothstep(rank - ${RANK_FADE}, rank + ${RANK_FADE}, share));
  if (vis <= 0.002 || uOpacity <= 0.0) { vColour = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float lvl = clamp((db - ${FLOOR}) / 30.0, 0.0, 1.0);
  vec3 move = sMotion(iPos.xy, u, db, uTime, uDrift);
  // With uTopPerDb the top follows the relief's rule (metres per
  // dB above 50), grown on the clip clock (uRise)
  float top = uTopPerDb > 0.0 ? ${FOG_LOW.toFixed(1)} + uRise * uTopPerDb * max(db - 50.0, 0.0) : ${FOG_LOW.toFixed(1)} + ${(FOG_HIGH - FOG_LOW).toFixed(1)} * lvl;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(iPos.xy + move.xy, 1.0 + u * top * move.z, 1.0);
  float size = rank <= 0.0 ? uCover : uSize * (0.6 + 0.4 * lvl) * (1.0 - 0.45 * u);
  float px = size * uK.x * uHalfWidth / max(c.w, 0.000001);
  // A sprite near the eye is
  // shrunk to about a third of the width rather than faded out, so the coloured haze stays continuous at street level
  float shrink = min(1.0, 0.35 * uHalfWidth / max(px, 0.0001));
  size *= shrink; px *= shrink;
  float grow = max(1.0, 2.0 / max(px, 0.0001));
  c.xy += position.xy * 0.5 * size * grow * uK;
  gl_Position = c;
  vec4 band = bBand(db);
  // A sprite near the eye is as wide as the screen and washed the frame in one
  // colour; it fades out as it grows past a sixth of the width (the street's fog stays, seen a little farther off).
  float nearFade = 1.0 - smoothstep(0.35 * uHalfWidth, 0.8 * uHalfWidth, px);
  vColour = vec4(band.rgb, nearFade * uOpacity * band.a * vis * (0.45 + 0.45 * lvl) * (1.0 - 0.35 * u) / (grow * grow));
}`;

const FOG_FRAG = /* glsl */ `
uniform float uSoft;
varying vec2 vQ; varying vec4 vColour;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 >= 1.0 || vColour.a <= 0.0) discard;
  float rim = exp(-uSoft);
  float f = (exp(-r2 * uSoft) - rim) / (1.0 - rim) * (1.0 - r2);
  gl_FragColor = vec4(vColour.rgb, vColour.a * f);
}`;

// The sparkles: a quad of a few pixels per point, sized in pixels whatever the distance, in the haze's thickness.
const SPARK_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iData;
uniform float uShift; uniform float uTime; uniform float uStill; uniform float uMin; uniform float uMax; uniform float uOpacity;
uniform vec2 uPx; uniform float uDpr; uniform float uWhite; uniform float uSparkScale; uniform float uTopPerDb; uniform float uRise; uniform float uZoomK; uniform float uGlow; uniform float uGlowSize;
varying vec2 vQ; varying vec4 vColour;
${BAND_GLSL}
${TWINKLE_GLSL}
void main() {
  vQ = position.xy;
  float db = ${DB_GLSL('iData.x', 'iData.y')};
  float vis = smoothstep(uMin - ${FLOOR_FADE_DB.toFixed(2)}, uMin, db) * step(db, uMax);
  if (vis <= 0.002 || uOpacity <= 0.0) { vColour = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float lvl = clamp((db - ${FLOOR}) / 30.0, 0.0, 1.0);
  // With uTopPerDb the top follows the relief's rule (metres per
  // dB above 50), grown on the clip clock (uRise)
  float top = uTopPerDb > 0.0 ? ${FOG_LOW.toFixed(1)} + uRise * uTopPerDb * max(db - 50.0, 0.0) : ${FOG_LOW.toFixed(1)} + ${(FOG_HIGH - FOG_LOW).toFixed(1)} * lvl;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(iPos.xy, 1.5 + iPos.z * top, 1.0);
  // 4 to 8 px across by the level; the quad is 1.5 times
  // that, for the soft rim.
  // Smaller and fainter the farther the camera (uZoomK)
  float size = (4.0 + 4.0 * lvl) * uSparkScale * uZoomK * uDpr * 1.5 * mix(1.0, uGlowSize, uGlow);
  c.xy += position.xy * size * uPx * c.w;
  gl_Position = c;
  float tw = bTwinkle(iData.z, uTime, uStill);
  vColour = vec4(mix(bBand(db).rgb, vec3(1.0), uWhite * (0.5 + 0.5 * tw)), min(1.0, 0.75 * uOpacity * vis * tw * (0.7 + 0.3 * lvl) * mix(0.35, 1.0, uZoomK)));
}`;

const SPARK_FRAG = /* glsl */ `
uniform float uGlow;
varying vec2 vQ; varying vec4 vColour;
void main() {
  float r = length(vQ);
  if (r >= 1.0 || vColour.a <= 0.0) discard;
  // With uGlow the point has no
  // core, only a soft gaussian of light, wider and fainter, on the haze around it
  float point = 1.0 - smoothstep(0.45, 1.0, r);
  float glow = exp(-5.0 * r * r) * (1.0 - r) * 0.35;
  gl_FragColor = vec4(vColour.rgb, vColour.a * mix(point, glow, uGlow));
}`;

const QUAD = () => new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);

export class SoundBlanketLayer implements CustomLayerInterface {
  readonly id = 'three:noise-volume';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private wave?: THREE.Mesh;
  private fog?: THREE.Mesh;
  private sparks?: THREE.Mesh;
  private ruler?: THREE.LineSegments;
  private off?: () => void;
  private reduced = prefersReducedMotion();
  private eyeInv = new THREE.Matrix4();
  private eye4 = new THREE.Vector4();
  // Shared by the three shaders: the roads' shift, the clip second, the slider's range, the band colours.
  private shared = {
    uShift: { value: 0 }, uTime: { value: 0 }, uMin: { value: 50 }, uMax: { value: 95 }, uTopPerDb: { value: 0 }, uRise: { value: 1 },
    uBandRgb: { value: BLANKET_BANDS.map((c) => new THREE.Color(c)) },
  };
  private waveU = { ...this.shared, uBase: { value: 48 }, uPerDb: { value: 3 }, uSwell: { value: 0 }, uOpacity: { value: 0 }, uEye: { value: new THREE.Vector3() } };
  private fogU = { ...this.shared, uDrift: { value: 1 }, uSize: { value: 64 }, uCover: { value: 80 }, uK: { value: new THREE.Vector2(1, 1) }, uHalfWidth: { value: 640 }, uOpacity: { value: 0 }, uSoft: { value: 3.2 } };
  private sparkU = { ...this.shared, uStill: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uWhite: { value: 0.8 }, uSparkScale: { value: 0.5 }, uZoomK: { value: 1 }, uGlow: { value: 0 }, uGlowSize: { value: 6 } };
  // Plain alpha blending for the surface and the haze on both themes: a pile thickens towards its band's colour, so
  // the colour stays the legend's. Only the sparkles add light (on a dark theme).
  private waveMat = new THREE.ShaderMaterial({ vertexShader: WAVE_VERT, fragmentShader: WAVE_FRAG, uniforms: this.waveU, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private fogMat = new THREE.ShaderMaterial({ vertexShader: FOG_VERT, fragmentShader: FOG_FRAG, uniforms: this.fogU, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private sparkMat = new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: this.sparkU, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  private rulerMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false });
  private grid: NoiseGrid;
  private centre: [number, number];
  private hourOf: () => number | null;
  private look: NoiseVolumeLook;
  private toLocal?: (lng: number, lat: number) => [number, number];
  /** The haze's particles in the grid's frame and in the layer's local metres, before any ordering. */
  private parts?: ParticleBuffers;
  private local?: Float32Array;
  private orders = new Map<number, Uint32Array>();
  private bucket: number | null = null;
  /** The night to day animation and the clip second it started at. */
  private anim: SoundAnim | null = null;
  private animKey = '';
  private animStart = 0;
  private riseKey = '';
  private riseStart = 0;

  constructor(grid: NoiseGrid, centre: [number, number], look: NoiseVolumeLook, dark: boolean, hourOf: () => number | null) {
    this.grid = grid; this.centre = centre; this.hourOf = hourOf; this.look = look;
    this.setLook(look, dark);
  }

  setLook(look: NoiseVolumeLook, dark: boolean) {
    const fogAgain = this.look.perDb !== look.perDb, rulerAgain = this.look.base !== look.base || this.look.metresPerDb !== look.metresPerDb;
    this.look = look;
    this.waveU.uBase.value = look.base; this.waveU.uPerDb.value = look.metresPerDb;
    this.waveU.uSwell.value = this.reduced ? 0 : SWELL_M;
    this.fogU.uSize.value = look.size; this.fogU.uSoft.value = Math.max(0.5, look.softness);
    // The covering particle: never narrower than about three cells, or the 25 m grid shows as a pattern of blobs.
    this.fogU.uCover.value = Math.max(look.size * 1.25, this.grid.cell * 3);
    this.fogU.uDrift.value = this.reduced ? 0 : 1;
    this.sparkU.uStill.value = this.reduced ? 1 : 0;
    // On a light theme a point of light does not read: there the sparkles are drawn over, nearer their band's colour.
    this.sparkMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.sparkU.uWhite.value = dark ? 0.4 : 0.25; // Brighter cores, still in their band's colour (on a red haze a red point did not read)
    this.sparkU.uSparkScale.value = look.sparkleScale ?? 0.5;
    this.sparkU.uGlow.value = look.sparkleGlow ? 1 : 0;
    this.sparkU.uGlowSize.value = look.sparkleGlowSize ?? 6;
    this.sparkMat.needsUpdate = true;
    // The animation starts when a step first asks for it (or asks for another one), on the clip clock.
    this.shared.uTopPerDb.value = look.fogPerDb ?? 0;
    const riseKey = `${look.fogPerDb ?? 0}|${look.riseSeconds ?? 0}`;
    if (riseKey !== this.riseKey) { this.riseKey = riseKey; this.riseStart = animSeconds(); }
    const anim = look.anim ?? null, key = anim ? `${anim.from}|${anim.to}|${anim.seconds}` : '';
    if (key !== this.animKey) { this.animKey = key; this.animStart = animSeconds(); }
    this.anim = anim;
    if (this.map) { if (fogAgain) this.buildFog(); if (rulerAgain) this.buildRuler(); }
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.toLocal = localFrame({ lng: this.centre[0], lat: this.centre[1] }, this.origin);
    this.buildWave(); this.buildFog(); this.buildSparkles(); this.buildRuler();
    const apply = (r: [number, number]) => { this.shared.uMin.value = r[0]; this.shared.uMax.value = r[1]; map.triggerRepaint(); };
    apply(volumeRange());
    this.off = onVolumeRange(apply);
  }

  onRemove() {
    this.off?.();
    for (const m of [this.wave, this.fog, this.sparks, this.ruler]) { if (m) { this.scene.remove(m); m.geometry.dispose(); } }
    this.wave = this.fog = this.sparks = undefined; this.ruler = undefined;
    this.waveMat.dispose(); this.fogMat.dispose(); this.sparkMat.dispose(); this.rulerMat.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The surface: a grid mesh, one vertex per 25 m cell, in metres around the place's centre (built once). */
  private buildWave() {
    const g = this.grid, toLocal = this.toLocal!;
    let cols = 0, rows = 0;
    for (let k = 0; k < g.count; k++) { cols = Math.max(cols, g.i[k] + 1); rows = Math.max(rows, g.j[k] + 1); }
    if (cols < 2 || rows < 2) return;
    const { road, other } = seaRasters(g, cols, rows, this.look.base - 6);
    const pos = new Float32Array(cols * rows * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const [lx, ly] = toLocal(g.origin[0] + ((x + 0.5) * g.cell) / g.kx, g.origin[1] + ((y + 0.5) * g.cell) / g.ky);
      const at = (y * cols + x) * 3; pos[at] = lx; pos[at + 1] = ly;
    }
    const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let n = 0;
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1;
      idx[n++] = a; idx[n++] = b; idx[n++] = d; idx[n++] = a; idx[n++] = d; idx[n++] = c;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
    geom.setAttribute('aOther', new THREE.BufferAttribute(other, 1));
    geom.setIndex(new THREE.BufferAttribute(idx, 1));
    this.wave = new THREE.Mesh(geom, this.waveMat);
    this.wave.frustumCulled = false;
    this.wave.renderOrder = 10;
    this.scene.add(this.wave);
  }

  /** The haze: one quad, instanced once per particle of the plan (every cell, thinned evenly to the cap). */
  private buildFog() {
    const g = this.grid, toLocal = this.toLocal!;
    if (this.fog) { this.scene.remove(this.fog); this.fog.geometry.dispose(); this.fog = undefined; }
    const b = buildParticles(g, planParticles(g, this.look, BLANKET_FOG_CAP)), n = b.count;
    const local = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) { const [x, y] = toLocal(g.origin[0] + b.x[k] / g.kx, g.origin[1] + b.y[k] / g.ky); local[k * 2] = x; local[k * 2 + 1] = y; }
    this.parts = b; this.local = local; this.orders.clear(); this.bucket = null;
    const geom = new THREE.InstancedBufferGeometry();
    geom.setAttribute('position', QUAD());
    geom.setIndex([0, 1, 2, 0, 2, 3]);
    geom.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    geom.setAttribute('iLevel', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    geom.setAttribute('iMeta', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
    geom.instanceCount = n;
    this.fog = new THREE.Mesh(geom, this.fogMat);
    this.fog.frustumCulled = false;
    this.fog.renderOrder = 11;
    this.scene.add(this.fog);
  }

  /** The sparkles: one quad, instanced once per point (no order needed: they do not hide each other). */
  private buildSparkles() {
    const g = this.grid, toLocal = this.toLocal!;
    const s = planSparkles(g), n = s.count;
    const pos = new Float32Array(n * 3), data = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const [x, y] = toLocal(g.origin[0] + s.x[k] / g.kx, g.origin[1] + s.y[k] / g.ky);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = s.u[k];
      data[k * 3] = s.road[k]; data[k * 3 + 1] = s.other[k]; data[k * 3 + 2] = s.seed[k];
    }
    const geom = new THREE.InstancedBufferGeometry();
    geom.setAttribute('position', QUAD());
    geom.setIndex([0, 1, 2, 0, 2, 3]);
    geom.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
    geom.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 3));
    geom.instanceCount = n;
    this.sparks = new THREE.Mesh(geom, this.sparkMat);
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 12;
    this.scene.add(this.sparks);
  }

  /** The ruler on the ground at the place's centre, for the surface: up to 90 dB, a tick every 10 dB. */
  private buildRuler() {
    if (this.ruler) { this.scene.remove(this.ruler); this.ruler.geometry.dispose(); }
    const top = columnHeight(90, this.look), pts: number[] = [0, 0, 0, 0, 0, top];
    for (let db = Math.ceil(this.look.base / 10) * 10; db <= 90; db += 10) { const z = columnHeight(db, this.look); pts.push(-15, 0, z, 15, 0, z); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.ruler = new THREE.LineSegments(geo, this.rulerMat);
    this.ruler.frustumCulled = false;
    this.ruler.renderOrder = 10;
    this.scene.add(this.ruler);
  }

  /** The haze's instances written far to near for the view's bearing; only when the bearing enters another direction. */
  private sortFor(bearing: number) {
    const b = this.parts, local = this.local, geom = this.fog?.geometry;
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
    if (!this.renderer || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const now = animSeconds();
    if (this.anim) {
      // Night to day: from the profile at the first hour to the profile at the last, over the step's seconds.
      this.shared.uShift.value = animShift(this.anim, animProgress(now - this.animStart, this.anim.seconds, this.reduced));
    } else {
      const hour = this.hourOf();
      this.shared.uShift.value = hour === null ? 0 : keyShift(hour);
    }
    this.shared.uTime.value = this.reduced ? 0 : now;
    // Haze or surface: the zoom alone decides. A part at zero share is not drawn.
    const rs = this.look.riseSeconds ?? 0, rt = rs > 0 && !this.reduced ? Math.min(1, Math.max(0, (now - this.riseStart) / rs)) : 1;
    this.shared.uRise.value = rt * rt * (3 - 2 * rt);
    this.sparkU.uZoomK.value = sparkleZoomK(this.map.getZoom());
    const mix = this.look.fogOnly ? { fog: 1, wave: 0 } : blanketMix(this.map.getZoom()), opacity = this.look.opacity;
    const fogOn = mix.fog > 0.002, waveOn = mix.wave > 0.002;
    this.waveU.uOpacity.value = opacity * mix.wave; this.fogU.uOpacity.value = opacity * mix.fog; this.sparkU.uOpacity.value = mix.fog;
    this.rulerMat.opacity = 0.4 * mix.wave;
    if (this.wave) this.wave.visible = waveOn;
    if (this.ruler) this.ruler.visible = waveOn;
    if (this.fog) this.fog.visible = fogOn;
    if (this.sparks) this.sparks.visible = fogOn;
    const e = setLayerCamera(this.camera, args, this.origin).elements;
    const w = gl.drawingBufferWidth, h = Math.max(1, gl.drawingBufferHeight);
    if (fogOn) {
      this.sortFor(this.map.getBearing());
      // Clip units per metre across the screen: the first row of the matrix (clip x) without its part along the view
      // (the fourth row, clip w), so an off-centre projection (the map's padding) does not count; the same for any
      // bearing and pitch. Down the screen it is that times the frame's aspect, so a sprite is round.
      const wn = Math.hypot(e[3], e[7], e[11]) || 1, along = (e[0] * e[3] + e[4] * e[7] + e[8] * e[11]) / wn;
      const kx = Math.hypot(e[0] - (along * e[3]) / wn, e[4] - (along * e[7]) / wn, e[8] - (along * e[11]) / wn);
      this.fogU.uK.value.set(kx, (kx * w) / h);
      this.fogU.uHalfWidth.value = w / 2;
      // A sparkle's half quad in clip units per device pixel, and device pixels per CSS pixel.
      this.sparkU.uPx.value.set(1 / w, 1 / h);
      this.sparkU.uDpr.value = w / Math.max(1, this.map.getCanvas().clientWidth || w);
    }
    if (waveOn) {
      // The eye in the layer's metres, for the surface's edge-on brightening.
      this.eyeInv.copy(this.camera.projectionMatrix).invert();
      this.eye4.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
      if (Math.abs(this.eye4.w) > 1e-12) this.waveU.uEye.value.set(this.eye4.x / this.eye4.w, this.eye4.y / this.eye4.w, this.eye4.z / this.eye4.w);
    }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.reduced) this.map.triggerRepaint();
  }
}
