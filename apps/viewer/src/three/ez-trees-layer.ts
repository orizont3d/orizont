// A few variants grown once from fixed seeds, made lighter (fewer sections, fewer and larger leaves, one card per
// leaf), turned z up and brought to a height of 1; then each variant drawn as two instanced meshes (bark, leaves),
// so a layer costs 2 draws per variant whatever the number of trees. The wind sways them in the vertex shader on the
// clip's clock (animSeconds), still under reduced motion; each tree's leaves a shade lighter or darker from a hash
// of its place (per-instance variation in the shader, no per-tree material).
import * as THREE from 'three';
import { drawMirrored, type MirrorSource } from './mirror-source';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import type { PlacedTree, TreeLookBase } from '../core/ez-trees';
import { prefersReducedMotion } from '../core/motion';
import { revealClock, treeSince } from '../core/reveal';
import { nextFrame } from '../map/frame-cap';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { CARD, FULL, TREE_LOD, matrixMoved, screenSpan, tally, treeLevels, type TreeBoxes, type TreeLodLook } from './trees/tree-lod';
import { atlasCell, atlasSize, bakeAtlas, cardGeometry, cardMaterial, halfWidth } from './trees/tree-cards';
import { gpuTime } from './gpu-timer';
import { growArrays, toGeometry, type Detail, type GrownArrays } from './trees/grow';
import { SPECIES, barkColour, leafColour, leafFill, lightenLeaf, LIGHT_LEAF } from './trees/species';
import { fixedLight, hash01, leafLift, variantSeed } from '../core/ez-trees';
import { treeSeason } from '../core/tree-season-dance';
import { SEASON_BARK, SEASON_FRAG_HEAD, SEASON_LEAF, SEASON_VERT, seasonUniforms, writeSeason } from './tree-season-glsl';
export { PRESETS, litePreset } from './trees/grow';
import { releaseSharedRenderer, sharedMapRenderer } from './shared-renderer';
import { bakeTreeThumbs, type ThumbView } from './tree-thumbs';

export interface Variant { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }
const grown = new Map<string, Variant>();
/** F13: a variant grown elsewhere (the worker, three/trees/grow-async.ts) put in the cache, so variant() finds it. */
export function adoptVariant(name: string, seed: number, a: GrownArrays, detail: Detail = 'lite') {
  const key = `${name}|${seed}|${detail}`;
  if (!grown.has(key)) grown.set(key, { bark: toGeometry(a.bark), leaves: toGeometry(a.leaves) });
}
export const hasVariant = (name: string, seed: number, detail: Detail = 'lite') => grown.has(`${name}|${seed}|${detail}`);
/** A variant's two geometries, z up, its foot at 0 and its top at 1 (grown once per preset and seed). */
export function variant(name: string, seed: number, detail: Detail = 'lite'): Variant {
  const key = `${name}|${seed}|${detail}`;
  const has = grown.get(key);
  if (has) return has;
  const a = growArrays(name, seed, detail), bark = toGeometry(a.bark), leaves = toGeometry(a.leaves);
  const v = { bark, leaves };
  grown.set(key, v);
  return v;
}
export const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

