// The mapped trees leaf out in the order they were mapped (core/tree-bloom.ts), one instanced quad per tree in the
// map's WebGL context, after the eruption effect of the start globe: per tree its birth (its rank in id order, 0..1),
// per frame one uniform, the sweep's progress uK. A tree lives `span` of the sweep: a bud, three to five
// almond-shaped leaves (two-arc distance fields, a thin midrib in each) growing out of the centre and spreading into
// a rosette, each turned a little, one faint ring, then they fold back together and shrink into the map's own dot
// (od:copaci, revealed under the leaves by map/tree-order.ts), so the last frame is the map as it always was. No two
// trees alike: each has its own rosette size, turn, leaf count and a jittered birth, fixed by its id (treeVariety).
// Colours from the theme's tree dot (bloomPalette), never written here. Additive light, each tree dimmed by the trees
// leafing with it nearby, never tone mapped. Sized as MapLibre sizes the dots (pitch-scale map: farther, smaller).
// The crowns estimated from satellite are not here: nobody mapped them.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { exporting } from '../core/anim-clock';
import { BLOOM, KEEP_GLOW, bloomGains, stickyBirth, dotTerms, radialRanks, spreadRanks, treeVariety } from '../core/tree-bloom';
import { drawLayer, localFrame, setLayerCamera, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface BloomPalette { bud: string; leaf: string; ring: string; core: string }
/** Milliseconds a live map waits after a tile before reading the trees again (a burst of tiles is one read). */
const BUILD_LATER = 250;
/** The trees an export draws per GPU job (the export only; live the frame draws them all at once). */
export const EXPORT_WINDOW = 24;
const MIN_PEAK_PX = 7; // leaves narrower than this read as a speck at the widest views
const BASE = 1.3; // modules/copaci: the core dot is radius(1.3)

const VERT = /* glsl */ `
attribute vec3 aPos;
attribute float aBirth;
attribute vec2 aDot;   // the dots' density factor and trunk factor (dbh / 12)
attribute float aGain;
attribute vec3 aVar;   // the tree's own rosette (treeVariety): its size, its turn, its leaves
attribute float aSlow; // how many times longer than the others this tree takes to leaf out (the radial order's first)
attribute float aIndex; // the tree's place in the buffer: an export draws the trees in windows of it (uWindow), live all at once
uniform float uK, uSpan, uCamDist, uA, uB, uPeakFloor, uMaxBirth, uPeak, uKeep;
uniform vec2 uWindow;
uniform vec2 uView;
varying vec2 vP;
varying float vLife, vGain, vPx, vPeak;
varying vec3 vVar;
void main() {
  float life = (uK - aBirth * (1.0 - uSpan)) / (uSpan * aSlow);
  // Kept leaves (uKeep) stay open once out.
  if (uKeep > 0.5) life = min(life, 1.0);
  vLife = life; vGain = aGain; vVar = aVar;
  if (life <= 0.0 || (life >= 1.0 && uKeep < 0.5) || aBirth > uMaxBirth || aIndex < uWindow.x || aIndex >= uWindow.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 c = projectionMatrix * modelViewMatrix * vec4(aPos, 1.0);
  if (c.w <= 0.0 || c.z / c.w > 1.0 || c.z / c.w < -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float dotPx = max(0.5, ${BASE.toFixed(1)} * aDot.x * (uA + uB * aDot.y));
  vPeak = aVar.x * max(uPeak, uPeakFloor / dotPx);
  float extent = vPeak + 1.6;
  // A quad wholly outside the viewport is skipped
  // (core/tree-bloom-cull.ts quadCulled); one touching it is drawn whole, whatever its width: the size never changes.
  vec2 halfNdc = abs(extent * dotPx * (2.0 / uView) * uCamDist / c.w);
  vec2 ctr = c.xy / c.w;
  if (abs(ctr.x) - halfNdc.x > 1.0 || abs(ctr.y) - halfNdc.y > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vP = position.xy * extent;
  vPx = 1.0 / dotPx;
  // As MapLibre's circles with pitch-scale map: a constant offset in clip space times the camera's distance to the centre.
  c.xy += position.xy * extent * dotPx * (2.0 / uView) * uCamDist;
  gl_Position = c;
}`;

const FRAG = /* glsl */ `
uniform vec3 uBud, uLeaf, uRing, uCore;
uniform float uSpan, uKeep;
varying vec2 vP;
varying float vLife, vGain, vPx, vPeak;
varying vec3 vVar;
float sm(float a, float b, float x) { return smoothstep(a, b, x); }
// A vesica (two arcs) along y, half length b, half width w: its signed distance.
float vesica(vec2 p, float b, float w) {
  float r = (b * b + w * w) / (2.0 * w), d = r - w;
  p = abs(p);
  return ((p.y - b) * d > p.x * b) ? length(p - vec2(0.0, b)) : length(p - vec2(-d, 0.0)) - r;
}
void main() {
  float L = vLife;
  float bud = sm(0.0, ${BLOOM.bud}, L), open = sm(${BLOOM.bud}, ${BLOOM.open}, L), fold = sm(${BLOOM.foldFrom}, 1.0, L), settle = fold * (1.0 - uKeep);
  float ring = sm(${BLOOM.bud}, ${BLOOM.ringEnd}, L);
  float radius = (0.5 + 0.5 * bud) + (vPeak - 1.0) * open * (1.0 - settle);
  float leaves = open * (1.0 - settle);
  float turn = vVar.y + 0.35 * sm(${BLOOM.bud}, 1.0, L);
  float ringR = 1.0 + (vPeak + 0.9) * ring;
  float ringA = (L > ${BLOOM.bud} && L < ${BLOOM.ringEnd}) ? sm(${BLOOM.bud}, ${BLOOM.bud + 0.05}, L) * (1.0 - ring) : 0.0;
  float glow = bud * (1.0 - mix(settle, ${(1 - KEEP_GLOW).toFixed(2)} * fold, uKeep));
  float aa = 1.2 * vPx;
  float band = max(1.1 * vPx, 0.08);
  // A texel past the leaves and the ring is transparent (core/tree-bloom-cull.ts texelReach), as is every texel
  // of a tree with no light and no ring: out before the leaf loop, the same pixels as before.
  float rr = length(vP);
  if (vGain <= 0.0 || (glow <= 0.0 && ringA <= 0.0)) discard;
  if (rr > max(radius + aa, ringA > 0.0 ? ringR + band : 0.0)) discard;
  // The tree's 3 to 5 leaves, folded together at first, spreading into an even rosette as they open, folding back
  // together as they settle.
  float n = vVar.z;
  float half_ = 0.5 * radius, width = 0.5 * half_;
  float dLeaf = 1e3, rib = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    if (fi >= n) break;
    float a = turn + fi * 6.2831853 / n * mix(0.25, 1.0, leaves) + 0.18 * sin(vVar.y * 7.0 + fi * 2.3);
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * vP;
    q.y -= half_;
    float dl = vesica(q, half_, width);
    dLeaf = min(dLeaf, dl);
    // The midrib: a thin line along the leaf's axis, inside it.
    rib = max(rib, (1.0 - smoothstep(0.0, max(0.5 * vPx, 0.04 * width), abs(q.x))) * (1.0 - smoothstep(-aa, aa, dl)) * (1.0 - sm(0.55 * half_, half_, abs(q.y))));
  }
  // Only where a leaf is a few pixels wide: on a smaller one the rib would split it in two.
  rib *= sm(3.0, 8.0, width / vPx);
  // A round bud and a round dot at the ends, the leaves between.
  float d = mix(rr - radius, dLeaf, leaves);
  float shape = 1.0 - smoothstep(-aa, aa, d);
  vec3 col = mix(uBud, uLeaf, leaves);
  col = mix(col, uCore, settle);
  vec3 light = col * shape * (1.0 - 0.6 * rib * leaves);
  // One thin, faint ring, expanding and fading.
  float shock = 1.0 - smoothstep(0.0, band, abs(rr - ringR));
  vec3 rgb = (light * glow + uRing * shock * ringA * 0.35) * vGain;
  rgb = min(rgb, vec3(0.9));
  float al = max(rgb.r, max(rgb.g, rgb.b));
  if (al < 0.004) discard;
  gl_FragColor = vec4(rgb, al);
}`;

export class TreeBloomLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private mesh?: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private source: string;
  private ids: number[];
  private birthMap: (rank: number) => number;
  private known = -1;
  private dirty = true;
  /** The trees are read (build) on a timer after their tiles arrive, never inside the frame being drawn; the
   *  export's frame reads the map's frame right after its tiles, so a build in it stalled the whole frame. */
  private scheduled = 0;
  /** The frames the export has said (the first three), and whether a bad input has been said. */
  private frames = 0;
  private said = false;
  private readyDone = false;
  private readyResolve: () => void = () => {};
  /** Settled after the first read of the trees (or the layer's removal): the step that adds the layer waits for it, so
   *  its first frame has the leaves. */
  readonly ready = new Promise<void>((resolve) => { this.readyResolve = resolve; });
  private gainZoom = -1;
  /** What a frame reads again only when it changes (the zoom's dot terms, the centre in local metres). */
  private termsZoom = NaN; private centre = { lng: NaN, lat: NaN, x: 0, y: 0 };
  private xs = new Float32Array(0); private ys = new Float32Array(0); private births = new Float32Array(0);
  /** Each tree's birth as last built (stickyBirth: a started tree keeps it when the tiles bring more trees). */
  private bornAt = new Map<number, number>();
  private lat = 0;
  private hero?: { node: number; near?: [number, number]; crown: number; peak?: number };
  /** The radial order's centre and the city's count (core/tree-bloom.ts radialRanks). */
  private radial?: { lng: number; lat: number; total: number };
  /** The radial order's centre tree and each reached rank's distance from it (radiusUpTo). */
  private ring: { lng: number; lat: number; ranks: number[]; dist: number[] } | null = null;
  /** The loaded trees' spread ranks with their node ids, by rank (idReach). */
  private reach: [number, number][] = [];
  /** False once the layer could not draw: map/tree-order.ts then reveals the trees as before (the pop). */
  ok = true;

  /** `birth`: a tree's birth on the sweep's clock from its rank in id order (the yearly series' pace; the rank
   *  itself on the even pace). */
  /** `hero`: only that tree (its node id), its crown `crown` of the frame's height across. */
  /** `keep` the leaves stay open once out; `firstSlow` how many times longer the radial order's
   *  first tree takes to leaf out. */
  private keep: boolean;
  private firstSlow: number;
  constructor(source: string, ids: number[], palette: BloomPalette, birth: (rank: number) => number = (r) => r, hero?: { node: number; near?: [number, number]; crown: number; peak?: number }, radial?: { lng: number; lat: number; total: number }, opts: { keep?: boolean; firstSlow?: number; id?: string } = {}) {
    this.id = opts.id ?? 'three:tree-bloom';
    this.source = source; this.ids = ids; this.birthMap = birth; this.hero = hero; this.radial = radial;
    this.keep = !!opts.keep; this.firstSlow = Math.max(1, opts.firstSlow ?? 1);
    // The theme's values as they are (the shader writes them straight to the map's canvas, as MapLibre does).
    const c = (s: string) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false,
      // Additive: the colour and the alpha add up (premultiplied), the shader clamps each tree.
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uK: { value: 0 }, uSpan: { value: BLOOM.span }, uCamDist: { value: 1 }, uA: { value: 1 }, uB: { value: 0 }, uPeakFloor: { value: MIN_PEAK_PX }, uMaxBirth: { value: 2 }, uPeak: { value: BLOOM.peak }, uKeep: { value: opts.keep ? 1 : 0 }, uWindow: { value: new THREE.Vector2(0, 1e9) },
        uView: { value: new THREE.Vector2(1, 1) },
        uBud: { value: c(palette.bud) }, uLeaf: { value: c(palette.leaf) }, uRing: { value: c(palette.ring) }, uCore: { value: c(palette.core) },
      },
    });
  }

  /** The sweep's clock (0..1, core/tree-bloom.ts bloomTiming); the next frame draws it. */
  /** A tree's life on the sweep's clock (core/tree-bloom.ts spanOf: a slow-motion step's own). */
  setSpan(span: number, maxBirth = 2) {
    const u = this.mat.uniforms;
    if (u.uSpan.value !== span || u.uMaxBirth.value !== maxBirth) { u.uSpan.value = span; u.uMaxBirth.value = maxBirth; this.map?.triggerRepaint(); }
  }

  /** The radial order: the centre tree and the distance (metres) of the farthest tree whose rank is at most
   *  `rank`, -1 before the first; null before the trees are read. */
  radiusUpTo(rank: number): { lng: number; lat: number; metres: number } | null {
    const g = this.ring;
    if (!g) return null;
    let lo = 0, hi = g.ranks.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (g.ranks[mid] <= rank) lo = mid + 1; else hi = mid; }
    return { lng: g.lng, lat: g.lat, metres: lo ? g.dist[lo - 1] : -1 };
  }

  /** The highest node id whose spread rank is at most `rank` (the map's dots come in with the same ranks as the
   *  leaves; the spread ranks rise with the id, so one threshold says it), -Infinity before the first, null before the
   *  trees are read (the map then reads the quantiles). */
  idUpTo(rank: number): number | null {
    if (!this.reach.length) return null;
    let lo = 0, hi = this.reach.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.reach[mid][0] <= rank) lo = mid + 1; else hi = mid; }
    return lo ? this.reach[lo - 1][1] : -Infinity;
  }

  setProgress(k: number) {
    const u = this.mat.uniforms.uK;
    if (u.value === k) return;
    u.value = k;
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    try { this.renderer = mapRenderer(map, gl); } catch { this.ok = false; this.settle(); return; }
    map.on('sourcedata', this.onData);
    map.on('terrain', this.onTerrain);
    // The tiles may be in already (no sourcedata to come): the first read now.
    this.scheduleBuild();
  }

  onRemove() {
    this.map?.off('sourcedata', this.onData);
    this.map?.off('terrain', this.onTerrain);
    if (this.scheduled) { window.clearTimeout(this.scheduled); this.scheduled = 0; }
    this.settle();
    this.mesh?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private settle() { if (!this.readyDone) { this.readyDone = true; this.readyResolve(); } }

  private onData = (e: { sourceId?: string; tile?: unknown }) => {
    const terrain = this.map?.getTerrain()?.source;
    if (e.sourceId === this.source || (terrain && e.sourceId === terrain)) { this.dirty = true; this.scheduleBuild(); }
  };
  private onTerrain = () => { this.dirty = true; this.scheduleBuild(); };

  /** The next read of the trees, once the tiles of this burst are in: at once in an export (its frame waits for the
   *  tiles, then reads the map), after BUILD_LATER ms live (a burst of tiles is one read). Never from render(). */
  private scheduleBuild() {
    if (this.scheduled || !this.map) return;
    this.scheduled = window.setTimeout(() => {
      this.scheduled = 0;
      if (!this.map) { this.settle(); return; }
      try { if (this.dirty || this.known < 0) this.build(); } catch (e) {
        // Trees it cannot read: the reveal falls back to the plain dots.
        this.ok = false;
        console.error('tree bloom: off, the plain dots stay', e);
      }
      this.settle();
      this.map?.triggerRepaint();
    }, exporting() ? 0 : BUILD_LATER);
  }

  /** The trees of the loaded tiles (each once, by its node id), on the ground as the map draws them. */
  private build() {
    const m = this.map;
    if (!m) return;
    this.dirty = false;
    const seen = new Map<number | string, { lng: number; lat: number; node: number; density: number; dbh: number }>();
    for (const f of m.querySourceFeatures(this.source, { sourceLayer: 'trees' })) {
      if (f.geometry.type !== 'Point') continue;
      const p = f.properties as Record<string, unknown>;
      const key = (p.id as string | undefined) ?? `${f.geometry.coordinates[0]},${f.geometry.coordinates[1]}`;
      if (seen.has(key)) continue;
      const node = Number(String(p.id ?? '').slice(2));
      seen.set(key, { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], node: Number.isFinite(node) ? node : 0, density: p.src === 'nyc' ? 0.6 : 1, dbh: typeof p.dbh === 'number' ? p.dbh : 16.8 });
    }
    let trees = [...seen.values()];
    // "Your turn"'s one tree, by its id or the one nearest to `near`.
    const h = this.hero;
    if (h) {
      if (h.node < 0 && h.near && trees.length) { const k = Math.cos((h.near[1] * Math.PI) / 180), d = (t: { lng: number; lat: number }) => Math.hypot((t.lng - h.near![0]) * k, t.lat - h.near![1]); h.node = trees.reduce((a, t) => (d(t) < d(a) ? t : a)).node; }
      trees = trees.filter((t) => t.node === h.node);
    }
    // Unchanged trees and no new ground: nothing to do (the terrain's tiles keep the old heights until they load).
    if (trees.length === this.known && this.mesh && !m.getTerrain()) return;
    // The trees grow as the camera's tiles come in.
    if (import.meta.env.DEV && this.known >= 0) console.info(`tree bloom: ${trees.length} trees read (was ${this.known})`);
    this.known = trees.length;
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    if (!trees.length) return;
    if (!this.toLocal) {
      const lng = trees.reduce((a, t) => a + t.lng, 0) / trees.length, lat = trees.reduce((a, t) => a + t.lat, 0) / trees.length;
      this.toLocal = localFrame([lng, lat], this.origin); this.lat = lat;
      // For the story's camera (the wide shot centred on the trees, the last step craning down onto one): the mapped
      // trees' centroid and the tree nearest to it, in the console.
      if (import.meta.env.DEV) {
        const near = trees.reduce((a, t) => (Math.hypot(t.lng - lng, t.lat - lat) < Math.hypot(a.lng - lng, a.lat - lat) ? t : a));
        console.info(`tree bloom: ${trees.length} trees, centroid ${lng.toFixed(5)}, ${lat.toFixed(5)}; nearest tree n${near.node} at ${near.lng.toFixed(6)}, ${near.lat.toFixed(6)}`);
      }
    }
    const n = trees.length, pos = new Float32Array(n * 3), birth = new Float32Array(n), slow = new Float32Array(n).fill(1), dot = new Float32Array(n * 2), variety = new Float32Array(n * 3);
    this.xs = new Float32Array(n); this.ys = new Float32Array(n);
    // The ranks spread evenly by order (core/tree-bloom.ts spreadRanks): no batch of trees in one frame. The
    // dots follow the same ranks (idReach).
    let ranks: Float64Array;
    if (this.radial) {
      const xy = trees.map((t) => this.toLocal!(t.lng, t.lat)), [cx, cy] = this.toLocal!(this.radial.lng, this.radial.lat);
      const r = radialRanks(xy.map((p) => p[0]), xy.map((p) => p[1]), trees.map((t) => t.node), cx, cy, this.radial.total);
      ranks = r.ranks;
      const c = trees[r.order[0]];
      slow[r.order[0]] = this.firstSlow;
      this.ring = { lng: c.lng, lat: c.lat, ranks: r.order.map((i) => ranks[i]), dist: r.order.map((i) => r.dist[i]) };
      this.reach = [];
    } else {
      ranks = spreadRanks(trees.map((t) => t.node), this.ids);
      this.reach = trees.map((t, i) => [ranks[i], t.node] as [number, number]).sort((p, q) => p[0] - q[0]);
    }
    trees.forEach((t, i) => {
      const [x, y] = this.toLocal!(t.lng, t.lat);
      // A little above the ground, so the leaves are not lost in the terrain's own depth.
      pos.set([x, y, (m.queryTerrainElevation?.([t.lng, t.lat]) ?? 0) + 2], i * 3);
      this.xs[i] = x; this.ys[i] = y;
      birth[i] = stickyBirth(this.bornAt.get(t.node), this.birthMap(ranks[i]), this.mat.uniforms.uK.value as number, this.mat.uniforms.uSpan.value as number);
      this.bornAt.set(t.node, birth[i]);
      const v = treeVariety(t.node);
      variety.set([v.size, v.turn, v.leaves], i * 3);
      dot.set([t.density, t.dbh / 12], i * 2);
    });
    this.births = birth;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute('aBirth', new THREE.InstancedBufferAttribute(birth, 1));
    geo.setAttribute('aSlow', new THREE.InstancedBufferAttribute(slow, 1));
    geo.setAttribute('aIndex', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
    geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(variety, 3));
    geo.setAttribute('aDot', new THREE.InstancedBufferAttribute(dot, 2));
    geo.setAttribute('aGain', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
    geo.instanceCount = n;
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.gainZoom = -1;
  }

  /** The clamp: each tree's light shared with the trees blooming beside it, within the leaves' reach at this zoom. */
  private gains(zoom: number, peakPx: number) {
    if (!this.mesh || Math.abs(zoom - this.gainZoom) < 0.25) return;
    this.gainZoom = zoom;
    const metresPerPx = (40075016.686 * Math.cos((this.lat * Math.PI) / 180)) / (512 * 2 ** zoom);
    const g = bloomGains(this.xs, this.ys, this.births, peakPx * metresPerPx);
    const attr = this.mesh.geometry.getAttribute('aGain') as THREE.InstancedBufferAttribute;
    (attr.array as Float32Array).set(g);
    attr.needsUpdate = true;
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m || !this.ok) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const k = this.mat.uniforms.uK.value as number;
    // Before the first tree and after the last one has settled there is nothing of the bloom to draw.
    // (The radial order's clock runs a span past 1: its last trees settle; kept leaves stay drawn.)
    if (k <= 0 || (!this.keep && k >= 1 + (this.radial ? (this.mat.uniforms.uSpan.value as number) * this.firstSlow : 0))) return;
    // No trees read yet: nothing to draw this frame (the read is on its way, scheduleBuild; never done in here).
    if (!this.mesh) { if (this.dirty || this.known < 0) this.scheduleBuild(); return; }
    try {
      const zoom = m.getZoom();
      const u = this.mat.uniforms;
      if (zoom !== this.termsZoom) { const [a, b] = dotTerms(zoom); u.uA.value = a; u.uB.value = b; this.termsZoom = zoom; }
      const a = u.uA.value as number, b = u.uB.value as number;
      const ratio = m.getPixelRatio();
      (u.uView.value as THREE.Vector2).set(gl.drawingBufferWidth / ratio, gl.drawingBufferHeight / ratio);
      // The one tree of "Your turn": its rosette as wide as `crown` of the frame's height (its own size undone).
      if (this.hero) u.uPeakFloor.value = this.hero.peak ? 0 : (this.hero.crown * gl.drawingBufferHeight) / ratio / 2 / treeVariety(this.hero.node).size;
      // The one tree of "Your turn" at most `peak` times its dot (its own size undone).
      if (this.hero?.peak) u.uPeak.value = this.hero.peak / treeVariety(this.hero.node).size;
      this.gains(zoom, Math.max(BLOOM.peak * BASE * (a + b * 1.4), MIN_PEAK_PX));
      // The camera's distance to the map's centre, as MapLibre's circles read it: the clip w of the centre.
      const vp = setLayerCamera(this.camera, args, this.origin);
      const c = m.getCenter(), at = this.centre;
      // The orbit of the leaf-out turns about one centre: its local metres are worked out again only when it moves.
      if (c.lng !== at.lng || c.lat !== at.lat) { [at.x, at.y] = this.toLocal!(c.lng, c.lat); at.lng = c.lng; at.lat = c.lat; }
      const x = at.x, y = at.y, z = m.getCenterElevation?.() ?? 0, e = vp.elements;
      u.uCamDist.value = Math.max(1e-6, e[3] * x + e[7] * y + e[11] * z + e[15]);
      // A uniform that is not a finite number would put every quad anywhere: the frame is skipped, said once.
      const view = u.uView.value as THREE.Vector2;
      if (![u.uCamDist.value, u.uK.value, u.uSpan.value, a, b, view.x, view.y].every((v) => Number.isFinite(v as number)) || view.x <= 0 || view.y <= 0) { if (!this.said) { this.said = true; console.error('tree bloom: a frame skipped, its inputs not finite', { camDist: u.uCamDist.value, k: u.uK.value, span: u.uSpan.value, a, b, view: [view.x, view.y] }); } return; }
      const n = (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
      // An export draws the trees in windows of EXPORT_WINDOW, the GPU finished between them: the same pixels, in
      // smaller jobs. The first frames say what they draw (scripts/clips.mjs prints the "export:" lines).
      const win = exporting() ? EXPORT_WINDOW : n, w = u.uWindow.value as THREE.Vector2;
      if (exporting() && this.frames < 3) { this.frames++; console.info(`export: tree bloom frame: ${n} trees in windows of ${win}, k ${(u.uK.value as number).toFixed(3)}, span ${(u.uSpan.value as number).toFixed(4)}, zoom ${zoom.toFixed(2)}, dot terms ${a.toFixed(2)} ${b.toFixed(2)}, camDist ${(u.uCamDist.value as number).toFixed(1)}, view ${view.x}x${view.y}, buffer ${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`); }
      for (let from = 0; from < n; from += win) {
        w.set(from, from + win);
        drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
        if (win < n) gl.finish();
      }
      w.set(0, 1e9);
    } catch (e) {
      // A context that cannot draw instanced quads, or trees it cannot read: the reveal falls back to the plain dots.
      this.ok = false;
      console.error('tree bloom: off, the plain dots stay', e);
    }
  }
}
