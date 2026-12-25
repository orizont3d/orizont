// - the land: the countries of data/world-110m.json without Antarctica (threeGeoJson.js + earthLand.js): their lines
//   in 0x8e86c0 (the original at 0.3; here at BORDERS, with the map's own), a point every 5 degrees or less, and their faces with the globe's map;
// - the earthquakes: spark points (spark1.png), additive, red, no depth test, at 0.99 of the radius.
// What is not the original's, and why:
// - the points' size is the honest law of core/quake-pulses.ts (an area, x3.16 per magnitude unit, fixed in time) and
//   each pulses once at its own second of the clip (the original multiplied a radius by the magnitude and by
//   sin(time)); the points' shader is the map's (three/spark-points-layer.ts), so a spark is the same on both;
// - the events behind the planet are hidden unless the look asks for them (`through`);
// - the land faces are triangulated in longitude and latitude and laid on the sphere (the original triangulated
//   the 3D points with poly2tri, which fails on most countries), and carry no normal map (its object-space use of a
//   tangent-space map lit them at random);
// - the camera is given (core/art-globe.ts: the map's own view), not OrbitControls; no labels, no raycaster.
// The original ran on three r136 without color management: the textures and colors are used as they are (no sRGB
// decoding, a linear output) and the lights are multiplied by pi, which is what that version's Phong did.
import * as THREE from 'three';
import { artPosition, densify } from '../core/art-globe';
import { FLAME } from '../core/quake-pulses';
import { SPARK_FLAME_FRAG, SPARK_FRAG, type Spark, type SparkLook } from './spark-points-layer';
import { earthTexture } from '../core/earth-textures';

