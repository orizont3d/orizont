// The roofs: for the buildings and building parts in view whose OSM roof:shape we draw, the roof above the eave (where
// the map's extrusion now stops) and the walls under its slopes, in the map's WebGL context. Coloured as the walls are
// (the height ramp or the theme's one colour), the roof a shade darker or in its tagged roof:colour, lit by the
// clock's sun. With textures, the roof:material's pattern at real sizes (tile rows along the eave, seams down the
// slope), also on flat roofs that have a material (a slab just above the extrusion's top). Rebuilt when the map
// settles.
import { buildingInDisc } from '../core/disc-clip';
import * as THREE from 'three';
import { roofShare, snowRampNow } from '../core/snow-ramp';
import { exporting } from '../core/anim-clock';
import { REBUILD_MS } from './rebuild';
import { perfBuild, perfRenderer } from '../core/perf';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';
import { detailColour } from '../core/building-detail';
import { ROOF_LIGHT_GLSL, roofBaseColour } from './roof-colour';
import { facadeWall } from '../core/facade-shader';
import { simWall } from '../core/simulator-look';
import { familyOfUse as buildingFamily } from '../core/building-use';
import { seedOf } from './walls';
import { finestFeatures, polygonsOf, type TileTagged } from '../core/tiles';
import { pointInRing } from '../core/coverage-tiles';
import { revealFrontNow } from '../core/viewshed-reveal';
import { buildWalls } from './walls';
import { onTileCut } from '../core/tile-cut';
import { drawnHeight, drawnRoof, drawnRoofH, rampAt, roofMaterialIndex, materialIndex, roofShape } from '../core/building-look';
import { buildRoof, flatRoof, type Frame, type RoofBuffers } from './roofs';
import { PATTERN_GLSL } from './pattern-glsl';
import { drawLayer, localFrame } from './layer-camera';
import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';
import { registerRlCaster, setRlCsm } from './realism-light-layer';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { extrusionCentroid, groundRange, outlineSamples, seatOnSlope } from '../core/drape';
import { SLOPE_BUILDINGS_FLAG } from '../core/slope-buildings-flag';

