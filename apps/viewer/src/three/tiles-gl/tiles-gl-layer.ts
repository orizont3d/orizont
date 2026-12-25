// A 3D Tiles set in the MAP's own WebGL 2 context: a MapLibre custom layer (renderingMode '3d') that hosts
// 3d-tiles-renderer (0.5.4, Apache-2.0, THIRD_PARTY.md) with a three.js WebGLRenderer on the map's canvas and context,
// as the app's other three.js layers (three/renderers.ts mapRenderer). Drawn into the map's frame with the map's depth
// buffer, so a basemap building, the terrain or another three.js layer in front of a tile hides it, and a tile in
// front of them hides them. The GPU overlay (three/gpu/, WebGPU on a canvas of its own) stays for `?tiles3d=overlay`.
//
// Each frame: the scene-to-clip matrix (frames.ts sceneToClip: main x origin x vertical stretch) is the drawing
// camera's projection as it is; the LOD camera is measured back from the same matrix (clip-camera.ts) and drives the
// tile choice (screen-space error, frustum). The set is placed once its root is known (frames.ts tilesetToScene) and
// its vertical is recomputed each frame from the terrain (on / off, exaggeration, the ground's height at the anchor).
// The layer's origin is the set's own anchor, so the scene's numbers stay small near it.
// Not drawn during the globe's transition (the matrix is not a plain perspective then) nor in a video export (the host
// is never mounted there, App.tsx).
import * as THREE from 'three';
import { TilesRenderer, WGS84_ELLIPSOID } from '3d-tiles-renderer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { localFrame, type ToLocal } from '../layer-camera';
import { mapRenderer, releaseMapRenderer } from '../renderers';
import { isGeoreferenced } from '../gpu/placement';
import type { GpuLayerSpec } from '../gpu/layer-spec';
import { ClipCamera, setCameraFromClip } from './clip-camera';
import { lowestUp, sceneToClip, sphereScale, tilesetToScene, verticalPlacement, type VerticalMode } from './frames';
import { emptyCounters, type TilesCounters } from './bench-stats';
import { isWebGL2 } from './path';
import { adaptiveSize, applyPointLook, deepestBelow, pointLook, pointMaterial, underBudget, type PointLook } from './point-look';
import { EdlPass } from './edl';
import { exporting } from '../../core/anim-clock';

const DEG = 180 / Math.PI;

export interface TilesGlOptions {
  /** Screen-space error target, CSS pixels: lower loads more. */
  errorTarget?: number;
  /** 'lift' (objects, default) or 'stretch' (ground-like sets), frames.ts. */
  vertical?: VerticalMode;
  /** The geoid's height above the ellipsoid at the set, meters ('stretch' only); 0 when unknown. */
  geoid?: number;
  /** Point tiles' size, CSS pixels. */
  pointSize?: number;
  /** Cache, bytes. */
  cacheBytes?: number;
  /** The tiles chosen for a frame of this many pixels on its short side, whatever the canvas (Play's preview and the
   *  export's 1080 px frame pick the same tiles: Play = export); 0 = the canvas's own size. */
  lodShortSide?: number;
  /** Point tiles drawn with the point look (point-look.ts: budget, adaptive size, round points, color modes, class
   *  filter, EDL); absent = the plain fixed-size points. */
  points?: Partial<PointLook>;
}

/** Fills `c` from a TilesRenderer's events and state (both paths use it: the bench compares like with like). */
export function watchTiles(tiles: TilesRenderer, c: TilesCounters, changed?: () => void): () => void {
  const countPoints = (o: THREE.Object3D) => { let n = 0; o.traverse((x) => { if ((x as THREE.Points).isPoints) n += (x as THREE.Points).geometry.getAttribute('position')?.count ?? 0; }); return n; };
  const loaded = (e: { scene: THREE.Object3D; tile: { internal?: { depth?: number }; __depth?: number } }) => {
    c.parsed++;
    c.points += countPoints(e.scene);
    const d = e.tile.internal?.depth ?? e.tile.__depth ?? 0;
    if (d > c.maxDepth) c.maxDepth = d;
    changed?.();
  };
  const disposed = (e: { scene: THREE.Object3D }) => { c.points -= countPoints(e.scene); };
  const failed = () => { c.errors++; changed?.(); };
  const after = () => { c.visible = tiles.visibleTiles.size; c.resident = tiles.activeTiles.size; c.progress = tiles.loadProgress; };
  tiles.addEventListener('load-model', loaded as never);
  tiles.addEventListener('dispose-model', disposed as never);
  tiles.addEventListener('load-error', failed);
  tiles.addEventListener('update-after', after);
  return () => {
    tiles.removeEventListener('load-model', loaded as never);
    tiles.removeEventListener('dispose-model', disposed as never);
    tiles.removeEventListener('load-error', failed);
    tiles.removeEventListener('update-after', after);
  };
}

