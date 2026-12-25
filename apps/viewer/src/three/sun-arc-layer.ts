// The Sun's path over the map: the day's arc and the solstices' on a dome around the place, a disc at every full hour
// with its number, the eclipse's phases as a string of small discs (the Moon cut out of each), and the Sun at the
// clock's moment. The discs turn to face the camera each frame. In MapLibre's own WebGL context.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { ArcDisc } from '../core/sun-arc';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

export interface SunArcColors { arc: string; sun: string; ink: string; sky: string }

/** A disc's picture: the Sun (with the Moon cut out during an eclipse) and the hour under it. */
function discTexture(d: ArcDisc, c: SunArcColors): THREE.CanvasTexture {
  const W = 128, H = d.label ? 168 : 128, r = 52;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = c.sun;
  g.beginPath(); g.arc(W / 2, 64, r, 0, Math.PI * 2); g.fill();
  if (d.moon) {
    // As seen from the place facing the Sun: east on the left.
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(W / 2 - d.moon.dx * r, 64 - d.moon.dy * r, d.moon.r * r, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = c.sun; g.lineWidth = 3;
    g.beginPath(); g.arc(W / 2, 64, r, 0, Math.PI * 2); g.stroke();
  }
  if (d.label) {
    g.font = '600 34px "Noto Sans", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineWidth = 6; g.strokeStyle = c.sky; g.strokeText(d.label, W / 2, H - 6);
    g.fillStyle = c.ink; g.fillText(d.label, W / 2, H - 6);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SunArcLayer implements CustomLayerInterface {
  readonly id = 'three:sun-arc';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private arcs = new THREE.Group();
  private discs = new THREE.Group();
  private radius: number;
  private now?: THREE.Mesh;
  private nowKey = '';

  constructor(centre: [number, number], radius: number) {
    this.radius = radius;
    localFrame(centre, this.origin);
    this.scene.add(this.arcs, this.discs);
  }

  setArcs(day: [number, number, number][], solstices: [number, number, number][][], color: string) {
    disposeScene(this.arcs);
    this.arcs.clear();
    const line = (pts: [number, number, number][], opacity: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.frustumCulled = false;
      this.arcs.add(l);
    };
    line(day, 0.95);
    for (const s of solstices) line(s, 0.3);
    // The horizon circle the dome stands on.
    line(Array.from({ length: 97 }, (_, i) => [Math.cos((i / 96) * Math.PI * 2) * this.radius, Math.sin((i / 96) * Math.PI * 2) * this.radius, 0.5] as [number, number, number]), 0.35);
    this.map?.triggerRepaint();
  }

  setDiscs(discs: ArcDisc[], colors: SunArcColors) {
    disposeScene(this.discs, true);
    this.discs.clear();
    for (const d of discs) {
      const size = this.radius * (d.kind === 'now' ? 0.09 : d.kind === 'hour' ? 0.055 : 0.035);
      const tex = discTexture(d, colors);
      const aspect = tex.image.height / tex.image.width;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size * aspect), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      // The disc's centre on the arc: the hour sits below it.
      mesh.position.set(d.at[0], d.at[1], d.at[2] - (d.label ? size * (aspect - 1) / 2 : 0));
      mesh.frustumCulled = false;
      this.discs.add(mesh);
    }
    this.map?.triggerRepaint();
  }

  /** The Sun at the clock's moment: moved, and redrawn only when the Moon over it changes. */
  setNow(d: ArcDisc | null, colors: SunArcColors) {
    if (!d) { if (this.now) this.now.visible = false; this.map?.triggerRepaint(); return; }
    const key = d.moon ? d.moon.obscured.toFixed(3) : '-';
    if (!this.now || key !== this.nowKey) {
      if (this.now) { disposeScene(this.now, true); this.scene.remove(this.now); }
      const size = this.radius * 0.09;
      this.now = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: discTexture(d, colors), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      this.now.frustumCulled = false;
      this.scene.add(this.now);
      this.nowKey = key;
    }
    this.now.visible = true;
    this.now.position.set(...d.at);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  onRemove() {
    disposeScene(this.scene, true);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // Every disc faces the camera: its normal against the view direction, its top towards the screen's top.
    const b = this.map.getBearing() * (Math.PI / 180), p = this.map.getPitch() * (Math.PI / 180);
    const toward = new THREE.Vector3(-Math.sin(b) * Math.sin(p), -Math.cos(b) * Math.sin(p), Math.cos(p));
    const up = new THREE.Vector3(Math.sin(b) * Math.cos(p), Math.cos(b) * Math.cos(p), Math.sin(p)).normalize();
    for (const o of [...this.discs.children, ...(this.now ? [this.now] : [])]) { o.up.copy(up); o.lookAt(o.position.clone().add(toward)); }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
