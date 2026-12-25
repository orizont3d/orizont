// Realistic small greenery for the window planters and the roof gardens: the city trees' foliage
// (three/ez-trees-layer.ts) reused at shrub size. Each plant is a cluster of crossed alpha-tested leaf cards with the
// ez-tree leaf texture, the cards' normals bent outward from the cluster's centre (a crown reads round, not as flat
// cards), a fake occlusion low in the cluster (aAo), and a small wind sway in the vertex shader on the clip's clock
// (animSeconds: the export frame's time while exporting, never the wall clock). A small library of shrub variants
// (round box shrub, tall grass, trailing creeper, flowering) and of roof trees (round, columnar, spreading; a short
// trunk under card clusters), each at two levels of detail. Pure geometry from fixed seeds: the same variant every
// time. Drawn as InstancedMesh, one draw per variant and LOD.
import * as THREE from 'three';
import { animSeconds } from '../core/anim-clock';
import { leafTexture } from './ez-trees-layer';

export type ShrubKind = 'box' | 'grass' | 'creeper' | 'flowering';
export const SHRUB_KINDS: ShrubKind[] = ['box', 'grass', 'creeper', 'flowering'];
export type RoofTreeKind = 'round' | 'columnar' | 'spreading';
export const ROOF_TREE_KINDS: RoofTreeKind[] = ['round', 'columnar', 'spreading'];
export type Lod = 'near' | 'far';

/** The light fresh green the leaves lean towards (species.ts LIGHT_LEAF) and the flowering shrub's blossom. */
export const FRESH_GREEN = '#9ccf5a';
export const BLOSSOM = '#f2b8cf';

