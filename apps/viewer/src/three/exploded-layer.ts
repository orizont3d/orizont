// The city in layers in the map's WebGL context: the view's square read from the tiles the map already has (green
// and water, streets, buildings), each a sheet over its own pane of glass with a printed label; the sheets rise
// apart on the animation clock and settle back on the map, which stays the bottom sheet. Built in metres around the
// square's centre; read again when the view moves far.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { explodedAt, SHEETS, type ExplodedLook } from '../core/exploded';
import { rampAt } from '../core/building-look';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { groundIn } from '../map/view-queries';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface ExplodedColors { water: string; green: string; road: string; ramp: string[]; plate: string; ink: string; lang: 'ro' | 'en'; buildingsSource: string }

type Pt = [number, number];
const WIDTH: Record<string, number> = { motorway: 14, trunk: 12, primary: 11, secondary: 9, tertiary: 7 };

/** A label printed on a sheet: its name over its source, as a texture on a flat plane. */
function labelPlane(title: string, source: string, ink: string, widthM: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = ink; g.font = '600 64px Inter, system-ui, sans-serif'; g.textBaseline = 'top';
  g.fillText(title, 8, 8);
  g.globalAlpha = 0.7; g.font = '500 40px "IBM Plex Mono", monospace'; g.fillText(source, 8, 92);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, widthM * (160 / 1024)), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  return mesh;
}

export class ExplodedLayer implements CustomLayerInterface {
  readonly id = 'three:exploded';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private sheets: THREE.Group[] = [];
  private fades: THREE.Material[][] = [];
  private centre: [number, number] = [0, 0];
  private look: ExplodedLook;
  private colors: ExplodedColors;
  private placeId: string;
  private moved = () => this.maybeRebuild();

  constructor(placeId: string, look: ExplodedLook, colors: ExplodedColors) { this.placeId = placeId; this.look = look; this.colors = colors; }

