// Reflections in real water: the buildings in view mirrored below the water's level, dark and translucent, drawn ONLY
// inside the basemap's water polygons (a stencil mask: the Hudson, the lake in Cluj's Central Park), never on land.
// Rebuilt when the map rests; off unless fx.reflections is on. The same water as a bright mirror of the sky and the
// city. The water polygons stand on their own (with or without buildings, each vertex on the terrain's drawn height);
// the mirrored city is read from the tiles of whichever buildings the map draws (the module's, else the basemap's
// extrusions), the ones near the water only and at close frames only; farther out the mirror holds the sky, the clouds
// and the glints. Evening: the mirror's target holds the mirrored sky and clouds first, then the shaded facades; the
// surface reads it through the waves and the small ripples, faded at the shore by the map's terrain height map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap, type MapGeoJSONFeature } from 'maplibre-gl';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { vectorSource } from '../map/streets';
import { BUILDING_LAYERS } from '../map/building-pick';
import { drawLayer, localFrame, setLayerCamera, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { mirrorTarget } from '../core/quality-tiers';
import { mirrorShareAt } from '../core/gpu-tier';
import { tierQualityLevel } from '../map/quality';
import { leanWaterMaterial } from './lean-water';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { nextFrame } from '../map/frame-cap';
import { dataUrl } from '@orizont3d/data/data';
import { FLOOD_SOURCE, NO_DEPTH_BAND, bandsOf, chaikin, floodSourceId, depthTints, extentAt, extentLook, extentPolygons, officialFloodClock } from '../core/official-flood';
import { floodClock } from '../core/flood-water';
import { applyCloudField, applyWaterLook, mirrorFacadeMaterial, mirrorSkyMaterial, setSunDir, waterSurfaceMaterial, waterUniforms, type WaterUniforms } from './water-mirror';
import { WATER, footprintToWater, frameElevations, heightMapBox, inBounds, localLevel, mirrorShare, mirroredWalls, momentFacadeLight, paddedBounds, reachVerdict, unionBox, reflectZ, type WallAttrs, type WaterLook, type XY } from '../core/water';
import { isMirrorSource } from './mirror-source';
import type { Clouds } from '../core/clouds';

/** The map's float texture of the terrain's height, wrapped for three, and the Mercator box it covers. */
interface HeightMap { gl: WebGLTexture; tex: THREE.ExternalTexture; bounds: [number, number, number, number] }

export interface ReflectionsLook { enabled: boolean; opacity: number; tint: string; /** The LEAN wave surface over the water, its opacity, scale and colour. */ ripples: boolean; rippleOpacity: number; rippleScale: number; rippleColor: string }

/** The terrain height map's pixels: a 30 m DEM needs no more over a few kilometres of water. */
const HEIGHT_MAP_PX = 1024;

/** Night: what the mirror did last, readable from the console as `window.__odWater` on a Play (cheap counters,
 *  no timers): how many times prerender ran and drew, what the target holds (the sky quad, the mirrored walls'
 *  triangles), what the last rebuild found (water polygons, buildings in the tiles, buildings kept near the water),
 *  the level and the key of the frame, the height map, and the last error (prerender fails soft, never the frame). */
export interface WaterDiag { /** fx.floodWater: 'off', or the tier the surface is drawn at ('tier 0' full .. 'tier 3' lite). */ flood: string; /** What the surface is drawn in: the basemap's water, an official flood extent, or 'no-data' (an extent asked for, no polygon: nothing drawn). */ extent: string; prerenders: number; drawn: number; lastTriangles: number; target: [number, number]; sky: boolean; mirrorMeshes: number; mirrorTriangles: number; water: number; city: number; found: number; z0: number; zoom: number; key: string; near: number; max: number; stretch: number; heightMap: boolean; lastError: string; reaching: number; pitchForHalf: number; pitch: number; facadeLight: number;
  /** The Three layers asked for by fx.waterMirror.layers and the ones drawn in the mirror at the last prerender. */
  layersAsked: number; layersDrawn: number }
/** A 1 x 1 transparent texture: the mirror's place when no mirror is rendered (the shader's sky shows). */
const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
BLANK.needsUpdate = true;
/** The smoothed scene extents read once per URL (fx.waterMirror.extent.sceneUrl). */
/** In an export, the water is rebuilt at most once every this many drawn frames (the camera moves little in 10 frames;
 *  the surface stays placed in the world, only its window lags). */
export const EXPORT_REBUILD_EVERY = 10;
const sceneExtents = new Map<string, 'loading' | { rp: number; geometry: MapGeoJSONFeature['geometry'] }[]>();
export const waterDiag: WaterDiag = { flood: 'off', extent: 'basemap', prerenders: 0, drawn: 0, lastTriangles: 0, target: [0, 0], sky: false, mirrorMeshes: 0, mirrorTriangles: 0, water: 0, city: 0, found: 0, z0: 0, zoom: 0, key: '', near: 0, max: 0, stretch: 1, heightMap: false, lastError: '', reaching: -1, pitchForHalf: 0, pitch: 0, facadeLight: 1, layersAsked: 0, layersDrawn: 0 };
if (typeof window !== 'undefined') (window as unknown as { __odWater: WaterDiag }).__odWater = waterDiag;

/** The buildings the map draws, read from their tiles (not from what is rendered this frame): the module's layer
 *  (od:cladiri-3d, its source, `h` in metres), else the basemap's own extrusions when it shows any (`render_height`);
 *  none when the frame has no building in 3D (a mirror of invented volumes would be a lie). */
function cityFeatures(m: MLMap, basemap: string): { features: MapGeoJSONFeature[]; height: (f: MapGeoJSONFeature) => number } {
  const own = m.getLayer('od:cladiri-3d') as { source?: string; sourceLayer?: string } | undefined;
  if (own?.source && m.getSource(own.source)) return { features: finestFeatures(m, own.source, own.sourceLayer ?? 'buildings'), height: (f) => Number(f.properties?.h ?? 0) };
  const base = m.getStyle().layers.find((l) => l.type === 'fill-extrusion' && 'source-layer' in l && l['source-layer'] === 'building' && m.getLayoutProperty(l.id, 'visibility') !== 'none');
  if (!base) return { features: [], height: () => 0 };
  return { features: finestFeatures(m, basemap, 'building'), height: (f) => Number(f.properties?.render_height ?? f.properties?.height ?? 0) };
}

/** One water polygon as a flat mesh with its own height per vertex (a sloping river follows the terrain the map
 *  drapes it on): the outer ring and its holes triangulated as the volumes layer does its roofs. */
function waterPolygon(outer: XY[], holes: XY[][], z: number[], tint = 0, band = NO_DEPTH_BAND): THREE.BufferGeometry | null {
  const toV = (r: XY[]) => r.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y));
  const o = toV(outer), hs = holes.map(toV);
  let tris: number[][] = [];
  try { tris = THREE.ShapeUtils.triangulateShape(o, hs); } catch { return null; }
  const all = [...o, ...hs.flat()];
  const pos: number[] = [];
  for (const t of tris) for (const i of t) { const p = all[i]; if (p) pos.push(p.x, p.y, z[i] ?? 0); }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // The polygon's depth tint (0 on the basemap's water; an official extent's depth class, core/official-flood.ts).
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(tint), 1));
  // fx.floodWater: the polygon's official depth class (0..3; NO_DEPTH_BAND where none is given, and on the basemap's water).
  g.setAttribute('aBand', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(band), 1));
  return g;
}

