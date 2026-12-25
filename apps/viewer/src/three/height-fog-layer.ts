// Height fog on the map (N16): the fog slices in the map's own WebGL context, around the view's centre, depth-tested
// against the map's buildings and terrain (what stands above a slice stands out of the fog). The floor is the lowest
// ground in view (or the theme's metres); the colour follows the sky palette's fog by the hour.
import * as THREE from 'three';
import { animSeconds } from '../core/anim-clock';
import { gpuTime } from './gpu-timer';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import type { HeightFog } from '../core/height-fog';
import { fogStack, type FogStack } from './fog-slices';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { dropped } from '../map/quality';
import { discOf, type Disc } from '../core/disc-clip';

const RADIUS_M = 12000;

const EYE = new THREE.Vector4();
/** The camera's eye in a layer's local units from MapLibre's main matrix and the layer's origin; null if degenerate. */
export function eyeOf(main: ArrayLike<number>, origin: THREE.Matrix4, scratch = new THREE.Matrix4()): THREE.Vector3 | null {
  scratch.fromArray(main).multiply(origin).invert();
  EYE.set(0, 0, 1, 0).applyMatrix4(scratch);
  if (Math.abs(EYE.w) < 1e-12) return null;
  return new THREE.Vector3(EYE.x / EYE.w, EYE.y / EYE.w, EYE.z / EYE.w);
}

export class HeightFogLayer implements CustomLayerInterface {
  readonly id = 'three:height-fog';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private centre: [number, number] = [0, 0];
  private stack?: FogStack;
  private fog: HeightFog;
  private color: string;
  /** Metres above the sea of the fog's floor (the auto value when the theme says -1). */
  private floor = 0;
  /** Is the floor measured for the ground in view? Not after a cut until the terrain there loads. */
  private floorKnown = true;
  private probe?: () => number | null;
  private probedAt?: [number, number];
  /** The direction to the Sun (east, north, up) and the camera in the layer's metres, for the aerial fog. */
  private sunDir = new THREE.Vector3(0, 0, 1);
  private cam = new THREE.Vector3();
  private inv = new THREE.Matrix4();
  private disc: Disc | null = null;

  constructor(fog: HeightFog, color: string, probe?: () => number | null) { this.fog = fog; this.color = color; this.probe = probe; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.recentre();
    map.on('moveend', this.onMove);
  }

  onRemove() {
    this.map?.off('moveend', this.onMove);
    this.stack?.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** New tokens (the panel): the stack is rebuilt. */
  // The density eases over 1.5 s on the clip's clock when a step changes it; the slices are rebuilt at the eased
  // density while it moves.
  private dens = { from: -1, to: 0, at: -1, built: -1 };
  private densityNow(): number {
    const d = this.dens; if (d.at < 0 || d.from < 0) return d.to;
    const k0 = Math.min(1, Math.max(0, (animSeconds() - d.at) / 1.5)), k = k0 * k0 * (3 - 2 * k0);
    return d.from + (d.to - d.from) * k;
  }
  setLook(fog: HeightFog, color: string) {
    const to = fog.enabled ? fog.density : 0;
    if (to !== this.dens.to) this.dens = { from: this.dens.from < 0 ? to : this.densityNow(), to, at: this.dens.from < 0 ? -1 : animSeconds(), built: this.dens.built };
    this.fog = fog; this.color = color; if (this.discChanged()) this.recentre(); else this.rebuild();
  }
  /** The sky's fog colour for the hour (when the theme names no colour). */
  setColor(color: string) { this.color = color; if (!this.fog.color) this.stack?.setColor(color); this.map?.triggerRepaint(); }
  /** The Sun of the clock (degrees: azimuth from north clockwise, altitude), for the glow towards it. */
  setSun(azimuth: number, altitude: number) {
    const az = (azimuth * Math.PI) / 180, al = (altitude * Math.PI) / 180;
    this.sunDir.set(Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)).normalize();
    this.map?.triggerRepaint();
  }
  /** The fog's floor in metres above the sea (from the ground in view). */
  setFloor(m: number) { this.floorKnown = true; if (Math.abs(m - this.floor) < 1) return; this.floor = m; this.rebuild(); }
  /** The floor measured for the view (map/three-layers/fog-floor.ts; null = its terrain not loaded): with a disc, the
   *  disc's own ground instead. */
  viewFloor(f: number | null) { if (this.disc) { this.measureDisc(); return; } if (f === null) this.floorUnknown(); else this.setFloor(f); }
  /** The terrain in view is not loaded: no fog until it is (a floor of 0 m, or the last view's, would put
   *  the slices between the camera and a ground not drawn yet). */
  floorUnknown() { this.floorKnown = false; this.map?.triggerRepaint(); }
  /** Whether the fog may draw this frame: an auto floor (base -1) must be measured for the view now shown. */
  get ready() { return this.fog.base >= 0 || this.floorKnown; }