// How far the reveal's front has passed a point of the local frame (x east, y north, metres):
// by its distance from the centre (radial, km of the radius) or its bearing (sweep, a share of the turn), the same
// soft edge as core/viewshed-reveal.ts revealedAt (kept in step by its test).
const SCAN_GLSL = /* glsl */ `
uniform float uScanOn;
uniform vec2 uScanCentre;
uniform float uScanFront;
uniform float uScanRadius;
uniform float uScanEdge;
uniform float uScanSweep;
uniform float uScanFrom;
uniform vec3 uScanColor;
float smoothPos(float x) { float t = clamp(x, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float scanned(vec2 p) {
  if (uScanOn < 0.5) return 0.0;
  vec2 d = p - uScanCentre;
  float km = length(d) / 1000.0;
  if (km > uScanRadius) return 0.0;
  if (uScanSweep > 0.5) {
    float bearing = degrees(atan(d.x, d.y));
    float a = mod(bearing - uScanFrom + 720.0, 360.0) / 360.0;
    float e = max(1e-6, uScanEdge);
    return 1.0 - smoothPos((a - uScanFront * (1.0 + e) + e) / e);
  }
  float e = max(1e-6, uScanEdge * uScanRadius);
  float r = uScanFront * (uScanRadius + e);
  return 1.0 - smoothPos((km - r + e) / e);
}`;
const SKIN_VERT = /* glsl */ `
varying vec3 vLocal;
void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKIN_FRAG = /* glsl */ `
varying vec3 vLocal;
${SCAN_GLSL}
void main() {
  float k = scanned(vLocal.xy);
  if (k < 0.01) discard;
  // The glass: the colour at its edge towards the top (the vertical gradient of the map's own walls kept).
  gl_FragColor = vec4(uScanColor, 0.92 * k);
}`;
const VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec2 aUv;
attribute float aMat;
attribute float aScan;
varying vec3 vLocal;
varying vec3 vColor;
varying vec2 vUv;
varying float vMat;
varying float vScan;
void main() {
  vLocal = position; vColor = aColor; vUv = aUv; vMat = aMat; vScan = aScan;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSun;
uniform float uScale;
uniform float uStrength;
uniform float uSnow;
uniform vec3 uSnowColor;
${RL_UNIFORMS_GLSL}
${RL_GLSL}
varying vec3 vLocal;
varying vec3 vColor;
varying vec2 vUv;
varying float vMat;
varying float vScan;
${PATTERN_GLSL}
${SCAN_GLSL}
${ROOF_LIGHT_GLSL}
// The roof:material patterns: x along the eave, y down the slope (m on the surface); 0 = plain.
vec3 roofPattern(vec3 c, vec2 uv, int k, float s) {
  if (k == 1 || k == 2 || k == 8) {   // tiles (33 x 20 cm), slate (20 x 25 cm), wood shingles (15 x 15 cm): rows along the eave
    float row = k == 1 ? 0.33 * s : k == 2 ? 0.2 * s : 0.15 * s;
    float wid = k == 1 ? 0.2 * s : k == 2 ? 0.25 * s : 0.15 * s;
    float r = floor(uv.y / row);
    float x = uv.x + mod(r, 2.0) * wid * 0.5;
    // Each row darkens towards its lower edge, where it overlaps the next: the shadow line of a tiled roof.
    float lap = mix(0.9, 0.78 + 0.3 * fract(uv.y / row), cells(row, uv));
    float tone = (hash(vec2(floor(x / wid), r)) - 0.5) * 0.14 * cells(row, uv);
    return mix(c * lap * (1.0 + tone), c * 0.7, joints(x, wid, 0.012 * s));
  }
  if (k == 3 || k == 4) {              // metal, copper: standing seams down the slope every 50 cm
    float seam = joints(uv.x, 0.5 * s, 0.03 * s);
    return mix(c * 0.95, c * 1.25 + 0.04, seam);
  }
  if (k == 5) {                        // glass: frames of 1.5 m, the sky in the panes
    float frame = max(joints(uv.x, 1.5, 0.08), joints(uv.y, 1.5, 0.08));
    return mix(mix(c * 0.55, vec3(0.62, 0.74, 0.84), 0.55), c * 0.45, frame);
  }
  if (k == 6) {                        // concrete / membrane: joints every 2 m, a tone per sheet
    float joint = max(joints(uv.x, 2.0, 0.04), joints(uv.y, 2.0, 0.04));
    float tone = (hash(floor(uv / 2.0)) - 0.5) * 0.08 * cells(2.0, uv);
    return mix(c * (1.0 + tone), c * 0.75, joint);
  }
  if (k == 7) {                        // grass: green, in patches of 1-2 m
    float patchy = (hash(floor(uv / 1.5)) - 0.5) * 0.25 * cells(1.5, uv);
    return mix(c, vec3(0.36, 0.52, 0.28), 0.6) * (1.0 + patchy);
  }
  return c;
}
void main() {
  vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  if (n.z < 0.0) n = -n;
  vec3 c = mix(vColor, roofPattern(vColor, vUv, int(vMat + 0.5), uScale), uStrength);
  // A building the scan has reached takes the scan's colour (its top a shade lighter, as glass).
  if (vScan > 0.5) c = mix(c, min(vec3(1.0), uScanColor * 1.18), scanned(vLocal.xy));
  // Snow lies on what is not too steep; the walls under the slopes stay bare.
  float snowK = uSnow * smoothstep(0.45, 0.75, n.z);
  // The sun kept above the horizon for the shading, so a roof keeps its form at night.
  vec3 s = normalize(vec3(uSun.xy, max(uSun.z, 0.35)));
  // A high ambient, the sun a sixth of the tone.
  vec3 shade = vec3(0.84 + 0.16 * max(0.0, dot(n, s)));
  vec3 snowShade = shade;
  // The map's one light and the Sun's shadow cascades on the roofs' slopes (the real Sun, each slope by its own share
  // of it); the roof never darker than ROOF_SHADE_FLOOR of an up-turned face, the snow neutral in the Sun, cool in
  // shade.
  if (uRl > 0.5) {
    vec3 upN = vec3(0.0, 0.0, 1.0);
    float sunOn = max(0.0, dot(n, uRlSun)) * rlShadow(vLocal, n, 1.0);
    vec3 lit = rlLight(n, max(0.0, dot(n, uRlSun)), rlShadow(vLocal, n, 1.0), 1.0);
    vec3 up = rlLight(upN, max(0.0, uRlSun.z), 1.0, 1.0);
    shade = roofLight(lit, up);
    snowShade = snowLight(lit, up, sunOn);
  }
  gl_FragColor = vec4(mix(c * shade, uSnowColor * snowShade, snowK), 1.0);
}`;