export class ReflectionLayer implements CustomLayerInterface {
  /** B14.3: the frames counted while the water waits to be built during the approach. */
  private approachTry = 0;
  /** B12.3: the scenario the surface was built for, its plane without the lift, and the lift now (metres). */
  private builtRp: number | null = null;
  private z0base = 0;
  /** the terrain's exaggeration when the surface is one level plane (flatAt), 1 otherwise: the lift scales with it */
  private exag = 1;
  private lift = 0;
  /** B8a: the matrices of the trees' mirrored draw (kept, written each prerender). */
  private vpMirror = new THREE.Matrix4();
  private reflectM = new THREE.Matrix4();
  private originInv = new THREE.Matrix4();
  readonly id = 'three:reflections';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mask?: THREE.Mesh;
  /** The water's own surface, the LEAN waves moving on the shared clock (still under reduced motion). */
  private surface?: THREE.Mesh;
  private surfaceTime = { value: 0 };
  private lights?: THREE.Group;
  private still = prefersReducedMotion();
  private mirror?: THREE.Mesh;
  private maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: true, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  private mirrorMat = new THREE.MeshBasicMaterial({ color: '#1d2a33', transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.KeepStencilOp });
  private lastKey = '';

  /** The bright mirror. The mirrored sky and city in their own scene, drawn into `target` before
   *  the map's frame (prerender), the water's surface reading it. One set of uniforms for the surface, kept across
   *  rebuilds. */
  private water: WaterLook = { ...WATER };
  private waterScene = new THREE.Scene();
  private mirrorScene = new THREE.Scene();
  /** The mapped lamps' heads mirrored under the water (fx.waterMirror.lamps): one instanced draw, rebuilt when the
   *  lamps layer rebuilds (its headsVersion) or the mirror's frame moves. */
  private lampMirror?: THREE.InstancedMesh;
  private lampsSeen = -1;
  private mirrorFrame?: { toLocal: ToLocal; z0: number; rings: XY[][] };
  private waterSurface?: THREE.Mesh;
  private waterMirror?: THREE.Mesh;
  private skyQuad?: THREE.Mesh;
  private target?: THREE.WebGLRenderTarget;
  private u: WaterUniforms = waterUniforms(this.water, this.surfaceTime);
  private inv = new THREE.Matrix4();
  private eye = new THREE.Vector4();
  /** The local frame of the last rebuild (the cloud layer's origin is placed in it each frame). */
  private toLocal?: ToLocal;
  /** Where the cloud layer's field has its origin, asked when needed (it re-centres as the map moves). */
  private cloudOrigin: () => [number, number] | null = () => null;
  /** The sky colours of the last clock tick (kept so a look change does not undo them) and the cloud
   *  look the mirror holds, for the tint of the hour. */
  private moment?: { sky: string; horizon: string };
  private clouds: Clouds | null = null;
  /** The neutral light on the mirrored facades, by the clock's sun. */
  private facadeLight = { value: 1 };
  private sunAltitude: number | null = null;
  /** The terrain height map in the map's own context (a float texture MapLibre draws the DEM into), wrapped for
   *  three; redrawn when the water's box or the terrain tiles change, never per frame. */
  private hm?: HeightMap;
  private hmDirty = true;
  /** fx.floodWater: the prerenders counted, for the mirror's frame skip on the lower tiers. */
  private mirrorFrames = 0;
  private gl?: WebGL2RenderingContext;
  private look: ReflectionsLook;
  constructor(look: ReflectionsLook, water?: WaterLook) { this.look = look; if (water) this.setWater(water); this.mirrorMat.opacity = look.opacity; this.mirrorMat.color.set(look.tint); }