/** 17:34: how much a far leaf card's alpha rises per mip level (look.keepLeaves). */
export const LEAF_KEEP = 0.35;
/** A leaf card's image: a few leaves in a fixed pattern, white on clear (tinted by the material). */
export function leafTexture(): THREE.Texture {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d')!; g.fillStyle = '#ffffff';
  const leaves: [number, number, number, number][] = [[0.5, 0.3, 0.0, 0.2], [0.3, 0.5, -0.7, 0.17], [0.7, 0.52, 0.7, 0.17], [0.42, 0.72, -0.3, 0.15], [0.62, 0.75, 0.4, 0.14], [0.5, 0.52, 0.1, 0.16]];
  for (const [x, y, a, r] of leaves) { g.save(); g.translate(x * s, y * s); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r * s * 0.45, r * s, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** The uniforms every tree material of a set shares: the clock and the wind; the scene's sun (local frame: x east,
 *  y north, z up), its colour times its strength, the eye (local metres) and how much light passes the leaves. */
export interface TreeUniforms { uTime: { value: number }; uWind: { value: number }; uSun: { value: THREE.Vector3 }; uSunCol: { value: THREE.Color }; uEye: { value: THREE.Vector3 }; uTransl: { value: number }; uLift: { value: number }; uFill: { value: number }
  /** The season on the clip's clock (core/tree-season-dance.ts), neutral = summer's full trees */
  uLeaf: { value: number }; uBloom: { value: number }; uFresh: { value: number }; uAutumn: { value: number }; uSnow: { value: number } }

/** The sway (and, on the leaves, a flutter) added to a Lambert material, realism: the colour per tree from
 *  instanceColor (species, season, shade; computed once on the CPU), the crown's occlusion (`aAo`, three/trees/grow.ts
 *  crownNormals, after slop-newyork D3, MIT) on the leaves, the light through the leaves when the eye looks
 *  towards the sun (after Quick_Grass back light, MIT), and on the bark fine vertical streaks, with the
 *  dark marks of a birch's white bark (a hash of the bark's own place, no texture). */
function withWind(mat: THREE.MeshLambertMaterial, uniforms: TreeUniforms, leaves: boolean, keep = false) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `uniform float uTime;\nuniform float uWind;\nvarying float vAo;\nvarying vec3 vW;\nvarying vec3 vObj;\nvarying float vLeafH;\nvarying float vUp;\n${leaves ? 'attribute float aAo;\n' : ''}` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 ip = vec2(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xy;
      #endif
      float ph = dot(ip, vec2(0.13, 0.09));
      ${SEASON_VERT}
      float sway = uWind * 0.05 * position.z * position.z;
      transformed.x += sway * sin(uTime * 1.3 + ph);
      transformed.y += sway * 0.6 * cos(uTime * 1.05 + ph * 1.3);
      ${leaves ? 'transformed.xy += uWind * 0.006 * vec2(sin(uTime * 4.1 + position.z * 37.0 + ph), cos(uTime * 3.7 + position.x * 41.0));' : ''}
      vAo = ${leaves ? 'aAo' : '0.72 + 0.28 * clamp(position.z * 4.0, 0.0, 1.0)'};
      vObj = position;
      vec4 wq = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vW = (modelMatrix * wq).xyz;`);
    sh.fragmentShader = `uniform vec3 uSun;\nuniform vec3 uSunCol;\nuniform vec3 uEye;\nuniform float uTransl;\nuniform float uLift;\nuniform float uFill;\nvarying float vAo;\nvarying vec3 vW;\nvarying vec3 vObj;\n${SEASON_FRAG_HEAD}` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${leaves ? `${SEASON_LEAF}
      diffuseColor.rgb *= vAo + (1.0 - vAo) * 0.8 * uLift;${keep ? `
      #ifdef USE_MAP
        // 17:34 (look.keepLeaves): a far leaf card samples a small mip whose alpha is averaged under the cut, and the crown
        // vanishes (a bare stick): the alpha raised with the mip level (after Ben Golus, "Anti-aliased alpha test", 2017)
        vec2 tdx = dFdx(vMapUv * 128.0), tdy = dFdy(vMapUv * 128.0);
        float tlod = 0.5 * log2(max(max(dot(tdx, tdx), dot(tdy, tdy)), 1e-8));
        diffuseColor.a *= 1.0 + max(tlod, 0.0) * ${LEAF_KEEP.toFixed(2)};
      #endif` : ''}` : `
      float ang = atan(vObj.y, vObj.x);
      float st = fract(sin(dot(floor(vec2(ang * 7.0, vObj.z * 90.0)), vec2(12.9898, 78.233))) * 43758.5453);
      float mk = step(0.84, fract(sin(dot(floor(vec2(ang * 3.0, vObj.z * 240.0)), vec2(39.31, 11.77))) * 43758.5453));
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb *= vAo * mix(0.8 + 0.2 * st, 1.0 - 0.8 * mk, step(0.4, lum));
      ${SEASON_BARK}`}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${leaves ? `
      vec3 Vd = normalize(vW - uEye);
      float tr = pow(max(dot(Vd, uSun), 0.0), 3.0) * uTransl * (0.35 + 0.65 * vAo);
      reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * tr;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.8 * uLift * uFill;` : ''}`);
  };
  mat.customProgramCacheKey = () => (leaves ? (keep ? 'ez-leaves-wind-r4-keep' : 'ez-leaves-wind-r4') : 'ez-bark-wind-r3');
}

/** The bark and leaf materials (and the leaf texture) shared by every tree layer with the same colours and wind: the
 *  park and the street rows draw with one pair, one program each, one texture. Counted by reference. */
interface MatSet { bark: THREE.MeshLambertMaterial; leaf: THREE.MeshLambertMaterial; uniforms: TreeUniforms; refs: number }
const matSets = new Map<string, MatSet>();
let sharedLeafMap: { tex: THREE.Texture; refs: number } | null = null;
/** For the tests: live material sets and whether the leaf texture is held. */
export const treeMaterialStats = () => ({ sets: matSets.size, leafTexture: sharedLeafMap ? sharedLeafMap.refs : 0 });
function takeMaterials(look: TreeLookBase, still: boolean): [string, MatSet] {
  // The colours are per tree (instanceColor), so one pair serves every species and colour; only the wind and
  // the leaves' lift (look.lighten, its own uniform) split
  const lift = leafLift(look);
  const keep = !!look.keepLeaves;
  const key = `${still ? 0 : look.wind}|${lift}|${keep ? 1 : 0}`;
  let s = matSets.get(key);
  if (!s) {
    const uniforms: TreeUniforms = { uTime: { value: 0 }, uWind: { value: still ? 0 : look.wind }, uSun: { value: new THREE.Vector3(-0.4, -0.5, 1).normalize() }, uSunCol: { value: new THREE.Color(0, 0, 0) }, uEye: { value: new THREE.Vector3(0, 0, 1e4) }, uTransl: { value: 0 }, uLift: { value: lift }, uFill: { value: 1 }, ...seasonUniforms() };
    const bark = new THREE.MeshLambertMaterial({ color: '#ffffff' }), leaf = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide, alphaTest: 0.5 });
    withWind(bark, uniforms, false); withWind(leaf, uniforms, true, keep);
    if (typeof document !== 'undefined') {
      if (!sharedLeafMap) sharedLeafMap = { tex: leafTexture(), refs: 0 };
      sharedLeafMap.refs++;
      leaf.map = sharedLeafMap.tex;
    }
    s = { bark, leaf, uniforms, refs: 0 };
    matSets.set(key, s);
  }
  s.refs++;
  return [key, s];
}
function dropMaterials(key: string) {
  const s = matSets.get(key);
  if (!s || --s.refs > 0) return;
  matSets.delete(key);
  s.bark.dispose(); s.leaf.dispose();
  if (s.leaf.map && sharedLeafMap && --sharedLeafMap.refs <= 0) { sharedLeafMap.tex.dispose(); sharedLeafMap = null; }
}

