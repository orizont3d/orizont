// The cars as objects in the map's WebGL context: the basemap's roads in view (OpenMapTiles transportation, from zoom
// 16) cut into lanes as the road shader does (laneLayout), and on each lane the slots of the hour's traffic model
// (trafficShare / trafficFlow) carrying a small low-poly car (a body and a cabin, one instanced draw call), driving
// on the right, moving on the animation clock. A model by the hour, not measured traffic.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { ENGINE } from '../core/traffic-engine';
import { PARTICLE_PRESETS } from '../core/particles';
import { gpuTime } from './gpu-timer';
import { qualityLevel } from '../map/quality';
import { prefersReducedMotion } from '../core/motion';
import { carColour, CARS_ONLY_ZOOM, type CarsLook, TAXI_YELLOW, isTaxi } from '../core/cars';
import { buildLaneGraph, type CarRoad, type Lane } from '../core/car-lanes';
import { onParkFootprint, parkFootprint, parkFootprintVersion } from '../core/inside-park';
import { rideFrame, rideNow } from '../core/car-yield';
import { CarFlow, emitFlow } from '../core/car-flow';
import { SURFACE_LIFT } from '../core/street-surface';
import { followed } from '../core/follow';
import { finestFeatures, linesOf } from '../core/tiles';
import { vectorSource } from '../map/streets';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { trafficFlow, trafficShare } from './roads';
import { realCarColour } from '../core/transit';
import { sedanGeometry } from './transit-models';
import { parkRampNow, portalHider, sinkRampLanes, withRamp } from '../core/park-ramp';
import { scenarioCarsOn } from '../core/traffic-source';
import { inQueueLane, queueCars, queueLane, type QueueLane } from '../core/car-queue';
import { counterClockwise, profileFor, ringFor, roadProfilesVersion } from '../core/road-profile';
import { loadLanes, storeCarLanes, type LaneFile } from '../core/lane-store';
import { stepSecondNow } from '../map/node-click';
import { loadStreetSim, setStreetSimArea, simPosesAt, simTauAt, type StreetSim } from '../core/street-sim';
import { timedPose } from '../core/chase-camera';
import { dataUrl } from '@orizont3d/data/data';