  setWater(look: WaterLook) {
    // Inside an official flood extent the look is the flat, semi-transparent one (core/official-flood.ts).
    const water = extentLook(look);
    const again = JSON.stringify(water) !== JSON.stringify(this.water);
    this.water = water;
    applyWaterLook(this.u, water);
    this.applyMomentSky();
    this.applyFacadeLight();
    if (again) { this.lastKey = ''; this.rebuild(); }
  }

  /** The real sun of the place and moment (map/atmosphere.ts sunAt): the glint's direction. */
  setSun(sun: { azimuth: number; altitude: number }) { this.sunAltitude = sun.altitude; setSunDir(this.u, sun.azimuth, sun.altitude); this.applyFacadeLight(); this.map?.triggerRepaint(); }

  /** The clock's tick (map/style-layers.ts applyTime): the glint follows the sun, and with the look's
   *  `sky: 'moment'` the mirror's sky takes the colours the map draws at that sun (the zenith into `skyTop`, the
   *  horizon into `skyHorizon`), the clouds' tint of the hour with them: two uniforms, no rebuild. */
  setMoment(sun: { azimuth: number; altitude: number }, sky: { sky: string; horizon: string }, cloudColour?: string) {
    this.moment = sky;
    this.sunAltitude = sun.altitude;
    setSunDir(this.u, sun.azimuth, sun.altitude);
    this.applyMomentSky();
    this.applyFacadeLight();
    if (cloudColour !== undefined && this.clouds && !this.clouds.color) this.u.uCloudColor.value.set(cloudColour);
    this.map?.triggerRepaint();
  }

  private applyMomentSky() {
    if (this.water.sky !== 'moment' || !this.moment) return;
    this.u.uSkyTop.value.set(this.moment.sky); this.u.uSkyHor.value.set(this.moment.horizon);
  }

  /** With `facadeLight: 'moment'` the mirrored walls take the colour the map paints the buildings with now (the night /
   *  day colour changes on the clock) and the neutral light of the sun's altitude; 'look' keeps both as built. */
  private applyFacadeLight() {
    const on = this.water.facadeLight === 'moment' && this.sunAltitude !== null;
    this.facadeLight.value = on ? momentFacadeLight(this.sunAltitude!) : 1;
    waterDiag.facadeLight = this.facadeLight.value;
    const mat = this.waterMirror?.material as THREE.ShaderMaterial | undefined;
    if (!on || !mat || !this.map?.getLayer('od:cladiri-3d')) return;
    const paint = this.map.getPaintProperty('od:cladiri-3d', 'fill-extrusion-color' as never);
    if (typeof paint === 'string') (mat.uniforms.uColor.value as THREE.Color).set(paint);
  }

  /** The cloud layer's look and colour of the moment, and where its field's origin is (three/cloud-layer.ts
   *  centreLngLat), so the mirror holds the same clouds as the sky. */
  setClouds(clouds: Clouds | null, colour: string, origin: () => [number, number] | null) {
    this.cloudOrigin = origin;
    this.clouds = clouds;
    applyCloudField(this.u, clouds, colour);
    this.map?.triggerRepaint();
  }

