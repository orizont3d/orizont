// The floors of an interior as 3D outlines: one group of line segments per floor, at its schematic height, in
// MapLibre's own WebGL context; the floor picked in the module's sub-view stands out, the others fade. Lines only,
// no walls: the building's floors read through each other.: the floors move apart on the vertical axis and back
// (core/floor-explode.ts), the entrances as red arrows on their floor.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { floorZ, outlinesByFloor, type IndoorFeature } from '../core/indoor';
import { entrancesOf, floorLift, floorsApartAt, floorsMoving, onFloorsApart } from '../core/floor-explode';
import { drawLayer, localFrame } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

export class IndoorLayer implements CustomLayerInterface {
  readonly id = 'three:indoor';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private floors = new Map<number, THREE.LineSegments>();
  /** Each floor's group (its outlines and its entrances), lifted as the floors come apart. */
  private groups = new Map<number, THREE.Group>();
  private off: (() => void) | null = null;

  /** The floor's group, made on first use. */
  private group(level: number): THREE.Group {
    let g = this.groups.get(level);
    if (!g) { g = new THREE.Group(); this.groups.set(level, g); this.scene.add(g); }
    return g;
  }

  constructor(centre: [number, number], features: IndoorFeature[], color: string) {
    const toLocal = localFrame(centre, this.origin);
    // The entrances: a red arrow standing over each, its tip on the door (3 m tall, 1.2 m wide).
    for (const e of entrancesOf(features)) {
      const [x, y] = toLocal(e.at[0], e.at[1]), z = floorZ(e.level);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3, 12), new THREE.MeshBasicMaterial({ color: '#e0242b', transparent: true, opacity: 0.95, depthWrite: false }));
      // The cone stands along +y: turned to stand on the map's z, its tip down.
      arrow.rotation.x = -Math.PI / 2;
      arrow.position.set(x, y, z + 1.5);
      arrow.frustumCulled = false;
      this.group(e.level).add(arrow);
    }
    for (const [level, lines] of outlinesByFloor(features)) {
      const pos: number[] = [];
      const z = floorZ(level);
      for (const line of lines) {
        for (let i = 1; i < line.length; i++) {
          const [ax, ay] = toLocal(line[i - 1][0], line[i - 1][1]), [bx, by] = toLocal(line[i][0], line[i][1]);
          pos.push(ax, ay, z, bx, by, z);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const seg = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
      seg.frustumCulled = false;
      this.floors.set(level, seg);
      this.group(level).add(seg);
    }
  }

  /** The floor that stands out, or null for all alike. */
  setFloor(level: number | null) {
    for (const [l, seg] of this.floors) (seg.material as THREE.LineBasicMaterial).opacity = level === null ? 0.8 : l === level ? 1 : 0.12;
    this.map?.triggerRepaint();
  }

  setColor(color: string) {
    for (const seg of this.floors.values()) (seg.material as THREE.LineBasicMaterial).color.set(color);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.off = onFloorsApart(() => map.triggerRepaint());
  }

  onRemove() {
    this.off?.(); this.off = null;
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.floors.size) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const k = floorsApartAt();
    for (const [level, g] of this.groups) g.position.z = floorLift(level, k);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (floorsMoving()) this.map?.triggerRepaint();
  }
}
