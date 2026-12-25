// Street lamps from OSM in the map's WebGL context: the mapped lamps around the view as instanced low-poly poles,
// arms and heads; the heads glow at night (additive halos) in each lamp's light. Rebuilt round the view's centre
// when the map rests; from zoom 15.
import * as THREE from 'three';
import { gpuTime } from './gpu-timer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { LAMP_SHAPE, lampColour, type LampFamily, type LampLight, type StreetLampsLook } from '../core/street-lamps';
import { drawLayer, localFrame } from './layer-camera';
import { lampGeometry, type LampStyle } from './lamp-shapes';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { lampPoints, type RoadLine } from './roads';

export interface Lamp { lng: number; lat: number; family: LampFamily; light: LampLight }
const MIN_ZOOM = 15;

/** The lamps' glow changes in these steps (0..1), not every frame. */
const NIGHT_STEP = 1 / 16;

/** A soft radial falloff for the lamps' pools of light on the ground (one canvas, shared). */
let poolTex: THREE.Texture | null = null;
function poolTexture(): THREE.Texture {
  if (poolTex) return poolTex;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  poolTex = new THREE.CanvasTexture(cv as HTMLCanvasElement);
  return poolTex;
}

export class StreetLampsLayer implements CustomLayerInterface {
  readonly id = 'three:street-lamps';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  // Galvanised steel, so the 8 m mast, the arm
  // and the flat head read against the night instead of only their halos
  private metal = new THREE.MeshLambertMaterial({ color: '#7d8389' });
  private lamps: Lamp[];
  private look: StreetLampsLook;
  private fallback: string;
  private night = 0;
  /** The heads as built, in lng / lat with their height (m) and colour, and a
   *  version that grows at each rebuild, so the mirror (three/reflection-layer.ts) knows when to take them again. */
  heads: { lng: number; lat: number; z: number; col: string }[] = [];
  headsVersion = 0;
  /** 0 by day .. 1 at night, as the heads glow. */
  get nightShare() { return this.night; }
  private lastKey = '';

  private style: LampStyle;

  constructor(lamps: Lamp[], look: StreetLampsLook, fallback: string, style: LampStyle = 'flat') {
    this.lamps = lamps; this.look = look; this.fallback = fallback; this.style = style;
    this.scene.add(this.group, new THREE.AmbientLight('#ffffff', 1.1));
  }

  /** A lamp every `spacing` m along the basemap's streets in view, on one side
   *  of a narrow street (alternating) and both sides of a wide one, the arm turned to the road as the mapped ones. */
  private uniformLamps(m: MLMap, c: { lng: number; lat: number }, toLocal: (lng: number, lat: number) => [number, number]): Lamp[] {
    const layers = m.getStyle().layers.filter((ly) => ly.type === 'line' && /^highway_(major|minor|motorway)/.test(ly.id)).map((ly) => ly.id);
    const lines: RoadLine[] = [];
    let k = 0;
    for (const f of m.queryRenderedFeatures({ layers })) {
      const width = /major|motorway/.test(f.layer.id) ? 14 : 7;
      const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
      for (const ln of parts) lines.push({ coords: (ln as [number, number][]).map(([x, y]) => toLocal(x, y)), width, seed: ((k++ * 0.618) % 1) });
    }
    const kLng = 111320 * Math.cos((c.lat * Math.PI) / 180);
    return lampPoints(lines, this.look.spacing ?? 32, 3000).map((p) => ({ lng: c.lng + p.x / kLng, lat: c.lat + p.y / 110540, family: 'arm' as LampFamily, light: null }));
  }

  /** Every lamp in the fallback colour (fx.lightColor), whatever its OSM light tag. */
  neutral = false;

  /** A scene's own drawn lamps in place of the mapped ones. */
  setLamps(lamps: Lamp[]) { this.lamps = lamps; this.lastKey = ''; }
  setLook(look: StreetLampsLook, fallback: string) { this.look = look; this.fallback = fallback; this.lastKey = ''; this.rebuild(); }

