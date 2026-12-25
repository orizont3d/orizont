// NOT LiDAR: every height is a model (pipeline/day29_particles.py). The point look (budget, adaptive size, round
// points, color modes, class filter, EDL) is the tiles layer's own (three/tiles-gl/point-look.ts, edl.ts), reusable by
// any point set; this layer adds the day's run on the clip's clock: the lift (each pixel from the flat sheet to its
// height at its own hashed moment: core/pixel-cloud.ts pointLift, the same formula), the mix toward the color mode,
// and the boxes of the tiles drawn (the 3D Tiles tiling made visible). No wall clock, no Math.random, no animation
// loop.
import * as THREE from 'three';
import { TilesGlLayer } from './tiles-gl/tiles-gl-layer';
import type { GpuLayerSpec } from './gpu/layer-spec';
import { perfOn } from '../core/perf';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { pixelCloudIn, pixelCloudNow, pointLookOf, type PixelCloudLook, type PixelCloudNow } from '../core/pixel-cloud';

/** The tile boxes' colors by depth (root to leaves), light to strong. */
const DEPTH_COLORS = ['#ffffff', '#ffe08a', '#ffc04d', '#ff9a3c', '#ff6b4a', '#ff3d6e'].map((c) => new THREE.Color(c));

export class PixelCloudLayer extends TilesGlLayer {
  readonly url: string;
  private cloudLook: PixelCloudLook;
  private boxMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
  private boxes = new Set<THREE.LineSegments>();

  constructor(spec: GpuLayerSpec, look: PixelCloudLook) {
    // with the relief on, the cloud at its true heights above sea level ('stretch'; the same GLO-30 as the terrain, geoid 0:
    // both orthometric); without it, its lowest point on the flat map ('stretch' falls back to that)
    super(spec, { errorTarget: look.errorTarget, lodShortSide: 1080, cacheBytes: 192 * 1024 * 1024, vertical: 'stretch', geoid: 0, points: pointLookOf(look) });
    this.url = spec.url;
    this.cloudLook = look;
  }

  /** The 3D Tiles style's colors (core/tiles-style.ts styleTable), once its file is read; null while it loads. */
  styleColors: string[] | null = null;

  setLook(look: PixelCloudLook) {
    this.cloudLook = look;
    if (this.tiles) this.tiles.errorTarget = look.errorTarget;
    this.setPointLook(pointLookOf(look, this.styleColors ?? []));
  }

  setStyleColors(colors: string[]) {
    this.styleColors = colors;
    this.setPointLook(pointLookOf(this.cloudLook, colors));
  }

  onAdd(map: Parameters<TilesGlLayer['onAdd']>[0], gl: Parameters<TilesGlLayer['onAdd']>[1]) {
    super.onAdd(map, gl);
    if (this.tiles) this.tiles.lruCache.maxSize = 2000;
  }

  /** The point look's material and attributes (the base), then the tile's box beside its points. */
  protected styleModel(o: THREE.Object3D, tile?: unknown) {
    super.styleModel(o, tile);
    const depth = (tile as { internal?: { depth?: number }; __depth?: number } | undefined)?.internal?.depth ?? (tile as { __depth?: number } | undefined)?.__depth ?? 0;
    o.traverse((x) => {
      const p = x as THREE.Points;
      if (!p.isPoints || p.userData.box) return;
      p.geometry.computeBoundingBox();
      const bb = p.geometry.boundingBox!;
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bb.max.x - bb.min.x, bb.max.y - bb.min.y, Math.max(bb.max.z - bb.min.z, 0.5))), this.boxMat);
      const c = DEPTH_COLORS[Math.min(depth, DEPTH_COLORS.length - 1)];
      const cols = new Float32Array(box.geometry.getAttribute('position').count * 3);
      for (let i = 0; i < cols.length; i += 3) { cols[i] = c.r; cols[i + 1] = c.g; cols[i + 2] = c.b; }
      box.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      bb.getCenter(box.position);
      box.renderOrder = 2;
      box.visible = false;
      p.userData.box = box;
      p.add(box);
      this.boxes.add(box);
      p.addEventListener('removed', () => { box.geometry.dispose(); this.boxes.delete(box); });
    });
  }

  /** The run's values now: the clip's (Play, the export, Story), else the step's end. */
  private readonly still = prefersReducedMotion();
  now(): PixelCloudNow { return (this.still && !exporting() ? null : pixelCloudNow()) ?? pixelCloudIn(this.cloudLook, Infinity); }

  protected beforeDraw() {
    const m = this.pointMat, v = this.now();
    if (!m) return;
    m.uniforms.uLift.value = v.lift;
    m.uniforms.uStagger.value = this.cloudLook.stagger;
    // the mix from the photo's colors toward the color mode (the step's recolor)
    m.uniforms.uMix.value = this.cloudLook.colorMode === 'rgb' ? 0 : v.recolor;
    this.boxMat.opacity = v.boxes;
    // the cloud's presence
    const base = this.look?.opacity ?? 1;
    m.uniforms.uOpacity.value = base * v.show;
    m.visible = base * v.show > 0.01;
    // the raster seen as raster: square points, nearly touching, as the photo's pixels only the photo's own pixels
    // then: the generated walls, the SfM points and the landmarks' samples set aside
    if (v.square > 0.5) { m.uniforms.uRound.value = 0; m.uniforms.uFill.value = 1.25; m.uniforms.uFillFar.value = 1.25; m.uniforms.uOn.value = [1, 1, 0, 1, 0, 0]; }
    for (const bx of this.boxes) bx.visible = v.boxes > 0.01 && !!bx.parent && bx.parent.visible;
    // the tiles and points this frame drew (a check compares a frame of the export with Play at the same second)
    (window as unknown as { __odPixelCloudNow?: { tiles: number; points: number } }).__odPixelCloudNow = { tiles: this.drawnTiles, points: this.drawnPoints };
    if (exporting() && Math.round(animSeconds() * 30) % 15 === 0) console.info(`pixel cloud frame at ${animSeconds().toFixed(2)} s: ${this.drawnTiles} tiles, ${this.drawnPoints} points`);
    if (perfOn()) {
      const w = window as unknown as { __odPerf?: { step: number }[]; __odPixelCloud?: { byStep: Record<number, { visible: number; resident: number; tiles: number }> } };
      const step = w.__odPerf?.at(-1)?.step ?? -1, rec = (w.__odPixelCloud ??= { byStep: {} }).byStep;
      const r = (rec[step] ??= { visible: 0, resident: 0, tiles: 0 });
      r.visible = Math.max(r.visible, this.drawnPoints); r.resident = Math.max(r.resident, this.counters.points); r.tiles = Math.max(r.tiles, this.drawnTiles);
    }
  }

  /** The points drawn last frame (the budget's measure). */
  get visiblePoints() { return this.drawnPoints; }

  onRemove() {
    super.onRemove();
    for (const b of this.boxes) b.geometry.dispose();
    this.boxes.clear();
  }

  dispose() { this.pointMat?.dispose(); this.boxMat.dispose(); }
}
