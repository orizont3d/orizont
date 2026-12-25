// The dimension lines in MapLibre's own WebGL context: one group at the object, hairlines
// (1 px lines, the demo's ink at 0.65) and each label a small plane with its text on a canvas, a light chip with a
// hairline border as in the monument demo. The group turns with the map's bearing on every frame, so the lines run
// across the view and the labels face the camera: a frame is a function of the camera alone (the export's clock).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { DimensionDrawing } from '../core/dimensions';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

const RAD = Math.PI / 180;

/** A label's texture: the text in ink on a light chip; its aspect (width / height) for the plane. */
function labelTexture(text: string, ink: string): { tex: THREE.CanvasTexture; aspect: number } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  if (!g) return null;
  const px = 64, pad = 18, font = `600 ${px}px system-ui, sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width + px * 0.06 * text.length) + pad * 2, h = Math.round(px * 1.5);
  c.width = w; c.height = h;
  g.font = font;
  g.fillStyle = 'rgba(255, 255, 255, 0.82)';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.globalAlpha = 0.35; g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, w - 3, h - 3);
  g.globalAlpha = 1; g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center';
  if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(px * 0.06)}px`;
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: w / h };
}

export interface DimensionsAt { lng: number; lat: number; /** The ground's height there (metres). */ alt: number }

export class DimensionsLayer implements CustomLayerInterface {
  readonly id = 'three:dimensions';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  /** The object's frame: at the object, turned with the view. */
  readonly group = new THREE.Group();

  constructor() { this.scene.add(this.group); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  onRemove() { disposeScene(this.scene); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** Draws `drawing` at `at` in `color` (null: nothing). */
  set(drawing: DimensionDrawing | null, at: DimensionsAt | null, color: string, opacity: number) {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material & { map?: THREE.Texture | null } | undefined;
        mat?.map?.dispose(); mat?.dispose();
      });
    }
    if (!drawing || !at) { this.group.visible = false; this.map?.triggerRepaint(); return; }
    localFrame([at.lng, at.lat], this.origin);
    this.group.position.set(0, 0, at.alt);
    this.group.visible = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(drawing.segments, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    lines.frustumCulled = false;
    this.group.add(lines);
    for (const l of drawing.labels) {
      const t = labelTexture(l.text, color);
      if (!t) continue;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(l.size * t.aspect, l.size), new THREE.MeshBasicMaterial({ map: t.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      // The plane stands upright (its normal toward the camera, -y in the object's frame).
      plane.rotation.x = Math.PI / 2;
      plane.position.set(l.at[0] - (l.right ? (l.size * t.aspect) / 2 : 0), l.at[1], l.at[2]);
      plane.frustumCulled = false;
      this.group.add(plane);
    }
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.group.visible || !this.group.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.group.rotation.set(0, 0, -(this.map?.getBearing() ?? 0) * RAD);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
