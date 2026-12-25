// The vehicle on the map: a car or a small plane as a Three.js mesh in MapLibre's own WebGL context, so the real
// buildings (the basemap's extrusions write the depth buffer) hide it when it drives behind them, and the lit windows,
// street lamps and traffic streams are the same scene. Built from primitives (no model file): a white body, warm
// headlights with their pools of light on the road at night, red tail lights; the plane with its navigation lights.
// The look is a set of parameters.
import { bloomSources } from './bloom-layer';
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import type { Attitude, Vehicle, VehicleKind } from '../core/drive';
import { buildBike, buildMoto, type BikeModel } from './bike-model';
import { rideDistanceM, rideIsMoto, rideModel } from '../map/ride-bike';
import { buildCirrus, cirrusTrailMesh, setCirrusTrail, type CirrusModel } from './cirrus-bike';
import { RIDER_EXTRA_LEAN } from '../core/cirrus-pose';
import { tyreLift } from '../core/cirrus';
import { prefersReducedMotion } from '../core/motion';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { cameraFromMatrix } from './globe-math';
import { disposeScene, mapRenderer, releaseMapRenderer } from './renderers';
import { buildCar, buildPlane, roseTexture, setRibbon, trailMesh } from './vehicle-models';

import type { VehicleLook } from '../core/story-card-types';
export type { VehicleLook };
export const LOOK: VehicleLook = { body: '#e8f1f2', glass: '#1a2a33', warm: '#ffd166', tail: '#ff3b30', beamLength: 18, beamWidth: 7, beamOpacity: 0.55, trailSeconds: 6, contrailWidth: 2.2, contrailOpacity: 0.55, tailTrailWidth: 0.35, tailTrailOpacity: 0.7, compass: true, compassSize: 9, compassOpacity: 0.6, halo: 0, haloSize: 14, haloColor: '', accent: '' };

const RAD = Math.PI / 180;

export class VehicleLayer implements CustomLayerInterface {
  readonly id = 'three:vehicle';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private car?: ReturnType<typeof buildCar>;
  private plane?: ReturnType<typeof buildPlane>;
  private bike?: BikeModel;
  private look: VehicleLook;
  private night = 1;
  private wheelTurn = 0;
  private contrail?: THREE.Mesh;
  private tailTrails?: [THREE.Mesh, THREE.Mesh];
  private compass?: THREE.Mesh;
  // The street's sign over the road ahead: a panel 25 m in front of the car, 5.5 m up, facing it.
  private sign?: THREE.Mesh;
  private halo?: THREE.Mesh;
  private signKey = '';

  constructor(look: Partial<VehicleLook> = {}) {
    this.look = { ...LOOK, ...look };
    this.scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x2a2a30, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(30, 20, 60);
    this.scene.add(sun);
  }

