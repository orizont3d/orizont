// The terrain as a wireframe: a grid of lines draped on the map's own terrain (its heights, exaggeration included,
// from queryTerrainElevation) around the view's centre, rebuilt when the camera settles.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

/** The grid's vertices (local metres, x east, y north, z up) and its line pairs: rows and columns of a square of side
 *  2 * radius around the centre, every `spacing` metres; `height` reads the ground (null = no terrain there: skipped). */
export function wireGrid(radius: number, spacing: number, height: (x: number, y: number) => number | null): { pos: number[]; idx: number[] } {
  const n = Math.floor(radius / spacing), pos: number[] = [], idx: number[] = [], at = new Map<string, number>();
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const z = height(i * spacing, j * spacing);
    if (z === null) continue;
    at.set(`${i},${j}`, pos.length / 3);
    pos.push(i * spacing, j * spacing, z);
  }
  for (const [k, a] of at) {
    const [i, j] = k.split(',').map(Number);
    const right = at.get(`${i + 1},${j}`), up = at.get(`${i},${j + 1}`);
    if (right !== undefined) idx.push(a, right);
    if (up !== undefined) idx.push(a, up);
  }
  return { pos, idx };
}

export class WireframeLayer implements CustomLayerInterface {
  readonly id = 'three:wireframe';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private lines?: THREE.LineSegments;
  private look: { color: string; spacing: number; radius: number };

  constructor(look: { color: string; spacing: number; radius: number }) {
    this.look = look;
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('moveend', this.rebuild);
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  setLook(look: { color: string; spacing: number; radius: number }) { this.look = look; this.rebuild(); }

  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    const c = m.getCenter();
    localFrame(c, this.origin);
    const kx = 111320 * Math.cos((c.lat * Math.PI) / 180);
    const ground = (x: number, y: number) => (m.getTerrain() ? m.queryTerrainElevation([c.lng + x / kx, c.lat + y / 111320]) : 0);
    const { pos, idx } = wireGrid(this.look.radius, this.look.spacing, (x, y) => { const z = ground(x, y); return z === null ? null : z + 0.5; });
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.look.color, transparent: true, opacity: 0.7 }));
    this.lines.frustumCulled = false;
    this.scene.add(this.lines);
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.lines) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