const _c2 = new THREE.Color(), _inv = new THREE.Matrix4(), _v4 = new THREE.Vector4();
/** A hex colour's sRGB components (0..1) times a shade. */
const srgb = (hex: string, shade: number): [number, number, number] => { const v = parseInt(hex.replace('#', ''), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((x) => Math.min(1, x * shade)) as [number, number, number]; };
/** Two sRGB hex colours mixed (in sRGB), t 0..1. */
const mixHex = (a: string, b: string, t: number) => { const x = new THREE.Color(a), y = new THREE.Color(b); return '#' + x.lerp(y, Math.max(0, Math.min(1, t))).getHexString(); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();

export class EzTreesLayer implements CustomLayerInterface, MirrorSource {
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly id: string;
  private map?: MLMap;
  private gl?: WebGLRenderingContext | WebGL2RenderingContext;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private still = prefersReducedMotion();
  private group = new THREE.Group();
  /** Per variant, its bark and its leaves (pairs, in the order of look.variants that have trees). */
  private meshes: THREE.InstancedMesh[] = [];
  private trees: PlacedTree[] = [];
  private look: TreeLookBase;
  private lod: TreeLodLook = TREE_LOD;
  private matKey = '';
  private mats!: MatSet;
  private centre: [number, number] = [0, 0];
  /** Every tree in mesh order: its variant slot, x / y / ground / height (F01 boxes), its full matrix. */
  private slot = new Int32Array(0);
  private boxes: TreeBoxes = new Float32Array(0);
  private full = new Float32Array(0);
  private levels = new Uint8Array(0);
  private lastVp = new Float64Array(16).fill(NaN);
  private dirty = true;
  /** The illustrative rows (not `real`) kept in the layer but not drawn and casting no shadow until a step shows them;
   *  a state, never a new layer. */
  private rowsHidden = false;
  setRowsHidden(v: boolean) { if (v === this.rowsHidden) return; this.rowsHidden = v; this.place(); this.dirty = true; this.map?.triggerRepaint(); }
  /** F03: the far trees' cards, the atlas they read, each variant's half-width. */
  private cards?: THREE.InstancedMesh;
  private atlas?: THREE.WebGLRenderTarget;
  private baked = false;
  private hw: number[] = [];
  private grownVariants: Variant[] = [];
  /** Each slot's variant name (the legend's pictures are keyed by it). */
  private slotNames: string[] = [];
  /** Pictures of the variants wanted (ui/tree-thumbs.ts), baked once in prerender; then null. */
  private thumbsWanted: { px: number; keys?: string[]; done?: () => void; view?: ThumbView } | null = null;
  /** F08: whether anything that sways was in the frame last time. */
  private swaying = true;
  private reach = { r: 0, z: 0 };
  private input: PlacedTree[] = [];
  private removed = false;
  /** The share of its height every tree stands at (1 = grown), and the clock's second the rise began (null = not yet drawn). */
  private sinceY = -1;
  private growK = 1;
  private growT0: number | null = null;

  /** The light: 'fixed' as before (a white sun from the south-west, an even blue-white ambient); 'scene' follows the
   *  scene's sun at the clip's clock (sunLight below). */
  private sun = new THREE.DirectionalLight('#ffffff', 1.0);
  private ambient = new THREE.AmbientLight('#dfe6ff', 0.85);
  private hemi = new THREE.HemisphereLight('#bcd3ee', '#5b5142', 0);
  /** Per tree in mesh order: its leaf and bark colours (linear), and the card's shade against its variant's bake. */
  private leafRGB = new Float32Array(0);
  private barkRGB = new Float32Array(0);
  /** Per variant slot: the colours its card picture was baked with (sRGB hex). */
  private bakeCol: { leaf: string; bark: string }[] = [];
  private sunKey = '';
  private bakedSun = '';
  private clock?: { latest: (m: MLMap) => { place: unknown; time?: string }; sunAt: (p: never, t?: string) => { azimuth: number; altitude: number } };

  constructor(id: string, trees: PlacedTree[], look: TreeLookBase, lod: TreeLodLook = TREE_LOD) {
    this.id = id; this.look = look;
    this.sun.position.set(-0.4, -0.5, 1);
    this.applyFixedLight();
    this.scene.add(this.sun, this.ambient, this.hemi, this.group);
    this.set(trees, look, lod);
  }

  /** Realism: the scene's sun (degrees: azimuth from north clockwise, altitude) as this layer's light. Low suns
   *  warm (golden hour), the sky's light from above and the ground's bounce from below (hemisphere), the sun under the
   *  horizon leaving the sky's light only. Lambert in three >= r155 divides by pi, hence the strengths. */
  sunLight(azimuth: number, altitude: number) {
    const az = (azimuth * Math.PI) / 180, al = (Math.max(-2, altitude) * Math.PI) / 180;
    const d = new THREE.Vector3(Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)).normalize();
    const up = Math.max(0, Math.min(1, (altitude + 1) / 6)), warm = Math.max(0, Math.min(1, (altitude - 2) / 30));
    this.sun.position.copy(d);
    this.sun.color.set('#ff9d55').lerp(_c.set('#fff2dc'), warm);
    this.sun.intensity = 2.9 * up;
    this.ambient.intensity = 0;
    this.hemi.intensity = 0.5 + 1.2 * Math.max(0, Math.min(1, (altitude + 6) / 30));
    this.hemi.color.set('#9fb4d6').lerp(_c.set('#c4d8f0'), warm);
    const u = this.mats.uniforms;
    u.uSun.value.copy(d);
    u.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    u.uTransl.value = 0.55;
    this.fill = leafFill(altitude); u.uFill.value = this.fill;
  }
  /** The fixed light (core/ez-trees.ts fixedLight, neutral white and stronger when the look asks). */
  private applyFixedLight() {
    const L = fixedLight(this.look);
    this.sun.position.set(...L.dir); this.sun.color.set(L.sunColor); this.sun.intensity = L.sun;
    this.ambient.color.set(L.ambientColor); this.ambient.intensity = L.ambient; this.hemi.intensity = 0;
  }
  /** Asks for a picture of each variant (or of `keys`), `px` tall, baked once with this layer's
   *  renderer, materials and light at the next prerender (three/tree-thumbs.ts); `done` when they are in. */
  wantThumbs(px: number, keys?: string[], done?: () => void, view?: ThumbView) { this.thumbsWanted = { px, keys, done, view }; this.map?.triggerRepaint(); }
  /** The leaves' sky fill by the sun's altitude (species.ts leafFill), kept per layer (the uniforms are shared). */
  private fill = 1;

  set(trees: PlacedTree[], look: TreeLookBase, lod: TreeLodLook = TREE_LOD) {
    this.trees = trees; this.input = trees; this.look = look; this.lod = lod;
    this.regrow();
    if (look.light !== 'scene') { this.applyFixedLight(); this.sunKey = ''; }
    const [key, mats] = takeMaterials(look, this.still);
    if (this.matKey) dropMaterials(this.matKey);
    this.matKey = key; this.mats = mats;
    for (const m of this.meshes) { this.group.remove(m); m.dispose(); }
    this.meshes = []; this.grownVariants = []; this.hw = []; this.slotNames = [];
    this.dropCards();
    const n = trees.length;
    this.leafRGB = new Float32Array(n * 3); this.barkRGB = new Float32Array(n * 3); this.bakeCol = [];
    this.slot = new Int32Array(n); this.boxes = new Float32Array(n * 4); this.full = new Float32Array(n * 16); this.levels = new Uint8Array(n).fill(255);
    if (!n) return;
    this.centre = [trees.reduce((s, t) => s + t.lng, 0) / n, trees.reduce((s, t) => s + t.lat, 0) / n];
    const toLocal = localFrame(this.centre, this.origin);
    let i = 0;
    look.variants.forEach((name, vi) => {
      const mine = trees.filter((t) => t.variant === vi);
      if (!mine.length) return;
      const v = variant(name, variantSeed(look, vi), look.detail ?? 'lite'), s = this.grownVariants.length;
      this.grownVariants.push(v); this.slotNames.push(name); this.hw.push(halfWidth(v.bark, v.leaves));
      const bark = new THREE.InstancedMesh(v.bark, mats.bark, mine.length), leaves = new THREE.InstancedMesh(v.leaves, mats.leaf, mine.length);
      bark.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 3), 3);
      leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mine.length * 3), 3);
      bark.userData.trees = mine;
      for (const m of [bark, leaves]) { m.frustumCulled = false; this.group.add(m); this.meshes.push(m); }
      const sp = SPECIES[name];
      this.bakeCol.push(sp ? { leaf: mixHex(mixHex(sp.summer, sp.autumn, look.autumn ?? 0), LIGHT_LEAF, look.lighten ?? 0), bark: sp.bark } : { leaf: mixHex(look.leaf, LIGHT_LEAF, look.lighten ?? 0), bark: look.bark });
      for (const t of mine) {
        const [x, y] = toLocal(t.lng, t.lat); this.slot[i] = s; this.boxes.set([x, y, 0, t.h], i * 4);
        // the shade by the place (the near leaves' and the card's), the season's spread by another hash of
        // it 0 every tree its species' exact color
        const k = Math.max(0, Math.min(1, look.spread ?? 1));
        const shade = 1 + k * (0.36 * fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) - 0.18), h = 0.5 + k * (hash01(Math.round(x * 10), Math.round(y * 10), look.seed + 11) - 0.5);
        // The look's `lighten` on every tree's own leaf colour too (the card's tint is this over the bake's, so
        // a lighten on the bake alone cancelled out, and the near trees never had it)
        const lift = Math.min(1, (look.lighten ?? 0) + ((t as PlacedTree).real === 'canopy' ? (look as { estimated?: number }).estimated ?? 0 : 0));
        const rowLeaf = !(t as PlacedTree).real ? (look as { rowLeaf?: string }).rowLeaf : undefined;
        const lc = rowLeaf ? srgb(rowLeaf, shade) : lightenLeaf(sp ? leafColour(sp, look.autumn ?? 0, h, shade) : srgb(look.leaf, shade), lift), bc = sp ? barkColour(sp, shade) : srgb(look.bark, 1);
        _c.setRGB(lc[0], lc[1], lc[2], THREE.SRGBColorSpace); this.leafRGB.set([_c.r, _c.g, _c.b], i * 3);
        _c.setRGB(bc[0], bc[1], bc[2], THREE.SRGBColorSpace); this.barkRGB.set([_c.r, _c.g, _c.b], i * 3);
        i++;
      }
    });
    this.trees = this.meshes.filter((_, k) => k % 2 === 0).flatMap((m) => m.userData.trees as PlacedTree[]);
    if (lod.enabled) {
      const g = cardGeometry();
      g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      this.cards = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), n);
      this.cards.frustumCulled = false; this.cards.count = 0;
      this.group.add(this.cards);
    }
    this.ground();
  }

  /** The trees' matrices with the ground under each (again once the terrain is in). */
  /** Trees whose ground the terrain had no tile for yet (stood at 0 m, under
   *  the relief); grounded again every few frames until there are none (settled waits for it). */
  private missing = 0;
  private frames = 0;
  /** Groundings in a row that found no new height (tiles that will not come, off screen): it stops trying after 6. */
  private tries = 0;
  private hadTerrain = false;
  private checkN = 0;
  private onIdle = () => { if (this.missing > 0 && this.tries < 6) this.ground(); };
  private ground = () => {
    const m = this.map;
    const terrain = !!m?.getTerrain?.();
    let missing = 0;
    // A tree whose ground tile is not in yet kept its ground at 0 m, under a terrain at ~340 m, and stayed buried once
    // the tries ran out. Now it keeps its last ground, else the median of the grounds found this pass (the place's
    // level), until its own tile comes.
    const qs = this.trees.map((t) => m?.queryTerrainElevation?.([t.lng, t.lat]));
    this.trees.forEach((t, k) => {
      const q = qs[k];
      if (terrain && (q === null || q === undefined)) missing++;
      const kept = this.boxes[k * 4 + 2] - (t.z ?? 0);
      // No guessed ground; a tree whose tile is not in yet keeps its last ground, else is not drawn (height 0) until
      // its own tile comes (the place's median lifted the river's banks)
      const unknown = terrain && typeof q !== 'number' && !(kept > 0);
      const g = (typeof q === 'number' ? q : terrain ? (kept > 0 ? kept : 0) : 0) + (t.z ?? 0);
      this.boxes[k * 4 + 2] = g;
      // A tree by a dated building waits for it: in once the building has risen and taken its colour (36 years on the clock), over 14
      const sn = treeSince.length ? treeSince.find((s) => Math.abs(s.lng - t.lng) < 2e-5 && Math.abs(s.lat - t.lat) < 2e-5) : undefined;
      const sk = sn ? Math.max(0, Math.min(1, (revealClock.year - sn.year - 36) / 14)) : 1;
      const hk = unknown ? 1e-4 : Math.max(1e-4, t.h * this.growK * sk * sk * (3 - 2 * sk));
      _m.compose(_p.set(this.boxes[k * 4], this.boxes[k * 4 + 1], g), _q.setFromAxisAngle(_z, t.rot), _s.set(hk, hk, hk));
      _m.toArray(this.full, k * 16);
    });
    this.dirty = true;
    // the layer's sphere (F08): around its centre (local 0, 0), out to its farthest crown
    let r = 0, z = 0;
    for (let k = 0; k < this.trees.length; k++) { r = Math.max(r, Math.hypot(this.boxes[k * 4], this.boxes[k * 4 + 1]) + this.boxes[k * 4 + 3]); z += (this.boxes[k * 4 + 2] + this.boxes[k * 4 + 3] / 2) / this.trees.length; }
    this.reach = { r, z };
    const was = this.missing;
    this.missing = m ? missing : this.trees.length;
    this.tries = this.missing > 0 && this.missing >= was ? this.tries + 1 : 0;
    this.place();
    m?.triggerRepaint();
  };

  /** The rise starts again from the ground at the next drawn frame (a new set of trees, a step shown again). */
  regrow() { const on = (this.look.grow ?? 0) > 0 && !this.still; this.growK = on ? GROW_FROM : 1; this.growT0 = null; }
  /** The share of the height at `now` seconds on the clip's clock (growShare), the matrices written again when it changed; true while still rising. */
  private growFrame(now: number): boolean {
    const secs = this.look.grow ?? 0;
    if (!(secs > 0) || this.still || (this.growK >= 1 && this.growT0 !== null)) return false;
    if (this.growT0 === null) this.growT0 = now;
    const k = growShare(now - this.growT0, secs);
    if (k !== this.growK) {
      this.growK = k;
      this.trees.forEach((t, i) => { const hk = t.h * k; _m.compose(_p.set(this.boxes[i * 4], this.boxes[i * 4 + 1], this.boxes[i * 4 + 2]), _q.setFromAxisAngle(_z, t.rot), _s.set(hk, hk, hk)); _m.toArray(this.full, i * 16); });
      this.dirty = true;
      if (!this.lod.enabled) this.place();
    }
    return k < 1;
  }

  /** The instances written from the levels: the full trees into their variant's pair, the cards into one mesh. */
  private place() {
    const counts = new Array(this.meshes.length / 2).fill(0);
    let c = 0;
    const cell = this.cards?.geometry.getAttribute('aCell') as THREE.InstancedBufferAttribute | undefined;
    const nv = this.hw.length;
    for (let k = 0; k < this.trees.length; k++) {
      if (this.rowsHidden && !(this.trees[k] as PlacedTree).real) continue;
      const lv = this.lod.enabled ? this.levels[k] : FULL, s = this.slot[k];
      if (lv === FULL) {
        const j = counts[s]++;
        (this.meshes[2 * s].instanceMatrix.array as Float32Array).set(this.full.subarray(k * 16, k * 16 + 16), j * 16);
        (this.meshes[2 * s + 1].instanceMatrix.array as Float32Array).set(this.full.subarray(k * 16, k * 16 + 16), j * 16);
        (this.meshes[2 * s].instanceColor!.array as Float32Array).set(this.barkRGB.subarray(k * 3, k * 3 + 3), j * 3);
        (this.meshes[2 * s + 1].instanceColor!.array as Float32Array).set(this.leafRGB.subarray(k * 3, k * 3 + 3), j * 3);
      } else if (lv === CARD && this.cards && cell) {
        const t = this.trees[k], h = t.h, w = 2 * this.hw[s] * h;
        _m.compose(_p.set(this.boxes[k * 4], this.boxes[k * 4 + 1], this.boxes[k * 4 + 2]), _q.setFromAxisAngle(_z, t.rot), _s.set(w, w, h));
        this.cards.setMatrixAt(c, _m);
        const a = atlasCell(s, nv);
        cell.setXYZW(c, a.u, a.v, a.w, a.h);
        // the tree's own leaf colour over the colour its variant's picture was baked with (species, season, shade)
        _c2.set(this.bakeCol[s].leaf);
        this.cards.setColorAt(c, _c.setRGB(this.leafRGB[k * 3] / Math.max(1e-3, _c2.r), this.leafRGB[k * 3 + 1] / Math.max(1e-3, _c2.g), this.leafRGB[k * 3 + 2] / Math.max(1e-3, _c2.b)));
        c++;
      }
    }
    for (let s = 0; s < counts.length; s++) {
      for (const mesh of [this.meshes[2 * s], this.meshes[2 * s + 1]]) { mesh.count = counts[s]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    }
    if (this.cards) { this.cards.count = c; this.cards.instanceMatrix.needsUpdate = true; if (this.cards.instanceColor) this.cards.instanceColor.needsUpdate = true; if (cell) cell.needsUpdate = true; }
  }

  /** F01 / F02: the levels for this frame's matrix (only when it moved or the trees changed); true when they changed. */
  lodFrame(vp: ArrayLike<number>, viewW: number, viewH: number): boolean {
    if (!this.lod.enabled || !this.trees.length) return false;
    if (!this.dirty && !matrixMoved(vp, this.lastVp)) return false;
    for (let i = 0; i < 16; i++) this.lastVp[i] = vp[i];
    this.dirty = false;
    treeLevels(vp, this.boxes, viewW, viewH, this.lod, this.levels);
    this.place();
    const t = tally(this.levels, this.trees.length);
    this.swaying = t.full > 0;
    return true;
  }

  /** For the sun's shadows (W2): the full trees' instanced meshes (bark, leaves; this frame's instances) and
   *  the matrix from their local metres to MapLibre's world (the layer's origin). A shadow pass draws them with
   *  castShadow on, the leaves cut at alphaTest 0.5 with the leaf texture (leafMap). Nothing here draws a shadow. */
  /** Each tree as a round caster for the Sun's shadows on the ground (map/sun-shadows.ts): its foot,
   *  its height and its crown's half width (the variant's, times the height). */
  roundCasters() { return this.trees.flatMap((t, k) => (this.rowsHidden && !(t as PlacedTree).real ? [] : [{ lng: t.lng, lat: t.lat, height: t.h, radius: (this.hw[this.slot[k]] ?? 0.3) * t.h }])); }
  shadowCasters() { return { meshes: this.meshes.filter((m) => m.count > 0), origin: this.origin, leafMap: this.mats?.leaf.map ?? null }; }

  /** Draw calls and triangles of everything drawn (with the LOD, of this frame's levels). */
  stats() {
    const tri = this.meshes.reduce((s, m) => s + triangles(m.geometry) * m.count, 0) + (this.cards ? triangles(this.cards.geometry) * this.cards.count : 0);
    const draws = this.meshes.filter((m) => m.count > 0).length + (this.cards && this.cards.count > 0 ? 1 : 0);
    return { trees: this.trees.length, draws, triangles: tri, ...(this.lod.enabled ? tally(this.levels, this.trees.length) : { full: this.trees.length, card: 0, none: 0 }) };
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.gl = gl; this.renderer = sharedMapRenderer(map, gl);
    // added again after a removal (a new style): everything onRemove let go made anew from the same trees
    if (this.removed) { this.removed = false; this.set(this.input, this.look, this.lod); }
    this.tries = 0;
    map.on('terrain', this.ground); map.on('idle', this.onIdle); this.ground();
    // The scene's clock and sun, loaded here (not at the module's top: the tests import this file alone)
    if (this.look.light === 'scene' && !this.clock) void Promise.all([import('../map/three-layers'), import('../map/atmosphere')]).then(([l, a]) => { this.clock = { latest: l.latest as never, sunAt: a.sunAt as never }; this.sunKey = ''; map.triggerRepaint(); }).catch(() => undefined);
    this.prewarm();
  }

  /** F14: the shaders compiled before the first draw (off the main thread where the browser can), the layer drawing
   *  only once they are ready, so the step's first frame with trees does not stall; an export never waits. */
  private ready = false;
  prewarm(r: Pick<THREE.WebGLRenderer, 'compileAsync'> | undefined = this.renderer): Promise<void> {
    this.ready = false;
    const done = () => { this.ready = true; this.map?.triggerRepaint(); };
    if (!r?.compileAsync) { done(); return Promise.resolve(); }
    return r.compileAsync(this.scene, this.camera).then(done, done);
  }
  /** Whether this frame draws: always in an export, else once the shaders are in. */
  drawsNow = () => this.ready || exporting();
  /** On the map, its shaders in and every tree on the ground (map/trees-ready.ts: the step's clock waits). */
  settled = () => !!this.map && !this.removed && (this.ready || exporting()) && (this.missing === 0 || this.tries >= 6);
  /** The same trees drawn into the water's mirror by the reflection layer, with the frame's matrix reflected in
   *  the water's plane (three/mirror-source.ts). */
  drawMirror(renderer: THREE.WebGLRenderer, vpMirror: THREE.Matrix4) {
    if (!this.meshes.length) return;
    drawMirrored(renderer, this.scene, this.mirrorCamera, vpMirror, this.origin);
  }
  private mirrorCamera = new THREE.Camera();

  onRemove() {
    this.map?.off('terrain', this.ground); this.map?.off('idle', this.onIdle);
    for (const m of this.meshes) m.dispose();
    this.dropCards();
    if (this.matKey) { dropMaterials(this.matKey); this.matKey = ''; }
    releaseSharedRenderer(this.gl);
    this.renderer = undefined; this.gl = undefined; this.removed = true;
  }
  private dropCards() {
    if (this.cards) { this.group.remove(this.cards); this.cards.geometry.dispose(); (this.cards.material as THREE.Material).dispose(); this.cards.dispose(); this.cards = undefined; }
    this.atlas?.dispose(); this.atlas = undefined; this.baked = false;
  }

  /** The scene's sun when the clock moved (a new time string), and the eye in this layer's metres every frame
   *  (the shared uniforms are written by each layer just before it draws). The eye: the point the frame's matrix sends
   *  to w = 0 on the view axis, inverse(VP) x (0, 0, 1, 0). */
  private frameLight(args: CustomRenderMethodInput) {
    const u = this.mats.uniforms;
    if (this.look.light !== 'scene') {
      // the fixed light (as before), every frame: a set shared with a 'scene' layer must not keep its sun
      if (this.sunKey !== 'fixed') { this.sunKey = 'fixed'; this.applyFixedLight(); }
      u.uTransl.value = 0; u.uFill.value = 1; return;
    }
    if (this.clock && this.map) {
      const l = this.clock.latest(this.map), key = l.time ?? 'now';
      if (key !== this.sunKey) { const s = this.clock.sunAt(l.place as never, l.time); this.sunLight(s.azimuth, s.altitude); this.sunKey = key; }
      else { u.uSun.value.copy(this.sun.position).normalize(); u.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity); u.uTransl.value = 0.55; }
      u.uFill.value = this.fill;
    }
    const vp = setLayerCamera(this.camera, args, this.origin);
    _v4.set(0, 0, 1, 0).applyMatrix4(_inv.copy(vp).invert());
    if (Math.abs(_v4.w) > 1e-12) u.uEye.value.set(_v4.x / _v4.w, _v4.y / _v4.w, _v4.z / _v4.w);
    else u.uEye.value.set(0, 0, 1e5);
    // the far trees' pictures baked again when the sun moved more than ~3 degrees since the last bake
    const sk = `${Math.round(this.sun.position.x * 20)}|${Math.round(this.sun.position.y * 20)}|${Math.round(this.sun.position.z * 20)}`;
    if (this.baked && this.bakedSun && sk !== this.bakedSun) this.baked = false;
  }

  /** F03: the atlas drawn once, in MapLibre's offscreen pass, the first time cards are needed. */
  prerender() {
    const r = this.renderer;
    if (r && this.thumbsWanted && this.grownVariants.length && (this.ready || exporting())) this.bakeThumbs(r);
    if (!r || !this.cards || this.baked || !this.grownVariants.length) return;
    const { width, height } = atlasSize(this.grownVariants.length);
    this.atlas?.dispose();
    this.atlas = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    r.resetState();
    bakeAtlas(r, this.atlas, this.grownVariants.map((v, i) => ({ ...v, hw: this.hw[i], leaf: this.bakeCol[i]?.leaf, barkCol: this.bakeCol[i]?.bark })), this.look, this.mats.leaf.map, { sun: this.sun, ambient: this.ambient, hemi: this.hemi }, { lift: this.mats.uniforms.uLift.value, fill: this.look.light === 'scene' ? this.fill : 1 });
    this.bakedSun = `${Math.round(this.sun.position.x * 20)}|${Math.round(this.sun.position.y * 20)}|${Math.round(this.sun.position.z * 20)}`;
    r.resetState();
    const old = this.cards.material as THREE.Material;
    this.cards.material = cardMaterial(this.atlas.texture);
    old.dispose();
    this.baked = true;
  }

  /** The wanted pictures: each variant once, in this layer's own materials (its color, its occlusion, its lift) and light. */
  private bakeThumbs(r: THREE.WebGLRenderer) {
    const want = this.thumbsWanted!; this.thumbsWanted = null;
    const items = this.grownVariants.map((v, s) => ({ key: this.slotNames[s], v, s })).filter((x) => !want.keys || want.keys.includes(x.key));
    r.resetState();
    try {
      bakeTreeThumbs(r, items.map(({ key, v, s }) => ({ key, bark: v.bark, leaves: v.leaves, hw: this.hw[s], barkColor: _c.set(this.bakeCol[s].bark).clone(), leafColor: _c.set(this.bakeCol[s].leaf).clone() })), this.mats.bark, this.mats.leaf, [this.sun, this.ambient, this.hemi], want.px, want.view ?? (this.map ? { pitch: this.map.getPitch(), bearing: this.map.getBearing() } : undefined));
    } catch (e) { console.error('tree thumbs: not baked', e); }
    r.resetState();
    want.done?.();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.meshes.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const hasTerrain = !!this.map?.getTerrain?.();
    if (hasTerrain !== this.hadTerrain) { this.hadTerrain = hasTerrain; this.tries = 0; this.ground(); }
    if (this.missing > 0 && ++this.frames % (this.tries < 6 ? 8 : 30) === 0) this.ground();
    if (treeSince.length) { const y = Math.round(Math.min(revealClock.year, 3000) * 2); if (y !== this.sinceY) { this.sinceY = y; this.ground(); } }
    // The terrain answered 0 m for a tile not in yet, so the trees were grounded at 0 and counted as grounded; every
    // 30 frames a few trees are checked against the terrain and all are grounded again when one is off by more than a
    // metre
    if (hasTerrain && this.trees.length && ++this.checkN % 30 === 0) {
      const n = this.trees.length, off = [0, Math.floor(n / 2), n - 1].some((k) => { const t = this.trees[k], q = this.map?.queryTerrainElevation?.([t.lng, t.lat]); return typeof q === 'number' && Math.abs(this.boxes[k * 4 + 2] - (t.z ?? 0) - q) > 1; });
      if (off) { this.tries = 0; this.ground(); }
    }
    if (!this.drawsNow()) return;
    this.mats.uniforms.uTime.value = this.still ? 0 : animSeconds();
    writeSeason(this.mats.uniforms, treeSeason());
    const rising = this.growFrame(animSeconds());
    this.frameLight(args);
    if (this.lod.enabled) {
      const vp = setLayerCamera(this.camera, args, this.origin).elements, c = this.renderer.domElement;
      this.lodFrame(vp, c.clientWidth || c.width, c.clientHeight || c.height);
      if (this.cards) this.cards.visible = this.baked;
    } else if (!this.still && this.look.wind > 0) {
      // F08 without the LOD: the layer's whole sphere (its trees' reach around the centre) in the frame or not.
      const vp = setLayerCamera(this.camera, args, this.origin).elements, c = this.renderer.domElement;
      if (matrixMoved(vp, this.lastVp)) { for (let i = 0; i < 16; i++) this.lastVp[i] = vp[i]; const s = screenSpan(vp, 0, 0, this.reach.z, this.reach.r, c.clientWidth || c.width, c.clientHeight || c.height); this.swaying = s.inView; }
    }
    const r = this.renderer;
    gpuTime(this.gl, this.id, () => drawLayer(r, this.scene, this.camera, args, this.origin));
    // F08: the wind asks for the next frame only while a swaying tree is in the frame (with the LOD on; always without).
    if ((!this.still && this.look.wind > 0 && this.swaying) || rising) nextFrame(this.map);
  }
}

const fract = (x: number) => x - Math.floor(x);

/** A tree's share of its height `t` seconds into a rise of `seconds`: from GROW_FROM (a sapling, never
 *  a zero scale) to 1, eased out (fast at first, settling); 1 from the end on, and at once when `seconds` is 0. */
export const GROW_FROM = 0.02;
export function growShare(t: number, seconds: number): number {
  if (!(seconds > 0) || t >= seconds) return 1;
  const u = Math.max(0, t / seconds), e = 1 - (1 - u) ** 3;
  return GROW_FROM + (1 - GROW_FROM) * e;
}