const ATMOSPHERE_VERT = /* glsl */ `
varying vec3 vNormal;
void main() {
  vNormal = normalize( normalMatrix * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;
const ATMOSPHERE_FRAG = /* glsl */ `
uniform vec3 glowColor; uniform float uStrength;
varying vec3 vNormal;
void main() {
  float intensity = pow( 0.7 - dot( vNormal, vec3( 0.0, 0.0, 1.0 ) ), 4.0 );
  gl_FragColor = vec4( glowColor, 1.0 ) * intensity * uStrength;
}`;

/** The points on the Art globe: the map's formula for the dot, the halo and the ring, on the scene's own camera. */
const QUAKE_VERT = /* glsl */ `
attribute vec4 aSpark; attribute vec4 aColor;
uniform float uTime; uniform float uPx; uniform float uStill; uniform float uPresent;
uniform float uRise; uniform float uFall; uniform float uHalo; uniform float uRing;
uniform vec3 uEye; uniform float uThrough;
varying vec4 vColor; varying float vGlow; varying float vDot; varying float vCore; varying float vRing; varying float vRingA; varying float vHidden;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // behind the horizon of the unit globe as the eye sees it
  vHidden = uThrough > 0.5 || dot(normalize(position), uEye) > 1.0 ? 0.0 : 1.0;
  float still = step(0.5, uStill);
  float rise = max(uRise, 0.001), fall = max(uFall, 0.001);
  float u = uTime - aSpark.y;
  float up = smoothstep(0.0, rise, u);
  float ringOnly = step(1.5, aSpark.w), ringed = step(0.5, aSpark.w);
  vDot = (1.0 - ringOnly) * max(max(still, step(0.5, uPresent)), up);
  float once = (1.0 - aSpark.z) * up * (1.0 - smoothstep(rise, rise + fall, u));
  vGlow = (1.0 - still) * (1.0 - ringOnly) * once;
  float grown = max(still, smoothstep(0.0, rise + fall, u));
  float ringPx = aSpark.x * mix(1.0, uRing, grown);
  float reach = aSpark.x * mix(uHalo, max(uHalo, uRing + 0.6), ringed);
  reach = max(mix(reach, aSpark.x * (uRing + 0.6), ringOnly), 1.0);
  vCore = aSpark.x / reach;
  vRing = mix(-1.0, ringPx / reach, ringed);
  vRingA = ringed * max(still, up);
  vColor = aColor;
  gl_PointSize = 2.0 * reach * uPx;
}`;

/** Flames: the original's quake vertex shader as it is (shaders/quake/vertex.js:
 *  gl_PointSize = (aSize * aMagnitude) * (200.0 / -mvPosition.z)), with main.js's aSize = sin(0.01 * i + time) taken
 *  from the clip's clock. This scene's globe has radius 1 and the map's field of view, so the depth is brought back
 *  to the original's units (uDepth: 5.5 x tan(fov / 2) / tan(22.5 deg): the depth at which the original's camera
 *  shows the globe at this size) and the px to the frame's (uPx: the frame's height over 1080). */
const FLAME_VERT = /* glsl */ `
attribute vec4 aSpark; attribute vec4 aColor;
uniform float uTime; uniform float uPx; uniform float uStill; uniform float uPresent; uniform float uRise; uniform float uFall; uniform float uSpeed; uniform float uDepth; uniform float uPeak; uniform float uSteady; uniform vec2 uView;
uniform vec3 uEye; uniform float uThrough;
varying vec4 vColor; varying float vHidden;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  vHidden = uThrough > 0.5 || dot(normalize(position), uEye) > 1.0 ? 0.0 : 1.0;
  float still = step(0.5, uStill);
  // the flame's life: up over the rise, over its size by uPeak, settled over the fall (never an on/off)
  float u = uTime - aSpark.y, up = smoothstep(0.0, max(uRise, 0.001), u);
  float shown = max(max(still, step(0.5, uPresent)), up) * (1.0 + uPeak * (1.0 - still) * up * (1.0 - smoothstep(uRise, uRise + max(uFall, 0.001), u)));
  // the original's aSize = sin(0.01 * i + time); uSteady brings it toward a steady glow (0 = as it is)
  float aSize = mix(mix(sin(aSpark.z + uSpeed * uTime), 1.0, uSteady), 1.0, still);
  float size = (aSize * aSpark.x) * ( 200.0 / (-mvPosition.z * uDepth) ) * shown * uPx;
  // a sprite of the event's own flame wanders (aSpark.w px; core/quake-pulses.ts flameDrift), so its outline changes
  float ph = aSpark.z, f1 = 2.1 + 1.7 * fract(ph * 0.37), f2 = 2.9 + 1.9 * fract(ph * 0.53);
  vec2 wander = vec2(sin(uTime * f1 + ph * 1.7) * 0.8, 0.55 + 0.6 * sin(uTime * f2 + ph * 2.3)) * aSpark.w * uPx;
  gl_Position.xy += wander * 2.0 / uView * gl_Position.w;
  vColor = aColor;
  gl_PointSize = max(size, 0.0);
  if (size <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

/** The original's sizes, in globe radii (its globe is 5.5 units). */
const GLOBE = 5.5, LAND = (GLOBE + 0.01) / GLOBE, GLOW = 1.15, QUAKES = 0.99;
const ART_VIOLET = 0x8e86c0;
/** The country lines' opacity: the original's is 0.3; raised with the map's own borders (themes/art: the same violet
 *  at 0.65, about 3:1 on black) so the two agree at the hand-over. */
const BORDERS = 0.65;
/** As written in a version without color management: the number is the color the shader gets. */
const raw = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

export interface ArtGlobeAssets { map: THREE.Texture; normal: THREE.Texture; specular: THREE.Texture; spark: THREE.Texture; countries: unknown }

export interface ArtGlobeFrame {
  /** The frame's size, px. */
  w: number; h: number;
  /** The place under the camera, the camera's distance (globe radii), its vertical field (degrees) and its roll (radians, clockwise north). */
  lng: number; lat: number; distance: number; fovDeg: number; roll: number;
  /** The pulses' clock, seconds; null: every point at rest. */
  time: number | null;
  through: boolean; land: boolean; bg: string;
  /** The atmosphere's strength (1 = the original's; 0 = none): taken down as the globe's limb nears the frame's
   *  edges, so the rim is not what the eye catches in the corners when the scene hands over to the map. */
  glow?: number;
}

const load = (url: string) => new Promise<THREE.Texture>((resolve, reject) => new THREE.TextureLoader().load(url, resolve, undefined, () => reject(new Error(`art globe: ${url} did not load`))));

/** The scene's files (public/art-globe, public/textures/spark1.png): four textures and the countries. */
export async function loadArtGlobeAssets(base: string): Promise<ArtGlobeAssets> {
  const [map, normal, specular, spark, countries] = await Promise.all([
    load(`${base}art-globe/BlackMarble_2016_01deg.jpg`), load(`${base}${earthTexture('normal')}`), load(`${base}${earthTexture('specular')}`), load(`${base}textures/spark1.png`),
    fetch(`${base}art-globe/world-110m.json`).then((r) => (r.ok ? r.json() : null)),
  ]);
  // as the original: no color space on the textures
  for (const t of [map, normal, specular]) t.colorSpace = THREE.NoColorSpace;
  return { map, normal, specular, spark, countries };
}

type Feature = { id?: string; geometry?: { type?: string; coordinates?: unknown } };
/** The outer and inner rings of every polygon of the countries, Antarctica left out (the original's exception). */
export function countryPolygons(fc: unknown, except: string[] = ['ATA']): number[][][][] {
  const out: number[][][][] = [];
  for (const f of (fc as { features?: Feature[] } | null)?.features ?? []) {
    if (f.id && except.includes(f.id)) continue;
    const g = f.geometry;
    if (g?.type === 'Polygon') out.push(g.coordinates as number[][][]);
    else if (g?.type === 'MultiPolygon') out.push(...(g.coordinates as number[][][][]));
  }
  return out;
}

/** The land's faces: each polygon triangulated in longitude and latitude, every triangle cut until no side is longer
 *  than `maxDeg`, the points then laid on the sphere (so a face follows the globe and does not sink under it). */
function landFaces(polys: number[][][][], radius: number, maxDeg = 4): { position: Float32Array; uv: Float32Array } {
  const pos: number[] = [], uv: number[] = [];
  const put = (lng: number, lat: number) => { pos.push(...artPosition(lng, lat, radius)); uv.push(lng / 360 + 0.5, lat / 180 + 0.5); };
  for (const poly of polys) {
    const open = (r: number[][]) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);
    const rings = poly.map(open).filter((r) => r.length >= 3);
    if (!rings.length) continue;
    const v2 = (r: number[][]) => r.map((p) => new THREE.Vector2(p[0], p[1]));
    const contour = v2(rings[0]), holes = rings.slice(1).map(v2), all = [...contour, ...holes.flat()];
    let faces: number[][] = [];
    try { faces = THREE.ShapeUtils.triangulateShape(contour, holes); } catch { faces = []; }
    for (const [ia, ib, ic] of faces) {
      const a = all[ia], b = all[ib], c = all[ic];
      const side = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(b.x - c.x), Math.abs(b.y - c.y), Math.abs(c.x - a.x), Math.abs(c.y - a.y));
      const n = Math.max(1, Math.ceil(side / maxDeg));
      const at = (i: number, j: number): [number, number] => { const u = i / n, v = j / n; return [a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        put(...at(i, j)); put(...at(i + 1, j)); put(...at(i, j + 1));
        if (j < n - i - 1) { put(...at(i + 1, j)); put(...at(i + 1, j + 1)); put(...at(i, j + 1)); }
      }
    }
  }
  return { position: new Float32Array(pos), uv: new Float32Array(uv) };
}