/** How the roofs look: the walls' colours (a ramp by height, or one colour), the roofs', the tagged colours, and the
 *  roof:material textures (their size and strength). */
export interface RoofLook {
  /** A hipped roof GUESSED on a 5-24 m building with no roof:shape, no courtyard, under 2500 m2 (the historic centre's
   * pitched roofs), set on top of its walls; an estimate, off unless asked. */ guessPitched?: boolean;
  /** Only the roofs whose building starts inside this disc (centre [lng, lat], radius m). */ disc?: { centre: [number, number]; radius: number };
  /** fx.buildingDetail's palette while it is on (the gable walls match the volumes' plaster; 'decorative' also varies the roof colour per building). */ plaster?: 'off' | 'real' | 'decorative';
  /** fx.facadeShader while it is on (with fx.realFacade): the gable walls take the building's style colour. */ facadeShader?: { enabled: boolean; colour: number };
  /** fx.simulator while it is on (with fx.facadeShader): the gable walls take the building's decorative palette. */ sim?: { enabled: boolean; palette: number; lowH: number; tallH: number };
  ramp: string[] | null; mono: string; roofColor: string; /** The roofs' tones varied round roofColor (core/building-detail.ts roofVary), 0 = none. */ vary?: number; tagColours: boolean; parts: boolean; minZoom: number; textures: boolean; textureScale: number; textureStrength: number;
  /** The roofs' shapes drawn (fx.roofs on); off, only the snow's slabs on the flat tops. */
  pitched: boolean;
  /** The walls are the Three volumes (fx.extrusion.shader): on the terrain the roofs take their seat on the slope,
   *  else MapLibre's extrusions' (the centroid's ground). */
  slopeSeat?: boolean;
  /** The flag of the buildings a viewpoint sees (fx.seen.key, when on) and the accent they are drawn in. */
  seenKey?: string; accent?: string;
  /** Their corners and eaves as light lines in
   *  this colour (the accent lightened, modules/cladiri-3d glassEdge); none without it. */
  edgeColor?: string;
  /** The sight line's target building (fx.sightLine.target, the tiles' id) and its colour. */
  target?: string; targetColor?: string;
  /** The reveal's scan (fx.viewshedReveal.seenKey): the buildings flagged (> 0) take `scanColor` as the front
   *  passes them, their roofs here and a wall skin. */
  scanKey?: string; scanColor?: string;
  snowColor: string;
}