// The zoom from which the cars are drawn is the one from which the road shader's moving bands give way to
// them (core/cars.ts trafficBandsShown): never both on the same street at once.
const MIN_ZOOM = CARS_ONLY_ZOOM;
/** The queue's darker bodies (graphite, black, navy, dark red, dark green, dark grey). */
const DARK_QUEUE = ['#2b2e33', '#16181b', '#1f2a40', '#4a1c1c', '#22332a', '#3a3d42', '#2a2a30'];
/** The followed car's colour (M6): the yellow cab of the sober set, so the eye finds it at once. */
const HERO_COLOUR = '#e2b52e';
// A soft contact shadow under each car (after the SDF car shadows of slop-newyork, MIT): a quad a little larger
// than the car, darkest under its body and fading to nothing past its rounded outline, so the cars sit on the road.
export const SHADOW_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
export const SHADOW_FRAG = /* glsl */ `
uniform float uStrength;
varying vec2 vUv;
// Signed distance to a rounded rectangle of half size b and corner radius r (metres).
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * vec2(5.6, 2.8);          // the quad's metres
  float d = sdRound(p, vec2(2.2, 0.9), 0.5);
  float a = uStrength * (1.0 - smoothstep(-0.35, 0.45, d));
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

/** A car's body: the two boxes of the sober set (a body and a cabin, 4.4 x 1.8 m, its nose towards +x), or the car-shaped
 *  one (W7, three/transit-models.ts). Shared with the scenario's vehicles (three/traffic-sumo-layer.ts): the same car. */
export function carGeometry(realistic: boolean): THREE.BufferGeometry {
  if (realistic) return sedanGeometry();
  const body = new THREE.BoxGeometry(4.4, 1.8, 0.8).translate(0, 0, 0.55);
  const cabin = new THREE.BoxGeometry(2.3, 1.6, 0.6).translate(-0.2, 0, 1.25);
  return mergeGeometries([body, cabin])!;
}
/** The two materials of the cars: the sober set's flat paint, and the car-shaped body's (vertex colours, a little gloss). */
export const carMaterials = () => ({
  flat: new THREE.MeshLambertMaterial({ vertexColors: false }),
  paint: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new THREE.Color('#5a5a5a') }),
});
/** A car's colour by its own seed (0..1): a taxi by the look's share, else the real fleet's or the sober set's. */
export const carColourOf = (seed: number, realistic: boolean, taxiShare?: number): string =>
  isTaxi(hash(seed, 9.7), taxiShare) ? TAXI_YELLOW : realistic ? realCarColour(hash(seed, 3.1)) : carColour(hash(seed, 3.1));

// Temporaries for the bodies on their springs and the wheels' hub marks (the sedan's tyres: +-1.35 / -1.4 m along,
// 0.84 m out, 0.32 m radius; the marks just outside them)
const qb = new THREE.Quaternion(), eb = new THREE.Euler(), qh = new THREE.Quaternion(), hm = new THREE.Matrix4(), yAxis = new THREE.Vector3(0, 1, 0);
const HUB_AT: [number, number][] = [[1.35, 0.97], [1.35, -0.97], [-1.4, 0.97], [-1.4, -0.97]];
const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** The lamps of one car: small boxes, warm white at the front (+x), red at the back, at headlight height. */
function lampGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (x: number, y: number, c: string) => {
    const g = new THREE.BoxGeometry(0.08, 0.32, 0.14).translate(x, y, 0.72);
    const col = new THREE.Color(c), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g.toNonIndexed());
  };
  for (const y of [0.62, -0.62]) { add(2.22, y, '#fff6dd'); add(-2.24, y, '#ff2a1a'); }
  const pos: number[] = [], col: number[] = [];
  for (const g of parts) { pos.push(...(g.attributes.position.array as Float32Array)); col.push(...(g.attributes.color.array as Float32Array)); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

export class CarsLayer implements CustomLayerInterface {
  readonly id = 'three:cars';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private cars?: THREE.InstancedMesh;
  /** The turning hub marks of the street simulation's cars (two crossed bars per wheel), by the table's wheel angle */
  private hubs?: THREE.InstancedMesh;
  private shadows?: THREE.InstancedMesh;
  private shadowMat = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: { uStrength: { value: 0.45 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // The realistic body's paint (vertex colours: the glass and the tyres keep theirs), a little gloss.
  private mat: THREE.MeshLambertMaterial;
  private carPaint: THREE.MeshPhongMaterial;
  private lanes: Lane[] = [];
  // The cars as vehicles on the merged lane graph (core/car-flow.ts).
  /** The exhaust system (fx.cars.exhaust) and its emitters' buffer (300 cars at most). */
  private exhaust?: import('./particles').ParticleSystem;
  private emitters = new Float32Array(300 * 3);
  private flow = new CarFlow({ slot: 18, pace: 1, speed: 9, share: 0, real: false });
  private look: CarsLook;
  private hour = 12;
  private lastKey = '';
  // Reused every frame (no allocation per car); the colour of a slot is written only when another car takes it.
  private mtx = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private zAxis = new THREE.Vector3(0, 0, 1);
  private col = new THREE.Color();
  private seeds = new Float64Array(0);
  private toLocal?: (lng: number, lat: number) => [number, number];
  private hidden: ((x: number, y: number) => boolean) | null = null;

  constructor(look: CarsLook) {
    this.look = look;
    const mats = carMaterials(); this.mat = mats.flat; this.carPaint = mats.paint;
    const sun = new THREE.DirectionalLight('#ffffff', 1.3); sun.position.set(-0.4, -0.5, 1);
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 0.95));
  }

  setLook(look: CarsLook) {
    this.look = look; this.lastKey = '';
    // The street's simulated traffic (core/street-sim.ts), loaded once
    const simUrl = (look as CarsLook & { sim?: string }).sim;
    if (simUrl && simUrl !== this.simUrl) { this.simUrl = simUrl; this.sim = null; void loadStreetSim(dataUrl(simUrl)).then((f) => { if (this.simUrl === simUrl) { this.sim = f; setStreetSimArea(f); this.map?.triggerRepaint(); } }); }
    else if (!simUrl) { this.simUrl = ''; this.sim = null; setStreetSimArea(null); }
    if (look.lanes && look.lanes !== this.lanesUrl) { this.lanesUrl = look.lanes; void loadLanes(dataUrl(look.lanes)).then((f) => { this.lanesFile = f; this.lastKey = ''; this.rebuild(); }); }
    else if (!look.lanes) { this.lanesUrl = ''; this.lanesFile = null; }
    this.rebuild();
  }
  private lanesUrl = '';
  private lanesFile: LaneFile | null = null;
  private simUrl = '';
  private sim: StreetSim | null = null;
  setHour(h: number) { this.hour = h; }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    // A clip's step animates without pause, so 'idle' may never come; the lanes are also asked for at each move's end
    // and when tiles arrive (the key keeps it cheap).
    map.on('moveend', this.rebuild); map.on('sourcedata', this.rebuildSoon);
    this.offPark = onParkFootprint(() => { this.lastKey = ''; this.rebuild(); });
    this.rebuild();
  }

  private offPark?: () => void;

  onRemove() { setStreetSimArea(null); this.offPark?.(); this.offPark = undefined; this.map?.off('idle', this.rebuild); this.map?.off('moveend', this.rebuild); this.map?.off('sourcedata', this.rebuildSoon); this.cars?.geometry.dispose(); this.shadows?.geometry.dispose(); this.hubs?.geometry.dispose(); this.mat.dispose(); this.carPaint.dispose(); this.shadowMat.dispose(); releaseMapRenderer(this.renderer); this.renderer = undefined; }

  private soonAt = 0;
  /** About twice a second at 60 fps (every 30th call), while tiles keep arriving or the layer still has no lanes. */
  // Counted in calls, not in wall-clock time (render paths read time only through the export clock, N7): every 30th.
  private rebuildSoon = () => { if (this.soonAt++ % 30 === 0) this.rebuild(); };
  private rebuild = () => {
    const m = this.map;
    if (!m || m.getZoom() < MIN_ZOOM) { this.lanes = []; return; }
    const c = m.getCenter();
    // The ground's height in the key too (as three/city-layer.ts): the terrain's finer tiles, or another
    // exaggeration, build the lanes again on the new ground.
    const ter = m.getTerrain(), g0 = ter ? Math.round(m.queryTerrainElevation(c) ?? 0) : 0;
    const src = vectorSource(m);
    if (!src) return;
    // The roads of the loaded tiles round the
    // frame (its bounds grown by half their size each way), not only those in it, so the graph's ends, where cars
    // turn back, lie past the frame; built again only when that set of roads (or the ground) changes, not each time
    // the centre moves, and the cars keep their lanes across it (core/car-flow.ts).
    const b = m.getBounds(), padX = (b.getEast() - b.getWest()) / 2, padY = (b.getNorth() - b.getSouth()) / 2;
    const W = b.getWest() - padX, E = b.getEast() + padX, S = b.getSouth() - padY, N = b.getNorth() + padY;
    const inPad = ([x, y]: number[]) => x >= W && x <= E && y >= S && y <= N;
    // Only the carriageway's classes, one-way streets in their
    // one direction, and the height of the drawn road under every point of a lane (core/car-lanes.ts).
    const roads: CarRoad[] = [];
    const seen = new Set<string>();
    let sig = 0;
    for (const f of finestFeatures(m, src, 'transportation')) {
      const p = f.properties ?? {};
      for (const part of linesOf(f.geometry)) {
        if (!part.some(inPad)) continue;
        const k = `${part[0][0].toFixed(6)},${part[0][1].toFixed(6)},${part.length}`;
        if (seen.has(k)) continue;
        seen.add(k);
        sig = (sig + part[0][0] * 7919 + part[0][1] * 104729 + part.length) % 1e9;
        const cls = String(p.class ?? ''), line = part as [number, number][], ring = ringFor(line), prof = ring ? undefined : profileFor(cls, line);
        roads.push({ cls, oneway: ring ? 1 : Number(p.oneway ?? 0), brunnel: p.brunnel as string | undefined, service: p.service as string | undefined, coords: ring ? counterClockwise(line, ring.at) : line,
          ...(ring ? { width: 2 * ring.hw } : prof ? { width: prof.width, lanes: prof.lanes } : {}) });
      }
    }
    // The ramp to the underground car park, when it is drawn, as one more street (core/park-ramp.ts).
    const ramp = parkRampNow();
    const key = `${ramp?.key ?? ''}${roads.length}:${sig.toFixed(3)},${ter ? `${ter.source}:${ter.exaggeration}:${g0}` : 'flat'},${m.getLayer('three:street-surface') ? 1 : 0},park${parkFootprintVersion()},prof${roadProfilesVersion()},lanes${this.lanesFile ? 1 : 0}`;
    if (key === this.lastKey && this.cars) return;
    this.lastKey = key;
    const toLocal = localFrame(c, this.origin);
    this.toLocal = toLocal;
    this.parkedLanes = (this.look.parked ?? []).map((q) => { const l: QueueLane = queueLane(q, toLocal); l.z = q.line.map((c) => (ter ? m.queryTerrainElevation(c) ?? 0 : 0) + (m.getLayer('three:street-surface') ? SURFACE_LIFT : 0)); return l; });
    this.queueLanes = (this.look.queues ?? []).map((q) => { const l: QueueLane = queueLane(q, toLocal); l.z = q.line.map((c) => (ter ? m.queryTerrainElevation(c) ?? 0 : 0) + (m.getLayer('three:street-surface') ? SURFACE_LIFT : 0)); return l; });
    const lift = m.getLayer('three:street-surface') ? SURFACE_LIFT : 0;
    // On a step where the car park is a park, no car drives inside it; the ramp down to the car park under it is one
    // more street. On the street the moving cars run on the lane store's traffic lanes (the same geometry as the
    // asphalt).
    const zAt = (lng: number, lat: number) => (ter ? m.queryTerrainElevation([lng, lat]) ?? 0 : 0);
    const lanes = this.lanesFile ? storeCarLanes(this.lanesFile, toLocal, zAt, lift) : buildLaneGraph(ramp ? withRamp(roads, ramp) : roads, toLocal, zAt, lift, 6000, parkFootprint(), this.look.uTurn !== false);
    if (ramp) sinkRampLanes(lanes, ramp);
    this.hidden = ramp ? portalHider(ramp, toLocal) : null;
    this.lanes = lanes;
    // A new lane's cars only where the frame does not see them (40 px past its edge).
    const cv = m.getCanvas(), w = cv.clientWidth, h = cv.clientHeight;
    this.flow.setGraph(lanes, (l, s) => {
      const ll = l.ll;
      if (!ll) return true;
      const d = l.dir === 1 ? s : l.length - s;
      let j = 1;
      while (j < l.at.length - 1 && l.at[j] < d) j++;
      const pt = m.project(ll[Math.min(j, ll.length - 1)] as [number, number]);
      return pt.x < -40 || pt.y < -40 || pt.x > w + 40 || pt.y > h + 40;
    });
    if (this.cars) { this.scene.remove(this.cars); this.cars.geometry.dispose(); }
    if (this.shadows) { this.scene.remove(this.shadows); this.shadows.geometry.dispose(); }
    if (this.lamps) { this.scene.remove(this.lamps); this.lamps.geometry.dispose(); this.lamps = undefined; }
    this.cars = new THREE.InstancedMesh(carGeometry(!!this.look.realistic), this.look.realistic ? this.carPaint : this.mat, this.look.max);
    this.cars.count = 0;
    this.cars.frustumCulled = false;
    this.cars.setColorAt(0, this.col); // allocate the colour attribute up front
    this.seeds = new Float64Array(this.look.max).fill(NaN);
    // The shadows share the cars' matrices (the same buffer), a flat quad 5.6 x 2.8 m just above the road, drawn first.
    this.shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.6, 2.8).translate(0, 0, 0.03), this.shadowMat, this.look.max);
    this.shadows.instanceMatrix = this.cars.instanceMatrix;
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = -1;
    this.scene.add(this.shadows, this.cars);
    // Two warm head lamps at the front, two red tail lamps at the back, sharing the cars' matrices like the shadows
    // (the car's length runs along x, its front at +x); unlit colours, bright at night.
    if (this.look.lights) {
      this.lamps = new THREE.InstancedMesh(lampGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), this.look.max);
      this.lamps.instanceMatrix = this.cars.instanceMatrix;
      this.lamps.count = 0;
      this.lamps.frustumCulled = false;
      this.scene.add(this.lamps);
    }
    m.triggerRepaint();
  };
  private lamps?: THREE.InstancedMesh;
  private queueLanes: QueueLane[] = [];
  private parkedLanes: QueueLane[] = [];
  private profilesSeen = -1;

  /** The turning hubs of the simulated cars, made once on first use (never per frame: place() allocates nothing). */
  private makeHubs() {
    if (!this.scene) return;
    const bar = (r: number) => new THREE.BoxGeometry(0.42, 0.03, 0.06).rotateY(r);
    this.hubs = new THREE.InstancedMesh(mergeGeometries([bar(0), bar(Math.PI / 2)])!, new THREE.MeshBasicMaterial({ color: '#aeb3bb' }), this.look.max * 4);
    this.hubs.frustumCulled = false; this.hubs.count = 0; this.scene.add(this.hubs);
  }

  private place(t: number) {
    if (!this.cars) return;
    const share = trafficShare(this.hour) * (this.look.share ?? 1), flow = trafficFlow(share);
    const real = !!this.look.realistic;
    const { mtx, q, pos, one, zAxis, col, seeds } = this;
    let n = 0, lo = Infinity, hi = -1;
    // The followed car: drawn first, at the point the story's clock gives; the model's cars within 7 m of it give
    // way, so it never sits inside another.
    const hero = followed();
    const heroAt = hero && this.toLocal ? this.toLocal(hero.lng, hero.lat) : null;
    if (hero && heroAt) {
      const z = this.map?.queryTerrainElevation?.([hero.lng, hero.lat]) ?? 0;
      q.setFromAxisAngle(zAxis, Math.PI / 2 - (hero.bearing * Math.PI) / 180);
      mtx.compose(pos.set(heroAt[0], heroAt[1], z), q, one);
      this.cars.setMatrixAt(0, mtx);
      if (seeds[0] !== -1) { seeds[0] = -1; this.cars.setColorAt(0, col.set(HERO_COLOUR)); lo = 0; hi = 0; }
      n = 1;
    }
    const cars = this.cars;
    const put = (p: { x: number; y: number; z: number; hx: number; hy: number; pitch?: number; roll?: number }, seed: number, colour?: string) => {
      q.setFromAxisAngle(zAxis, Math.atan2(p.hy, p.hx));
      // The body on its springs (pipeline/sources/street_physics_24.py): + pitch nose down (about the car's own y), +
      // roll leaning right of travel (about its own x)
      if (p.pitch || p.roll) { qb.setFromEuler(eb.set(p.roll ?? 0, p.pitch ?? 0, 0, 'ZYX')); q.multiply(qb); }
      mtx.compose(pos.set(p.x, p.y, p.z), q, one);
      cars.setMatrixAt(n, mtx);
      if (seeds[n] !== seed) {
        seeds[n] = seed;
        cars.setColorAt(n, col.set(colour ?? carColourOf(seed, real, this.look.taxiShare)));
        lo = Math.min(lo, n); hi = n;
      }
      n++;
    };
    // The ride at this frame (a follow step with the two-wheeler), in this layer's metres: the cars keep out of its
    // lane, queue behind it and never overlap it (core/car-yield.ts). The escorts on their timed lines, in the step's
    // seconds (held at the start outside a clip).
    for (const [k, e] of (this.look.escorts ?? []).entries()) {
      if (!this.toLocal || e.line.length < 2 || n >= this.look.max || (e.from !== undefined && (stepSecondNow() ?? 0) < e.from)) continue;
      const pose = timedPose(e.line, e.times, stepSecondNow() ?? 0);
      const [ex, ey] = this.toLocal(pose.lng, pose.lat), b = (pose.bearing * Math.PI) / 180;
      const ez = (this.map?.queryTerrainElevation?.([pose.lng, pose.lat]) ?? 0) + (this.map?.getLayer('three:street-surface') ? SURFACE_LIFT : 0);
      put({ x: ex, y: ey, z: ez, hx: Math.sin(b), hy: Math.cos(b) }, 40 + k, e.palette === 'dark' ? DARK_QUEUE[k % DARK_QUEUE.length] : undefined);
    }
    // With the street's simulation, its vehicles at this frame's step second are the moving traffic (the motorcycle
    // is the followed ride, drawn as the hero); no queue, escort or hourly flow beside them.
    const simLook = this.look as CarsLook & { sim?: string; simShift?: number; simTau?: string };
    if (simLook.sim) {
      if (this.sim && this.toLocal) {
        const tau = simTauAt(this.sim, (stepSecondNow() ?? 0) + (simLook.simShift ?? 0), simLook.simTau);
        const lift = this.map?.getLayer('three:street-surface') ? SURFACE_LIFT : 0;
        if (!this.hubs) this.makeHubs();
        let nh = 0;
        for (const p of simPosesAt(this.sim, tau)) {
          if (p.kind !== 'car' || n >= this.look.max) continue;
          const [x, y] = this.toLocal(p.lng, p.lat), b = (p.bearing * Math.PI) / 180;
          const z = (this.map?.queryTerrainElevation?.([p.lng, p.lat]) ?? 0) + lift;
          put({ x, y, z, hx: Math.sin(b), hy: Math.cos(b), pitch: p.pitch, roll: p.roll }, 60 + p.id + p.colour * 0.999, DARK_QUEUE[Math.floor(p.colour * DARK_QUEUE.length) % DARK_QUEUE.length]);
          // the wheels' marks on the car's matrix (it rolls and pitches with the body), turned by the distance rolled
          if (this.hubs) for (const [wx, wy] of HUB_AT) {
            hm.compose(pos.set(wx, wy, 0.32), qh.setFromAxisAngle(yAxis, p.wheel), one);
            this.hubs.setMatrixAt(nh++, hm.premultiply(mtx));
          }
        }
        if (this.hubs) { this.hubs.count = nh; this.hubs.instanceMatrix.needsUpdate = true; }
      }
    } else {
    if (this.hubs) this.hubs.count = 0;   // the hub marks belong to the simulation's cars only
    // The illustrative queues, then the moving cars kept out of their lanes.
    const qs = this.look.queues ?? [];
    for (let k = 0; k < qs.length && k < this.queueLanes.length; k++) {
      for (const c of queueCars(this.queueLanes[k], qs[k], t, k, stepSecondNow())) {
        if (n >= this.look.max) break;
        if (heroAt && Math.hypot(c.x - heroAt[0], c.y - heroAt[1]) < 2.6) continue;
        put(c, 2 + k + c.seed * 0.999, qs[k].palette === 'dark' ? DARK_QUEUE[Math.floor(c.seed * DARK_QUEUE.length) % DARK_QUEUE.length] : undefined);
      }
    }
    const rn = rideNow();
    const ride = rn && this.toLocal ? rideFrame(rn, this.toLocal) : null;
    this.flow.setOpts({ slot: flow.slot, pace: flow.pace, speed: this.look.speed, share, real, engine: this.look.engine ? ENGINE : undefined });
    emitFlow(this.flow, this.flow.step(t), ride, put, n, this.look.max, heroAt || this.hidden || this.queueLanes.length || this.parkedLanes.length ? (p) => (!!heroAt && Math.hypot(p.x - heroAt[0], p.y - heroAt[1]) < 7) || !!this.hidden?.(p.x, p.y) || (this.queueLanes.length + this.parkedLanes.length > 0 && inQueueLane([...this.queueLanes, ...this.parkedLanes], p.x, p.y, p.hx, p.hy)) : undefined);
    }
    // The parked rows last, standing, so the lamps (drawn for the first `lit` cars) stay off on them.
    const lit = n;
    const pk = this.look.parked ?? [];
    for (let k = 0; k < pk.length && k < this.parkedLanes.length; k++) {
      for (const c of queueCars(this.parkedLanes[k], { ...pk[k], crawl: 0 }, 0, 10 + k)) {
        if (n >= this.look.max) break;
        if (heroAt && Math.hypot(c.x - heroAt[0], c.y - heroAt[1]) < 2.6) continue;
        put(c, 20 + k + c.seed * 0.999, pk[k].palette === 'dark' ? DARK_QUEUE[Math.floor(c.seed * DARK_QUEUE.length) % DARK_QUEUE.length] : undefined);
      }
    }
    this.cars.count = n;
    if (this.shadows) this.shadows.count = n;
    if (this.lamps) this.lamps.count = lit;
    // A short warm-grey puff behind each drawn car (three/particles.ts, one draw), the emitters at the cars'
    // rears this frame, the count by the quality level; off = nothing made.
    if (this.look.exhaust) {
      if (!this.exhaust) { void import('./particles').then(({ ParticleSystem }) => { if (this.exhaust || !this.scene) return; this.exhaust = new ParticleSystem(PARTICLE_PRESETS.exhaust); this.scene.add(this.exhaust.points); }); }
      else {
        const em = this.emitters, k = Math.min(n, 300);
        for (let i = 0; i < k; i++) { this.cars.getMatrixAt(i, mtx); pos.setFromMatrixPosition(mtx); const hx = mtx.elements[0], hy = mtx.elements[1]; em[i * 3] = pos.x - hx * 2.3; em[i * 3 + 1] = pos.y - hy * 2.3; em[i * 3 + 2] = pos.z + 0.35; }
        this.exhaust.setLevel(qualityLevel(this.map));
        this.exhaust.setEmitters(em, k);
      }
    } else if (this.exhaust) { this.scene.remove(this.exhaust.points); this.exhaust.dispose(); this.exhaust = undefined; }
    // Upload only the cars drawn, and only the colours that changed.
    const im = this.cars.instanceMatrix;
    im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true;
    const ic = this.cars.instanceColor;
    if (ic && hi >= 0) { ic.clearUpdateRanges(); ic.addUpdateRange(lo * 3, (hi - lo + 1) * 3); ic.needsUpdate = true; }
  }

  // With reduced motion the layer stands still (and lets the map go idle); an export still animates.
  private still = prefersReducedMotion();
  private frozen() { return this.still && !exporting(); }
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (this.map && !this.lanes.length && this.map.getZoom() >= MIN_ZOOM) this.rebuildSoon();
    // The street's profile set or changed (core/road-profile.ts): the lanes built again once.
    if (this.map && this.profilesSeen !== roadProfilesVersion() && this.map.getZoom() >= MIN_ZOOM) { this.profilesSeen = roadProfilesVersion(); this.lastKey = ''; this.rebuild(); }
    if (!this.renderer || !this.cars || !this.map || this.map.getZoom() < MIN_ZOOM || !this.lanes.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    // While the scenario draws its own vehicles (core/traffic-source.ts), the hourly model's cars stand down.
    if (scenarioCarsOn(this.map) && !this.look.withScenario) return;
    this.place(this.frozen() ? 0 : animSeconds());
    this.exhaust?.tick();
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin));
    if (!this.frozen()) this.map.triggerRepaint();
  }
}
