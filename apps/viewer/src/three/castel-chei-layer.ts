// "Castelul" in Cheile Aiudului on the map: the low-poly model (castel-chei-model.ts) as a three.js custom layer in
// MapLibre's own WebGL context, standing on the terrain (queryTerrainElevation, so the relief's exaggeration is in).
// No clock, no animation: the same picture on every frame of an export. Re-seated when the terrain under it loads.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';
import { buildCastel, castelCentre, groundUnder, type XY } from './castel-chei-model';
import { CASTEL_PARTS } from './castel-chei-data';

export const CASTEL_LAYER_ID = 'three:castel-chei';
/** The model is drawn from this zoom; below it the map shows the pictogram alone. */
export const CASTEL_MIN_ZOOM = 12.5;

export class CastelCheiLayer implements CustomLayerInterface {
  readonly id = CASTEL_LAYER_ID;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private model?: THREE.Group;
  private seated = false;
  private corners: XY[] = [];

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    const centre = castelCentre();
    localFrame(centre, this.origin);
    const body = CASTEL_PARTS.find((p) => p.role === 'body')!;
    this.corners = [centre, ...body.ring];
    this.model = buildCastel().group;
    this.model.visible = false;
    this.scene.add(this.model);
    this.rebuild();
  }

  onRemove() {
    disposeScene(this.scene);
    this.scene.clear();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** Seats the model on the terrain now loaded under it (hidden until there is a height: never under the ground). */
  rebuild() {
    const m = this.map;
    if (!m || !this.model) return;
    const z = groundUnder(this.corners, (c) => m.queryTerrainElevation(c));
    this.seated = z != null;
    this.model.visible = this.seated;
    if (z != null) this.model.position.set(0, 0, z);
    m.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.seated) return;
    if ((this.map?.getZoom() ?? 0) < CASTEL_MIN_ZOOM) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
