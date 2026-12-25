// Street furniture from OSM: benches, waste baskets, traffic signals and fire hydrants at their mapped places, as
// small low-poly models after three.js's city generators (Bench / Trashcan / Trafficlight / Hydrant Generator, MIT;
// their TSL materials replaced by plain colours for the WebGL path). Only mapped objects; from zoom 17, round the
// view's centre when the map rests.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { animSeconds } from '../core/anim-clock';

/** One cycle on the
 *  clip's clock, the same for every signal (illustrative): green, amber, red, in seconds. Pure. */
export const SIGNAL_CYCLE = { green: 14, amber: 3, red: 13 };
export function signalLit(t: number): 'red' | 'amber' | 'green' {
  const c = SIGNAL_CYCLE, s = ((t % (c.green + c.amber + c.red)) + (c.green + c.amber + c.red)) % (c.green + c.amber + c.red);
  return s < c.green ? 'green' : s < c.green + c.amber ? 'amber' : 'red';
}
const LENS = { red: ['#ff3b2f', '#3a1210'], amber: ['#ffb02e', '#3a2a10'], green: ['#36e07a', '#10301c'] } as const;

export type FurnitureKind = 'bench' | 'waste_basket' | 'traffic_signals' | 'fire_hydrant';
/** `rot` the bench's facing (radians clockwise from north; from OSM `direction`, else towards the nearest path,
 *  pipeline/sources/furniture_osm.py), `backrest` false for a backless block. */
export interface Furniture { lng: number; lat: number; kind: FurnitureKind; rot?: number; backrest?: boolean }
type Model = 'bench_wood' | 'bench_frame' | 'bench_block' | 'waste_basket' | 'traffic_signals' | 'fire_hydrant' | 'lens_red' | 'lens_amber' | 'lens_green';
const MIN_ZOOM = 17;

/** The models, y up as built, turned to z up. */
function models(): Record<Model, { geo: THREE.BufferGeometry; color: string }> {
  const up = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
  // Wooden slats on a dark metal frame, the back leaning; the seat faces +z before the
  // turn to z up, so the bench faces its `rot`
  const slats: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) slats.push(new THREE.BoxGeometry(1.8, 0.035, 0.07).translate(0, 0.45, -0.18 + i * 0.09));
  for (let i = 0; i < 3; i++) slats.push(new THREE.BoxGeometry(1.8, 0.08, 0.03).rotateX(-0.2).translate(0, 0.58 + i * 0.12, -0.24 - i * 0.025));
  const benchWood = mergeGeometries(slats)!;
  const benchFrame = mergeGeometries([
    new THREE.BoxGeometry(0.06, 0.44, 0.5).translate(-0.82, 0.22, -0.02),
    new THREE.BoxGeometry(0.06, 0.44, 0.5).translate(0.82, 0.22, -0.02),
    new THREE.BoxGeometry(0.06, 0.5, 0.05).rotateX(-0.2).translate(-0.82, 0.68, -0.27),
    new THREE.BoxGeometry(0.06, 0.5, 0.05).rotateX(-0.2).translate(0.82, 0.68, -0.27),
  ])!;
  const benchBlock = new THREE.BoxGeometry(1.8, 0.45, 0.5).translate(0, 0.225, 0);
  const basket = new THREE.CylinderGeometry(0.28, 0.25, 0.8, 10).translate(0, 0.4, 0);
  const signal = mergeGeometries([
    new THREE.CylinderGeometry(0.1, 0.14, 4.2, 8).translate(0, 2.1, 0),
    new THREE.BoxGeometry(0.32, 0.9, 0.28).translate(0, 3.6, 0.2),
  ])!;
  const hydrant = mergeGeometries([
    new THREE.CylinderGeometry(0.16, 0.18, 0.12, 10).translate(0, 0.06, 0),
    new THREE.CylinderGeometry(0.13, 0.13, 0.55, 10).translate(0, 0.4, 0),
    new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.67, 0),
    new THREE.CylinderGeometry(0.05, 0.05, 0.36, 6).rotateZ(Math.PI / 2).translate(0, 0.45, 0),
  ])!;
  return {
    bench_wood: { geo: up(benchWood), color: '#7a4e33' },
    bench_frame: { geo: up(benchFrame), color: '#2e2f31' },
    bench_block: { geo: up(benchBlock), color: '#55565a' },
    waste_basket: { geo: up(basket), color: '#1d1e20' },
    traffic_signals: { geo: up(signal), color: '#2f3230' },
    fire_hydrant: { geo: up(hydrant), color: '#b8342c' },
    lens_red: { geo: up(new THREE.SphereGeometry(0.085, 10, 8).translate(0, 3.88, 0.36)), color: LENS.red[1] },
    lens_amber: { geo: up(new THREE.SphereGeometry(0.085, 10, 8).translate(0, 3.6, 0.36)), color: LENS.amber[1] },
    lens_green: { geo: up(new THREE.SphereGeometry(0.085, 10, 8).translate(0, 3.32, 0.36)), color: LENS.green[1] },
  };
}

