// People at human scale on the map: a standing figure for scale and a walker on a ride's route, built from
// primitives (no model file, nothing to license), 1.75 m tall, in MapLibre's own WebGL context so the buildings
// hide them. Each figure is a slot ('scale', 'walker') set from outside; the pose comes from core/figure.ts (gait).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { gait, PERSON_M } from '../core/figure';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';

export interface FigureAt { lng: number; lat: number; alt: number; heading: number; /** Metres walked, or null standing. */ distance: number | null; /** Drawn this many times life size (default 1), so it reads from above; its stride scaled with it. */ scale?: number }

export interface Person { group: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; body: THREE.Object3D }

const RAD = Math.PI / 180;

/** A limb hanging from a pivot: the pivot rotates, the box hangs below it. */
function limb(w: number, len: number, mat: THREE.Material, at: [number, number, number]): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(...at);
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, w, len), mat);
  box.position.z = -len / 2;
  pivot.add(box);
  return pivot;
}

export function buildPerson(color: string): Person {
  const k = PERSON_M / 1.75;
  const mat = new THREE.MeshLambertMaterial({ color });
  const skin = new THREE.MeshLambertMaterial({ color: '#e8cdb5' });
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const legs = [-0.1, 0.1].map((x) => limb(0.14 * k, 0.88 * k, mat, [x * k, 0, 0.88 * k]));
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38 * k, 0.22 * k, 0.6 * k), mat);
  torso.position.z = 1.18 * k;
  const arms = [-0.25, 0.25].map((x) => limb(0.1 * k, 0.6 * k, mat, [x * k, 0, 1.46 * k]));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12 * k, 12, 8), skin);
  head.position.z = 1.63 * k;
  body.add(...legs, torso, ...arms, head);
  // A soft shadow on the ground under the person, so it reads at any light.
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45 * k, 24), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.position.z = 0.04;
  group.add(shadow);
  group.traverse((o) => { o.frustumCulled = false; });
  return { group, legs, arms, body };
}

export class FigureLayer implements CustomLayerInterface {
  readonly id = 'three:figures';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private toLocal?: ToLocal;
  private people = new Map<string, Person>();

  private color: string;

  constructor(color: string) {
    this.color = color;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#666666', 2.2));
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
  }

  onRemove() {
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** Places (or hides, with null) the figure in a slot. The local frame is set by the first figure placed. */
  set(slot: string, at: FigureAt | null) {
    let p = this.people.get(slot);
    if (!at) { if (p) p.group.visible = false; this.map?.triggerRepaint(); return; }
    if (!this.toLocal) this.toLocal = localFrame([at.lng, at.lat], this.origin);
    if (!p) { p = buildPerson(this.color); this.people.set(slot, p); this.scene.add(p.group); }
    const [x, y] = this.toLocal(at.lng, at.lat);
    const sc = at.scale ?? 1;
    const g = gait(at.distance == null ? null : at.distance / sc);
    p.group.visible = true;
    p.group.position.set(x, y, at.alt);
    p.group.scale.setScalar(sc);
    p.group.rotation.set(0, 0, -at.heading * RAD);
    p.body.position.z = g.bob;
    p.legs.forEach((l, i) => { l.rotation.x = i ? -g.leg : g.leg; });
    p.arms.forEach((a, i) => { a.rotation.x = i ? -g.arm : g.arm; });
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.people.size) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
