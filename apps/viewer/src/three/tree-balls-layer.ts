// Low-poly round trees: each tree the trees layer draws in view stands as a faceted green ball on a short trunk,
// sized by the crown when the data has one. The trees are the layer's own (OSM, NYC street tree census); rebuilt
// when the map rests; from zoom 15.
import * as THREE from 'three';
import { drawMirrored, type MirrorSource } from './mirror-source';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { thinPoints } from '../core/gloss-spheres';
import { crownColour, parseCrownMix, treeRand } from '../core/tree-mix';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface TreeBallsLook { enabled: boolean; color: string; size: number; max: number; /** a colour mix (core/tree-mix.ts); '' or missing = the one colour */ mix?: string }
const MIN_ZOOM = 15;

export class TreeBallsLayer implements CustomLayerInterface, MirrorSource {
  readonly id = 'three:tree-balls';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private crowns?: THREE.InstancedMesh;
  private trunks?: THREE.InstancedMesh;
  private crownMat = new THREE.MeshLambertMaterial({ color: '#6aa84f', flatShading: true });
  private trunkMat = new THREE.MeshLambertMaterial({ color: '#6b5a44' });
  private look: TreeBallsLook;

  // With a mix (fx.treeBalls.mix) each crown has its own colour: the material stays white and the instances carry it.
  private tint(look: TreeBallsLook) { this.crownMat.color.set(parseCrownMix(look.mix ?? '').length ? '#ffffff' : look.color); }

  constructor(look: TreeBallsLook) {
    this.look = look; this.tint(look);
    const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(-0.5, -0.4, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 0.85));
  }

  setLook(look: TreeBallsLook) { this.look = look; this.tint(look); this.rebuild(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    this.rebuild();
  }

  /** The same trees drawn into the water's mirror by the reflection layer, with the frame's matrix reflected in
   *  the water's plane (three/mirror-source.ts). */
  drawMirror(renderer: THREE.WebGLRenderer, vpMirror: THREE.Matrix4) {
    if (!this.crowns) return;
    drawMirrored(renderer, this.scene, this.mirrorCamera, vpMirror, this.origin);
  }
  private mirrorCamera = new THREE.Camera();

  onRemove() {
    this.map?.off('idle', this.rebuild);
    for (const x of [this.crowns, this.trunks]) x?.geometry.dispose();
    this.crownMat.dispose(); this.trunkMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private rebuild = () => {
    const m = this.map;
    if (!m) return;
    for (const x of [this.crowns, this.trunks]) if (x) { this.scene.remove(x); x.geometry.dispose(); }
    this.crowns = this.trunks = undefined;
    if (m.getZoom() < MIN_ZOOM) { m.triggerRepaint(); return; }
    const layers = ['od:copaci'].filter((l) => m.getLayer(l));
    const pts: [number, number][] = [];
    for (const f of layers.length ? m.queryRenderedFeatures({ layers }) : []) if (f.geometry.type === 'Point') pts.push(f.geometry.coordinates as [number, number]);
    const list = thinPoints(pts, this.look.max);
    if (!list.length) { m.triggerRepaint(); return; }
    const toLocal = localFrame(m.getCenter(), this.origin);
    const r = 2.6 * this.look.size;
    this.crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.crownMat, list.length);
    this.trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, 1, 5).rotateX(Math.PI / 2), this.trunkMat, list.length);
    const mtx = new THREE.Matrix4();
    const mix = parseCrownMix(this.look.mix ?? ''), tone = new THREE.Color();
    list.forEach(([lng, lat], i) => {
      const [x, y] = toLocal(lng, lat);
      const g = m.queryTerrainElevation?.([lng, lat]) ?? 0;
      const trunk = 2.2 * this.look.size;
      this.trunks!.setMatrixAt(i, mtx.makeTranslation(x, y, g + trunk / 2).multiply(new THREE.Matrix4().makeScale(this.look.size, this.look.size, trunk)));
      this.crowns!.setMatrixAt(i, mtx.makeTranslation(x, y, g + trunk + r * 0.8).multiply(new THREE.Matrix4().makeScale(r, r, r)));
      const own = crownColour(mix, treeRand(lng, lat));
      if (own) this.crowns!.setColorAt(i, tone.set(own));
    });
    for (const x of [this.crowns, this.trunks]) { x.frustumCulled = false; this.scene.add(x); }
    m.triggerRepaint();
  };

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.crowns) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
