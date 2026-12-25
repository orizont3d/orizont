// The 3D reference grid above the map: lines from core/grid-cage.ts around the map's centre, standing on the
// terrain's height there. Rebuilt when the map comes to rest. Drawn like the relief ruler (three/relief-ruler-layer.ts).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { gridCageSegments, type GridCageLook } from '../core/grid-cage';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export class GridCageLayer implements CustomLayerInterface {
  readonly id = 'three:grid-cage';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private lines?: THREE.LineSegments;
  private mat = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });

  private look: GridCageLook;
  constructor(look: GridCageLook) { this.look = look; this.mat.color.set(look.color); this.mat.opacity = look.opacity; }

  setLook(look: GridCageLook) { this.look = look; this.mat.color.set(look.color); this.mat.opacity = look.opacity; this.build(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.build);
    map.on('terrain', this.build);
    this.build();
  }

  onRemove() { this.map?.off('moveend', this.build); this.map?.off('terrain', this.build); this.lines?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose(); this.lines = undefined; }
    const c = m.getCenter();
    localFrame(c, this.origin);
    // queryTerrainElevation already includes the terrain's exaggeration (as the relief ruler uses it)
    const z0 = m.queryTerrainElevation?.(c) ?? 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(gridCageSegments(this.look, z0), 3));
    this.lines = new THREE.LineSegments(g, this.mat);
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