  /** 0 by day .. 1 at night: how much the heads glow. */
  setNight(n: number) { const q = Math.round(n / NIGHT_STEP) * NIGHT_STEP; if (q === this.night) return; this.night = q; this.lastKey = ''; this.rebuild(); }
  /** Each lamp's arm turned to its road and its ground height, kept once found (they do not move with the view). */
  private yawOf = new Map<string, number>();
  private groundOf = new Map<string, number>();

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.clear(); this.metal.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private clear() {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material !== this.metal) (m.material as THREE.Material)?.dispose();
    }
  }

  private rebuild = () => {
    const m = this.map;
    if (!m || m.getZoom() < MIN_ZOOM) return;
    const c = m.getCenter();
    const key = `${c.lng.toFixed(4)},${c.lat.toFixed(4)},${Math.floor(m.getZoom())}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.clear();
    const b = m.getBounds();
    const toLocal = localFrame(c, this.origin);
    const near = this.look.source === 'uniform' ? this.uniformLamps(m, c, toLocal) : this.lamps.filter((l) => b.contains([l.lng, l.lat])).slice(0, 3000);
    const s = this.look.scale;
    const poles: THREE.Matrix4[] = [], arms: THREE.Matrix4[] = [];
    const heads = new Map<string, THREE.Vector3[]>();
    // At night each lamp lights a pool on the ground under its head
    const pools = new Map<string, THREE.Vector3[]>();
    const pool = (col: string, v: THREE.Vector3) => { const pl = pools.get(col) ?? []; pl.push(v); pools.set(col, pl); };
    // The poles with an arm as the place's model (cobra-head in New York, flat LED head in Cluj), the arm turned
    // toward the nearest road of the basemap.
    const model = lampGeometry(this.style);
    const modelM: THREE.Matrix4[] = [], lensByCol = new Map<string, THREE.Matrix4[]>();
    const roadLayers = m.getStyle().layers.filter((ly) => ly.type === 'line' && /^highway_(major|minor|motorway)/.test(ly.id)).map((ly) => ly.id);
    const yawToRoad = (lng: number, lat: number, x: number, y: number): number => {
      const p = m.project([lng, lat]);
      let best = Infinity, yaw = 0;
      for (const f of m.queryRenderedFeatures([[p.x - 40, p.y - 40], [p.x + 40, p.y + 40]], { layers: roadLayers })) {
        const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
        for (const ln of lines) for (let i = 1; i < ln.length; i++) {
          const [ax, ay] = toLocal(ln[i - 1][0], ln[i - 1][1]), [bx, by] = toLocal(ln[i][0], ln[i][1]);
          const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
          const cx = ax + t * dx - x, cy = ay + t * dy - y, d = cx * cx + cy * cy;
          // The model's arm points toward -y: turn it to the closest point of the road.
          if (d < best && d > 0.01) { best = d; yaw = Math.atan2(cx, -cy); }
        }
      }
      return yaw;
    };
    // the light of the lamps: the night's, or the look's own `lit` (a lamp lit in the fog by day)
    const lit = Math.max(this.night, this.look.lit ?? 0), disc = this.look.halo === 'disc';
    for (const l of near) {
      const [x, y] = toLocal(l.lng, l.lat);
      const lk = `${l.lng},${l.lat}`;
      const gk = `${lk}|${m.getTerrain()?.exaggeration ?? 0}`;
      let g = this.groundOf.get(gk);
      if (g === undefined) { const e = m.queryTerrainElevation?.([l.lng, l.lat]); g = e ?? 0; if (typeof e === 'number') this.groundOf.set(gk, e); }
      if (l.family === 'arm') {
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.yawOf.get(lk) ?? (() => { const yw = yawToRoad(l.lng, l.lat, x, y); if (yw !== 0) this.yawOf.set(lk, yw); return yw; })());
        const mm = new THREE.Matrix4().compose(new THREE.Vector3(x, y, g), q, new THREE.Vector3(s, s, s));
        modelM.push(mm);
        const col = this.look.color || lampColour(this.neutral ? null : l.light, this.fallback);
        const list = lensByCol.get(col) ?? [];
        list.push(mm);
        lensByCol.set(col, list);
        const head = model.lensAt.clone().applyMatrix4(mm);
        const hl = heads.get(col) ?? [];
        hl.push(head);
        heads.set(col, hl);
        pool(col, new THREE.Vector3(head.x, head.y, g + 0.15));
        continue;
      }
      const sh = LAMP_SHAPE[l.family];
      if (sh.pole > 0) poles.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, g + (sh.pole * s) / 2), new THREE.Quaternion(), new THREE.Vector3(0.18 * s, 0.18 * s, sh.pole * s)));
      if (sh.arm > 0) arms.push(new THREE.Matrix4().compose(new THREE.Vector3(x + (sh.arm * s) / 2, y, g + sh.head * s + 0.2), new THREE.Quaternion(), new THREE.Vector3(sh.arm * s, 0.12 * s, 0.12 * s)));
      const col = this.look.color || lampColour(this.neutral ? null : l.light, this.fallback);
      const list = heads.get(col) ?? [];
      list.push(new THREE.Vector3(x + sh.arm * s, y, g + sh.head * s));
      heads.set(col, list);
      pool(col, new THREE.Vector3(x + sh.arm * s, y, g + 0.15));
    }
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    };
    inst(model.metal, this.metal, modelM);
    for (const [col, list] of lensByCol) inst(model.lens.clone(), new THREE.MeshBasicMaterial({ color: lit > 0.2 ? col : '#6a6a64' }), list);
    inst(new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2), this.metal, poles);
    inst(new THREE.BoxGeometry(1, 1, 1), this.metal, arms);
    // The heads kept in lng / lat for the water's mirror (the local frame is this layer's own)
    const kLng = 111320 * Math.cos((c.lat * Math.PI) / 180);
    this.heads = [];
    for (const [col, list] of heads) for (const p of list) this.heads.push({ lng: c.lng + p.x / kLng, lat: c.lat + p.y / 110540, z: p.z, col });
    this.headsVersion++;
    for (const [col, list] of heads) {
      // The head itself, and at night a soft additive halo around it.
      inst(new THREE.SphereGeometry(0.28 * s, 8, 6), new THREE.MeshBasicMaterial({ color: lit > 0.2 ? col : '#555555' }), list.map((p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
      if (lit > 0.2) {
        inst(new THREE.SphereGeometry((disc ? 1.5 : 0.9) * s, 14, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: (disc ? 0.5 : 0.22) * lit * this.look.glow, blending: disc ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }), list.map((p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
      }
    }
    if (lit > 0.2) for (const [col, list] of pools) {
      inst(new THREE.CircleGeometry(6 * s, 24), new THREE.MeshBasicMaterial({ color: col, map: poolTexture(), transparent: true, opacity: (disc ? 0.45 : 0.3) * lit * this.look.glow, blending: disc ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false }), list.map((p) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    }
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || this.map.getZoom() < MIN_ZOOM || !this.group.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
  }
}
