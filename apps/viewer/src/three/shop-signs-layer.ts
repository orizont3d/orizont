// Shop signs (finish F21): the OSM name (or brand) of each shop in view as a text plate on the wall of its building
// nearest to the shop's point, over the ground floor (3.4 m up), facing the street. Text only, never a logo. Built when
// the map rests, for the shops nearest the centre.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { signOnWall } from '../core/shop-sign';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

export interface ShopSign { name: string; at: [number, number]; ring: [number, number][] }

const H = 0.6, UP = 3.4; // the plate's height and its centre's height above the ground, m

function plate(name: string, board: string, ink: string): { tex: THREE.CanvasTexture; aspect: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '600 52px Inter, system-ui, sans-serif';
  g.font = font;
  const w = Math.min(1024, Math.ceil(g.measureText(name).width) + 48);
  c.width = w; c.height = 80;
  g.fillStyle = board; g.fillRect(0, 0, w, 80);
  g.font = font; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, w / 2, 42, w - 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: w / 80 };
}

export class ShopSignsLayer implements CustomLayerInterface {
  readonly id = 'three:shop-signs';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private map?: MLMap;
  private board: string;
  private ink: string;

  constructor(board: string, ink: string) { this.board = board; this.ink = ink; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) { this.map = map; this.renderer = mapRenderer(map, gl); }
  onRemove() { disposeScene(this.scene, true); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  /** The signs to show, around `centre`; replaces the previous set. */
  set(centre: [number, number], signs: ShopSign[]) {
    disposeScene(this.scene, true);
    this.scene.clear();
    const toLocal = localFrame({ lng: centre[0], lat: centre[1] }, this.origin);
    for (const s of signs) {
      const spot = signOnWall(s.ring.map(([x, y]) => toLocal(x, y)), toLocal(s.at[0], s.at[1]));
      if (!spot) continue;
      const { tex, aspect } = plate(s.name, this.board, this.ink);
      // No wider than the wall (less a metre), no wider than 9 m.
      const w = Math.min(H * aspect, Math.max(1, spot.wall - 1), 9);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshBasicMaterial({ map: tex, transparent: false, side: THREE.FrontSide }));
      // Stand the plate up, then face it along the wall's outward normal, 0.15 m off the wall.
      mesh.rotation.set(Math.PI / 2, 0, 0);
      mesh.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), Math.atan2(spot.ny, spot.nx) + Math.PI / 2);
      mesh.position.set(spot.x + spot.nx * 0.15, spot.y + spot.ny * 0.15, UP);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
    }
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.scene.children.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    setLayerCamera(this.camera, args, this.origin);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