  /** A new look (the tuning panel): the vehicle and its trails are rebuilt with it on the next frame. */
  setLook(look: Partial<VehicleLook>) {
    this.look = { ...LOOK, ...look };
    for (const g of [this.car?.group, this.plane?.group, this.bike?.group, this.contrail, this.cirrusTrail, ...(this.tailTrails ?? [])]) {
      if (!g) continue;
      this.scene.remove(g);
      g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); });
    }
    this.car = undefined; this.plane = undefined; this.bike = undefined; this.cirrusTrail = undefined; this.contrail = undefined; this.tailTrails = undefined;
    this.map?.triggerRepaint();
  }

  /** How dark it is (0 day, 1 night): the lamps and their pools of light come on with the night. */
  setNight(night: number) { this.night = night; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
  }

  private bloomSource?: { scene: THREE.Scene; origin: THREE.Matrix4 };

  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    disposeScene(this.scene);
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** Places the vehicle: local metres (x east, y north) around `origin`, `alt` metres above the sea, heading from north;
   *  `att` banks and pitches it, `trail` (oldest first) draws the contrail or the tail-light streaks. */
  private bikeMoto = false;
  private bikeModel = '';
  private cirrusTrail?: THREE.Mesh;

  set(kind: VehicleKind, origin: [number, number], v: Vehicle, dt: number, att: Attitude = { roll: 0, pitch: 0 }, trail: Vehicle[] = [], pov = false) {
    // Three's frustum test fails against the map's Mercator matrix (it would cull everything): never cull here.
    const noCull = (g: THREE.Object3D) => g.traverse((o) => { o.frustumCulled = false; });
    localFrame(origin, this.origin);
    if (kind === 'bike') {
      // The model asked for (a motorcycle step may ask for 'cirrus'); the rebuild happens only when it changes.
      const want = rideIsMoto() ? rideModel() : 'bicycle';
      if (this.bike && (this.bikeMoto !== rideIsMoto() || this.bikeModel !== want)) { this.scene.remove(this.bike.group); this.bike = undefined; }
      if (!this.bike) {
        this.bikeMoto = rideIsMoto(); this.bikeModel = want;
        this.bike = want === 'cirrus' ? buildCirrus() : (this.bikeMoto ? buildMoto : buildBike)(this.look.body, this.look.accent || this.look.warm);
        noCull(this.bike.group); this.scene.add(this.bike.group);
      }
      for (const o of [this.car?.group, this.plane?.group, this.contrail, this.compass, this.halo, ...(this.tailTrails ?? [])]) if (o) o.visible = false;
      const g = this.bike.group;
      // From the rider's own eye the bicycle would fill the view: it is hidden then.
      g.visible = !pov;
      // Cirrus's wide tyres roll onto their shoulders in a bank; it stands up by as much (core/cirrus.ts tyreLift).
      g.position.set(v.x, v.y, v.alt + (want === 'cirrus' ? tyreLift(att.roll) : 0));
      g.rotation.set(0, att.roll * RAD, -v.heading * RAD, 'ZXY');
      // Cirrus (stage 2): the rider hangs off a little further than the machine leans; the orange trail behind the tail
      // (points of the line, oldest first), none without them (reduced motion, the start of the line). Stage 3: the
      // trail is additive light that fades and narrows (cirrus-bike.ts), 6 cm over the road at the vehicle's height.
      // Stage 4: the trail's points keep their own height (the tail bar's, leaning); the spine's pulse runs on the
      // shared clock (none under reduced motion); the light on the road stays flat through the bank and the headlight's
      // cone comes on with the night.
      if (this.bikeModel === 'cirrus') {
        const c = this.bike as CirrusModel;
        c.rider.rotation.set(0, att.roll * RAD * RIDER_EXTRA_LEAN, 0);
        c.setLean(att.roll * RAD);
        c.setNight(this.night);
        c.setTime(animSeconds(), prefersReducedMotion() ? 0 : 1);
        if (!this.cirrusTrail) { this.cirrusTrail = cirrusTrailMesh(c.camera, c.lit); this.scene.add(this.cirrusTrail); }
        setCirrusTrail(this.cirrusTrail, trail.map((p) => ({ x: p.x, y: p.y, z: p.alt - v.alt })));
        this.cirrusTrail.position.z = v.alt;
        this.cirrusTrail.visible = this.cirrusTrail.visible && !pov;
      } else if (this.cirrusTrail) this.cirrusTrail.visible = false;
      // A model that turns by the metres ridden (Cirrus) takes them from the story's time, so a seek shows the same wheel.
      const ridden = rideDistanceM();
      if (this.bike.setDistance && ridden !== null) this.bike.setDistance(ridden);
      else {
        this.wheelTurn += (v.speed * dt) / 0.36;
        for (const w of this.bike.wheels) w.rotation.x = -this.wheelTurn;
        this.bike.cranks.rotation.x = -this.wheelTurn / 2.6; // a gear: the pedals turn slower than the wheels
      }
      this.map?.triggerRepaint();
      return;
    }
    if (this.bike) this.bike.group.visible = false;
    if (this.cirrusTrail) this.cirrusTrail.visible = false;
    if (kind === 'car') {
      if (!this.car) { this.car = buildCar(this.look); noCull(this.car.group); this.scene.add(this.car.group); }
      if (this.plane) this.plane.group.visible = false;
      const g = this.car.group;
      g.visible = true;
      g.position.set(v.x, v.y, v.alt);
      g.rotation.set(att.pitch * RAD, att.roll * RAD, -v.heading * RAD, 'ZXY');
      this.wheelTurn += (v.speed * dt) / 0.33;
      // Two red streaks from the tail lights at night: the last seconds of the drive.
      if (!this.tailTrails) { this.tailTrails = [trailMesh(this.look.tail, this.look.tailTrailOpacity), trailMesh(this.look.tail, this.look.tailTrailOpacity)]; for (const t of this.tailTrails) this.scene.add(t); }
      const night = this.night > 0.05;
      this.tailTrails.forEach((mesh, i) => {
        const side = i ? 0.6 : -0.6;
        setRibbon(mesh, night ? trail : [], this.look.tailTrailWidth, 0.85, (p) => ({ ...p, x: p.x + Math.cos(p.heading * RAD) * side - Math.sin(p.heading * RAD) * 2.2, y: p.y - Math.sin(p.heading * RAD) * side - Math.cos(p.heading * RAD) * 2.2 }));
      });
      if (this.contrail) this.contrail.visible = false;
      // The compass rose under the car: on the ground, north fixed while the car turns.
      if (!this.compass) {
        this.compass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: roseTexture(), transparent: true, depthWrite: false, opacity: this.look.compassOpacity }));
        this.compass.frustumCulled = false; this.compass.renderOrder = -1;
        this.scene.add(this.compass);
      }
      this.compass.visible = this.look.compass;
      this.compass.position.set(v.x, v.y, v.alt + 0.06);
      this.compass.scale.set(this.look.compassSize, this.look.compassSize, 1);
      (this.compass.material as THREE.MeshBasicMaterial).opacity = this.look.compassOpacity * (0.75 + 0.25 * this.night);
      // The pool of light under the car: an additive disc on the road, brighter at night.
      if (this.look.halo > 0) {
        if (!this.halo) {
          this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          this.halo.frustumCulled = false; this.halo.renderOrder = -2;
          this.scene.add(this.halo);
        }
        const mat = this.halo.material as THREE.MeshBasicMaterial;
        mat.color.set(this.look.haloColor || this.look.warm);
        mat.opacity = this.look.halo * (0.35 + 0.65 * this.night);
        this.halo.visible = true;
        this.halo.position.set(v.x, v.y, v.alt + 0.04);
        this.halo.scale.set(this.look.haloSize, this.look.haloSize, 1);
      } else if (this.halo) this.halo.visible = false;
      for (const w of this.car.wheels) w.rotation.x = this.wheelTurn;
      const on = Math.max(0.15, this.night);
      for (const m of this.car.lights) (m as THREE.MeshBasicMaterial).opacity = m === this.car.lights[0] ? this.look.beamOpacity * this.night : m === this.car.lights[1] ? 0.35 * this.night : 1;
      (this.car.lights[0] as THREE.MeshBasicMaterial).visible = this.night > 0.05;
      (this.car.lights[1] as THREE.MeshBasicMaterial).visible = this.night > 0.05;
      (this.car.lights[2] as THREE.MeshBasicMaterial).color.set(this.look.warm).multiplyScalar(on);
    } else {
      if (!this.plane) { this.plane = buildPlane(this.look); noCull(this.plane.group); this.scene.add(this.plane.group); }
      if (this.car) this.car.group.visible = false;
      const g = this.plane.group;
      g.visible = true;
      g.position.set(v.x, v.y, v.alt);
      g.rotation.set(att.pitch * RAD, att.roll * RAD, -v.heading * RAD, 'ZXY');
      // The contrail: a white ribbon from the tail, fading over the last seconds, only once it flies.
      if (!this.contrail) { this.contrail = trailMesh('#ffffff', this.look.contrailOpacity); this.scene.add(this.contrail); }
      setRibbon(this.contrail, trail.filter((p) => p.speed > 20), this.look.contrailWidth, 1.6, (p) => ({ ...p, x: p.x - Math.sin(p.heading * RAD) * 5, y: p.y - Math.cos(p.heading * RAD) * 5 }));
      if (this.tailTrails) for (const t of this.tailTrails) t.visible = false;
      if (this.compass) this.compass.visible = false;
      if (this.halo) this.halo.visible = false;
      // The white strobe: a short flash every second, from the shared clock (frame-exact in an export).
      const t = animSeconds();
      (this.plane.strobe as THREE.MeshBasicMaterial).visible = (t % 1) < 0.12;
    }
    this.map?.triggerRepaint();
  }

  /** The sign over the road ahead: the speed limit ("?" where OSM has none) and an arrow per lane, redrawn only when
   *  they change; null hides it. */
  setSign(sign: { limit: number | null; lanes: string[][] | null } | null, v: Vehicle) {
    if (!sign) { if (this.sign) this.sign.visible = false; return; }
    const key = JSON.stringify(sign);
    if (!this.sign) {
      this.sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      this.sign.frustumCulled = false; this.sign.renderOrder = 5;
      this.scene.add(this.sign);
    }
    if (key !== this.signKey) {
      this.signKey = key;
      const mat = this.sign.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.map = signTexture(sign.limit, sign.lanes);
      mat.needsUpdate = true;
      const lanes = sign.lanes?.length ?? 0;
      this.sign.scale.set(4 + lanes * 2, 4, 1);
    }
    const h = v.heading * RAD;
    this.sign.visible = true;
    this.sign.position.set(v.x + Math.sin(h) * 25, v.y + Math.cos(h) * 25, v.alt + 5.5);
    // Stand up (the plane's y to world up) and face back along the road, towards the car.
    this.sign.rotation.set(Math.PI / 2, 0, 0);
    this.sign.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -h);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || (!this.car && !this.plane && !this.bike)) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // Cirrus (stage 3): the eye in the layer's metres, for the rim light on its dark surfaces (from the frame's own
    // matrix, so an export's frame and a seek give the same edge).
    if (this.bikeModel === 'cirrus' && this.bike && 'setCamera' in this.bike) {
      setLayerCamera(this.camera, args, this.origin);
      (this.bike as CirrusModel).setCamera(...cameraFromMatrix(this.camera.projectionMatrixInverse.elements));
    }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}

/** The sign's face: a dark rounded panel, the round speed-limit sign (red ring, the number, "?" when unknown) and a box
 *  per lane with its arrows. */
function signTexture(limit: number | null, lanes: string[][] | null): THREE.CanvasTexture {
  const n = lanes?.length ?? 0;
  const W = 256 + n * 128, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10, 18, 26, 0.86)';
  g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 28); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 4; g.stroke();
  // The limit.
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.fill();
  g.strokeStyle = limit === null ? '#9aa3ab' : '#d7262e'; g.lineWidth = 22; g.beginPath(); g.arc(128, 128, 85, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#111111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${limit !== null && limit >= 100 ? 70 : 88}px Inter, system-ui, sans-serif`;
  g.fillText(limit === null ? '?' : String(limit), 128, 134);
  // The lanes.
  lanes?.forEach((arrows, i) => {
    const x = 256 + i * 128;
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; g.strokeRect(x + 10, 40, 108, 176);
    g.fillStyle = '#ffffff'; g.font = `700 ${arrows.length > 1 ? 64 : 92}px Inter, system-ui, sans-serif`;
    const text = arrows.filter(Boolean).join('');
    g.fillText(text || '·', x + 64, 130);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft round pool of light: white in the middle, nothing at the rim. */
function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
