// The day's points as glossy spheres in the map's WebGL context: instanced balls with a clearcoat, lit by a soft
// studio environment and one key light, at the points the active layers draw in view, rebuilt when the map comes to
// rest.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { thinPoints, type GlossLook } from '../core/gloss-spheres';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export class GlossLayer implements CustomLayerInterface {
  readonly id = 'three:gloss';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private balls?: THREE.InstancedMesh;
  private mat = new THREE.MeshPhysicalMaterial({ color: '#ff5fa8', roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
  private look: GlossLook;
  private layers: () => string[];

  constructor(look: GlossLook, color: string, layers: () => string[]) {
    this.look = look; this.layers = layers; this.mat.color.set(color);
    const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-0.6, -0.4, 1);
    this.scene.add(key, new THREE.HemisphereLight('#ffffff', '#555566', 0.6));
  }

  setLook(look: GlossLook, color: string) { this.look = look; this.mat.color.set(color); this.rebuild(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  onRemove() {
    this.map?.off('idle', this.rebuild);
    this.balls?.geometry.dispose(); this.mat.dispose(); this.scene.environment?.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    const layers = this.layers().filter((l) => m.getLayer(l));
    const pts: [number, number][] = [];
    for (const f of layers.length ? m.queryRenderedFeatures({ layers }) : []) if (f.geometry.type === 'Point') pts.push(f.geometry.coordinates as [number, number]);
    const list = thinPoints(pts, this.look.max);
    if (this.balls) { this.scene.remove(this.balls); this.balls.geometry.dispose(); this.balls = undefined; }
    if (!list.length) { m.triggerRepaint(); return; }
    const toLocal = localFrame(m.getCenter(), this.origin);
    const r = this.look.radius;
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 16), this.mat, list.length);
    const mtx = new THREE.Matrix4();
    list.forEach(([lng, lat], i) => {
      const [x, y] = toLocal(lng, lat);
      const z = (m.queryTerrainElevation?.([lng, lat]) ?? 0) + r * 1.15;
      this.balls!.setMatrixAt(i, mtx.makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(r, r, r)));
    });
    this.balls.frustumCulled = false;
    this.scene.add(this.balls);
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.balls) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
