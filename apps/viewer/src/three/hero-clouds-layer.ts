// Here: soft puffs (the project's own procedural sprite, cloud-sprites.ts: In The Clouds' cloud.png comes from
// pmndrs/drei-assets, a repository with no licence, so it is not shipped) on vertical cards turned to the camera's
// bearing (the time-lapse's and the question's cameras do not turn), 1.2-3 km from the hero roof, 60-160 m up, so they
// sit in the strip of sky over the horizon; drifting with the clip's clock (the same frame on every export), tinted by
// the sky of the moment. Decorative: the frame note says so.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { hash01 } from '../core/ez-trees';
import { cloudTexture } from './cloud-sprites';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

export interface HeroCloudsLook { count: number; near: number; far: number; low: number; high: number; size: [number, number]; spread: number; drift: number; opacity: number }
/** The cards' bearing: between the hero steps' cameras (One rooftop / One module / To the sunset 253, the question 243);
 *  the puffs spread +-`spread` round it (every hero camera inside). */
export const HERO_CLOUDS_BEARING = 250;
// 26 -> 12 puffs, 0.75 -> 0.45, the drift 6 -> 10 m/s so it still reads over the 19 s of the time-lapse
export const HERO_CLOUDS: HeroCloudsLook = { count: 12, near: 1200, far: 3000, low: 60, high: 160, size: [260, 560], spread: 70, drift: 10, opacity: 0.45 };

/** Where the puffs stand (local metres around the hero roof, x east, y north, z up) and their sizes; pure, seeded. */
export function puffPlaces(bearing: number, look: HeroCloudsLook = HERO_CLOUDS): { x: number; y: number; z: number; w: number; h: number; phase: number }[] {
  const out = [];
  for (let i = 0; i < look.count; i++) {
    const a = ((bearing + (hash01(i, 1, 12) - 0.5) * 2 * look.spread) * Math.PI) / 180;
    const d = look.near + (look.far - look.near) * hash01(i, 2, 12);
    const w = look.size[0] + (look.size[1] - look.size[0]) * hash01(i, 3, 12);
    out.push({ x: Math.sin(a) * d, y: Math.cos(a) * d, z: look.low + (look.high - look.low) * hash01(i, 4, 12), w, h: w * (0.35 + 0.2 * hash01(i, 5, 12)), phase: hash01(i, 6, 12) });
  }
  return out;
}

export class HeroCloudsLayer implements CustomLayerInterface {
  readonly id = 'three:hero-clouds';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private group = new THREE.Group();
  private mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: HERO_CLOUDS.opacity, color: '#ffffff' });
  private places: ReturnType<typeof puffPlaces> = [];
  private meshes: THREE.Mesh[] = [];

  private centre: [number, number];
  private bearing: number;
  private look: HeroCloudsLook;

  constructor(centre: [number, number], bearing: number, look: HeroCloudsLook = HERO_CLOUDS) {
    this.centre = centre; this.bearing = bearing; this.look = look;
    this.scene.add(this.group);
  }

  /** The tint of the moment (the sky's horizon, lifted to near white by day). */
  setTint(hex: string, day: number) { this.mat.color.set(hex).lerp(new THREE.Color('#ffffff'), 0.4 + 0.5 * Math.max(0, Math.min(1, day))); this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    localFrame(this.centre, this.origin);
    this.mat.map = cloudTexture(256, 12); this.mat.needsUpdate = true;
    this.places = puffPlaces(this.bearing, this.look);
    const card = new THREE.PlaneGeometry(1, 1);
    // a vertical card facing back along the camera's bearing (its normal towards the camera)
    const turn = (-this.bearing * Math.PI) / 180;
    for (const p of this.places) {
      const m = new THREE.Mesh(card, this.mat);
      m.rotation.set(Math.PI / 2, 0, 0); m.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), turn);
      m.scale.set(p.w, p.h, 1); m.position.set(p.x, p.y, p.z); m.frustumCulled = false;
      this.group.add(m); this.meshes.push(m);
    }
  }

  onRemove() { this.meshes.forEach((m) => this.group.remove(m)); this.mat.map?.dispose(); this.mat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mat.map) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // the drift on the clip's clock, across the camera's view (to its right), each puff wrapped round its own band
    const t = animSeconds(), b = (this.bearing * Math.PI) / 180, rx = Math.cos(b), ry = -Math.sin(b), span = 2 * this.look.spread * 30;
    this.meshes.forEach((m, i) => { const p = this.places[i], s = (((p.phase * span + t * this.look.drift) % span) + span) % span - span / 2; m.position.set(p.x + rx * s, p.y + ry * s, p.z); });
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