  setLook(look: ReflectionsLook) {
    const again = look.ripples !== this.look.ripples || look.rippleScale !== this.look.rippleScale || look.rippleColor !== this.look.rippleColor;
    this.look = look; this.mirrorMat.opacity = look.opacity; this.mirrorMat.color.set(look.tint);
    if (this.surface) { (this.surface.material as THREE.MeshStandardMaterial).opacity = look.rippleOpacity; }
    if (again) { this.lastKey = ''; this.rebuild(); } else this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.gl = gl as WebGL2RenderingContext;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.onIdle);
    // A playing clip repaints every frame and the map may never go idle; the water and the buildings are read
    // again once the camera stops and as tiles arrive (debounced; nothing is rebuilt when the counts are the same).
    map.on('moveend', this.soon); map.on('sourcedata', this.soon);
    map.on('sourcedata', this.terrainChanged);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.onIdle); this.map?.off('moveend', this.soon); this.map?.off('sourcedata', this.soon);
    this.map?.off('sourcedata', this.terrainChanged);
    if (this.timer) clearTimeout(this.timer);
    for (const x of [this.mask, this.mirror, this.surface, this.waterSurface, this.waterMirror, this.skyQuad]) x?.geometry.dispose();
    for (const x of [this.waterSurface, this.waterMirror, this.skyQuad]) (x?.material as THREE.Material | undefined)?.dispose();
    if (this.skyQuad) this.mirrorScene.remove(this.skyQuad); this.skyQuad = undefined;
    this.target?.dispose(); this.target = undefined; this.u.uRefl.value = null;
    this.dropHeightMap();
    (this.surface?.material as THREE.Material | undefined)?.dispose();
    this.maskMat.dispose(); this.mirrorMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private timer?: ReturnType<typeof setTimeout>;
  private soon = () => {
    // An export drives its own frames: the geometry is read at once, so the same step holds the same water in every
    // run. Each export frame's jump (moveend) and each arriving tile (sourcedata) rebuilt the whole water and its
    // mirrored city at once; now they only mark it, and prerender rebuilds it once every EXPORT_REBUILD_EVERY drawn
    // frames (a frame count, so every run draws the same water; a scenario change still at once).
    if (exporting()) { this.exportDirty = true; return; }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = undefined; if (!this.map?.isMoving()) this.rebuild(true); }, 350);
  };
  /** A terrain tile arrived: the height map is drawn again at the next frame. */
  private terrainChanged = (e: { sourceId?: string; isSourceLoaded?: boolean }) => {
    const terrain = this.map?.getTerrain();
    if (terrain && e.sourceId === terrain.source) this.hmDirty = true;
  };
  private counts = '';
  private exportDirty = false;
  private onIdle = () => { if (exporting()) this.exportDirty = true; else this.rebuild(); };
  private exportFrames = 0;

  private rebuild = (recount: unknown = false) => {
    const m = this.map;
    // An official extent's water is built only up close (z15+); the wide views keep the official map's own fill.
    if (!m || m.getZoom() < (this.water.extent ? 15 : 12)) return;
    const c = m.getCenter();
    const ext0 = this.water.enabled ? this.water.extent ?? null : null;
    const nowRp = ext0?.cycle ? extentAt(ext0, officialFloodClock()).rp : ext0?.rp;
    const key = `${c.lng.toFixed(4)},${c.lat.toFixed(4)},${Math.floor(m.getZoom())},${m.getBearing().toFixed(0)}${this.water.reachCull ? `,p${Math.round(m.getPitch() / 5)}` : ''}${nowRp ? `,rp${nowRp}` : ''}`;
    if (key === this.lastKey && recount !== true) return;
    const src = vectorSource(m);
    if (!src) return;
    // The surface is ONE official flood extent's own polygons, read from the place's `flood-anar` tiles, in place of
    // the basemap's water. Without that source on the map (the pipeline step has not run, or the official layer is not
    // shown) there is no polygon, so no surface: nothing stands in for it.
    const ext = ext0 && nowRp ? { ...ext0, rp: nowRp } : ext0;
    this.builtRp = nowRp ?? null;
    const fsrc = ext ? floodSourceId(m) : null;
    const official = ext ? extentPolygons(fsrc ? (finestFeatures(m, fsrc, FLOOD_SOURCE) as never) : [], ext.rp) : null;
    const tints = official ? depthTints(official) : [], bands = official ? bandsOf(official) : [];
    const water: { geometry: MapGeoJSONFeature['geometry']; tint: number; band: number }[] = official
      ? official.map((p, i) => ({ geometry: { type: 'Polygon', coordinates: [p.outer, ...p.holes] }, tint: tints[i], band: bands[i] }))
      : finestFeatures(m, src, 'water').map((f) => ({ geometry: f.geometry, tint: 0, band: NO_DEPTH_BAND }));
    // The official extents leave out the minor bed, so our one level surface (flatAt) also covers the basemap's water
    // polygons in view.
    if (official && ext?.flatAt != null) for (const f of finestFeatures(m, src, 'water')) water.push({ geometry: f.geometry, tint: 0, band: NO_DEPTH_BAND });
    if (ext?.sceneUrl) {
      const got = sceneExtents.get(ext.sceneUrl);
      if (!got) {
        sceneExtents.set(ext.sceneUrl, 'loading');
        void fetch(dataUrl(ext.sceneUrl)).then((r) => (r.ok ? r.json() : null)).then((fc: { features: { geometry: MapGeoJSONFeature['geometry']; properties: { kind: string; rp: number } }[] } | null) => {
          sceneExtents.set(ext.sceneUrl!, (fc?.features ?? []).filter((f) => f.properties.kind === 'extent').map((f) => ({ rp: f.properties.rp, geometry: f.geometry })));
          this.lastKey = ''; this.rebuild(true);
        }).catch(() => sceneExtents.set(ext.sceneUrl!, []));
      }
      water.length = 0;
      if (Array.isArray(got)) for (const f of got) if (f.rp === ext.rp) water.push({ geometry: f.geometry, tint: 0, band: NO_DEPTH_BAND });
    }
    if (ext?.around) {
      const [lng, lat, r] = ext.around, dx = r / (Math.cos((lat * Math.PI) / 180) * 111320), dy = r / 110540;
      water.length = 0;
      water.push({ geometry: { type: 'Polygon', coordinates: [[[lng - dx, lat - dy], [lng + dx, lat - dy], [lng + dx, lat + dy], [lng - dx, lat + dy], [lng - dx, lat - dy]]] }, tint: 0, band: NO_DEPTH_BAND });
    }
    // The dark silhouette (fx.reflections) mirrors what the module's layers render; the bright mirror reads the tiles.
    const layers0 = this.look.enabled && !(this.water.liveMirror === false && !exporting()) ? BUILDING_LAYERS.filter((l) => m.getLayer(l)) : [];
    const rendered = layers0.length ? m.queryRenderedFeatures({ layers: layers0 }) : [];
    // No mirror rendered live (liveMirror false) = no mirrored city to compute either; the export keeps it.
    const noLiveCity = this.water.liveMirror === false && !exporting();
    const city = this.water.enabled && !noLiveCity && m.getZoom() >= this.water.cityFromZoom ? cityFeatures(m, src) : { features: [] as MapGeoJSONFeature[], height: () => 0 };
    const counts = `${water.length}/${rendered.length}/${city.features.length}`;
    if (key === this.lastKey && counts === this.counts) return;
    this.lastKey = key; this.counts = counts;
    Object.assign(waterDiag, { flood: ext && this.water.flood ? `tier ${this.water.flood.tier}` : 'off', extent: ext ? (official!.length ? `official 1 in ${ext.rp}` : 'no-data') : 'basemap', water: water.length, city: city.features.length, found: 0, zoom: m.getZoom(), key, near: this.water.near, max: this.water.max, stretch: this.water.facadeStretch, mirrorMeshes: 0, mirrorTriangles: 0 });
    const toLocal: ToLocal = localFrame(c, this.origin);
    this.toLocal = toLocal;
    const terrain = !!m.getTerrain();
    // The terrain's drawn height, NaN where no DEM tile is in yet (filled with the water's mean level below, never 0:
    // a 0 among 340 m vertices would be a spike).
    const elev = (lng: number, lat: number) => (terrain ? m.queryTerrainElevation([lng, lat]) ?? NaN : 0);
    // The water: the basemap's water polygons in view, each vertex at the terrain's drawn height there (a river slopes;
    // one mean level left half of it under the terrain's depth), as the stencil mask and the mirror's surface.
    const polys: { outer: XY[]; holes: XY[][]; z: number[]; tint: number; band: number }[] = [];
    const points: { x: number; y: number; z: number }[] = [];
    for (const f of water) {
      for (const poly0 of polygonsOf(f.geometry) as number[][][][]) {
        const poly = ext?.smooth ? poly0.map((r) => chaikin(r, ext.smooth)) : poly0;
        const [outer, ...holes] = poly;
        if (!outer || outer.length < 4) continue;
        const z: number[] = [];
        const local = (r: number[][]) => r.map(([x, y]) => toLocal(x, y));
        for (const r of [outer, ...holes]) for (const [x, y] of r.slice(0, -1)) { const e = elev(x, y); z.push(e); const [lx, ly] = toLocal(x, y); points.push({ x: lx, y: ly, z: e }); }
        polys.push({ outer: local(outer), holes: holes.map(local), z, tint: f.tint, band: f.band });
      }
    }
    // The mirror's plane: the level of the water near the view's centre (a river drops metres across the loaded tiles).
    const exag = terrain ? (m.getTerrain()?.exaggeration ?? 1) : 0;
    this.exag = ext?.flatAt != null ? exag : 1;
    const z0 = ext?.flatAt != null ? ext.flatAt * exag : localLevel(points, this.water.levelRadius);
    if (ext?.flatAt != null) for (const p of polys) p.z = p.z.map(() => z0);
    this.u.uLevel.value = z0 + this.lift; this.z0base = z0; waterDiag.z0 = z0;
    const waterGeoms: THREE.BufferGeometry[] = [];
    const rings: XY[][] = [];
    for (const p of polys) {
      const g = waterPolygon(p.outer, p.holes, p.z.map((e) => (Number.isFinite(e) ? e : z0)), p.tint, p.band);
      if (g) { waterGeoms.push(g); rings.push(p.outer); }
    }
    const ground = (lng: number, lat: number) => { const e = elev(lng, lat); return Number.isFinite(e) ? e : z0; };
    // The buildings in view, mirrored below the water's level (the silhouette's own meshes, as before).
    const seen = new Set<string>(), parts: THREE.BufferGeometry[] = [];
    for (const f of rendered) {
      const id = String(f.properties?.id ?? '');
      // At most the look's `max` mirrored buildings
      if (!id || seen.has(id) || parts.length >= Math.min(2500, this.water.max ?? 2500)) continue;
      seen.add(id);
      const h = Number(f.properties?.h ?? 0);
      const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : null;
      if (!ring || ring.length < 4 || !(h > 0)) continue;
      const shape = new THREE.Shape((ring as number[][]).map(([x, y]) => new THREE.Vector2(...toLocal(x, y))));
      parts.push(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).scale(1, 1, -1).translate(0, 0, z0));
    }
    for (const x of [this.mask, this.mirror]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    this.mask = this.mirror = undefined;
    for (const x of [this.waterSurface, this.waterMirror]) if (x) { this.waterScene.remove(x); this.mirrorScene.remove(x); x.geometry.dispose(); (x.material as THREE.Material).dispose(); }
    this.waterSurface = this.waterMirror = undefined;
    if (!waterGeoms.length) { m.triggerRepaint(); return; }
    const waterGeom = mergeGeometries(waterGeoms)!.translate(0, 0, 0.1);
    for (const g of waterGeoms) g.dispose();
    // The bright mirror: the water's surface always; the mirrored city when the frame is close and has buildings.
    if (this.water.enabled) {
      this.waterSurface = new THREE.Mesh(waterGeom.clone().translate(0, 0, 0.15), waterSurfaceMaterial(this.u));
      this.waterSurface.frustumCulled = false;
      this.waterScene.add(this.waterSurface);
      // The terrain height map's reach, the water's box with a margin (drawn at the next prerender).
      const box = unionBox(rings, 300);
      if (box && terrain && this.water.shoreFade > 0) {
        const o = MercatorCoordinate.fromLngLat(c, 0);
        const { bounds, local } = heightMapBox(box, o, o.meterInMercatorCoordinateUnits());
        this.u.uHmBox.value.set(local[0], local[1], local[2], local[3]);
        this.hmBounds = bounds; if (this.hm) this.hm.bounds = bounds;
        this.hmDirty = true;
      }
      const boxes = paddedBounds(rings, this.water.near);
      // Only the buildings whose image can reach the water in this frame, true heights.
      const cull = !!this.water.reachCull;
      const fov = m.getVerticalFieldOfView();
      const rays = frameElevations(m.getPitch(), fov);
      const reach: { h: number; d: number }[] = [];
      const found: { ring: XY[]; base: number; top: number; d: number }[] = [];
      for (const f of city.features) {
        const h = city.height(f);
        if (!(h > 0)) continue;
        for (const poly of polygonsOf(f.geometry)) {
          const outer = poly[0];
          if (!outer || outer.length < 4) continue;
          const ring = outer.map(([x, y]) => toLocal(x, y));
          if (!inBounds(ring[0], boxes)) continue;
          if (cull) {
            const dw = footprintToWater(ring, rings, this.water.near);
            if (!(mirrorShare(h, dw, rays.flattest) > 0)) continue;
            reach.push({ h, d: dw });
          }
          const g = ground(outer[0][0], outer[0][1]);
          found.push({ ring, base: g, top: g + h * (cull ? 1 : Math.max(0.1, this.water.facadeStretch)), d: Math.hypot(ring[0][0], ring[0][1]) });
        }
      }
      found.sort((p, q) => p.d - q.d).splice(this.water.max);
      waterDiag.found = found.length;
      { const v = cull ? reachVerdict(reach, m.getPitch(), fov) : null; waterDiag.reaching = v ? v.reaching : -1; waterDiag.pitchForHalf = v ? Math.round(v.pitchForHalf * 10) / 10 : 0; waterDiag.pitch = m.getPitch(); }
      const pos: number[] = [], attrs: WallAttrs = { depth: [], normal: [], uv: [], h: [] };
      let u0 = 0;
      for (const b of found) u0 = mirroredWalls(b.ring, b.base, b.top, z0, pos, attrs, u0);
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('aDepth', new THREE.Float32BufferAttribute(attrs.depth, 1));
        g.setAttribute('aNormal', new THREE.Float32BufferAttribute(attrs.normal, 2));
        g.setAttribute('aUV', new THREE.Float32BufferAttribute(attrs.uv, 2));
        g.setAttribute('aH', new THREE.Float32BufferAttribute(attrs.h, 1));
        // The facades in the colour the map draws them when it is one colour, else the look's.
        const paint = m.getLayer('od:cladiri-3d') ? m.getPaintProperty('od:cladiri-3d', 'fill-extrusion-color' as never) : undefined;
        this.waterMirror = new THREE.Mesh(g, mirrorFacadeMaterial(typeof paint === 'string' ? paint : this.water.facadeHigh, this.water, this.u.uSunDir, this.facadeLight));
        this.waterMirror.frustumCulled = false;
        this.mirrorScene.add(this.waterMirror);
        waterDiag.mirrorMeshes = 1; waterDiag.mirrorTriangles = pos.length / 9;
      }
    }
    // The frame kept for the lamps' mirror (their layer may rebuild after this one)
    this.mirrorFrame = { toLocal, z0, rings };
    this.lampsSeen = -1;
    this.buildLampMirror();
    // The dark silhouette (fx.reflections): the mask and the mirrored extrusions, only with both.
    if (this.look.enabled && parts.length) {
      this.mask = new THREE.Mesh(waterGeom, this.maskMat);
      // The ripples, a thin lit surface over the same water, the LEAN wave normals under the Sun's side light.
      if (this.surface) { this.scene.remove(this.surface); this.surface.geometry.dispose(); (this.surface.material as THREE.Material).dispose(); this.surface = undefined; }
      if (this.look.ripples) {
        const mat = leanWaterMaterial(this.look.rippleColor, this.surfaceTime, this.look.rippleScale, 'z');
        mat.transparent = true; mat.opacity = this.look.rippleOpacity; mat.depthWrite = false;
        this.surface = new THREE.Mesh(this.mask.geometry.clone().translate(0, 0, 0.12), mat);
        this.surface.frustumCulled = false; this.surface.renderOrder = 3;
        if (!this.lights) { this.lights = new THREE.Group(); const sun = new THREE.DirectionalLight('#fff4e0', 1.6); sun.position.set(-0.5, -0.35, 1); this.lights.add(sun, new THREE.AmbientLight('#dfe8f0', 0.7)); this.scene.add(this.lights); }
        this.scene.add(this.surface);
      }
      this.mirror = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed()))!, this.mirrorMat);
      this.mask.renderOrder = 1; this.mirror.renderOrder = 2;
      for (const x of [this.mask, this.mirror]) { x.frustumCulled = false; this.scene.add(x); }
    } else waterGeom.dispose();
    for (const p of parts) p.dispose();
    m.triggerRepaint();
  };

  /** The eye in local metres from the camera set by setLayerCamera (as three/aerial.ts setEye): the Fresnel's view ray. */
  private setEye() {
    this.inv.copy(this.camera.projectionMatrix).invert();
    this.eye.set(0, 0, 1, 0).applyMatrix4(this.inv);
    if (Math.abs(this.eye.w) > 1e-12) this.u.uEye.value.set(this.eye.x / this.eye.w, this.eye.y / this.eye.w, this.eye.z / this.eye.w);
    this.u.uInvVP.value.copy(this.inv);
  }

  /** The height map's bounds asked for before its texture exists (made at the first prerender). */
  private hmBounds?: [number, number, number, number];

  /** The float texture the map draws the terrain's height into (needs EXT_color_buffer_float, which MapLibre
   *  asks for itself; without it, no shore fade). */
  private heightMap(gl: WebGL2RenderingContext): HeightMap | undefined {
    if (this.hm) return this.hm;
    if (!this.hmBounds || !gl.getExtension('EXT_color_buffer_float')) return undefined;
    const tex = gl.createTexture();
    if (!tex) return undefined;
    const was = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, HEIGHT_MAP_PX, HEIGHT_MAP_PX, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, was);
    this.hm = { gl: tex, tex: new THREE.ExternalTexture(tex), bounds: this.hmBounds };
    this.u.uHm.value = this.hm.tex; this.u.uHmSize.value.set(HEIGHT_MAP_PX, HEIGHT_MAP_PX);
    return this.hm;
  }

  private dropHeightMap() {
    if (!this.hm) return;
    this.gl?.deleteTexture(this.hm.gl);
    this.hm.tex.dispose();
    this.hm = undefined; this.u.uHm.value = null; this.u.uHmOn.value = 0;
  }

  /** fx.waterMirror: the mirrored sky and city into the reflection texture, with the map's projection, in MapLibre's
   *  offscreen pass (half the canvas's pixels, with mip levels: the waves blur it). Drawn even when the city is empty,
   *  so the target's mip chain is complete and reads as transparent (an incomplete texture samples opaque black). */
  /** The lamps' heads near the water, mirrored under its level (z' = 2 z0 - z), warm additive points; nothing
   *  unless fx.waterMirror.lamps and the lamps layer (fx.streetLamps) is on the map with its heads built. */
  private buildLampMirror() {
    const m = this.map, fr = this.mirrorFrame;
    if (this.lampMirror) { this.mirrorScene.remove(this.lampMirror); this.lampMirror.geometry.dispose(); (this.lampMirror.material as THREE.Material).dispose(); this.lampMirror = undefined; }
    if (!m || !fr || !this.water.lamps) return;
    const lamps = (m.getLayer('three:street-lamps') as unknown as { implementation?: { heads?: { lng: number; lat: number; z: number; col: string }[]; headsVersion?: number; nightShare?: number } } | undefined)?.implementation;
    this.lampsSeen = lamps?.headsVersion ?? -1;
    const night = lamps?.nightShare ?? 0;
    if (!lamps?.heads?.length || night <= 0.2) return;
    const boxes = paddedBounds(fr.rings, this.water.lampsNear ?? 60);
    const mats: THREE.Matrix4[] = [];
    const col = new THREE.Color();
    const colours: number[] = [];
    for (const h of lamps.heads) {
      const [x, y] = fr.toLocal(h.lng, h.lat);
      if (!inBounds([x, y], boxes)) continue;
      mats.push(new THREE.Matrix4().makeTranslation(x, y, 2 * fr.z0 - h.z));
      col.set(h.col); colours.push(col.r, col.g, col.b);
      if (mats.length >= 400) break;
    }
    if (!mats.length) return;
    const geo = new THREE.SphereGeometry(0.9, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 * night, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: false });
    const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((mm, i) => { mesh.setMatrixAt(i, mm); mesh.setColorAt(i, new THREE.Color(colours[i * 3], colours[i * 3 + 1], colours[i * 3 + 2])); });
    mesh.frustumCulled = false;
    this.lampMirror = mesh;
    this.mirrorScene.add(mesh);
  }

  prerender(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer, m = this.map;
    // The water is built DURING the camera's approach, not only once it rests (idle / moveend + 350 ms), so it is
    // there when the camera lands, also on a slow card; one try every 12 frames until a surface exists (a frame count,
    // never the wall clock: an export draws the same frames every run).
    if (m && this.water.enabled && !this.waterSurface && m.getZoom() >= (this.water.extent ? 15 : 12) && this.approachTry++ % 12 === 0) this.rebuild(true);
    if (m && this.exportDirty && exporting() && this.exportFrames++ % EXPORT_REBUILD_EVERY === 0) { this.exportDirty = false; this.rebuild(true); }
    if (!r || !m || !this.water.enabled || !this.waterSurface) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // B12.3: the rising surface: the scenario of the moment (a new extent when it changes) and its lift in metres,
    // applied to the water's scene and the mirror's plane (no rebuild for the lift: the same mesh, raised).
    const cyc = this.water.extent?.cycle ? extentAt(this.water.extent, officialFloodClock()) : null;
    if (cyc && cyc.rp !== this.builtRp) this.rebuild(true);
    const lift = cyc ? cyc.lift : 0;
    if (lift * this.exag !== this.lift) { this.lift = lift * this.exag; this.waterScene.position.z = this.lift; this.waterScene.updateMatrixWorld(true); this.u.uLevel.value = this.z0base + this.lift; }
    // The lamps' mirror follows the lamps layer's rebuilds (its heads come after the mirror's own rebuild)
    if (this.water.lamps) {
      const v = (m.getLayer('three:street-lamps') as unknown as { implementation?: { headsVersion?: number } } | undefined)?.implementation?.headsVersion ?? -1;
      if (v !== this.lampsSeen) this.buildLampMirror();
    }
    // The terrain's height over the water's box, by the map itself, when the box or the tiles changed.
    waterDiag.prerenders++;
    const shore = this.water.shoreFade > 0 && !!args.renderTerrainHeightMap;
    if (shore && this.hmDirty) {
      // The map's own draw of the terrain (experimental API): a failure there costs the shore fade, never the frame.
      try {
        const hm = this.heightMap(gl as WebGL2RenderingContext);
        if (hm) { args.renderTerrainHeightMap!({ texture: hm.gl, width: HEIGHT_MAP_PX, height: HEIGHT_MAP_PX, bounds: hm.bounds }); this.hmDirty = false; }
      } catch (e) { waterDiag.lastError = `heightMap: ${String(e)}`; this.dropHeightMap(); this.hmDirty = false; }
    }
    this.u.uHmOn.value = shore && this.hm ? 1 : 0;
    waterDiag.heightMap = this.u.uHmOn.value === 1;
    if (this.water.liveMirror === false && !exporting()) {
      this.setEye();
      if (this.u.uRefl.value !== BLANK) { this.u.uRefl.value = BLANK; m.triggerRepaint(); }
      return;
    }
    // Live, the mirror is a quarter of the frame and has NO mip chain (the full-size target with mipmaps regenerated
    // every frame reset the GPU); the export (offline, on the NVIDIA) keeps its half size and mipmaps.
    const live = !exporting();
    // With `?f=gpu-tier` the live share also follows the quality level (core/gpu-tier.ts mirrorShareAt); without the
    // flag tierQualityLevel is 0 and the share is the one above, as before.
    const { w, h } = mirrorTarget(r.domElement.width, r.domElement.height, live ? mirrorShareAt(tierQualityLevel(m), Math.min(0.25, this.water.targetScale ?? 0.5)) : this.water.targetScale ?? 0.5);
    const fresh = !this.target || this.target.width !== w || this.target.height !== h || this.target.texture.generateMipmaps === live;
    if (fresh) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, live
        ? { depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
        : { depthBuffer: true, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      this.u.uRefl.value = this.target.texture;
    }
    this.u.uTargetRes.value.set(w, h);
    // The mirrored sky first (a quad over the target, under everything), when the look asks for it.
    if (this.water.mirrorSky && !this.skyQuad) {
      this.skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mirrorSkyMaterial(this.u));
      this.skyQuad.frustumCulled = false; this.skyQuad.renderOrder = -1;
      this.mirrorScene.add(this.skyQuad);
    }
    if (this.skyQuad) this.skyQuad.visible = this.water.mirrorSky;
    const co = this.cloudOrigin();
    if (co && this.toLocal) { const [x, y] = this.toLocal(co[0], co[1]); this.u.uCloudOrigin.value.set(x, y); }
    setLayerCamera(this.camera, args, this.origin);
    this.setEye();
    // fx.floodWater's lower tiers: one mirror render serves `frameSkip` frames (after the mirror frame skip of
    // Threejs-Punk's performance knobs, MIT). Never in an export (it draws at tier 0) and never on a new target.
    const skip = this.water.flood?.frameSkip ?? 1;
    if (skip > 1 && !fresh && !exporting() && this.mirrorFrames++ % skip !== 0) return;
    r.resetState();
    r.setRenderTarget(this.target ?? null);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(this.mirrorScene, this.camera);
    // The other Three layers' scenes (the trees) mirrored into the same target, over the sky and the facades: the
    // frame's matrix reflected in the water's plane (main x origin x reflectZ(z0) x origin^-1).
    const mirrorLayers = this.water.layers ?? [];
    waterDiag.layersAsked = mirrorLayers.length; waterDiag.layersDrawn = 0;
    if (mirrorLayers.length) {
      this.reflectM.fromArray(reflectZ(this.u.uLevel.value));
      this.originInv.copy(this.origin).invert();
      this.vpMirror.fromArray(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>).multiply(this.origin).multiply(this.reflectM).multiply(this.originInv);
      for (const id of mirrorLayers) {
        const impl = (this.map?.getLayer(id) as { implementation?: unknown } | undefined)?.implementation;
        if (!isMirrorSource(impl)) continue;
        try { impl.drawMirror(r, this.vpMirror); waterDiag.layersDrawn++; } catch (e) { waterDiag.lastError = `${id}: ${String(e)}`; }
      }
    }
    r.setRenderTarget(null);
    waterDiag.drawn++; waterDiag.lastTriangles = r.info.render.triangles; waterDiag.target = [w, h]; waterDiag.sky = !!this.skyQuad?.visible;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer;
    if (!r) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    if (this.water.enabled) {
      // The bright water alone (no dark silhouette, no ripples layer under it): the surface reads the mirrored sky and
      // city, or its own sky where the target is empty.
      if (!this.waterSurface) return;
      // fx.floodWater: its surface says itself when it is frozen (reduced motion, core/flood-water.ts).
      const still = this.still || !!this.water.flood?.still;
      this.surfaceTime.value = floodClock(animSeconds() * (this.water.flow ?? 1), still); if (!still) nextFrame(this.map);
      this.u.uRes.value.set(r.domElement.width, r.domElement.height);
      setLayerCamera(this.camera, args, this.origin);
      this.setEye();
      drawLayer(r, this.waterScene, this.camera, args, this.origin);
      return;
    }
    if (!this.mask || !this.mirror) return;
    // A clean stencil for this layer, then the water mask (depth-tested: a building standing in front keeps its pixels out), then the mirrored city inside it; the stencil cleared after
    // so the map's own clipping masks start again from nothing.
    if (this.surface) { this.surfaceTime.value = this.still ? 0 : animSeconds() * (this.water.flow ?? 1); if (!this.still) nextFrame(this.map); }
    r.resetState();
    r.clearStencil();
    drawLayer(r, this.scene, this.camera, args, this.origin);
    r.clearStencil();
  }
}