export class FurnitureLayer implements CustomLayerInterface {
  readonly id = 'three:furniture';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  private items: Furniture[];
  private lastKey = '';
  private lenses: THREE.InstancedMesh[] = [];

  constructor(items: Furniture[]) {
    this.items = items;
    const sun = new THREE.DirectionalLight('#ffffff', 1.4); sun.position.set(-0.4, -0.5, 1);
    this.scene.add(this.group, sun, new THREE.AmbientLight('#ffffff', 0.9));
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() { this.map?.off('idle', this.rebuild); this.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private clear() {
    this.lenses = [];
    for (const c of [...this.group.children]) { this.group.remove(c); const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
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
    const shapes = models();
    const byKind = new Map<Model, THREE.Matrix4[]>();
    for (const it of this.items) {
      if (!b.contains([it.lng, it.lat])) continue;
      const [x, y] = toLocal(it.lng, it.lat);
      const g = m.queryTerrainElevation?.([it.lng, it.lat]) ?? 0;
      // the bench turned to its facing (rot clockwise from north); after the turn to z up its back is at +y and it faces
      // -y (south), so the facing `rot` is a turn of rot + 180 degrees, clockwise
      const mtx = new THREE.Matrix4().makeTranslation(x, y, g).multiply(new THREE.Matrix4().makeRotationZ(-((it.rot ?? 0) + Math.PI)));
      const kinds: Model[] = it.kind === 'bench' ? (it.backrest === false ? ['bench_block'] : ['bench_wood', 'bench_frame']) : it.kind === 'traffic_signals' ? ['traffic_signals', 'lens_red', 'lens_amber', 'lens_green'] : [it.kind];
      for (const k of kinds) { const list = byKind.get(k) ?? []; if (list.length < 1500) list.push(mtx); byKind.set(k, list); }
    }
    for (const [kind, list] of byKind) {
      const lens = kind.startsWith('lens_');
      const mesh = new THREE.InstancedMesh(shapes[kind].geo, lens ? new THREE.MeshBasicMaterial({ color: shapes[kind].color }) : new THREE.MeshLambertMaterial({ color: shapes[kind].color }), list.length);
      if (lens) { mesh.name = kind; this.lenses.push(mesh); }
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    for (const k of Object.keys(shapes) as Model[]) if (!byKind.has(k)) shapes[k].geo.dispose();
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || this.map.getZoom() < MIN_ZOOM || !this.group.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // the lit lens on the clip's clock (the export frame's time), the others dark
    if (this.lenses.length) {
      const lit = signalLit(animSeconds());
      for (const l of this.lenses) { const c = l.name.slice(5) as keyof typeof LENS; (l.material as THREE.MeshBasicMaterial).color.set(LENS[c][c === lit ? 0 : 1]); }
      this.map.triggerRepaint();
    }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
