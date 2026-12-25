// Finish F5: the terrain's exaggeration stated in the scene (an altitude ruler): a white
// vertical ruler at the map's centre, standing on the terrain, 500 real metres tall in steps of 100 m, drawn at the
// map's exaggeration, so the eye can measure what the relief's height means. Moves with the view.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

/** The ruler's segments at exaggeration `x`, from height `z0`: the pole and a tick every 100 real metres (longer at
 *  0 and 500). */
export function rulerSegments(x: number, z0: number, real = 500, step = 100): number[] {
  const pts = [0, 0, z0, 0, 0, z0 + real * x];
  for (let m = 0; m <= real; m += step) { const z = z0 + m * x, w = m === 0 || m === real ? 60 : 30; pts.push(-w, 0, z, w, 0, z); }
  return pts;
}

export class ReliefRulerLayer implements CustomLayerInterface {
  readonly id = 'three:relief-ruler';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private line?: THREE.LineSegments;
  private mat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('moveend', this.build);
    map.on('terrain', this.build);
    this.build();
  }

  onRemove() { this.map?.off('moveend', this.build); this.map?.off('terrain', this.build); this.line?.geometry.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private build = () => {
    const m = this.map;
    if (!m) return;
    if (this.line) { this.scene.remove(this.line); this.line.geometry.dispose(); this.line = undefined; }
    const t = m.getTerrain();
    if (!t) return;
    const c = m.getCenter();
    localFrame(c, this.origin);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rulerSegments(t.exaggeration ?? 1, m.queryTerrainElevation?.(c) ?? 0), 3));
    this.line = new THREE.LineSegments(g, this.mat);
    this.line.frustumCulled = false;
    this.scene.add(this.line);
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.line) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
