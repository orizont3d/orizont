// The Cluj-Floresti traffic scenario on the map, in the map's WebGL context. Two things from the same simulated run
// (Eclipse SUMO, pipeline/sources/traffic_sumo.py), read at the same moment `tau`:
//  - the vehicles, each on its own simulated track (three/traffic-tracks.ts, three/traffic-sample.ts): the cars layer's
//    own car (three/cars-layer.ts carGeometry: a body and a cabin, the soft shadow), one instanced draw, with head and
//    tail lights at night; below the zoom where a body reads, each vehicle is its point of light;
//  - the edges as ribbons of light (three/traffic-ribbons.ts), brighter and wider on the screen where more cars pass.
// tau comes from the clip's clock in Play and in the export (core/traffic-source.ts): the same second of the clip gives
// the same frame in both. Outside the simulated window the layer draws nothing and says so (the hourly model is then
// the one on the map). A SCENARIO, NOT A MEASUREMENT: the label and its level come from the scenario's manifest.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds, exporting } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { CARS_ONLY_ZOOM } from '../core/cars';
import { SURFACE_LIFT } from '../core/street-surface';
import { streetSimCovers } from '../core/street-sim';
import { keepShare, resolveTraffic, setTrafficOn, trafficClock, trafficOn, trafficTauNow, type TrafficLookFx, type TrafficSource } from '../core/traffic-source';
import { gpuTime } from './gpu-timer';
import { qualityLevel } from '../map/quality';
import { BLOOM_LAYER, bloomSources, type BloomSource } from './bloom-layer';
import { carColourOf, carGeometry, carMaterials, SHADOW_FRAG, SHADOW_VERT } from './cars-layer';
import { setLayerCamera, drawLayer, localFrame } from './layer-camera';
import { loadRivers, splitContext } from './split-context';
import { dataUrl } from '@orizont3d/data/data';
import { disposeScene } from './renderers';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { type EdgeFlowFile } from './traffic-edges';
import { buildEdgeRibbons, EDGE_CELL_METRES, EDGE_LANE_METRES, edgeLooksAt, type EdgeLooks, LOOK_STRIDE, nodeMask, prepareEdgeLooks, spreadLooks } from './traffic-ribbons';
import { indexTracks, keepFor, SAMPLE_STRIDE, sampleTracks, trackFrame, type TrackIndex } from './traffic-sample';
import { toLonLat, type TrackSet } from './traffic-tracks';
import { CYCLE_POINTS, CYCLE_SEGMENTS, CYCLE_VERTS, cycleRibbon, cycleStatics, cycleTrail, edgeGrid, edgeOfTrail, nodeVehicles, type EdgeGrid } from './traffic-cycles';
import { edgeTwins, loadClassesAt, LOAD_TEX_W, offerLoadField, rasterEdges, type LoadField } from './traffic-load-field';
import { scanAtTau, type CyberScan } from '../core/cyber-city';
import { rideNow } from '../core/car-yield';
import { mirrorAbout, REFLECTION_GAIN, REFLECTION_SCALE, wetReflection } from './wet-reflection';
import { WET_STREETS, wetUniforms, type WetStreetsLook } from '../core/wet-streets';
import { REALISM_MAX, groundOrigin, groundWetness, type RealismMaxLook } from '../core/realism-max';
import { brakeAt, glowOfNight, headlightBeamScale, HEADLIGHTS, LAMP_FRAG, LAMP_VERT, lampFaces, MAX_POOL, pickNearest, RING_FRAG, RING_VERT, ringAt, ROAD_LIGHT_FRAG, ROAD_LIGHT_VERT } from './vehicle-lights';

export interface TrafficScenario {
  source: TrafficSource;
  tracks: TrackSet;
  flow: EdgeFlowFile;
  label?: { ro: string; en: string };
  level?: { ro: string; en: string };
  /** The bottleneck nodes and their bundles (map/traffic-data.ts). */
  nodes?: import('../map/traffic-data').NodesFile;
}

/** The ramp when a look names none (core/traffic-source.ts TRAFFIC.loadColors). */
const TRAFFIC_RAMP = ['#2ee6ff', '#7a6cff', '#ff4fd8', '#ff3b1f'];
/** A track follows the vehicle's front bumper (SUMO); the car's model has its origin in its middle (4.4 m long). */
const HALF_CAR = 2.2;
/** A car whose middle is nearer than this (m) to the ridden two-wheeler's is not drawn: the ride is on that vehicle's
 *  own track (core/chase-camera.ts timedPose), 1 m from its middle; the next car in a queue is some 6 m away, a car in
 *  the lane beside it over 3 m. */
const RIDE_CLEAR = 2.6;
/** The heights under the vehicles are read on a grid of this many metres and blended between its corners. */
const GROUND_CELL = 20;

// The scan ring of fx.cyberCity.scan as a mask on the scenario's own light (the look's `boot`). x = how much of the
// light is on at a point (1 behind the ring, 0 ahead of it; 1 everywhere without a ring), y = the ring's front there.
// The ring's radius comes from the scenario's time alone (core/cyber-city.ts scanAtTau).
const BOOT_GLSL = /* glsl */ `
uniform vec4 uBoot;      // centre x, y, radius, width (m)
uniform float uBootOn;   // 1 = the ring is masking (before it has landed)
uniform float uBootRing; // 1 = the ring is on its way
vec2 bootAt(vec2 p) {
  float d = distance(p, uBoot.xy), w = max(1.0, uBoot.w);
  float inside = (1.0 - smoothstep(uBoot.z - w * 0.5, uBoot.z + w * 0.5, d)) * step(0.5, uBoot.z);
  float off = (d - uBoot.z) / w;
  return vec2(mix(1.0, inside, uBootOn), uBootRing * exp(-off * off));
}`;
/** How much brighter the light is on the ring's front (the same color: the ring adds no hue to the data). */
const BOOT_FRONT = 0.8;