/** The export's wait on a tiles layer (pure): still loading unless it has no tiles, is not drawn this frame (the
 *  globe's transition) or failed; loading while its root is unknown, until two updates in a row asked for nothing, and
 *  while its last update was for another camera than the map's present one. */
export function tilesPending(s: { tiles: boolean; offFrame: boolean; error: boolean; rootKnown: boolean; quiet: number; updatedFor: string; cam: string }): boolean {
  if (!s.tiles || s.offFrame || s.error) return false;
  if (!s.rootKnown) return true;
  return s.quiet < 2 || s.updatedFor !== s.cam;
}

/** Updates in a row that asked for nothing (3d-tiles-renderer's own counters after an update). */
export const quietAfter = (prev: number, t: { isLoading: boolean; stats: { queued: number; downloading: number; parsing: number } }) =>
  !t.isLoading && t.stats.queued + t.stats.downloading + t.stats.parsing === 0 ? prev + 1 : 0;

export class TilesGlLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  readonly spec: GpuLayerSpec;
  tiles?: TilesRenderer;
  readonly counters: TilesCounters = emptyCounters();
  /** What the layer says on its line. */
  status = 'loading';
  onStatus?: (s: string) => void;
  /** Moved to its anchor from where it really is (said on the line). */
  moved = false;
  protected o: Required<TilesGlOptions>;
  protected map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  private drawCamera = new THREE.Camera();
  private lodCamera = new ClipCamera();
  private origin = new THREE.Matrix4();
  protected toLocal?: ToLocal;
  private m = new THREE.Matrix4();
  private unwatch?: () => void;
  /** Once the root is known: the set's anchor (degrees), its ENU frame (null for a local set) and lowest point. */
  protected place?: { lon: number; lat: number; enu: THREE.Matrix4 | null; base: number; sphere: [number, number] };
  /** The scene height of the set's lowest point this frame (its foot on the ground). */
  protected foot = 0;
  /** Updates in a row with nothing loading, and the camera the last update chose its tiles for. */
  private quiet = 0;
  private updatedFor = '';
  private offFrame = false;
  /** The point look's shared material, its EDL pass and the look itself (with `points`). */
  protected pointMat?: THREE.ShaderMaterial;
  protected look?: PointLook;
  private edl?: EdlPass;
  private eyeInv = new THREE.Matrix4();
  private eye = new THREE.Vector4();
  private tmpV = new THREE.Vector3();
  private sA = new THREE.Vector4();
  private sB = new THREE.Vector4();
  /** Points drawn last frame (under the budget), and the tiles drawn. */
  drawnPoints = 0;
  drawnTiles = 0;

  constructor(spec: GpuLayerSpec, opts: TilesGlOptions = {}) {
    this.spec = spec;
    this.id = `tiles-gl-${spec.id}`;
    this.o = { errorTarget: 16, vertical: 'lift', geoid: 0, pointSize: 2, cacheBytes: 200 * 1024 * 1024, lodShortSide: 0, points: undefined as unknown as Partial<PointLook>, ...opts };
    if (opts.points) { this.look = pointLook(opts.points); this.pointMat = pointMaterial(); }
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2));
    this.drawCamera.matrixAutoUpdate = false;
  }

  private say(s: string) { if (s !== this.status) { this.status = s; this.onStatus?.(s); } }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    if (!isWebGL2(gl)) { this.say('error: the map is not on WebGL 2 (use ?tiles3d=overlay)'); return; }
    this.renderer = mapRenderer(map, gl);
    const tiles = this.tiles = new TilesRenderer(this.spec.url);
    tiles.errorTarget = this.o.errorTarget;
    tiles.lruCache.maxBytesSize = this.o.cacheBytes;
    // Progressive loading without a stalled frame: at most two tiles parsed at once (3d-tiles-renderer's own queue).
    const pq = (tiles as unknown as { parseQueue?: { maxJobs: number } }).parseQueue;
    if (pq && this.pointMat) pq.maxJobs = 2;
    tiles.setCamera(this.lodCamera);
    this.unwatch = watchTiles(tiles, this.counters);
    const repaint = () => map.triggerRepaint();
    tiles.addEventListener('needs-update', repaint);
    tiles.addEventListener('load-model', (e: { scene: THREE.Object3D; tile: unknown }) => { this.styleModel(e.scene, e.tile); repaint(); });
    tiles.addEventListener('update-after', () => {
      // `stats` and `isLoading` are 3d-tiles-renderer 0.5.4's own fields (TilesRendererBase), not in its typings.
      this.quiet = quietAfter(this.quiet, tiles as unknown as Parameters<typeof quietAfter>[1]);
    });
    tiles.addEventListener('load-root-tileset', () => { this.findPlace(); repaint(); });
    tiles.addEventListener('load-error', (e: { error?: unknown }) => this.say(`error: ${e.error instanceof Error ? e.error.message : String(e.error ?? 'load failed')}`));
    tiles.group.matrixAutoUpdate = false;
    tiles.group.visible = false;
    this.scene.add(tiles.group);
  }

  /** Point tiles drawn at a fixed size in pixels: the drawing camera is the map's matrix, not a three.js perspective, so
   *  three's size attenuation (by the view-space depth) has no meaning here. Depth test and write on: the point. */
  protected styleModel(o: THREE.Object3D, tile?: unknown) {
    if (this.pointMat) { this.stylePoints(o, tile); return; }
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    o.traverse((x) => {
      const p = x as THREE.Points;
      if (!p.isPoints) return;
      const m = p.material as THREE.PointsMaterial;
      m.sizeAttenuation = false;
      m.size = this.o.pointSize * dpr;
      m.depthTest = true;
      m.depthWrite = true;
      m.needsUpdate = true;
    });
  }

  /** With the point look: the shared material, the batch table's `height_source` and `classification` as attributes,
   *  the tile kept beside its points (the budget and the adaptive size read its depth and its parent). */
  private stylePoints(o: THREE.Object3D, tile?: unknown) {
    o.traverse((x) => {
      const p = x as THREE.Points & { batchTable?: { getPropertyArray(k: string): ArrayLike<number> | null } };
      if (!p.isPoints) return;
      const n = p.geometry.getAttribute('position').count;
      const prop = (k: string, d: number) => { const a = p.batchTable?.getPropertyArray(k) ?? null; return new THREE.BufferAttribute(a && a.length === n ? Float32Array.from(a) : new Float32Array(n).fill(d), 1); };
      p.geometry.setAttribute('aSrc', prop('height_source', 0));
      p.geometry.setAttribute('aCls', prop('classification', 2));
      p.geometry.setAttribute('aAgl', prop('agl_half_m', -1));
      if (!p.geometry.getAttribute('color')) p.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.8), 3));
      (p.material as THREE.Material).dispose();
      p.material = this.pointMat!;
      p.userData.tile = tile;
      p.userData.points = n;
      p.geometry.computeBoundingSphere();
      // the size of this tile's points, set just before it is drawn (the shared material's uniform, uploaded again)
      p.onBeforeRender = (_r, _s, _c, _g, mat) => { const m = mat as THREE.ShaderMaterial; m.uniforms.uSizeM.value = p.userData.sizeM ?? this.look!.sizeM; m.uniformsNeedUpdate = true; };
    });
  }

  /** The point look changed (a step's look): its values into the material; the budget and EDL read it each frame. */
  setPointLook(p: Partial<PointLook>) {
    if (!this.pointMat) return;
    this.look = pointLook(p);
    this.map?.triggerRepaint();
  }

  /** Each frame, with the point look: the budget (coarse levels first, then the nearer tiles), the adaptive size of
   *  each drawn tile (the finest level drawn where it is), the size law (pixels per meter at depth w) and the look. */
  private preparePoints(M: THREE.Matrix4, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    const tiles = this.tiles, map = this.map, look = this.look, m = this.pointMat;
    if (!tiles || !map || !look || !m) return;
    const W = gl.drawingBufferWidth || 1, H = gl.drawingBufferHeight || 1, scale = Math.min(W, H) / 1080;
    applyPointLook(m, look, scale);
    // the eye in scene meters (the point the matrix sends to w = 0)
    this.eyeInv.copy(M).invert();
    this.eye.set(0, 0, 1, 0).applyMatrix4(this.eyeInv);
    const eye = Math.abs(this.eye.w) > 1e-12 ? this.tmpV.set(this.eye.x / this.eye.w, this.eye.y / this.eye.w, this.eye.z / this.eye.w).clone() : null;
    type T = { parent: T | null; internal?: { depth?: number }; __depth?: number; engineData?: { scene?: THREE.Object3D | null }; geometricError?: number };
    const depthOf = (t: T) => t.internal?.depth ?? t.__depth ?? 0;
    const items: { key: THREE.Points; depth: number; distance: number; points: number; tile: T }[] = [];
    for (const t of tiles.visibleTiles as unknown as Set<T>) {
      t.engineData?.scene?.traverse((x) => {
        const p = x as THREE.Points;
        if (!p.isPoints) return;
        const c = p.geometry.boundingSphere ? p.geometry.boundingSphere.center.clone().applyMatrix4(p.matrixWorld) : null;
        items.push({ key: p, depth: depthOf(t), distance: eye && c ? c.distanceTo(eye) : 0, points: p.userData.points ?? 0, tile: t });
      });
    }
    // in a video export every frame draws the full detail of its camera
    const { keep, points } = underBudget(items, exporting() ? Infinity : look.budget);
    const drawn = items.filter((i) => keep.has(i.key));
    const deep = deepestBelow(drawn.map((i) => i.tile), depthOf, (t) => t.parent);
    const rootErr = (tiles as unknown as { root?: { geometricError?: number } }).root?.geometricError ?? 30;
    for (const i of items) {
      i.key.visible = keep.has(i.key);
      i.key.userData.sizeM = look.size === 'adaptive' ? adaptiveSize(rootErr, deep.get(i.tile) ?? i.depth, look.sizeM) : look.sizeM;
    }
    this.drawnPoints = points; this.drawnTiles = keep.size;
    // pixels per scene meter at the screen's centre across the view, times that point's w (a perspective's size law)
    const c = map.getCenter(), bearing = (map.getBearing() * Math.PI) / 180;
    const at = this.toLocal ? this.toLocal(c.lng, c.lat) : [0, 0];
    this.sA.set(at[0], at[1], this.foot, 1).applyMatrix4(M);
    this.sB.set(at[0] + Math.cos(bearing), at[1] - Math.sin(bearing), this.foot, 1).applyMatrix4(M);
    if (this.sA.w > 0 && this.sB.w > 0) m.uniforms.uK.value = Math.hypot((this.sB.x / this.sB.w - this.sA.x / this.sA.w) * W / 2, (this.sB.y / this.sB.w - this.sA.y / this.sA.w) * H / 2) * this.sA.w;
    m.uniforms.uFlat.value = this.foot + 0.3;
    m.uniforms.uCell.value = look.sizeM;
  }

  /** The set's anchor and lowest point, once its root is known. */
  private findPlace() {
    const tiles = this.tiles;
    if (!tiles || this.place) return;
    const sphere = new THREE.Sphere();
    if (!tiles.getBoundingSphere(sphere)) return;
    const a = this.spec.anchor;
    let enu: THREE.Matrix4 | null = null;
    let lon: number, lat: number;
    if (isGeoreferenced(sphere.center)) {
      const c = WGS84_ELLIPSOID.getPositionToCartographic(sphere.center, {} as { lat: number; lon: number; height: number });
      enu = WGS84_ELLIPSOID.getEastNorthUpFrame(c.lat, c.lon, 0, new THREE.Matrix4());
      lon = a ? a.lon : c.lon * DEG;
      lat = a ? a.lat : c.lat * DEG;
      this.moved = !!a;
    } else if (a) {
      lon = a.lon; lat = a.lat;
    } else {
      this.say('error: the set has no georeference; give it an anchor (tiles-at=lon,lat)');
      return;
    }
    const box = new THREE.Box3(), boxMatrix = new THREE.Matrix4();
    const base = tiles.getOrientedBoundingBox(box, boxMatrix) ? lowestUp(box, boxMatrix, enu ? enu.clone().invert() : null) : 0;
    // The set's meters are true ground meters (ellipsoid); the scene's are Mercator's sphere meters (frames.ts).
    this.place = { lon, lat, enu, base: Number.isFinite(base) ? base : 0, sphere: sphereScale(lat) };
    // The layer's origin at the anchor: the scene's coordinates stay small around the set.
    this.toLocal = localFrame([lon, lat], this.origin);
    tiles.group.visible = true;
  }

  /** The map's camera as a key (what the tiles were chosen for). */
  private camKey(): string {
    const m = this.map;
    if (!m) return '';
    const c = m.getCenter(), cv = m.getCanvas();
    return `${c.lng.toFixed(7)},${c.lat.toFixed(7)},${m.getZoom().toFixed(4)},${m.getBearing().toFixed(3)},${m.getPitch().toFixed(3)},${cv.width}x${cv.height}`;
  }

  /** True while the set is still loading for the map's present camera: its root not known yet, tiles queued, downloading
   *  or parsing, or no update yet for this camera; false once two updates in a row for this camera asked for nothing
   *  (the export's frame waits on it, map/exporter.ts settleOf). An error stops the wait (the line says it). */
  pending(): boolean {
    return tilesPending({ tiles: !!this.tiles, offFrame: this.offFrame, error: this.status.startsWith('error'), rootKnown: !!this.place, quiet: this.quiet, updatedFor: this.updatedFor, cam: this.camKey() });
  }

  /** Called once the frame's scene-to-clip matrix is set, before the draw (a subclass's uniforms). */
  protected beforeDraw(_clip: THREE.Matrix4, _gl: WebGLRenderingContext | WebGL2RenderingContext) {}

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const map = this.map, tiles = this.tiles, renderer = this.renderer;
    if (!map || !tiles || !renderer) return;
    // Not drawn during the globe's transition: nothing to wait for then either.
    this.offFrame = args.defaultProjectionData.projectionTransition > 0.01;
    if (this.offFrame) return;
    const p = this.place;
    let stretch = 1;
    if (p && this.toLocal) {
      const terrain = map.getTerrain();
      const ground = terrain ? map.queryTerrainElevation([p.lon, p.lat]) : null;
      const v = verticalPlacement({ mode: this.o.vertical, terrain: terrain ? { exaggeration: terrain.exaggeration ?? 1 } : null, groundExaggerated: ground ?? null, base: p.base, geoid: this.o.geoid, lift: this.spec.anchor?.height ?? 0 });
      stretch = v.stretch;
      this.foot = v.offset + p.base;
      tilesetToScene(p.enu, this.toLocal(p.lon, p.lat), v.offset, tiles.group.matrix);
      tiles.group.updateMatrixWorld(true);
    }
    const M = sceneToClip(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, this.origin, stretch, this.m, p?.sphere);
    if (setCameraFromClip(this.lodCamera, M.elements)) {
      const c = map.getCanvas();
      const w = c.clientWidth || 1, h = c.clientHeight || 1, k = this.o.lodShortSide > 0 ? this.o.lodShortSide / Math.min(w, h) : 1;
      tiles.setResolution(this.lodCamera, w * k, h * k);
      tiles.update();
      this.updatedFor = this.camKey();
      // Until two quiet updates for this camera, one more frame (the export's wait sees the last of them).
      if (this.quiet < 2) map.triggerRepaint();
    } else this.counters.skipped++;
    if (!p) return;
    this.drawCamera.projectionMatrix.copy(M);
    this.drawCamera.projectionMatrixInverse.copy(M).invert();
    if (this.pointMat) this.preparePoints(M, _gl);
    this.beforeDraw(M, _gl);
    // EDL on the shared renderer, onto the framebuffer MapLibre has bound (edl.ts); without it, the points straight in.
    if (this.look?.edl.enabled && this.look.edl.strength > 0) {
      const scale = Math.min(_gl.drawingBufferWidth, _gl.drawingBufferHeight) / 1080;
      (this.edl ??= new EdlPass()).render(renderer, _gl, this.scene, this.drawCamera, M, { strength: this.look.edl.strength, radius: this.look.edl.radius * Math.max(1, scale), opacity: (this.pointMat?.uniforms.uOpacity.value as number) ?? this.look.opacity, overMap: this.look.overMap, threshold: this.look.edl.threshold ?? 0 });
    } else {
      renderer.resetState();
      renderer.render(this.scene, this.drawCamera);
    }
    if (!this.status.startsWith('error')) this.say(`${this.counters.visible} tiles in view (map's WebGL 2, shared depth)${this.moved ? ', moved to the anchor (not where it is)' : ''}${this.o.vertical === 'stretch' && !this.o.geoid ? ', heights above the ellipsoid' : ''}`);
  }

  setErrorTarget(px: number) { if (this.tiles) this.tiles.errorTarget = px; this.map?.triggerRepaint(); }

  /** The set's own attributions (a copyright in the tileset), next to the spec's license line. */
  attributions(): string[] {
    return (this.tiles?.getAttributions() ?? []).filter((a) => a.type === 'string').map((a) => String(a.value));
  }

  onRemove() {
    this.unwatch?.();
    if (this.tiles) { this.scene.remove(this.tiles.group); this.tiles.dispose(); }
    this.tiles = undefined;
    this.edl?.dispose(); this.edl = undefined;
    releaseMapRenderer(this.renderer);
    this.renderer = undefined;
    this.place = undefined;
  }
}