  setLook(look: ExplodedLook, colors: ExplodedColors) {
    const again = look.size !== this.look.size || look.labels !== this.look.labels || JSON.stringify(colors) !== JSON.stringify(this.colors);
    this.look = look; this.colors = colors;
    if (again) this.build(); else this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.moved);
    // The tiles may still be coming: build now, and again once the map has them.
    this.build();
    map.once('idle', () => this.build());
  }

  onRemove() { this.map?.off('moveend', this.moved); this.clear(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private maybeRebuild() {
    const m = this.map;
    if (!m) return;
    const c = m.getCenter();
    const km = Math.hypot((c.lng - this.centre[0]) * 111.32 * Math.cos((c.lat * Math.PI) / 180), (c.lat - this.centre[1]) * 110.574);
    if (km > this.look.size / 3) this.build();
  }

  private clear() {
    for (const s of this.sheets) {
      this.scene.remove(s);
      s.traverse((o) => { const mesh = o as THREE.Mesh; mesh.geometry?.dispose(); const mat = mesh.material as THREE.Material | undefined; if (mat) { (mat as THREE.MeshBasicMaterial).map?.dispose(); mat.dispose(); } });
    }
    this.sheets = []; this.fades = [];
  }

  private build() {
    const m = this.map;
    if (!m || !m.getStyle()) return;
    this.clear();
    const c = m.getCenter();
    this.centre = [c.lng, c.lat];
    const half = (this.look.size * 1000) / 2;
    const dLng = half / (111320 * Math.cos((c.lat * Math.PI) / 180)), dLat = half / 110574;
    const box: [number, number, number, number] = [c.lng - dLng, c.lat - dLat, c.lng + dLng, c.lat + dLat];
    const toLocal = localFrame(c, this.origin);
    const inBox = (ring: number[][]) => ring.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
    const local = (ring: number[][]): Pt[] => ring.map(([x, y]) => toLocal(x, y));
    const ground = groundIn(m, box);
    const C = this.colors;
    // Sheet 1: green and water.
    const green = this.sheet(1, [
      this.fill(ground.green.filter(inBox).map(local), C.green, 0.85),
      this.fill(ground.water.filter(inBox).map(local), C.water, 0.9),
    ]);
    // Sheet 2: the streets as ribbons as wide as their class.
    const streets = this.sheet(2, [this.ribbons(ground.roads.filter((r) => inBox(r.line)).map((r) => ({ line: local(r.line), w: WIDTH[r.cls] ?? 5 })), C.road)]);
    // Sheet 3: the buildings' footprints, coloured by height on the theme's ramp.
    const key = `${this.placeId}/buildings`;
    const byTone = new Map<string, Pt[][]>();
    if (m.getSource(key)) for (const f of finestFeatures(m, key, 'buildings')) {
      const h = typeof f.properties?.h === 'number' ? (f.properties.h as number) : 6;
      for (const poly of polygonsOf(f.geometry)) {
        if (!inBox(poly[0] as number[][])) continue;
        const tone = C.ramp.length ? rampAt(C.ramp, h) : C.ink;
        if (!byTone.has(tone)) byTone.set(tone, []);
        byTone.get(tone)!.push(local(poly[0] as number[][]));
      }
    }
    const buildings = this.sheet(3, [...byTone.entries()].map(([tone, rings]) => this.fill(rings, tone, 0.95)));
    for (const s of [green, streets, buildings]) this.scene.add(s);
    this.map?.triggerRepaint();
  }

  /** A sheet: its content, its pane of glass with an outline, and its label in a corner. */
  private sheet(i: number, content: THREE.Object3D[]): THREE.Group {
    const half = (this.look.size * 1000) / 2, C = this.colors;
    const group = new THREE.Group();
    const mats: THREE.Material[] = [];
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.MeshBasicMaterial({ color: C.plate, transparent: true, opacity: this.look.plate, depthWrite: false, side: THREE.DoubleSide }));
    pane.position.z = -0.5;
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-half, -half, 0), new THREE.Vector3(half, -half, 0), new THREE.Vector3(half, half, 0), new THREE.Vector3(-half, half, 0)]), new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.6 }));
    group.add(pane, edge, ...content);
    if (this.look.labels) {
      const s = SHEETS[i];
      const label = labelPlane(s[C.lang], s.id === 'buildings' ? C.buildingsSource : s.src, C.ink, half * 0.9);
      label.position.set(-half * 0.53, -half - half * 0.09, 0.5);
      group.add(label);
    }
    group.traverse((o) => { const mat = (o as THREE.Mesh).material as THREE.Material | undefined; if (mat) { mat.transparent = true; mats.push(mat); (mat as THREE.Material & { userData: { base?: number } }).userData.base = (mat as THREE.MeshBasicMaterial).opacity; } });
    group.userData.index = i;
    this.sheets.push(group);
    this.fades.push(mats);
    return group;
  }

  private fill(rings: Pt[][], color: string, opacity: number): THREE.Mesh {
    const shapes = rings.filter((r) => r.length > 2).map((r) => new THREE.Shape(r.map(([x, y]) => new THREE.Vector2(x, y))));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shapes), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    return mesh;
  }

  private ribbons(lines: { line: Pt[]; w: number }[], color: string): THREE.Mesh {
    const pos: number[] = [];
    for (const { line, w } of lines) for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1], [bx, by] = line[k];
      const len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      const nx = (-(by - ay) / len) * (w / 2), ny = ((bx - ax) / len) * (w / 2);
      pos.push(ax + nx, ay + ny, 0, bx + nx, by + ny, 0, bx - nx, by - ny, 0, ax + nx, ay + ny, 0, bx - nx, by - ny, 0, ax - nx, ay - ny, 0);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    return mesh;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || !this.sheets.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const k = explodedAt(this.look, animSeconds());
    // Together, the sheets lie on the map and would double it: they fade in as they lift.
    const show = Math.min(1, k / 0.15);
    this.sheets.forEach((s, j) => {
      s.position.z = (j + 1) * this.look.gap * k;
      s.visible = show > 0.001;
      for (const mat of this.fades[j]) mat.opacity = ((mat as THREE.Material & { userData: { base?: number } }).userData.base ?? 1) * show;
    });
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (this.look.cycle > 0) this.map.triggerRepaint();
  }
}

