// The title in the scene in the map's WebGL context: one vertical plane with the name drawn on a canvas, condensed,
// standing on the ground beyond the view's centre and facing the camera as it was when the look was applied; the
// map's buildings in front cover it through the shared depth buffer.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { titlePlacement, type SceneTitleLook } from '../core/scene-title';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export class SceneTitleLayer implements CustomLayerInterface {
  readonly id = 'three:scene-title';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private text: string;
  private look: SceneTitleLook;
  private color: string;

  constructor(text: string, look: SceneTitleLook, color: string) { this.text = text; this.look = look; this.color = color; }

  set(text: string, look: SceneTitleLook, color: string) { this.text = text; this.look = look; this.color = color; this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
  }

  onRemove() { this.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private dispose() {
    if (!this.mesh) return;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    const mat = this.mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose(); mat.dispose();
    this.mesh = undefined;
  }

  private build() {
    const m = this.map;
    if (!m) return;
    this.dispose();
    // The name on a canvas: tall capitals, squeezed horizontally by `condense`.
    const H = 512, font = `900 ${Math.round(H * 0.9)}px "Arial Narrow", "Roboto Condensed", Inter, system-ui, sans-serif`;
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = font;
    const W = Math.max(64, Math.ceil(probe.measureText(this.text).width * this.look.condense) + 40);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.font = font; g.fillStyle = this.color; g.textBaseline = 'alphabetic';
    g.setTransform(this.look.condense, 0, 0, 1, 20, 0);
    if (this.look.halo) { g.strokeStyle = this.look.halo; g.lineWidth = H * 0.07; g.lineJoin = 'round'; g.strokeText(this.text, 0, H * 0.86); }
    g.fillText(this.text, 0, H * 0.86);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const h = this.look.height, w = (h * W) / H;
    const geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateX(Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: this.look.opacity, depthWrite: false, side: THREE.DoubleSide }));
    const centre = m.getCenter();
    localFrame(centre, this.origin);
    const p = titlePlacement(m.getBearing(), this.look.distance);
    const toLL = (x: number, y: number): [number, number] => [centre.lng + x / (111320 * Math.cos((centre.lat * Math.PI) / 180)), centre.lat + y / 111320];
    const ground = m.queryTerrainElevation?.(toLL(p.x, p.y)) ?? 0;
    this.mesh.position.set(p.x, p.y, ground);
    this.mesh.rotation.z = p.rot;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
