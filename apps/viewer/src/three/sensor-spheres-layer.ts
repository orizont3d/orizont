// Real sensors as translucent spheres in the map's WebGL context: one milky white sphere per air sensor with a
// reading, its size from the PM2.5 it measured, standing a little above the ground.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { sphereRadius, type SensorSpheresLook } from '../core/sensor-spheres';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface Sensor { lng: number; lat: number; pm25: number | null }

export class SensorSpheresLayer implements CustomLayerInterface {
  readonly id = 'three:sensor-spheres';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private balls?: THREE.InstancedMesh;
  private mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false });
  private sensors: Sensor[];
  private look: SensorSpheresLook;

  constructor(sensors: Sensor[], look: SensorSpheresLook) {
    this.sensors = sensors; this.look = look;
    const sun = new THREE.DirectionalLight('#ffffff', 1.2); sun.position.set(-0.4, -0.5, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 1));
  }

  setLook(look: SensorSpheresLook) { this.look = look; this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.build);
    this.build();
  }

  onRemove() { this.map?.off('moveend', this.build); this.balls?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    if (this.balls) { this.scene.remove(this.balls); this.balls.geometry.dispose(); this.balls = undefined; }
    this.mat.opacity = this.look.opacity;
    const list = this.sensors.map((s) => ({ s, r: sphereRadius(s.pm25, this.look) })).filter((x): x is { s: Sensor; r: number } => x.r !== null);
    if (!list.length) return;
    const toLocal = localFrame(m.getCenter(), this.origin);
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), this.mat, list.length);
    const mtx = new THREE.Matrix4();
    list.forEach(({ s, r }, i) => {
      const [x, y] = toLocal(s.lng, s.lat);
      const g = m.queryTerrainElevation?.([s.lng, s.lat]) ?? 0;
      this.balls!.setMatrixAt(i, mtx.makeTranslation(x, y, g + 4 + r).multiply(new THREE.Matrix4().makeScale(r, r, r)));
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
