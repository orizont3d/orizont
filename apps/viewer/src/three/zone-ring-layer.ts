// (Mărăști: "we still have the red traces", "make the orange circle green", "and let it show through the
// buildings"; then, 19:10: "not through the buildings, and less intense"): the 300 m zone's outline as a ribbon on the
// ground at `alpha`, hidden by the blocks like anything on the ground; `xray` > 0 also draws it behind them.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

/** A closed ribbon of `w` metres along `pts` (local metres), as triangle positions at heights `z`. Pure. */
export function ribbon(pts: [number, number][], z: number[], w: number): Float32Array {
  const out: number[] = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / len) * (w / 2), ny = ((x1 - x0) / len) * (w / 2);
    const a = [x0 - nx, y0 - ny, z[i]], b = [x0 + nx, y0 + ny, z[i]], c = [x1 + nx, y1 + ny, z[i + 1]], d = [x1 - nx, y1 - ny, z[i + 1]];
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return new Float32Array(out);
}

export class ZoneRingLayer implements CustomLayerInterface {
  readonly id = 'three:zone-ring';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private front?: THREE.Mesh;
  private back?: THREE.Mesh;
  private ring: [number, number][] = [];
  private color = '#7dff5c';
  private width = 6;
  private xray = 0;
  private alpha = 0.55;
  private grounded = false;

  set(ring: [number, number][], color: string, width: number, xray: number, alpha = 0.55) {
    this.ring = ring; this.color = color; this.width = width; this.xray = xray; this.alpha = alpha; this.build();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.onIdle);
    this.build();
  }

  onRemove() { this.map?.off('idle', this.onIdle); this.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private onIdle = () => { if (!this.grounded) this.build(); };

  private dispose() {
    for (const m of [this.front, this.back]) if (m) { this.scene.remove(m); (m.material as THREE.Material).dispose(); }
    this.front?.geometry.dispose();
    this.front = this.back = undefined;
  }

  private build() {
    const m = this.map;
    if (!m || this.ring.length < 3) { this.dispose(); return; }
    this.dispose();
    const n = this.ring.length, cx = this.ring.reduce((a, p) => a + p[0], 0) / n, cy = this.ring.reduce((a, p) => a + p[1], 0) / n;
    localFrame({ lng: cx, lat: cy }, this.origin);
    const kx = 111320 * Math.cos((cy * Math.PI) / 180);
    const pts = this.ring.map(([x, y]) => [(x - cx) * kx, (y - cy) * 110540] as [number, number]);
    let all = true;
    const z = this.ring.map((p) => { const e = m.queryTerrainElevation?.(p); if (e == null) all = false; return (e ?? 0) + 0.6; });
    this.grounded = all || !m.getTerrain();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(ribbon(pts, z, this.width), 3));
    const col = new THREE.Color().setStyle(this.color, THREE.SRGBColorSpace);
    this.front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: this.alpha, depthWrite: false, side: THREE.DoubleSide }));
    this.back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: this.alpha * this.xray, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.back.renderOrder = 1;
    for (const mesh of this.xray > 0 ? [this.back, this.front] : [this.front]) { mesh.frustumCulled = false; this.scene.add(mesh); }
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.front) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