// mulberry32: a small seeded generator, so a variant's cards are the same on every run
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A 0..1 hash of three integers (per instance choices: variant, turn, scale, tint). */
export function seed01(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A planter bush's variant by its seed (0..1): round box shrubs most, then flowering, then tall grass. The trails
 *  and the climbers are always the creeper. */
export function shrubVariant(seed: number, role: 'bush' | 'trail' | 'climber' = 'bush'): ShrubKind {
  if (role !== 'bush') return 'creeper';
  const s = ((seed % 1) + 1) % 1;
  return s < 0.45 ? 'box' : s < 0.75 ? 'flowering' : 'grass';
}
/** A roof tree's variant by its seed (0..1). */
export function roofTreeVariant(seed: number): RoofTreeKind {
  const s = ((seed % 1) + 1) % 1;
  return s < 0.45 ? 'round' : s < 0.75 ? 'spreading' : 'columnar';
}

/** Per instance: a turn (radians), a scale (0.75..1.25) and a tint (0..1 towards the fresh green), all by the seed. */
export function instanceJitter(a: number, b: number, c: number) {
  return { turn: seed01(a, b, c + 1) * Math.PI * 2, scale: 0.75 + 0.5 * seed01(a, b, c + 2), tint: seed01(a, b, c + 3) };
}

interface Card { c: [number, number, number]; yaw: number; tilt: number; w: number; h: number; flower: number }

/** The cards as one geometry: each card two crossed quads, the normals bent outward from `centre`, the occlusion
 *  `ao(z)`, the sway's weight `bend(z)`, a part (0 trunk, 1 leaves) and the blossom flag. */
function cardsGeometry(cards: Card[], centre: (c: [number, number, number]) => [number, number, number], ao: (z: number) => number, bend: (z: number) => number): Geo {
  const g = new Geo();
  for (const k of cards) {
    const o = centre(k.c);
    for (const turn of [0, Math.PI / 2]) {
      const a = k.yaw + turn, ux = Math.cos(a), uy = Math.sin(a);
      // the card's up, tilted about its own across axis
      const ct = Math.cos(k.tilt), st = Math.sin(k.tilt);
      const vx = st * uy, vy = -st * ux, vz = ct;
      const fn: [number, number, number] = [uy * ct, -ux * ct, -st];
      const corner = (sx: number, sy: number): [number, number, number] => [k.c[0] + ux * sx * k.w / 2 + vx * sy * k.h / 2, k.c[1] + uy * sx * k.w / 2 + vy * sy * k.h / 2, k.c[2] + vz * sy * k.h / 2];
      const ps = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const base = g.count;
      ps.forEach((p, i) => {
        // bent outward: mostly away from the cluster's centre, a little of the card's own facing
        const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2] + 0.15], l = Math.hypot(d[0], d[1], d[2]) || 1;
        const n = [d[0] / l * 0.8 + fn[0] * 0.2, d[1] / l * 0.8 + fn[1] * 0.2, d[2] / l * 0.8 + fn[2] * 0.2 + 0.1], nl = Math.hypot(n[0], n[1], n[2]) || 1;
        g.push(p, [n[0] / nl, n[1] / nl, n[2] / nl], uv[i] as [number, number], ao(p[2]), bend(p[2]), 1, k.flower);
      });
      g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return g;
}

/** A small growable buffer of the attributes every foliage geometry carries. */
class Geo {
  pos: number[] = []; nrm: number[] = []; uv: number[] = []; ao: number[] = []; bend: number[] = []; part: number[] = []; flower: number[] = []; idx: number[] = [];
  get count() { return this.pos.length / 3; }
  push(p: [number, number, number], n: [number, number, number], uv: [number, number], ao: number, bend: number, part: number, flower: number) {
    this.pos.push(...p); this.nrm.push(...n); this.uv.push(...uv); this.ao.push(ao); this.bend.push(bend); this.part.push(part); this.flower.push(flower);
  }
  add(o: Geo) { const b = this.count; for (const k of ['pos', 'nrm', 'uv', 'ao', 'bend', 'part', 'flower'] as const) this[k].push(...o[k]); this.idx.push(...o.idx.map((i) => i + b)); return this; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aAo', new THREE.Float32BufferAttribute(this.ao, 1));
    g.setAttribute('aBend', new THREE.Float32BufferAttribute(this.bend, 1));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('aFlower', new THREE.Float32BufferAttribute(this.flower, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** A point in the unit ball, squashed by (sx, sy, sz). */
const inBall = (r: () => number, sx: number, sy: number, sz: number): [number, number, number] => {
  for (;;) { const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1; if (x * x + y * y + z * z <= 1) return [x * sx, y * sy, z * sz]; }
};

/** A planter shrub in the unit box (x, y, z from -1 to 1, as the icosahedron it replaces), its foot at z = -1. */
export function shrubGeometry(kind: ShrubKind, lod: Lod = 'near'): THREE.BufferGeometry {
  return fitUnit(shrubCards(kind, lod));
}
/** Scaled about the centre, per axis, so no card leaves the unit box (the planter's piece box: never into the wall). */
function fitUnit(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeBoundingBox();
  const b = g.boundingBox!, k = (lo: number, hi: number) => Math.min(1, 1 / Math.max(Math.abs(lo), Math.abs(hi), 1e-6));
  g.scale(k(b.min.x, b.max.x), k(b.min.y, b.max.y), k(b.min.z, b.max.z));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
function shrubCards(kind: ShrubKind, lod: Lod): THREE.BufferGeometry {
  const r = rng(SHRUB_KINDS.indexOf(kind) * 7919 + 17), few = lod === 'far';
  const cards: Card[] = [];
  const up = (z: number) => clamp01((z + 1) / 2);
  if (kind === 'box' || kind === 'flowering') {
    const n = few ? 5 : 14;
    for (let i = 0; i < n; i++) cards.push({ c: inBall(r, 0.55, 0.55, 0.5), yaw: r() * Math.PI, tilt: (r() - 0.5) * 0.9, w: few ? 1.1 : 0.85, h: few ? 1.1 : 0.85, flower: kind === 'flowering' && r() < 0.35 ? 1 : 0 });
    return cardsGeometry(cards, () => [0, 0, -0.2], (z) => 0.5 + 0.5 * up(z), (z) => up(z) ** 2).build();
  }
  if (kind === 'grass') {
    const n = few ? 4 : 11;
    for (let i = 0; i < n; i++) { const h = 1.3 + 0.6 * r(); cards.push({ c: [(r() - 0.5) * 0.9, (r() - 0.5) * 0.6, -1 + h / 2], yaw: r() * Math.PI, tilt: (r() - 0.5) * 0.5, w: 0.32 + 0.15 * r(), h, flower: 0 }); }
    return cardsGeometry(cards, (c) => [c[0] * 0.5, c[1] * 0.5, -1], (z) => 0.45 + 0.55 * up(z), (z) => up(z) ** 2 * 1.6).build();
  }
  // the creeper: hanging (or climbing) strands, wider at the top, the sway largest at the free end below
  const n = few ? 5 : 13;
  for (let i = 0; i < n; i++) { const z = 0.9 - 1.8 * (i / Math.max(1, n - 1)) + (r() - 0.5) * 0.2, w = 0.55 + 0.45 * up(z); cards.push({ c: [(r() - 0.5) * 0.6, (r() - 0.5) * 0.5, z], yaw: r() * Math.PI, tilt: (r() - 0.5) * 0.6, w: w * (few ? 1.3 : 1), h: few ? 0.75 : 0.5, flower: 0 }); }
  return cardsGeometry(cards, (c) => [0, 0, c[2] + 0.4], (z) => 0.55 + 0.45 * up(z), (z) => (1 - up(z)) ** 2 * 1.4).build();
}

/** A roof tree 1 m high (its foot at 0, its crown ~0.3 m in radius around 0.66 m, as the low-poly tree it replaces):
 *  a short 5-sided trunk (aPart 0) under card clusters (aPart 1). */
export function roofTreeGeometry(kind: RoofTreeKind, lod: Lod = 'near'): THREE.BufferGeometry {
  const r = rng(ROOF_TREE_KINDS.indexOf(kind) * 104729 + 31), few = lod === 'far';
  const trunkTop = kind === 'columnar' ? 0.3 : 0.42;
  const trunk = new THREE.CylinderGeometry(0.03, 0.045, trunkTop, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, trunkTop / 2).toNonIndexed();
  const g = new Geo(), tp = trunk.getAttribute('position'), tn = trunk.getAttribute('normal');
  for (let i = 0; i < tp.count; i++) { g.push([tp.getX(i), tp.getY(i), tp.getZ(i)], [tn.getX(i), tn.getY(i), tn.getZ(i)], [0.5, 0.5], 0.6 + 0.4 * tp.getZ(i) / trunkTop, (tp.getZ(i) / 1) ** 2, 0, 0); g.idx.push(i); }
  trunk.dispose();
  const shape = kind === 'columnar' ? { sx: 0.18, sz: 0.36, cz: 0.62, w: 0.22 } : kind === 'spreading' ? { sx: 0.36, sz: 0.2, cz: 0.7, w: 0.26 } : { sx: 0.27, sz: 0.27, cz: 0.66, w: 0.25 };
  const cards: Card[] = [], n = few ? 6 : 18;
  for (let i = 0; i < n; i++) cards.push({ c: (([x, y, z]) => [x, y, z + shape.cz] as [number, number, number])(inBall(r, shape.sx, shape.sx, shape.sz)), yaw: r() * Math.PI, tilt: (r() - 0.5) * 0.8, w: shape.w * (few ? 1.4 : 1), h: shape.w * (few ? 1.4 : 1), flower: 0 });
  const lo = shape.cz - shape.sz, hi = shape.cz + shape.sz;
  g.add(cardsGeometry(cards, () => [0, 0, shape.cz - 0.05], (z) => 0.5 + 0.5 * clamp01((z - lo) / (hi - lo)), (z) => z * z));
  return g.build();
}

/** The clock of the foliage's wind: the clip's (the export frame's time while exporting), 0 when still. */
export const foliageClock = (still: boolean): number => (still ? 0 : animSeconds());

/** The sway (object space, before the instance's matrix) of a vertex at `p` with weight `bend`, a phase `ph` from the
 *  instance's place, at clip time `t`: the twin of FOLIAGE_SWAY_GLSL, step for step. */
export function foliageSway(p: [number, number, number], bend: number, ph: number, t: number, wind: number): [number, number, number] {
  const s = wind * bend;
  let x = p[0] + s * 0.03 * Math.sin(t * 1.1 + ph), y = p[1] + s * 0.02 * Math.cos(t * 0.9 + ph * 1.3);
  x += s * 0.007 * Math.sin(t * 4.3 + p[2] * 23 + ph); y += s * 0.007 * Math.cos(t * 3.9 + p[0] * 29 + ph);
  return [x, y, p[2]];
}
export const FOLIAGE_SWAY_GLSL = /* glsl */ `
vec3 foliageSway(vec3 p, float bend, float ph, float t, float wind) {
  float s = wind * bend;
  vec3 q = p;
  q.x += s * 0.03 * sin(t * 1.1 + ph);
  q.y += s * 0.02 * cos(t * 0.9 + ph * 1.3);
  q.x += s * 0.007 * sin(t * 4.3 + p.z * 23.0 + ph);
  q.y += s * 0.007 * cos(t * 3.9 + p.x * 29.0 + ph);
  return q;
}`;

/** The ez-tree leaf card's image, shared by every foliage material (a white texel in node, where there is no canvas). */
let leafMap: THREE.Texture | null = null;
export function foliageLeafMap(): THREE.Texture {
  if (!leafMap) {
    if (typeof document !== 'undefined') leafMap = leafTexture();
    else { leafMap = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); leafMap.needsUpdate = true; }
    leafMap.name = 'ez-tree-leaf';
  }
  return leafMap;
}

export interface FoliageUniforms { uTime: { value: number }; uWind: { value: number }; uLift: { value: number }; uBlossom: { value: THREE.Color }; uFresh: { value: THREE.Color } }
export const foliageUniforms = (wind = 1, lift = 0.35): FoliageUniforms => ({
  uTime: { value: 0 }, uWind: { value: wind }, uLift: { value: lift },
  uBlossom: { value: new THREE.Color(BLOSSOM) }, uFresh: { value: new THREE.Color(FRESH_GREEN) },
});

/** The planters' leaf material: Lambert with the ez-tree leaf card, cut at its alpha (0.5), both sides, the colour per
 *  instance (instanceColor), the sway on uTime, the occlusion low in the cluster, a lift towards the fresh green, the
 *  flowering cards towards the blossom. */
export function foliageMaterial(u: FoliageUniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', map: foliageLeafMap(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `uniform float uTime;\nuniform float uWind;\nattribute float aAo;\nattribute float aBend;\nattribute float aFlower;\nvarying float vAo;\nvarying float vFlower;\n${FOLIAGE_SWAY_GLSL}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 ip = vec2(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xy;
      #endif
      transformed = foliageSway(transformed, aBend, dot(ip, vec2(0.13, 0.09)), uTime, uWind);
      vAo = aAo; vFlower = aFlower;`);
    sh.fragmentShader = 'uniform float uLift;\nuniform vec3 uBlossom;\nuniform vec3 uFresh;\nvarying float vAo;\nvarying float vFlower;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, uFresh, 0.25 * uLift);
      diffuseColor.rgb = mix(diffuseColor.rgb, uBlossom, vFlower);
      diffuseColor.rgb *= vAo + (1.0 - vAo) * 0.5 * uLift;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.35 * uLift * vAo;`);
  };
  m.customProgramCacheKey = () => 'foliage-cards-r1';
  return m;
}

/** The planter box: slim, concrete grey, darker towards its foot and where the plants sit (a fake occlusion). */
export const PLANTER_GREYS = ['#77797b', '#8c8e8f', '#5f6264'];
export function planterMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vZ = position.z;');
    sh.fragmentShader = 'varying float vZ;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // the unit box's z from -1 (foot) to 1 (rim): the foot and the soil line darker
      diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-1.0, 0.2, vZ)) * mix(1.0, 0.7, step(0.98, vZ));`);
  };
  m.customProgramCacheKey = () => 'foliage-planter-ao-r1';
  return m;
}

/** The roof trees' shaders (volumes-layer.ts): the trunk and the leaf cards in one geometry (aPart), the leaf card's
 *  alpha cut at 0.5, the sway on uTime, the crown's occlusion, the real sun, the sky's fill, a lift to the fresh green. */
export const ROOF_TREE_VERT = /* glsl */ `
attribute float aPart; attribute float aAo; attribute float aBend;
uniform float uTime; uniform float uWind;
varying vec3 vN; varying vec3 vC; varying float vPart; varying float vAo; varying vec2 vUv;
${FOLIAGE_SWAY_GLSL}
void main() {
  vN = normalize(mat3(instanceMatrix) * normal);
  vC = instanceColor; vPart = aPart; vAo = aAo; vUv = uv;
  vec3 p = foliageSway(position, aBend, dot(instanceMatrix[3].xy, vec2(0.13, 0.09)), uTime, uWind);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`;
export const ROOF_TREE_FRAG = /* glsl */ `
uniform vec3 uSun; uniform vec3 uSunColor; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uNightFloor;
uniform sampler2D uLeaf; uniform float uAlphaTest;
varying vec3 vN; varying vec3 vC; varying float vPart; varying float vAo; varying vec2 vUv;
void main() {
  if (vPart > 0.5 && texture2D(uLeaf, vUv).a < uAlphaTest) discard;
  vec3 n = normalize(vN);
  vec3 leaf = mix(vC, vec3(0.61, 0.81, 0.35), 0.15) * (vAo + (1.0 - vAo) * 0.5); // A lighter inner crown
  vec3 base = mix(vec3(0.30, 0.25, 0.20) * vAo, leaf, vPart);
  vec3 amb = mix(uSkyHorizon, uSkyZenith, 0.5 + 0.5 * n.z) * 0.8 + uNightFloor;
  float lit = vPart > 0.5 ? 0.35 + 0.65 * max(dot(n, uSun), 0.0) : max(dot(n, uSun), 0.0);
  gl_FragColor = vec4(base * (uSunColor * lit * 0.65 + amb), 1.0);
}`;

/** The roof's understorey, in the roof trees'
 *  frame (foot at 0, height 1, x and y from -0.5 to 0.5; scaled per plant by its instance matrix), drawn by the same
 *  shaders: a low shrub (the box shrub's far cards) and a sedum or grass tuft of two cards, one leaning, one almost
 *  flat, so the carpet covers the lawn seen from above too (8 triangles a tuft). */
export function roofShrubGeometry(): THREE.BufferGeometry {
  return shrubGeometry('box', 'far').translate(0, 0, 1).scale(0.5, 0.5, 0.5);
}
export function tuftGeometry(): THREE.BufferGeometry {
  const cards: Card[] = [
    { c: [0, 0, 0.45], yaw: 0.3, tilt: 0.5, w: 0.9, h: 0.9, flower: 0 },
    { c: [0.05, -0.05, 0.2], yaw: 1.9, tilt: 1.3, w: 1, h: 1, flower: 0 },
  ];
  const g = cardsGeometry(cards, () => [0, 0, -0.3], (z) => 0.55 + 0.45 * clamp01(z), (z) => clamp01(z) ** 2).build();
  return fitUnit(g.translate(0, 0, -0.5).scale(2, 2, 2)).translate(0, 0, 1).scale(0.5, 0.5, 0.5);
}
