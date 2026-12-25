// The flying cars (core/flying-cars.ts) as two instanced meshes: the hull with its lights (three/flying-car-model.ts;
// on the bloom layer, which draws its lights only) and, on the ground under each car, its soft shadow by day and its
// cyan hover glow. Placed from the positions the clip's clock gives, never animated on their own; the light of the
// moment (the Sun, the sky, how dark it is) from `moment`, read once per frame.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { FlyingCar } from '../core/flying-cars';
import { bloomSources, type BloomSource } from './bloom-layer';
import { buildFlyingCars, type FlyingCarParts } from './flying-car-model';
import { cameraFromMatrix } from './globe-math';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const MAX = 24;

/** The light of the moment for the cars (map/flying-cars.ts reads it from the clock's Sun and the theme's sky). */
export interface FlyingCarsMoment { key: string; sun: [number, number, number]; sunColor: string; sunK: number; horizon: string; zenith: string; ground: string; lit: number }

export class FlyingCarsLayer implements CustomLayerInterface {
  readonly id = 'three:flying-cars';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private parts: FlyingCarParts;
  private cars: FlyingCar[] = [];
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private zAxis = new THREE.Vector3(0, 0, 1);
  private bloomSource?: BloomSource;
  private lastMoment = '';

  private moment: () => FlyingCarsMoment | null;

  constructor(moment: () => FlyingCarsMoment | null = () => null) {
    this.moment = moment;
    this.parts = buildFlyingCars(MAX);
    this.scene.add(this.parts.ground, this.parts.body);
  }

  /** The cars of this frame: placed at once (so the bloom pass, which runs before this layer draws, sees them). */
  set(cars: FlyingCar[]) { this.cars = cars.slice(0, MAX); this.place(); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
  }
  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    this.parts.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private place() {
    const m = this.map;
    const { body, ground, hover } = this.parts;
    if (!m) return;
    const toLocal = localFrame(m.getCenter(), this.origin);
    this.cars.forEach((c, i) => {
      const [x, y] = toLocal(c.lng, c.lat);
      const g = m.queryTerrainElevation?.([c.lng, c.lat]) ?? 0;
      this.q.setFromAxisAngle(this.zAxis, Math.PI / 2 - (c.bearing * Math.PI) / 180);
      const k = c.scale ?? 1;
      this.one.set(k, k, k);
      body.setMatrixAt(i, this.mtx.compose(this.pos.set(x, y, g + c.alt), this.q, this.one));
      ground.setMatrixAt(i, this.mtx.compose(this.pos.set(x, y, g + 0.08), this.q, this.one));
      hover.setX(i, Math.max(0, c.alt));
    });
    body.count = ground.count = this.cars.length;
    body.instanceMatrix.needsUpdate = ground.instanceMatrix.needsUpdate = true;
    hover.needsUpdate = true;
    const mo = this.moment();
    if (mo && mo.key !== this.lastMoment) { this.lastMoment = mo.key; this.parts.setMoment(mo); }
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.map || !this.cars.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.place();
    // The eye in the layer's metres (the clear coat's reflection and Fresnel), from the frame's own matrix as on Cirrus.
    setLayerCamera(this.camera, args, this.origin);
    this.parts.setCamera(...cameraFromMatrix(this.camera.projectionMatrixInverse.elements));
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