  /** The disc's ground (its centre on a 3D terrain), null while not loaded; 0 without terrain. */
  private discFloor(): number | null {
    const m = this.map, d = this.disc; if (!m || !d) return null;
    if (!m.getTerrain()) return 0;
    const e = m.queryTerrainElevation(d.centre);
    return e === null || e === undefined ? null : e;
  }
  private discChanged() {
    const d = this.map ? discOf(this.map) : null, o = this.disc;
    return !!d !== !!o || (!!d && !!o && (d.centre[0] !== o.centre[0] || d.centre[1] !== o.centre[1] || d.radius !== o.radius));
  }
  /** The floor of the disc's fog, measured now (base -1). */
  private measureDisc() { if (this.fog.base >= 0) return; const f = this.discFloor(); if (f === null) this.floorUnknown(); else this.setFloor(f); }

  private onMove = () => {
    const m = this.map; if (!m) return;
    if (this.disc) { if (this.discChanged()) this.recentre(); return; }
    // A cut (a jump) moves the view to other ground: its floor, now, or none until its terrain loads.
    // Only past 200 m from the last probe (a ride's follow camera moves every frame; a cut jumps far).
    const at = m.getCenter();
    if (this.fog.base < 0 && this.probe && (!this.probedAt || at.distanceTo({ lng: this.probedAt[0], lat: this.probedAt[1] } as never) > 200)) {
      this.probedAt = [at.lng, at.lat];
      const f = this.probe(); if (f === null) this.floorUnknown(); else this.setFloor(f);
    }
    const c = m.getCenter();
    const [lng, lat] = this.centre;
    if (c.distanceTo({ lng, lat } as never) > RADIUS_M * 0.25) this.recentre();
  };

  private recentre() {
    const m = this.map; if (!m) return;
    this.disc = discOf(m);
    const c = this.disc ? { lng: this.disc.centre[0], lat: this.disc.centre[1] } : m.getCenter();
    this.centre = [c.lng, c.lat];
    localFrame(c, this.origin);
    if (this.disc) this.measureDisc();
    this.rebuild();
  }

  private rebuild() {
    if (this.stack) { this.scene.remove(this.stack.group); this.stack.dispose(); this.stack = undefined; }
    if (this.dens.from < 0) this.dens = { from: this.fog.enabled ? this.fog.density : 0, to: this.fog.enabled ? this.fog.density : 0, at: -1, built: -1 };
    const density = this.densityNow();
    this.dens.built = density;
    // Off, or a step's state at density 0.
    if (!this.fog.enabled || !(density > 1e-5)) { this.map?.triggerRepaint(); return; }
    const floor = this.fog.base >= 0 ? this.fog.base : this.floor;
    this.stack = fogStack({ ...this.fog, density }, this.fog.color || this.color, this.disc ? this.disc.radius : RADIUS_M, 'z', floor, undefined, !!this.disc);
    if (this.map) this.stack.adopt(this.map);
    this.scene.add(this.stack.group);
    this.map?.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (this.dens.at >= 0 && Math.abs(this.densityNow() - this.dens.built) > 1e-5) { this.rebuild(); this.map?.triggerRepaint(); }
    if (!this.renderer || !this.stack || dropped(this.map, 3)) return;
    // After a cut, until the terrain under the view is in, no fog (then its floor, measured here).
    if (!this.ready && this.disc) { const f = this.discFloor(); if (f !== null) this.setFloor(f); }
    else if (!this.ready && this.probe) { const f = this.probe(); if (f !== null) this.setFloor(f); }
    if (!this.ready) { this.map?.triggerRepaint(); return; }
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // The eye in the layer's metres: the point the frame's matrix sends to w = 0 on the view axis,
    // inverse(VP x origin) x (0, 0, 1, 0) (the same as the trees' layer).
    if (this.fog.aerial || this.fog.sunGlow || this.fog.clearNear) {
      const e = eyeOf(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>, this.origin, this.inv);
      if (e) this.cam.copy(e);
      this.stack.setView(this.cam, this.sunDir);
    }
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
  }
}