export class ArtGlobeScene {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.005, 100);
  private landMesh: THREE.Mesh;
  private quakes: THREE.Points;
  private uniforms = {
    uTime: { value: 0 }, uPx: { value: 1 }, uStill: { value: 0 }, uPresent: { value: 1 }, uRise: { value: 0.25 }, uFall: { value: 0.9 }, uHalo: { value: 2.5 }, uRing: { value: 3 }, uGlow: { value: 0.3 }, uRest: { value: 1 },
    uSpark: { value: null as THREE.Texture | null }, uHasSpark: { value: 1 }, uEye: { value: new THREE.Vector3() }, uThrough: { value: 0 }, uSpeed: { value: FLAME.speed }, uDepth: { value: FLAME.globe }, uPeak: { value: 0 }, uSteady: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) },
  };
  private size: [number, number] = [0, 0];
  private glowStrength = { value: 1 };
  /** Fixed for the scene's life (the scene is rebuilt when the look changes: art-globe-draw.ts keys it on the look). */
  private flames = false;
  private assets: ArtGlobeAssets;

  constructor(assets: ArtGlobeAssets, sparks: Spark[], look: SparkLook) {
    this.assets = assets;
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: false, antialias: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    // Render in the order the objects were added to the scene (the original's own line).
    this.renderer.sortObjects = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.scene.add(new THREE.AmbientLight(raw(0x404040), 3 * Math.PI));
    this.scene.add(new THREE.DirectionalLight(raw(0xffffff), 0.5 * Math.PI));

    // Globe
    const globeGeometry = new THREE.IcosahedronGeometry(1, 32);
    const globeMaterial = new THREE.MeshPhongMaterial({
      map: assets.map, bumpMap: assets.normal, bumpScale: 0.6, specularMap: assets.specular, specular: raw(0x808080), shininess: 1,
      normalMap: assets.normal, normalScale: new THREE.Vector2(6, 6), opacity: 0.5, transparent: true,
    });
    this.scene.add(new THREE.Mesh(globeGeometry, globeMaterial));

    // Atmosphere
    const glow = new THREE.Mesh(globeGeometry.clone(), new THREE.ShaderMaterial({
      uniforms: { glowColor: { value: raw(ART_VIOLET) }, uStrength: this.glowStrength }, vertexShader: ATMOSPHERE_VERT, fragmentShader: ATMOSPHERE_FRAG,
      side: THREE.BackSide, depthWrite: true, blending: THREE.AdditiveBlending, transparent: true,
    }));
    glow.scale.setScalar(GLOW);
    this.scene.add(glow);

    // Countries: the faces, then the lines
    const polys = countryPolygons(assets.countries);
    const faces = landFaces(polys, LAND), faceGeometry = new THREE.BufferGeometry();
    faceGeometry.setAttribute('position', new THREE.BufferAttribute(faces.position, 3));
    faceGeometry.setAttribute('normal', new THREE.BufferAttribute(faces.position.map((v) => v / LAND), 3));
    faceGeometry.setAttribute('uv', new THREE.BufferAttribute(faces.uv, 2));
    this.landMesh = new THREE.Mesh(faceGeometry, new THREE.MeshPhongMaterial({ map: assets.map, shininess: 4, transparent: true, opacity: 1, side: THREE.DoubleSide }));
    this.scene.add(this.landMesh);
    const segments: number[] = [];
    for (const poly of polys) for (const ring of poly) {
      const pts = densify(ring).map((p) => artPosition(p[0], p[1], LAND));
      for (let i = 0; i + 1 < pts.length; i++) segments.push(...pts[i], ...pts[i + 1]);
    }
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segments), 3));
    this.scene.add(new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: raw(ART_VIOLET), opacity: BORDERS, transparent: true })));

    // Earthquakes
    this.uniforms.uSpark.value = assets.spark;
    const flames = !!look.flames;
    const material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: flames ? FLAME_VERT : QUAKE_VERT, fragmentShader: flames ? SPARK_FLAME_FRAG : SPARK_FRAG, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
    this.flames = flames;
    this.quakes = new THREE.Points(new THREE.BufferGeometry(), material);
    this.quakes.frustumCulled = false;
    this.quakes.scale.setScalar(QUAKES);
    this.scene.add(this.quakes);
    this.set(sparks, look);
  }

  /** The points and their look (core/quake-pulses.ts: the schedule, the law of the size). */
  set(sparks: Spark[], look: SparkLook) {
    const n = sparks.length, u = this.uniforms;
    u.uRise.value = look.rise; u.uFall.value = look.fall; u.uHalo.value = Math.max(1, look.halo); u.uRing.value = Math.max(1, look.ring); u.uGlow.value = look.glow; u.uRest.value = look.rest; u.uPresent.value = look.present ? 1 : 0;
    const pos = new Float32Array(n * 3), spark = new Float32Array(n * 4), col = new Float32Array(n * 4);
    u.uSpeed.value = look.flames?.speed ?? FLAME.speed; u.uPeak.value = look.flames?.peak ?? 0; u.uSteady.value = look.flames?.steady ?? 0;
    sparks.forEach((s, i) => { pos.set(artPosition(s.lng, s.lat), i * 3); spark.set(this.flames ? [s.mag ?? 0, s.at, s.phase ?? 0, s.drift ?? 0] : [s.radius, s.at, s.soft ? 1 : 0, s.mark], i * 4); col.set([...s.color, s.alpha], i * 4); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSpark', new THREE.BufferAttribute(spark, 4));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
    this.quakes.geometry.dispose();
    this.quakes.geometry = g;
  }

  /** One frame, drawn into `canvas` (opaque: the look's page color behind the globe). */
  render(f: ArtGlobeFrame): HTMLCanvasElement {
    // a lost context draws nothing: the caller then keeps the map's own globe (art-globe-draw.ts catches this)
    if (this.renderer.getContext().isContextLost()) throw new Error('art globe: the WebGL context was lost');
    const w = Math.max(1, Math.round(f.w)), h = Math.max(1, Math.round(f.h));
    if (this.size[0] !== w || this.size[1] !== h) { this.renderer.setSize(w, h, false); this.size = [w, h]; }
    const cam = this.camera;
    cam.fov = f.fovDeg; cam.aspect = w / h; cam.near = Math.max(0.0005, (f.distance - 1) * 0.5); cam.far = f.distance + 2;
    cam.position.set(...artPosition(f.lng, f.lat, f.distance));
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 0, 0);
    if (f.roll) cam.rotateZ(f.roll);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const u = this.uniforms;
    u.uStill.value = f.time === null ? 1 : 0; u.uTime.value = f.time ?? 0;
    // the flames' px are the original's on a frame 1080 px tall (its perspective is vertical); the dots' the frame's shorter side
    u.uPx.value = this.flames ? h / 1080 : Math.min(w, h) / 1080;
    u.uView.value.set(w, h);
    u.uDepth.value = (FLAME.globe * Math.tan((f.fovDeg * Math.PI) / 360)) / Math.tan((FLAME.fovDeg * Math.PI) / 360);
    // the eye, for the horizon of the unit globe
    u.uEye.value.copy(cam.position);
    u.uThrough.value = f.through ? 1 : 0;
    this.landMesh.visible = f.land;
    this.glowStrength.value = Math.min(1, Math.max(0, f.glow ?? 1));
    this.renderer.setClearColor(raw(parseInt(/^#([0-9a-f]{6})$/i.exec(f.bg)?.[1] ?? '000000', 16)), 1);
    this.renderer.render(this.scene, cam);
    return this.canvas;
  }

  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose()); });
    // the textures are the scene's own (loaded for it, not shared): given back with it
    for (const t of [this.assets.map, this.assets.normal, this.assets.specular, this.assets.spark]) t.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