export class RoofLayer implements CustomLayerInterface {
  readonly id = 'three:roofs';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  /** The seen buildings' edges (RoofLook.edgeColor), rebuilt with the roofs. */
  private edges?: THREE.LineSegments;
  private edgeMaterial = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false });
  private origin = new THREE.Matrix4();
  private scanUniforms = { uScanOn: { value: 0 }, uScanCentre: { value: new THREE.Vector2() }, uScanFront: { value: 0 }, uScanRadius: { value: 1 }, uScanEdge: { value: 0.06 }, uScanSweep: { value: 0 }, uScanFrom: { value: 0 }, uScanColor: { value: new THREE.Color('#24699a') } };
  private casterVersion = 0;
  private uniforms = { ...rlUniforms(), uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9).normalize() }, uScale: { value: 2 }, uStrength: { value: 0.8 }, uSnow: { value: 0 }, uSnowColor: { value: new THREE.Color('#f2f5f9') }, ...this.scanUniforms };
  /** The scanned buildings' wall skin, just in front of the map's extrusion, in the scan's colour as the front passes. */
  private skin?: THREE.Mesh;
  private skinMaterial = new THREE.ShaderMaterial({ vertexShader: SKIN_VERT, fragmentShader: SKIN_FRAG, uniforms: this.scanUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  /** The local frame of the last build (the published front's centre converted with it). */
  private toLocalNow?: (lng: number, lat: number) => [number, number];
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  private lastKey = '';
  /** The view seen by the last frames and how many frames it has stood still (the build when it settles). */
  private stillKey = ''; private stillFrames = 0; private builtTerrain: boolean | null = null;
  private tiles = 0;
  // The map goes idle after every new tile; the whole layer is built again on the main
  // thread each time. In the browser at most once every REBUILD_MS (the last one kept for later); the export, frame by
  // frame, as before.
  private lastBuild = 0;
  private pending: ReturnType<typeof setTimeout> | 0 = 0;
  private rebuild = () => {
    const wait = REBUILD_MS - (performance.now() - this.lastBuild);
    if (exporting() || wait <= 0) { this.lastBuild = performance.now(); this.build(); return; }
    if (!this.pending) this.pending = setTimeout(() => { this.pending = 0; this.lastBuild = performance.now(); this.build(); }, wait);
  };
  private onTile = (e: { sourceId?: string; tile?: unknown }) => { if (e.tile && (e.sourceId === this.buildings || e.sourceId === this.parts)) this.tiles++; };

  private buildings: string;
  private parts: string;
  private look: RoofLook;

  /** The outlines (lng, lat) of the maquettes that replace their buildings: no roof drawn inside them. */
  private hidden: [number, number][][] = [];
  setHidden(rings: [number, number][][]) { if (JSON.stringify(rings) !== JSON.stringify(this.hidden)) { this.hidden = rings; this.lastKey = ''; this.build(); } }
  constructor(buildings: string, parts: string, look: RoofLook) { this.buildings = buildings; this.parts = parts; this.look = look; this.apply(); }

  setLook(look: RoofLook) {
    if (JSON.stringify(look) === JSON.stringify(this.look)) return;
    this.look = look; this.apply(); this.lastKey = ''; this.build();
  }

  private apply() {
    this.uniforms.uScale.value = this.look.textureScale; this.uniforms.uStrength.value = this.look.textures ? this.look.textureStrength : 0;
    this.uniforms.uSnowColor.value.setStyle(this.look.snowColor, THREE.LinearSRGBColorSpace);
  }

  /** How much snow lies on the roofs, 0..1; the flat tops get their slabs when it starts or stops. */
  private snowBase = 0;
  setSnow(amount: number) {
    const was = this.snowBase > 0;
    this.snowBase = amount;
    this.uniforms.uSnow.value = amount;
    if (was !== amount > 0) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  /** The sun's direction in the local frame (x east, y north, z up). */
  setSun(sun: [number, number, number]) { this.uniforms.uSun.value.set(sun[0], sun[1], sun[2]).normalize(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    // The map's one light, and the roofs as casters of the Sun's shadow cascades
    adoptRl(this.uniforms as unknown as Record<string, { value: unknown }>, map);
    registerRlCaster(map, this.id, () => (this.mesh?.visible && this.mesh.geometry.getAttribute('position')?.count ? { geometry: this.mesh.geometry, origin: this.origin, version: this.casterVersion } : null));
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    this.build();
  }

  onRemove() {
    if (this.pending) { clearTimeout(this.pending); this.pending = 0; }
    if (this.map) registerRlCaster(this.map, this.id, null);
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    this.mesh?.geometry.dispose();
    this.edges?.geometry.dispose();
    this.skin?.geometry.dispose();
    this.material.dispose();
    this.edgeMaterial.dispose();
    this.skinMaterial.dispose();
    if (this.renderer) perfRenderer(this.renderer as never, false);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private wallColour(p: Record<string, unknown>, h: number): string {
    // A building the viewpoint sees (fx.seen) in the accent, its roof too.
    if (this.look.target && this.look.targetColor && p.id === this.look.target) return this.look.targetColor;
    if (this.look.seenKey && p[this.look.seenKey] === 1 && this.look.accent) return this.look.accent;
    if (this.look.tagColours && typeof p.colour === 'string') return p.colour;
    // fx.buildingDetail: the gable walls in the same plaster as the volumes' walls (core/building-detail.ts).
    const own = this.look.plaster ? detailColour(p, seedOf(String(p.id)), this.look.plaster) : null;
    if (own) return own.color;
    // fx.facadeShader: the gable walls in the building's style colour, as the volumes' walls (core/facade-shader.ts).
    // fx.simulator: the same decorative palette as the volumes' walls (core/simulator-look.ts).
    const sim = this.look.sim && this.look.facadeShader ? simWall({ material: materialIndex(p.material), worship: buildingFamily(typeof p.kind === 'string' ? p.kind : null) === 'worship', height: h, seed: seedOf(String(p.id)) }, this.look.sim) : null;
    if (sim) return sim;
    const styled = this.look.facadeShader ? facadeWall({ material: materialIndex(p.material), worship: buildingFamily(typeof p.kind === 'string' ? p.kind : null) === 'worship', year: typeof p.year === 'number' ? p.year : null, seed: seedOf(String(p.id)) }, this.look.facadeShader) : null;
    if (styled) return styled;
    return this.look.ramp ? rampAt(this.look.ramp, h) : this.look.mono;
  }

  private build() { perfBuild('roofs', () => this.buildNow()); }
  private buildNow() {
    const m = this.map;
    if (!m || !m.getSource(this.buildings) || m.getZoom() < this.look.minZoom) { if (this.mesh) this.mesh.visible = false; if (this.edges) this.edges.visible = false; if (this.skin) this.skin.visible = false; return; }
    const c = m.getCenter();
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${this.tiles}`;
    this.builtTerrain = !!m.getTerrain();
    if (key === this.lastKey && this.mesh) { this.mesh.visible = true; if (this.edges) this.edges.visible = true; if (this.skin) this.skin.visible = true; return; }
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    this.toLocalNow = toLocal;
    const b = m.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.15, padY = (b.getNorth() - b.getSouth()) * 0.15;
    const inView = (lng: number, lat: number) => lng > b.getWest() - padX && lng < b.getEast() + padX && lat > b.getSouth() - padY && lat < b.getNorth() + padY;
    const feats: MapGeoJSONFeature[] = [
      ...finestFeatures(m, this.buildings, 'buildings').filter((f) => !(this.look.parts && f.properties?.parts === 1)),
      ...(this.look.parts && m.getSource(this.parts) ? finestFeatures(m, this.parts, 'parts') : []),
    ];
    if (this.look.disc) {
      // The same rule as the volumes (core/disc-clip.ts): every corner inside, all the building's pieces or none.
      const disc = this.look.disc, out = new Set<string>();
      for (const f of feats) if (!buildingInDisc(disc, polygonsOf(f.geometry) as [number, number][][][])) out.add(String(f.properties?.id ?? f.id));
      for (let i = feats.length - 1; i >= 0; i--) if (out.has(String(feats[i].properties?.id ?? feats[i].id))) feats.splice(i, 1);
    }
    const out: RoofBuffers = { positions: [], kinds: [], uvs: [] };
    const colours: number[] = [], mats: number[] = [];
    const col = new THREE.Color();
    // The seen buildings' edges (their corners and their eaves), the segments a tile cut left out (core/tile-cut.ts).
    const edgePos: number[] = [];
    const edgesOn = !!(this.look.edgeColor && this.look.seenKey);
    // The scanned buildings (fx.viewshedReveal.seenKey > 0): their roofs marked (aScan) and their walls skinned.
    const scans: number[] = [], scanOn = !!this.look.scanKey, skinned: { ring: [number, number][]; height: number; lit: number; seed: number; base?: number }[] = [];
    let scannedCount = 0;
    const seen = new Set<string>();
    const terrain = !!m.getTerrain();
    for (const f of feats) {
      const p = f.properties ?? {};
      // An inferred gable on a building of unknown height stands on INFERRED_GABLE_H (the rule's two storeys), its
      // roof at most half of it, as the extrusion cuts the walls there (modules/cladiri-3d wallTop).
      const h = typeof p.h === 'number' || (drawnRoof(p.roof) && p.roof_src === 'inferred') ? drawnHeight(p) : null, rise0 = drawnRoofH(p);
      const pitched = this.look.pitched && drawnRoof(p.roof) && rise0 > 0;
      const guess = !pitched && !!this.look.guessPitched && this.look.pitched && p.roof !== 'flat' && typeof p.h === 'number' && p.h >= 5 && p.h <= 24;
      const mat = this.look.textures && this.look.pitched ? roofMaterialIndex(p.roof_material) : 0;
      const snow = this.uniforms.uSnow.value > 0 || this.snowBase > 0;
      // A flat roof (or a shape we do not draw) is the extrusion's own top: drawn here to carry its material or the
      // snow, and with fx.roofs on and a roof colour in the flat roofs' grey, so every top reads as a roof.
      const flatTops = this.look.pitched && !!this.look.roofColor;
      if (!h || (!pitched && !guess && !mat && !snow && !flatTops)) continue;
      const polys = polygonsOf(f.geometry);
      const first = (polys[0]?.[0]?.[0] ?? null) as [number, number] | null;
      if (!first || !inView(first[0], first[1])) continue;
      // A building or part inside a maquette's outline is the maquette's: judged by the ring's centre and every
      // vertex, not its first vertex alone, which can fall outside the maquette's outline
      if (this.hidden.length) {
        const ring0 = polys[0]?.[0] as [number, number][] | undefined ?? [];
        const cx = ring0.reduce((a, q) => a + q[0], 0) / Math.max(1, ring0.length), cy = ring0.reduce((a, q) => a + q[1], 0) / Math.max(1, ring0.length);
        if (this.hidden.some((r) => pointInRing([cx, cy], r) || ring0.some((q) => pointInRing(q, r)))) continue;
      }
      const piece = `${p.id}@${first[0].toFixed(6)},${first[1].toFixed(6)}`;
      if (seen.has(piece)) continue;
      seen.add(piece);
      // A building cut by tile edges comes in pieces: each is roofed from the whole building's rectangle (from the
      // pipeline), so the ridge runs on across the cut.
      let frame: Frame | undefined;
      if (typeof p.rf_x === 'number' && typeof p.rf_y === 'number' && typeof p.rf_a === 'number' && typeof p.rf_l === 'number' && typeof p.rf_w === 'number') {
        const [cx, cy] = toLocal(p.rf_x, p.rf_y), a = (p.rf_a * Math.PI) / 180;
        frame = { cx, cy, ux: Math.cos(a), uy: Math.sin(a), L: p.rf_l, W: p.rf_w };
      }
      const base = typeof p.base === 'number' ? p.base : 0;
      const eave = Math.max(base, h - rise0), rise = h - eave;
      // On the terrain the roof stands where its walls end: on the Three volumes, their seat on the slope
      // (core/drape.ts seatOnSlope: the lowest ground + the eave, a storey over the highest at least); on MapLibre's
      // extrusions, their centroid's ground (it was the first vertex's, off the walls on a slope). Behind
      // core/slope-buildings-flag.ts: off, the ground at the first vertex as before the change.
      let lift: number, foot: number, roofZ: number;
      if (SLOPE_BUILDINGS_FLAG.enabled) {
        const outer = (polys[0]?.[0] ?? []) as [number, number][];
        const seat = !terrain ? seatOnSlope(null, eave, base)
          : this.look.slopeSeat ? seatOnSlope(groundRange(outlineSamples(outer).map((q) => m.queryTerrainElevation(q))) ?? { lo: 0, hi: 0 }, eave, base)
          : (() => { const c = extrusionCentroid(outer), g = (c && m.queryTerrainElevation(c)) ?? 0; return { foot: base + g, roof: eave + g, ground: g }; })();
        lift = seat.roof - eave; foot = seat.foot; roofZ = seat.roof;
      } else {
        const ground = terrain ? (m.queryTerrainElevation([first[0], first[1]]) ?? 0) : 0;
        lift = ground; foot = base + ground; roofZ = eave + ground;
      }
      const wall = this.wallColour(p, h);
      const seenOne = !!this.look.seenKey && p[this.look.seenKey] === 1;
      const scanOne = scanOn && Number(p[this.look.scanKey!]) > 0;
      if (scanOne) scannedCount++;
      // Pitched: the roof colour; a flat top: the tin / membrane grey; both varied per building (three/roof-colour.ts).
      // A seen or targeted building's flat top keeps its walls' colour (lighter, the sun on the glass) as before.
      const marked = seenOne || (!!this.look.target && p.id === this.look.target);
      const roof = !pitched && !guess && marked ? null : roofBaseColour(p, seedOf(String(p.id)), this.look, !pitched && !guess);
      for (const poly of polys) {
        const lngLat = poly[0] as [number, number][];
        const ring = lngLat.map(([x, y]) => toLocal(x, y));
        if (scanOne) skinned.push({ ring, height: h + lift, lit: 0, seed: 0, base: foot });
        if (edgesOn && seenOne) {
          const tt = f as MapGeoJSONFeature & TileTagged, z0 = foot, z1 = roofZ;
          for (let i = 0; i < ring.length - 1; i++) {
            if (tt._z !== undefined && onTileCut(lngLat[i], lngLat[i + 1], tt._z, tt._x!, tt._y!)) continue;
            const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
            edgePos.push(x0, y0, z0, x0, y0, z1, x0, y0, z1, x1, y1, z1);
          }
        }
        const from = out.kinds.length;
        const area = guess ? Math.abs(ring.reduce((a, [x0, y0], i) => { const [x1, y1] = ring[(i + 1) % ring.length]; return a + x0 * y1 - x1 * y0; }, 0)) / 2 : 0;
        if (pitched) buildRoof(ring, roofZ, rise, roofShape(p.roof)!, out, frame);
        else if (guess && poly.length === 1 && area > 30 && area < 2500) buildRoof(ring, h + lift, Math.min(6, Math.max(2, Math.sqrt(area) * 0.18)), 'hipped', out, frame);
        else flatRoof(ring, h + lift, out);
        for (let i = from; i < out.kinds.length; i++) {
          // A seen building's flat top lighter than its walls (the sun on the glass), the others' a shade darker.
          // Every colour written as given (display values): the shader multiplies it by a display-space light, as
          // volumes-layer and maquette-layer do; col.set would turn it linear first (the near-black roofs, note b).
          if (out.kinds[i] === 1 || !roof) { col.setStyle(wall, THREE.LinearSRGBColorSpace); if (out.kinds[i] === 0 && !roof) { if (seenOne) { col.multiplyScalar(1.18); col.r = Math.min(1, col.r); col.g = Math.min(1, col.g); col.b = Math.min(1, col.b); } else col.multiplyScalar(0.96); } } else col.setStyle(roof, THREE.LinearSRGBColorSpace);
          colours.push(col.r, col.g, col.b);
          mats.push(out.kinds[i] === 0 ? mat : 0);
          scans.push(scanOne ? 1 : 0);
        }
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out.positions), 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(colours), 3));
    geom.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(out.uvs), 2));
    geom.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mats), 1));
    geom.setAttribute('aScan', new THREE.BufferAttribute(new Float32Array(scans), 1));
    this.casterVersion++;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgePos), 3));
    if (this.look.edgeColor) this.edgeMaterial.color.set(this.look.edgeColor);
    // The wall skin of the scanned buildings (two triangles a wall, 0.25 m outward, three/walls.ts).
    const sg = new THREE.BufferGeometry();
    const walls = buildWalls(skinned);
    sg.setAttribute('position', new THREE.BufferAttribute(walls.positions, 3));
    if (this.look.scanColor) this.scanUniforms.uScanColor.value.set(this.look.scanColor);
    if (this.skin) { this.skin.geometry.dispose(); this.skin.geometry = sg; this.skin.visible = skinned.length > 0; }
    else { this.skin = new THREE.Mesh(sg, this.skinMaterial); this.skin.frustumCulled = false; this.skin.visible = skinned.length > 0; this.scene.add(this.skin); }
    if (scanOn) console.info(`scan: ${scannedCount} buildings flagged ${this.look.scanKey} in view, ${walls.positions.length / 9} wall triangles`);
    if (this.edges) { this.edges.geometry.dispose(); this.edges.geometry = eg; this.edges.visible = edgePos.length > 0; }
    else { this.edges = new THREE.LineSegments(eg, this.edgeMaterial); this.edges.frustumCulled = false; this.edges.visible = edgePos.length > 0; this.scene.add(this.edges); }
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    // the snow gathering on the clip's clock (core/snow-ramp.ts): the roofs' share of it, over the cover's own amount
    const ramp = snowRampNow();
    this.uniforms.uSnow.value = ramp === null ? this.snowBase : this.snowBase * roofShare(ramp);
    if (m) {
      const c = m.getCenter(), key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${this.tiles}`;
      if (key === this.stillKey) this.stillFrames++; else { this.stillKey = key; this.stillFrames = 0; }
      const terrainNow = !!m.getTerrain();
      if (this.builtTerrain !== null && terrainNow !== this.builtTerrain && m.getZoom() >= this.look.minZoom) { this.lastKey = ''; this.lastBuild = performance.now(); this.build(); }
      else if (this.stillFrames === 8 && key !== this.lastKey) this.rebuild();
    }
    if (!this.renderer || !this.mesh?.visible || (!this.mesh.geometry.getAttribute('position')?.count && !this.edges?.visible && !this.skin?.visible)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // The reveal's front, published by the map's reveal each frame (Play and the export on the clip's clock).
    const f = this.look.scanKey ? revealFrontNow() : null, u = this.scanUniforms;
    if (f && this.toLocalNow) {
      const [cx, cy] = this.toLocalNow(f.lng, f.lat);
      u.uScanOn.value = 1; u.uScanCentre.value.set(cx, cy); u.uScanFront.value = f.front; u.uScanRadius.value = f.look.radiusKm; u.uScanEdge.value = f.look.edge; u.uScanSweep.value = f.look.mode === 'sweep' ? 1 : 0; u.uScanFrom.value = f.look.fromBearing;
    } else u.uScanOn.value = 0;
    setRlCsm(this.map, this.origin, this.uniforms);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