// The edges' light. The ribbon lies on the driving side of the edge's line; on the screen it is never narrower than
// uRibbonPx (the busiest edge) down to a third of that (a quiet one), so the network reads from far. From far it is
// one soft band whose strength is the flow; near, with no vehicles drawn as objects, the band carries the lights of
// the ribbons (one cell of EDGE_CELL_METRES per car, lit by the density, moving at the minutes' mean speed).
const RIBBON_VERT = /* glsl */ `
attribute vec2 aNormal;
attribute float aAcross;
attribute float aAlong;
attribute float aLanes;
attribute float aSeed;
attribute vec4 aLook;
uniform float uMpp;
uniform float uRibbonPx;
uniform float uShare;
uniform float uFloor;
uniform float uGapPx;
varying float vAcross;
varying float vU;
varying float vLanes;
varying float vSeed;
varying float vWide;
varying vec4 vLook;
varying vec2 vWorld;
void main() {
  vWorld = position.xy;
  float road = aLanes * ${EDGE_LANE_METRES.toFixed(1)};
  float least = uRibbonPx * uMpp * (uFloor + (1.0 - uFloor) * aLook.x);
  // At the road's own width the ribbon keeps uShare of it, along the middle of its side.
  float kept = max(road * uShare, least);
  float w = max(road, least);
  float side = (w - min(w, kept)) * 0.5;
  w = min(w, kept);
  vAcross = aAcross; vU = aAlong; vLanes = aLanes; vSeed = aSeed; vLook = aLook;
  vWide = clamp(least / road - 1.0, 0.0, 1.0);          // 0 = the road at its own width, 1 = widened for the screen
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy + aNormal * (side + uGapPx * uMpp * 0.5 + aAcross * w), position.z, 1.0);
}`;
const RIBBON_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uGain;
uniform float uLights;
uniform float uByLoad;
uniform vec3 uSteps;
uniform vec3 uLoad0;
uniform vec3 uLoad1;
uniform vec3 uLoad2;
uniform vec3 uLoad3;
varying float vAcross;
varying float vU;
varying float vLanes;
varying float vSeed;
varying float vWide;
varying vec4 vLook;
varying vec2 vWorld;
${BOOT_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float gain = vLook.x, fill = vLook.y, phase = vLook.z;
  // The band: soft at both sides, its strength the flow.
  float band = smoothstep(0.0, 0.18, vAcross) * smoothstep(1.0, 0.72, vAcross);
  float wide = band * gain;
  // The lights: per lane, one cell per car, moving with the phase (towards +u, the driving direction).
  float lanes = max(1.0, vLanes);
  float la = vAcross * lanes;
  float lane = min(floor(la), lanes - 1.0);
  float inLane = (la - lane) * ${EDGE_LANE_METRES.toFixed(1)};
  float laneSeed = fract(vSeed + lane * 0.37);
  float s = vU - phase + laneSeed * 1000.0;
  float k = floor(s / ${EDGE_CELL_METRES.toFixed(1)});
  float xm = s - k * ${EDGE_CELL_METRES.toFixed(1)};
  float lit = step(hash(vec2(k, laneSeed * 37.0)), fill) * step(0.0005, fill);
  float glow = smoothstep(-0.5, 0.6, xm) * smoothstep(5.6, 2.2, xm) * smoothstep(0.4, 0.9, inLane) * smoothstep(2.6, 2.1, inLane);
  float lights = uLights * (1.0 - vWide) * lit * glow;
  // Near, a faint band stays under the lights so the edge keeps its flow; widened, only the band.
  vec2 boot = bootAt(vWorld);
  float a = uGain * max(wide * mix(0.22, 1.0, max(vWide, 1.0 - uLights)), lights) * boot.x * (1.0 + ${BOOT_FRONT.toFixed(1)} * boot.y);
  if (a < 0.004) discard;
  // The colour by the load (the corridor's steps), or the one colour.
  float ld = vLook.w;
  vec3 col = ld >= uSteps.z ? uLoad3 : ld >= uSteps.y ? uLoad2 : ld >= uSteps.x ? uLoad1 : uLoad0;
  gl_FragColor = vec4(mix(uColor, col, uByLoad) * a, 0.0);
}`;

// A vehicle's lights, one quad per vehicle on the cars' own instance matrices. Near: two headlights with their pool on
// the road ahead and two red tail lights. From far (the vehicle smaller than uDotPx on the screen): one round point of
// light of that size, so the vehicles still read as moving points.
const LIGHT_VERT = /* glsl */ `
uniform float uMpp;
uniform float uDotPx;
varying vec2 vCar;
varying vec2 vQuad;
varying float vFar;
varying vec2 vWorld;
void main() {
  vWorld = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xy;
  float least = uDotPx * uMpp;
  vFar = smoothstep(1.0, 2.0, least / 2.0);
  vec2 nearP = vec2(3.0, 0.0) + position.xy * vec2(12.4, 4.4);
  vec2 farP = position.xy * (2.0 * max(least, 1.0));
  vCar = nearP; vQuad = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(mix(nearP, farP, vFar), 0.5, 1.0);
}`;
const LIGHT_FRAG = /* glsl */ `
uniform float uOn;
uniform vec3 uHead;
uniform vec3 uTail;
varying vec2 vCar;
varying vec2 vQuad;
varying float vFar;
varying vec2 vWorld;
${BOOT_GLSL}
float spot(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }
void main() {
  // Near: metres in the car's frame, the nose at +2.2.
  float head = spot(vCar, vec2(2.15, 0.6), 0.28) + spot(vCar, vec2(2.15, -0.6), 0.28);
  float ahead = max(0.0, vCar.x - 2.2);
  float pool = step(2.2, vCar.x) * exp(-ahead / 3.2) * exp(-(vCar.y * vCar.y) / (0.9 + 0.12 * ahead * ahead)) * 0.42;
  float tail = spot(vCar, vec2(-2.15, 0.62), 0.2) + spot(vCar, vec2(-2.15, -0.62), 0.2);
  vec3 closeUp = uHead * (head + pool) + uTail * tail * 0.9;
  // Far: one round point.
  float r = length(vQuad) * 2.0;
  vec3 away = uHead * (1.0 - smoothstep(0.25, 1.0, r));
  vec3 c = mix(closeUp, away, vFar) * uOn * bootAt(vWorld).x;
  if (max(c.r, max(c.g, c.b)) < 0.004) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

// The light cycles (three/traffic-cycles.ts). One ribbon per vehicle along the way it drove in the last seconds, never
// thinner than uCyclePx on the screen; brightest at the head, fading to its end, so its length (the speed) reads. The
// color is the class of the load of the street under the vehicle, the ribbons' own steps and ramp. Added light (alpha
// 0): nothing of the data is blended away.
const CYCLE_VERT = /* glsl */ `
attribute vec2 aNormal;
attribute float aAcross;
attribute float aU;
attribute float aLoad;
uniform float uMpp;
uniform float uCyclePx;
uniform float uCycleM;
varying float vAcross;
varying float vU;
varying float vLoad;
varying vec2 vWorld;
void main() {
  float hw = 0.5 * max(uCycleM, uCyclePx * uMpp);
  vAcross = aAcross; vU = aU; vLoad = aLoad; vWorld = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy + aNormal * (aAcross * hw), position.z, 1.0);
}`;
const CYCLE_FRAG = /* glsl */ `
uniform float uCycleGain;
uniform vec3 uSteps;
uniform vec3 uLoad0;
uniform vec3 uLoad1;
uniform vec3 uLoad2;
uniform vec3 uLoad3;
varying float vAcross;
varying float vU;
varying float vLoad;
varying vec2 vWorld;
${BOOT_GLSL}
void main() {
  float across = 1.0 - smoothstep(0.3, 1.0, abs(vAcross));
  // The head (vU 0) at full strength, the trail fading to nothing at its end.
  float along = pow(clamp(1.0 - vU, 0.0, 1.0), 1.5);
  vec2 boot = bootAt(vWorld);
  // A comet: the head brighter and whiter than the trail (white-magenta over the bundle), the tail fading.
  float head = smoothstep(0.82, 1.0, 1.0 - vU);
  float a = uCycleGain * across * along * (1.0 + 1.2 * head) * boot.x * (1.0 + ${BOOT_FRONT.toFixed(1)} * boot.y);
  if (a < 0.004) discard;
  vec3 col = vLoad >= uSteps.z ? uLoad3 : vLoad >= uSteps.y ? uLoad2 : vLoad >= uSteps.x ? uLoad1 : uLoad0;
  col = mix(col, vec3(1.0), 0.55 * head);
  gl_FragColor = vec4(col * a, 0.0);
}`;

export class TrafficSumoLayer implements CustomLayerInterface {
  readonly id: string;
  /** The split screen, morning | evening. This layer draws only on its side of the divider (a scissor at `ratio` of the
   *  canvas: left / top = 'before'), its scenario's time shifted by `tauOffset` s from the clip's clock (the morning
   *  twin: 8:04 a.m. while the clip reads 5:04 p.m.). A twin never reports to the map's traffic state (the main layer
   *  does). */
  private split?: { side: 'before' | 'after'; ratio: number; tauOffset: number; arrows?: [number, number][]; bearing?: number };
  private context?: { scene: THREE.Scene; key: string; rivers: number; tries: number };
  private rivers?: [number, number][][] | null;
  private twin = false;
  private splitShift = new THREE.Matrix4();
  private splitRect = new THREE.Vector4();
  private splitBg = new THREE.Color('#0b0f17');
  setSplit(split: { side: 'before' | 'after'; ratio: number; tauOffset: number; arrows?: [number, number][]; bearing?: number } | undefined) { this.split = split; if (!split && this.context) { disposeContext(this.context.scene); this.context = undefined; } this.map?.triggerRepaint(); }
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private bloomSource?: BloomSource;
  private look: TrafficLookFx;
  private data?: TrafficScenario;
  private index?: TrackIndex;
  private looks?: EdgeLooks;
  // The vehicles.
  private cars?: THREE.InstancedMesh;
  private shadows?: THREE.InstancedMesh;
  private lights?: THREE.InstancedMesh;
  private mats = carMaterials();
  private shadowMat = new THREE.ShaderMaterial({ vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, uniforms: { uStrength: { value: 0.45 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // The scan ring's mask, shared by the ribbons, the cycles and the vehicles' points of light.
  private bootUniforms = { uBoot: { value: new THREE.Vector4(0, 0, 0, 320) }, uBootOn: { value: 0 }, uBootRing: { value: 0 } };
  private scan?: CyberScan;
  private scanCentre?: [number, number];
  private toLocal?: (lng: number, lat: number) => [number, number];
  private lightUniforms = { ...this.bootUniforms, uMpp: { value: 1 }, uDotPx: { value: 2.4 }, uOn: { value: 1 }, uHead: { value: new THREE.Color('#fff1c9') }, uTail: { value: new THREE.Color('#ff2a1a') } };
  private lightMat = new THREE.ShaderMaterial({ vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, uniforms: this.lightUniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
  private sun = new THREE.DirectionalLight('#ffffff', 1.3);
  private ambient = new THREE.AmbientLight('#ffffff', 0.95);
  private roadLights?: THREE.InstancedMesh;
  private lamps?: THREE.InstancedMesh;
  private poolMatrix = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOL * 16), 16);
  private poolBrake = new THREE.InstancedBufferAttribute(new Float32Array(MAX_POOL), 1);
  private poolIx = new Int32Array(MAX_POOL);
  private poolScore = new Float32Array(MAX_POOL);
  private streetUniforms = { uEye: { value: new THREE.Vector3() }, uHead: { value: new THREE.Color(HEADLIGHTS.color) }, uTail: { value: new THREE.Color('#ff2a1a') }, uOn: { value: 0 }, uWet: { value: 0 }, uWetLen: { value: 26 }, uMirror: { value: 1 }, uRmWet: { value: 0 }, uRmOrigin: { value: new THREE.Vector2() } };
  private roadLightMat = new THREE.ShaderMaterial({ vertexShader: ROAD_LIGHT_VERT, fragmentShader: ROAD_LIGHT_FRAG, uniforms: this.streetUniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  private lampMat = new THREE.ShaderMaterial({ vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, uniforms: this.streetUniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
  private wet: WetStreetsLook = WET_STREETS;
  private asphalt: Partial<RealismMaxLook> = REALISM_MAX;
  // The ring's one pulse on the asphalt (the look's `pulse`): opaque, no value in it.
  private ring?: THREE.Mesh;
  private ringUniforms = { uColor: { value: new THREE.Color('#ffffff') }, uOuter: { value: 1 }, uR: { value: 0 }, uHalf: { value: 0 } };
  private ringMat = new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: this.ringUniforms, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  private sample = new Float32Array(0);
  private ids = new Int32Array(0);
  private drawnIds = new Int32Array(0);
  private col = new THREE.Color();
  private toFrame?: (x: number, y: number, out: number[]) => void;
  private xy = [0, 0];
  private ground = new Map<number, number>();
  private lift = 0;
  // The ribbons.
  private ribbons?: THREE.Mesh;
  private ribbonUniforms = { ...this.bootUniforms, uMpp: { value: 1 }, uRibbonPx: { value: 3 }, uShare: { value: 1 }, uFloor: { value: 0.35 }, uGapPx: { value: 0 }, uColor: { value: new THREE.Color('#ffd166') }, uGain: { value: 1 }, uLights: { value: 1 }, uByLoad: { value: 0 }, uSteps: { value: new THREE.Vector3(1.25, 1.5, 2) }, uLoad0: { value: new THREE.Color('#4fd1a0') }, uLoad1: { value: new THREE.Color('#ffd166') }, uLoad2: { value: new THREE.Color('#ff6a00') }, uLoad3: { value: new THREE.Color('#ff2d55') } };
  private ribbonMat = new THREE.ShaderMaterial({ vertexShader: RIBBON_VERT, fragmentShader: RIBBON_FRAG, uniforms: this.ribbonUniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
  private edgeLooks = new Float32Array(0);
  private vertexLooks?: THREE.BufferAttribute;
  private ribbonEdge: Uint32Array = new Uint32Array(0);
  private looksTau = NaN;
  private lastMask?: Float32Array;
  // The light cycles.
  private cycles?: THREE.Mesh;
  private cycleUniforms = { ...this.bootUniforms, uMpp: this.ribbonUniforms.uMpp, uCyclePx: { value: 2 }, uCycleM: { value: 1.6 }, uCycleGain: { value: 1 }, uSteps: this.ribbonUniforms.uSteps, uLoad0: this.ribbonUniforms.uLoad0, uLoad1: this.ribbonUniforms.uLoad1, uLoad2: this.ribbonUniforms.uLoad2, uLoad3: this.ribbonUniforms.uLoad3 };
  private cycleMat = new THREE.ShaderMaterial({ vertexShader: CYCLE_VERT, fragmentShader: CYCLE_FRAG, uniforms: this.cycleUniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide });
  private cycleSample = new Float32Array(0);
  private cycleIds = new Int32Array(0);
  private trail = new Float32Array(CYCLE_POINTS * 2);
  private trailFrame = new Float32Array(CYCLE_POINTS * 3);
  private grid?: EdgeGrid;
  // The load of the nearest street, offered to the layers that echo it (three/traffic-load-field.ts).
  private field?: LoadField;
  private fieldClasses = new Uint8Array(0);
  private fieldMinute = -1;
  private twins?: Int32Array;
  // The clock.
  private hour = 12;
  private hourAt = 0;
  private night = 1;
  private groundKey = '';
  private still = prefersReducedMotion();

  constructor(look: TrafficLookFx, opts: { id?: string; twin?: boolean } = {}) {
    this.id = opts.id ?? 'three:traffic-sumo';
    this.twin = !!opts.twin;
    this.look = look;
    this.sun.position.set(-0.4, -0.5, 1);
    this.scene.add(this.sun, this.ambient);
    this.applyLook();
  }

  /** The scenario the layer holds now. */
  get scenario(): TrafficScenario | undefined { return this.data; }

  setLook(look: TrafficLookFx) {
    const was = this.look;
    this.look = look;
    this.applyLook();
    if (this.data && (look.fullFlow !== was.fullFlow || look.gainGamma !== was.gainGamma)) { this.looks = prepareEdgeLooks(this.data.flow, look.fullFlow, look.gainGamma); this.looksTau = NaN; }
    if (this.data && (look.realistic !== was.realistic || look.max !== was.max)) this.buildCars();
    if (this.data && look.max !== was.max) this.buildCycles();
    this.map?.triggerRepaint();
  }

  /** The page's hour (the clock applied to the map): the scenario's time outside a clip, and under reduced motion. */
  setHour(h: number) { if (h !== this.hour) { this.hour = h; this.hourAt = animSeconds(); this.map?.triggerRepaint(); } }
  /** How dark it is (0 day, 1 night): the vehicles' lights come up with it, their bodies' light goes down. */
  setNight(night: number) { this.night = night; this.sun.intensity = 1.3 * (1 - 0.75 * night); this.ambient.intensity = 0.95 * (1 - 0.6 * night); this.map?.triggerRepaint(); }

  /** fx.wetStreets (illustrative, not the weather): the lit vehicles' lamps leave streaks on the asphalt. */
  setWet(wet: WetStreetsLook, ground: Partial<RealismMaxLook> = REALISM_MAX) { this.wet = wet; this.asphalt = ground; this.map?.triggerRepaint(); }

  /** The scenario's files, decoded (map/three-layers/traffic.ts loads them); null takes them away. */
  setData(data: TrafficScenario | null) {
    this.data = data ?? undefined;
    this.index = data ? indexTracks(data.tracks) : undefined;
    this.looks = data ? prepareEdgeLooks(data.flow, this.look.fullFlow, this.look.gainGamma) : undefined;
    this.looksTau = NaN;
    this.groundKey = '';
    this.grid = undefined; this.twins = undefined; this.dropField();
    this.build();
  }

  /** The scan ring the look's `boot` follows (fx.cyberCity.scan) and the place's centre (the ring's own when the
   *  scan names none). */
  setBoot(scan: CyberScan | undefined, centre?: [number, number]) { this.scan = scan; this.scanCentre = centre; this.map?.triggerRepaint(); }

  /** The load field, built on the first ask (a 2048 px map of the nearest edge, and a texel per edge for its class). */
  private fieldNow = (): LoadField | undefined => {
    const d = this.data;
    if (!d) return undefined;
    if (!this.field) {
      const r = rasterEdges(d.flow), h = Math.max(1, Math.ceil(d.flow.edges.length / LOAD_TEX_W));
      const map = new THREE.DataTexture(r.data, r.size, r.size, THREE.RGFormat, THREE.UnsignedByteType);
      this.fieldClasses = new Uint8Array(LOAD_TEX_W * h);
      const classes = new THREE.DataTexture(this.fieldClasses, LOAD_TEX_W, h, THREE.RedFormat, THREE.UnsignedByteType);
      for (const t of [map, classes]) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; }
      this.field = { box: r.box, map, classes, dim: [LOAD_TEX_W, h], colors: this.look.loadColors ?? TRAFFIC_RAMP, live: false };
      this.fieldMinute = -1;
      this.map?.triggerRepaint();
    }
    return this.field;
  };
  private dropField() { this.field?.map.dispose(); this.field?.classes.dispose(); this.field = undefined; this.fieldMinute = -1; }
  /** The classes of this moment into the field's texture (uploaded only when the minute, or the steps, changed). */
  private updateField(tau: number, drawn: boolean) {
    const f = this.field, L = this.looks, d = this.data;
    if (!f || !L || !d) return;
    this.twins ??= edgeTwins(d.flow);
    const k = drawn ? loadClassesAt(L, tau, this.look.loadSteps ?? [1.25, 1.5, 2], this.twins, this.fieldClasses) : -1;
    f.live = k >= 0; f.colors = this.look.loadColors ?? TRAFFIC_RAMP;
    if (k >= 0 && k !== this.fieldMinute) { this.fieldMinute = k; f.classes.needsUpdate = true; }
  }

  /** What the layer holds, for the cost figures (README): instances, triangles, bytes of the decoded tracks. */
  stats() {
    const pts = this.data ? this.data.tracks.tracks.reduce((s, t) => s + t.t.length, 0) : 0;
    return { vehicles: this.index?.set.tracks.length ?? 0, peak: this.index?.peak ?? 0, instances: this.cars?.count ?? 0, carTriangles: (this.cars?.geometry.index?.count ?? this.cars?.geometry.getAttribute('position')?.count ?? 0) / 3, ribbonTriangles: (this.ribbons?.geometry.index?.count ?? 0) / 3, trackBytes: pts * 24 };
  }

  private applyLook() {
    this.lightUniforms.uDotPx.value = this.look.dotPx;
    this.ribbonUniforms.uRibbonPx.value = this.look.ribbonPx;
    this.ribbonUniforms.uFloor.value = this.look.widthFloor ?? 0.35; this.ribbonUniforms.uGapPx.value = this.look.gapPx ?? 0;
    this.ribbonUniforms.uShare.value = Math.min(1, Math.max(0.02, this.look.ribbonShare ?? 1));
    this.ribbonUniforms.uGain.value = this.look.gain;
    this.ribbonUniforms.uColor.value.set(this.look.color || '#ffd166');
    const R = this.ribbonUniforms, st = this.look.loadSteps ?? [1.25, 1.5, 2], lc = this.look.loadColors ?? ['#4fd1a0', '#ffd166', '#ff6a00', '#ff2d55'];
    R.uByLoad.value = this.look.colorBy === 'load' ? 1 : 0;
    R.uSteps.value.set(st[0], st[1], st[2]);
    R.uLoad0.value.set(lc[0]); R.uLoad1.value.set(lc[1]); R.uLoad2.value.set(lc[2]); R.uLoad3.value.set(lc[3]);
    const C = this.cycleUniforms;
    C.uCyclePx.value = this.look.cyclePx ?? 2; C.uCycleM.value = this.look.cycleMetres ?? 1.6; C.uCycleGain.value = this.look.cycleGain ?? 1;
    this.fieldMinute = -1;
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
    map.on('idle', this.onIdle);
    offerLoadField(map, this.fieldNow);
    this.build();
  }

  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    this.map?.off('idle', this.onIdle);
    if (this.map) { setTrafficOn(this.map, null); offerLoadField(this.map, null); }
    this.dropCars(); this.dropRibbons(); this.dropCycles(); this.dropField(); this.cycleMat.dispose();
    this.mats.flat.dispose(); this.mats.paint.dispose(); this.shadowMat.dispose(); this.lightMat.dispose(); this.ribbonMat.dispose();
    this.roadLightMat.dispose(); this.lampMat.dispose(); this.ringMat.dispose();
    if (wetReflection.texture === this.mirrorTarget?.texture) { wetReflection.texture = null; wetReflection.strength = 0; }
    this.mirrorTarget?.dispose(); this.mirrorTarget = undefined;
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  /** The ground under the layer changed (the terrain turned on or off, another exaggeration, finer tiles): the ribbons'
   *  heights are read again and the vehicles' grid forgotten. */
  private onIdle = () => {
    const m = this.map;
    if (!m || !this.data) return;
    if (this.groundKeyNow(m) !== this.groundKey) this.build();
  };
  private groundKeyNow(m: MLMap) {
    const t = m.getTerrain(), d = this.data;
    const g0 = t && d ? Math.round(m.queryTerrainElevation([d.tracks.lon0, d.tracks.lat0]) ?? 0) : 0;
    return `${t ? `${t.source}:${t.exaggeration}:${g0}:${Math.floor(m.getZoom())}` : 'flat'},${m.getLayer('three:street-surface') ? 1 : 0}`;
  }

  private dropCars() {
    for (const o of [this.cars, this.shadows, this.lights, this.roadLights, this.lamps, this.ring]) if (o) { this.scene.remove(o); o.geometry.dispose(); }
    this.cars = this.shadows = this.lights = this.roadLights = this.lamps = undefined; this.ring = undefined;
  }
  private dropCycles() { if (this.cycles) { this.scene.remove(this.cycles); this.cycles.geometry.dispose(); this.cycles = undefined; } }
  private dropRibbons() { if (this.ribbons) { this.scene.remove(this.ribbons); this.ribbons.geometry.dispose(); this.ribbons = undefined; this.vertexLooks = undefined; } }

  private build() {
    const m = this.map, d = this.data;
    if (!m) return;
    if (!d) { this.dropCars(); this.dropRibbons(); this.dropCycles(); return; }
    this.groundKey = this.groundKeyNow(m);
    // One frame for the whole scenario, about the tracks' own origin (the box is some 12 km across: float32 holds it
    // to the millimetre), so nothing is built again when the camera moves.
    const centre = { lng: d.tracks.lon0, lat: d.tracks.lat0 };
    const toLocal = localFrame(centre, this.origin);
    this.toLocal = toLocal;
    this.toFrame = trackFrame(d.tracks, centre);
    this.ground.clear();
    this.lift = m.getLayer('three:street-surface') ? SURFACE_LIFT : 0;
    const ter = !!m.getTerrain();
    this.dropRibbons();
    const r = buildEdgeRibbons(d.flow.edges.map((e) => ({
      coords: e.coords.map(([lng, lat]) => toLocal(lng, lat)), lanes: Math.max(1, e.lanes),
      z: ter ? e.coords.map(([lng, lat]) => (m.queryTerrainElevation([lng, lat]) ?? 0) + this.lift) : undefined,
    })));
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
    geom.setAttribute('aNormal', new THREE.BufferAttribute(r.normals, 2));
    geom.setAttribute('aAcross', new THREE.BufferAttribute(r.across, 1));
    geom.setAttribute('aAlong', new THREE.BufferAttribute(r.along, 1));
    geom.setAttribute('aLanes', new THREE.BufferAttribute(r.lanes, 1));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(r.seeds, 1));
    this.vertexLooks = new THREE.BufferAttribute(new Float32Array(r.vertices * LOOK_STRIDE), LOOK_STRIDE);
    this.vertexLooks.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('aLook', this.vertexLooks);
    geom.setIndex(new THREE.BufferAttribute(r.index, 1));
    this.ribbonEdge = r.edge;
    this.edgeLooks = new Float32Array(d.flow.edges.length * LOOK_STRIDE);
    this.looksTau = NaN;
    this.ribbons = new THREE.Mesh(geom, this.ribbonMat);
    this.ribbons.frustumCulled = false; this.ribbons.renderOrder = -2; this.ribbons.layers.enable(BLOOM_LAYER);
    this.scene.add(this.ribbons);
    this.buildCars();
    this.buildCycles();
    m.triggerRepaint();
  }

  /** The cycles' ribbons, one per vehicle drawn at most (the look's `max`); their places are written per frame. */
  private buildCycles() {
    this.dropCycles();
    if (!this.data) return;
    const max = Math.max(1, Math.round(this.look.max)), st = cycleStatics(max), g = new THREE.BufferGeometry();
    const dyn = (n: number) => { const a = new THREE.BufferAttribute(new Float32Array(max * CYCLE_VERTS * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', dyn(3)); g.setAttribute('aNormal', dyn(2)); g.setAttribute('aLoad', dyn(1));
    g.setAttribute('aAcross', new THREE.BufferAttribute(st.across, 1)); g.setAttribute('aU', new THREE.BufferAttribute(st.along, 1));
    g.setIndex(new THREE.BufferAttribute(st.index, 1));
    g.setDrawRange(0, 0);
    this.cycles = new THREE.Mesh(g, this.cycleMat);
    this.cycles.frustumCulled = false; this.cycles.renderOrder = -1.5; this.cycles.visible = false; this.cycles.layers.enable(BLOOM_LAYER);
    this.scene.add(this.cycles);
    this.cycleSample = new Float32Array(max * SAMPLE_STRIDE);
    this.cycleIds = new Int32Array(max);
  }

  /** The cycles of the scenario's second `tau`: every vehicle on the road (with the look's `node`, only those that
   *  pass it), its trail from its own track, the load of the edge under it. A function of tau alone. */
  private placeCycles(tau: number): number {
    const mesh = this.cycles, ix = this.index, d = this.data, L = this.looks;
    if (!mesh || !ix || !d || !L || !this.toFrame) return 0;
    if (!this.look.cycles) { mesh.geometry.setDrawRange(0, 0); return 0; }
    const max = this.cycleIds.length;
    const all = sampleTracks(ix, tau, this.cycleSample, this.cycleIds, keepFor(ix, keepShare(qualityLevel(this.map)), max), max, 0);
    const node = this.look.node ? d.nodes?.nodes.find((x) => x.id === this.look.node) : undefined;
    const pass = node ? nodeVehicles(d.tracks, node, d.nodes?.radius_m ?? 25) : undefined;
    this.grid ??= edgeGrid(d.flow, d.tracks);
    const minute = Math.min(L.n - 1, Math.max(0, Math.floor((tau - L.t0) / L.step)));
    const g = mesh.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('aNormal') as THREE.BufferAttribute, load = g.getAttribute('aLoad') as THREE.BufferAttribute;
    const pa = pos.array as Float32Array, na = nor.array as Float32Array, la = load.array as Float32Array;
    const ter = !!this.map!.getTerrain(), pts = this.trail, fr = this.trailFrame, xy = this.xy, seconds = Math.max(0, this.look.cycleSeconds ?? 20);
    let n = 0;
    for (let k = 0; k < all; k++) {
      const id = this.cycleIds[k];
      if (pass && !pass[id]) continue;
      const heading = this.cycleSample[k * SAMPLE_STRIDE + 2];
      cycleTrail(d.tracks.tracks[id], tau, seconds, heading, pts);
      const e = edgeOfTrail(this.grid, pts, 0, heading), ld = e >= 0 ? L.load[e * L.n + minute] : 0;
      for (let i = 0; i < CYCLE_POINTS; i++) {
        const x = pts[i * 2], y = pts[i * 2 + 1];
        this.toFrame(x, y, xy);
        fr[i * 3] = xy[0]; fr[i * 3 + 1] = xy[1]; fr[i * 3 + 2] = (ter ? this.groundAt(x, y) : 0) + this.lift + 0.6;
      }
      cycleRibbon(fr, 0, pa, na, n * CYCLE_VERTS);
      la.fill(ld, n * CYCLE_VERTS, (n + 1) * CYCLE_VERTS);
      n++;
    }
    for (const [a, size] of [[pos, 3], [nor, 2], [load, 1]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * CYCLE_VERTS * size); a.needsUpdate = true; }
    g.setDrawRange(0, n * CYCLE_SEGMENTS * 6);
    return n;
  }

  /** The scan ring at the scenario's second `tau` into the mask's uniforms (off without the look's `boot`). */
  private placeBoot(tau: number, still: boolean) {
    const B = this.bootUniforms, s = this.look.boot && this.scan ? this.scan : undefined;
    const at = s ? scanAtTau(s, tau, still) : null;
    B.uBootOn.value = at && at.k < 1 ? 1 : 0; B.uBootRing.value = at?.active ? 1 : 0;
    if (!s || !at || !this.toLocal) return;
    const c = s.centre?.length === 2 ? s.centre : this.scanCentre;
    const p = c ? this.toLocal(c[0], c[1]) : [0, 0];
    B.uBoot.value.set(p[0], p[1], at.radius, Math.max(1, s.width));
  }

  private buildCars() {
    this.dropCars();
    if (!this.data) return;
    const max = Math.max(1, Math.round(this.look.max));
    const real = !!this.look.realistic;
    this.cars = new THREE.InstancedMesh(carGeometry(real), real ? this.mats.paint : this.mats.flat, max);
    this.cars.count = 0; this.cars.frustumCulled = false;
    this.cars.setColorAt(0, this.col);
    // The shadows and the lights ride on the cars' own matrices (one buffer for the three draws).
    this.shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.6, 2.8).translate(0, 0, 0.03), this.shadowMat, max);
    this.shadows.instanceMatrix = this.cars.instanceMatrix; this.shadows.count = 0; this.shadows.frustumCulled = false; this.shadows.renderOrder = -1;
    this.lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.lightMat, max);
    this.lights.instanceMatrix = this.cars.instanceMatrix; this.lights.count = 0; this.lights.frustumCulled = false; this.lights.renderOrder = 1;
    this.lights.layers.enable(BLOOM_LAYER);
    this.scene.add(this.shadows, this.cars, this.lights);
    // The pooled vehicles' beams on the road and their lamps, on the pool's own matrices.
    this.poolMatrix.setUsage(THREE.DynamicDrawUsage); this.poolBrake.setUsage(THREE.DynamicDrawUsage);
    const road = new THREE.PlaneGeometry(1, 1), faces = lampFaces(), lamp = new THREE.BufferGeometry();
    lamp.setAttribute('position', new THREE.BufferAttribute(faces.positions, 3)); lamp.setIndex(new THREE.BufferAttribute(faces.index, 1));
    for (const g of [road, lamp]) g.setAttribute('aBrake', this.poolBrake);
    this.roadLights = new THREE.InstancedMesh(road, this.roadLightMat, MAX_POOL);
    this.lamps = new THREE.InstancedMesh(lamp, this.lampMat, MAX_POOL);
    for (const o of [this.roadLights, this.lamps]) { o.instanceMatrix = this.poolMatrix; o.count = 0; o.frustumCulled = false; }
    // Only the lamps bloom; the pools of light on the road do not.
    this.roadLights.renderOrder = 0; this.lamps.renderOrder = 2; this.lamps.layers.enable(BLOOM_LAYER);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat);
    this.ring.frustumCulled = false; this.ring.visible = false; this.ring.renderOrder = -1;
    this.scene.add(this.roadLights, this.lamps, this.ring);
    this.sample = new Float32Array(max * SAMPLE_STRIDE);
    this.ids = new Int32Array(max);
    this.drawnIds = new Int32Array(max).fill(-1);
  }

  /** The ground's height at a point of the tracks' plane: read on a grid and blended, so a frame asks the terrain for
   *  a few new corners at most. */
  private groundAt(x: number, y: number): number {
    const m = this.map!, set = this.data!.tracks;
    const gx = x / GROUND_CELL, gy = y / GROUND_CELL, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const corner = (cx: number, cy: number) => {
      const key = (cx + 32768) * 65536 + (cy + 32768);
      let z = this.ground.get(key);
      if (z === undefined) { z = m.queryTerrainElevation(toLonLat(set, cx * GROUND_CELL, cy * GROUND_CELL)) ?? 0; this.ground.set(key, z); }
      return z;
    };
    const a = corner(ix, iy), b = corner(ix + 1, iy), c = corner(ix, iy + 1), d = corner(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  private placeCars(tau: number, zoom: number): number {
    const cars = this.cars, ix = this.index;
    if (!cars || !ix || !this.toFrame) return 0;
    const show = this.look.cars && zoom >= this.look.dotZoom;
    if (!show) { cars.count = 0; if (this.shadows) this.shadows.count = 0; if (this.lights) this.lights.count = 0; if (this.roadLights) this.roadLights.count = 0; if (this.lamps) this.lamps.count = 0; return 0; }
    const max = cars.instanceMatrix.count;
    const all = sampleTracks(ix, tau, this.sample, this.ids, keepFor(ix, keepShare(qualityLevel(this.map)), max), max, HALF_CAR);
    const arr = cars.instanceMatrix.array as Float32Array, ter = !!this.map!.getTerrain(), xy = this.xy, real = !!this.look.realistic;
    let lo = Infinity, hi = -1;
    // The ridden two-wheeler is on one vehicle's own track; that vehicle is not drawn as a car.
    const ride = rideNow(), set = ix.set, kx = 111_320 * Math.cos((set.lat0 * Math.PI) / 180);
    const rx = ride ? (ride.lng - set.lon0) * kx : 0, ry = ride ? (ride.lat - set.lat0) * 111_320 : 0;
    let kept = 0;
    for (let k = 0; k < all; k++) {
      const s0 = k * SAMPLE_STRIDE, x0 = this.sample[s0], y0 = this.sample[s0 + 1];
      if (ride && (x0 - rx) ** 2 + (y0 - ry) ** 2 < RIDE_CLEAR * RIDE_CLEAR) continue;
      // Where the street's own simulation runs, its vehicles are the traffic (core/street-sim.ts streetSimCovers)
      if (streetSimCovers(set.lon0 + x0 / kx, set.lat0 + y0 / 111_320)) continue;
      if (kept !== k) { const d = kept * SAMPLE_STRIDE; this.sample[d] = x0; this.sample[d + 1] = y0; this.sample[d + 2] = this.sample[s0 + 2]; this.ids[kept] = this.ids[k]; }
      kept++;
    }
    const n = kept;
    for (let i = 0; i < n; i++) {
      const s = i * SAMPLE_STRIDE, x = this.sample[s], y = this.sample[s + 1], h = this.sample[s + 2];
      this.toFrame(x, y, xy);
      const c = Math.cos(h), sn = Math.sin(h), o = i * 16;
      // A turn about z by the heading (the car's nose is +x), then the place: column-major.
      arr[o] = c; arr[o + 1] = sn; arr[o + 2] = 0; arr[o + 3] = 0;
      arr[o + 4] = -sn; arr[o + 5] = c; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
      arr[o + 12] = xy[0]; arr[o + 13] = xy[1]; arr[o + 14] = (ter ? this.groundAt(x, y) : 0) + this.lift; arr[o + 15] = 1;
      // The colour belongs to the vehicle (its track), not to the slot it is drawn in.
      const id = this.ids[i];
      if (this.drawnIds[i] !== id) { this.drawnIds[i] = id; cars.setColorAt(i, this.col.set(carColourOf(ix.rank[id], real, 0))); lo = Math.min(lo, i); hi = i; }
    }
    const bodies = zoom >= this.look.bodyZoom;
    cars.count = bodies ? n : 0;
    if (this.shadows) this.shadows.count = bodies ? n : 0;
    if (this.lights) this.lights.count = n;
    const im = cars.instanceMatrix;
    im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true;
    const ic = cars.instanceColor;
    if (ic && hi >= 0) { ic.clearUpdateRanges(); ic.addUpdateRange(lo * 3, (hi - lo + 1) * 3); ic.needsUpdate = true; }
    this.placeStreetLights(tau, n, bodies, arr, set, kx);
    return n;
  }

  /** The look's `headlights` vehicles nearest the camera (three/vehicle-lights.ts pickNearest, after his pool) get
   *  their beams, lamps and brake lights; the brake lights from each one's own track. */
  private placeStreetLights(tau: number, n: number, bodies: boolean, arr: Float32Array, set: TrackSet, kx: number) {
    const road = this.roadLights, lamps = this.lamps, m = this.map;
    if (!road || !lamps || !m) return;
    const pool = bodies ? Math.min(MAX_POOL, Math.max(0, Math.round(this.look.headlights ?? 0))) : 0;
    if (!pool) { road.count = 0; lamps.count = 0; return; }
    // The camera in the tracks' own metres, and in the layer's (for the streaks).
    // The eye from the view itself (centre, zoom, bearing, pitch, field of view): MapLibre keeps the eye half the view's
    // height over tan(fov / 2) pixels from the centre.
    const c = m.getCenter(), b = (m.getBearing() * Math.PI) / 180, pitch = (m.getPitch() * Math.PI) / 180;
    const mpp = (40_075_016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom());
    const dist = (mpp * 0.5 * m.getCanvas().clientHeight) / Math.tan((m.getVerticalFieldOfView() * Math.PI) / 360);
    const cx = (c.lng - set.lon0) * kx, cy = (c.lat - set.lat0) * 111_320, back = dist * Math.sin(pitch), over = Math.max(0.3, dist * Math.cos(pitch));
    const ex = cx - Math.sin(b) * back, ey = cy - Math.cos(b) * back;
    const k = pickNearest(this.sample, n, SAMPLE_STRIDE, { x: ex, y: ey }, { x: Math.sin(b), y: Math.cos(b) }, this.poolIx, this.poolScore, pool);
    const pm = this.poolMatrix.array as Float32Array, pb = this.poolBrake.array as Float32Array;
    for (let j = 0; j < k; j++) {
      const i = this.poolIx[j], tr = set.tracks[this.ids[i]];
      pm.set(arr.subarray(i * 16, i * 16 + 16), j * 16);
      pb[j] = brakeAt(tr.t, tr.x, tr.y, tau);
    }
    this.poolMatrix.clearUpdateRanges(); this.poolMatrix.addUpdateRange(0, k * 16); this.poolMatrix.needsUpdate = true;
    this.poolBrake.clearUpdateRanges(); this.poolBrake.addUpdateRange(0, k); this.poolBrake.needsUpdate = true;
    road.count = k; lamps.count = k;
    this.toFrame!(ex, ey, this.xy);
    // The eye's height over the ground under the view's centre, on the heights the vehicles stand on.
    this.streetUniforms.uEye.value.set(this.xy[0], this.xy[1], over + (m.getTerrain() ? this.groundAt(cx, cy) : 0) + this.lift);
    const w = wetUniforms(this.wet, this.night);
    this.streetUniforms.uWet.value = w.wet; this.streetUniforms.uWetLen.value = w.length;
    // The asphalt's own wetness (fx.realismMax, manual = illustrative): how much of a reflection it gives back, normalised to the look's 0.6.
    this.streetUniforms.uMirror.value = 1;
    // The asphalt's wetness and the ground's origin of this layer's frame: the streaks read the street surface's own pools.
    this.streetUniforms.uRmWet.value = groundWetness(this.asphalt, null) || 0.6;
    this.streetUniforms.uRmOrigin.value.fromArray(groundOrigin(set.lon0, set.lat0));
    this.streetUniforms.uOn.value = headlightBeamScale(glowOfNight(this.night));
  }

  /** The ring's one pulse (the look's `pulse`: [lng, lat, tau, seconds, radius]) at the scenario's second `tau`. */
  private placeRing(tau: number) {
    const ring = this.ring, p = this.look.pulse, m = this.map, d = this.data;
    if (!ring || !m || !d) return;
    const at = p && p.length >= 5 ? ringAt((tau - p[2]) / Math.max(1e-6, p[3]), p[4]) : null;
    ring.visible = !!at && at.half > 0;
    if (!at || !ring.visible) return;
    const kx = 111_320 * Math.cos((d.tracks.lat0 * Math.PI) / 180), x = (p[0] - d.tracks.lon0) * kx, y = (p[1] - d.tracks.lat0) * 111_320;
    this.toFrame!(x, y, this.xy);
    ring.position.set(this.xy[0], this.xy[1], (m.getTerrain() ? this.groundAt(x, y) : 0) + this.lift + 0.04);
    this.ringUniforms.uOuter.value = p[4] + 2; this.ringUniforms.uR.value = at.r; this.ringUniforms.uHalf.value = at.half;
    this.ringUniforms.uColor.value.set(this.look.pulseColor || '#ffffff');
  }

  private mirrorTarget?: THREE.WebGLRenderTarget;
  private mirrorCamera = (() => { const c = new THREE.Camera(); c.layers.set(BLOOM_LAYER); return c; })();
  private mirror = new THREE.Matrix4();
  prerender(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer, m = this.map, d = this.data;
    const w = wetUniforms(this.wet, this.night);
    const on = !!r && !!m && !!d && w.wet > 0 && (this.look.headlights ?? 0) > 0 && m.getZoom() >= this.look.bodyZoom && args.defaultProjectionData.projectionTransition <= 0.01;
    if (!on) { if (wetReflection.texture && wetReflection.texture === this.mirrorTarget?.texture) { wetReflection.texture = null; wetReflection.strength = 0; } return; }
    const tw = Math.max(1, Math.round(r!.domElement.width * REFLECTION_SCALE)), th = Math.max(1, Math.round(r!.domElement.height * REFLECTION_SCALE));
    if (!this.mirrorTarget || this.mirrorTarget.width !== tw || this.mirrorTarget.height !== th) {
      this.mirrorTarget?.dispose();
      this.mirrorTarget = new THREE.WebGLRenderTarget(tw, th, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, type: THREE.HalfFloatType });
    }
    // The road's plane: the ground under the view's centre, on the heights the vehicles stand on.
    const c = m!.getCenter(), kx = 111_320 * Math.cos((d!.tracks.lat0 * Math.PI) / 180);
    const z0 = (m!.getTerrain() ? this.groundAt((c.lng - d!.tracks.lon0) * kx, (c.lat - d!.tracks.lat0) * 111_320) : 0) + this.lift;
    mirrorAbout(z0, this.mirror);
    const vp = new THREE.Matrix4().fromArray(Array.from(args.defaultProjectionData.mainMatrix as unknown as ArrayLike<number>));
    r!.resetState();
    r!.setRenderTarget(this.mirrorTarget);
    r!.setClearColor(0x000000, 0);
    r!.clear(true, true, false);
    for (const s of bloomSources) {
      this.mirrorCamera.projectionMatrix.copy(vp).multiply(s.origin).multiply(this.mirror);
      this.mirrorCamera.projectionMatrixInverse.copy(this.mirrorCamera.projectionMatrix).invert();
      r!.render(s.scene, this.mirrorCamera);
    }
    r!.setRenderTarget(null);
    wetReflection.texture = this.mirrorTarget.texture; wetReflection.width = r!.domElement.width; wetReflection.height = r!.domElement.height;
    wetReflection.strength = REFLECTION_GAIN * w.wet;
  }

  private frozen() { return this.still && !exporting(); }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map, d = this.data, L = this.looks;
    if (!this.renderer || !m || !d || !L) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    const still = this.frozen();
    const tau = trafficTauNow({ clip: trafficClock(), hour: this.hour, sinceHour: animSeconds() - this.hourAt, run: this.look.run, still }) + (this.split?.tauOffset ?? 0);
    const was = trafficOn(m);
    const res = resolveTraffic(d.source, 'loaded', { t0: L.t0, t1: L.t0 + L.n * L.step }, tau);
    const drawn = res.drawn !== 'model';
    let vehicles = 0;
    // The bloom pass draws the lights of this scene on its own: what is not drawn must not be visible to it either.
    if (this.ribbons) this.ribbons.visible = drawn && this.look.ribbons;
    if (this.lights) this.lights.visible = drawn;
    if (this.roadLights) this.roadLights.visible = drawn;
    if (this.lamps) this.lamps.visible = drawn;
    if (this.ring && !drawn) this.ring.visible = false;
    if (this.cycles) this.cycles.visible = drawn && !!this.look.cycles;
    this.updateField(tau, drawn);
    if (drawn) {
      this.placeBoot(tau, still);
      const zoom = m.getZoom();
      // Ground metres under one CSS pixel at the view's centre (512 px tiles).
      const mpp = (40_075_016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** zoom);
      this.lightUniforms.uMpp.value = mpp; this.ribbonUniforms.uMpp.value = mpp;
      this.lightUniforms.uOn.value = this.look.dayLights + (1 - this.look.dayLights) * this.night;
      vehicles = this.placeCars(tau, zoom);
      this.placeCycles(tau);
      this.placeRing(tau);
      if (this.ribbons) {
        // The moving lights only where no vehicle is drawn as an object (as the hourly bands give way to the cars).
        this.ribbonUniforms.uLights.value = this.look.cars && zoom >= Math.min(CARS_ONLY_ZOOM, this.look.bodyZoom) ? 0 : 1;
        const mask = this.data ? nodeMask(this.data.flow, this.data.nodes?.nodes.find((x) => x.id === this.look.node), this.look.restGain ?? 0.08) : undefined;
        if (this.look.ribbons && (tau !== this.looksTau || mask !== this.lastMask) && this.vertexLooks && edgeLooksAt(L, tau, this.edgeLooks, mask)) {
          this.lastMask = mask;
          spreadLooks(this.edgeLooks, this.ribbonEdge, this.vertexLooks.array as Float32Array);
          this.vertexLooks.needsUpdate = true;
          this.looksTau = tau;
        }
      }
      const gl = this.renderer.getContext(), sp = this.split;
      if (!sp) gpuTime(gl, this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin));
      else {
        // Each half its own schematic map of the same corridor: its rectangle (a scissor, set through three's state,
        // which drawLayer's resetState would otherwise undo) cleared to the night ground, then the scenario drawn with
        // the view shifted in clip space by half the frame, so the corridor sits centred in its half.
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, wide = W >= H, cut = sp.ratio;
        const rect = wide
          ? (sp.side === 'before' ? [0, 0, Math.round(W * cut), H] : [Math.round(W * cut), 0, W - Math.round(W * cut), H])
          : (sp.side === 'before' ? [0, H - Math.round(H * cut), W, Math.round(H * cut)] : [0, 0, W, H - Math.round(H * cut)]);
        setLayerCamera(this.camera, args, this.origin);
        const shift = sp.side === 'before' ? -1 : 1;
        this.splitShift.makeTranslation(wide ? shift * (1 - cut) : 0, wide ? 0 : -shift * (1 - cut), 0);
        this.camera.projectionMatrix.premultiply(this.splitShift);
        this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
        const r = this.renderer;
        r.resetState();
        r.state.scissor(this.splitRect.set(rect[0], rect[1], rect[2], rect[3]));
        r.state.setScissorTest(true);
        r.state.buffers.color.setClear(this.splitBg.r, this.splitBg.g, this.splitBg.b, 1, false);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // E40: the half's river, names and direction arrows under the scenario (three/split-context.ts), built once the
        // basemap's tiles have them (tried again every 30 frames while no river came).
        const m2 = this.map!, key = `${sp.side}|${JSON.stringify(sp.arrows ?? [])}|${sp.bearing ?? 0}|${m2.getZoom().toFixed(1)}`;
        if (this.toLocal && (!this.context || this.context.key !== key || (this.context.rivers === 0 && ++this.context.tries % 30 === 0))) {
          if (this.context) disposeContext(this.context.scene);
          const mpp = (40_075_016.686 * Math.cos((m2.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** m2.getZoom());
          if (this.rivers === undefined) { this.rivers = null; void loadRivers(dataUrl('data/cluj-napoca/traffic/rivers.json')).then((r) => { this.rivers = r; if (this.context) this.context.key = ''; this.map?.triggerRepaint(); }); }
          const sc = new THREE.Scene(), grp = splitContext(m2, this.toLocal, sp.arrows ?? [], sp.bearing ?? 0, mpp, this.rivers ?? undefined);
          sc.add(grp);
          this.context = { scene: sc, key, rivers: grp.children.length, tries: this.context?.tries ?? 0 };
        }
        if (this.context) r.render(this.context.scene, this.camera);
        gpuTime(gl, this.id, () => r.render(this.scene, this.camera));
        r.state.setScissorTest(false);
      }
    }
    if (this.twin) { if (drawn && !still) m.triggerRepaint(); return; }
    if (!was || was.drawn !== res.drawn || was.fallback !== res.fallback || was.asked !== d.source || was.cars !== this.look.cars || was.ribbons !== this.look.ribbons || was.rest !== this.look.rest) {
      setTrafficOn(m, { ...res, asked: d.source, cars: this.look.cars, ribbons: this.look.ribbons, rest: this.look.rest, edges: was?.edges ?? d.flow.edges.map((e) => e.coords), label: d.label, level: d.level, vehicles, tau });
    } else { was.vehicles = vehicles; was.tau = tau; }
    // The scene moves while the scenario's time does: on, unless it stands still.
    if (drawn && !still && (trafficClock() !== null || this.look.run !== 0)) m.triggerRepaint();
  }
}

/** The split's context scene let go (its textures and geometries). */
function disposeContext(sc: THREE.Scene) { disposeScene(sc); sc.clear(); }
