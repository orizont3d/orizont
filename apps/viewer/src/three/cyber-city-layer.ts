// The streets as light (core/cyber-city.ts). The basemap's roads in view as ribbons in pixels with a halo skirt,
// one mesh, one material, one draw call. At night: a neon line in the class colour with light cycles running along
// it, added to the frame; by day: the streets that point at the real Sun gleam and the cycles are glints, drawn
// over the frame. The scan ring is a function of the distance to its centre. Nothing is uploaded per frame but a
// handful of uniforms; the geometry is rebuilt when the map settles on other tiles. The cycles are a MODEL by
// street class (never a count, never live). The clock is the clip's (animSeconds: the frame's own time in an
// export); with reduced motion the cycles stand still and the scan is at its end. NOT SEEN ON A SCREEN YET
// (written without a browser).
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { animSeconds } from '../core/anim-clock';
import { prefersReducedMotion } from '../core/motion';
import { finestFeatures, linesOf, polygonsOf } from '../core/tiles';
import { buildCyberRibbons, cyberClassOf, cyberColors, cyberDay, cyberLoadGain, CYBER_CLASSES, CYBER_ORDER, CYBER_SUN, GLEAM_POWER, MAX_WIDEN, metresPerPixel, waterMask, scanAt, scanAtTau, sunGround, type CyberCityLook, type CyberLine } from '../core/cyber-city';
import { trafficClock, trafficOn } from '../core/traffic-source';
import { LOAD_GLSL, loadFieldOf, type LoadField } from './traffic-load-field';
import { drawLayer, localFrame, type ToLocal } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { seedOf } from './walls';

/** The halo skirt: the ribbon is this many times wider than its line. */
const SKIRT = 3.2;

const VERT = /* glsl */ `
attribute vec2 aSide; attribute float aAcross; attribute float aD; attribute float aSeed; attribute float aClass; attribute float aW; attribute float aFade;
uniform float uScale; uniform float uWidth; uniform float uLift; uniform vec2 uViewport; uniform float uMinPx; uniform float uMetres; uniform vec3 uWidthM; uniform float uLanes; uniform vec3 uLaneOff;
varying float vAcross; varying float vD; varying float vSeed; varying float vClass; varying vec2 vDir; varying vec2 vWorld; varying float vCover; varying float vHalfM; varying float vFade;
void main() {
  vFade = aFade;
  vAcross = aAcross; vD = aD; vSeed = aSeed; vClass = aClass; vDir = vec2(aSide.y, -aSide.x); vWorld = position.xy;
  // the line's width in ground metres here (its half): in pixels at the frame's centre (the city seen whole), or, with
  // fx.cyberCity.metres, the class's own metres (core/cyber-city.ts lineMetres): the pulses grow as the camera comes down
  int kc = int(aClass + 0.5);
  float wm = kc == 0 ? uWidthM.x : kc == 1 ? uWidthM.y : uWidthM.z;
  float lineM = uMetres > 0.0 ? wm * uMetres * 0.5 : aW * uWidth * 0.5 * uScale;
  // Under a steep pitch a street across the view is foreshortened to under a pixel; the ribbon is widened on the
  // screen to uMinPx and its light scaled down by the same share
  vec3 p0 = vec3(position.xy, position.z + uLift);
  vec4 c0 = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
  vec4 c1 = projectionMatrix * modelViewMatrix * vec4(p0 + vec3(aSide, 0.0), 1.0);
  float g = 1.0;
  if (uMinPx > 0.0 && c0.w > 1e-3 && c1.w > 1e-3) {
    float pxPerM = length((c1.xy / c1.w - c0.xy / c0.w) * 0.5 * uViewport);
    float px = 2.0 * lineM * pxPerM;
    g = px > 1e-9 ? max(1.0, uMinPx / px) : ${MAX_WIDEN.toFixed(1)};
  }
  g = min(g, ${MAX_WIDEN.toFixed(1)});
  vCover = 1.0 / g;
  // metres mode with two lanes: the ribbon reaches the lane off the axis and its halo (core/cyber-city.ts laneCentre)
  float laneOff = uMetres > 0.0 && uLanes > 1.5 ? (kc == 0 ? uLaneOff.x : kc == 1 ? uLaneOff.y : uLaneOff.z) * uMetres : 0.0;
  vHalfM = (laneOff + lineM * ${SKIRT.toFixed(1)}) * g;
  float halfM = vHalfM * aAcross;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p0.xy + aSide * halfM, p0.z, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uTime; uniform float uMotion; uniform float uGain; uniform float uCore; uniform float uHalo; uniform float uDensity; uniform float uLength; uniform float uTail;
uniform vec3 uColors[3]; uniform vec3 uModel[3]; // per class: slot m, fill, speed m/s (x timeScale)
uniform float uDay; uniform vec2 uSun; uniform vec3 uSunColor; uniform float uGleam; uniform float uGlint; uniform float uPaint;
uniform vec4 uScan; // centre x, y, radius, width (m)
uniform vec4 uSolo; // fx.cyberCity.solo: centre x, y, radius (m, 0 = off), every (slots)
uniform float uScanMode; // 0 off, 1 boot, 2 dawn, 3 pulse
uniform float uScanOn; // the ring is on its way
uniform float uMetres; uniform vec3 uWidthM; uniform float uLanes; uniform vec3 uLaneOff; uniform float uLaneTint; uniform float uHeadK; uniform float uPulseTail; uniform float uTaper;
uniform float uByLoad; // The color of the load of the nearest simulated street, no class colors, no modeled cycles
${LOAD_GLSL}
varying float vAcross; varying float vD; varying float vSeed; varying float vClass; varying vec2 vDir; varying vec2 vWorld; varying float vCover; varying float vHalfM; varying float vFade;
float slotDraw(float slot, float seed, float lane) {
  float a = fract(slot * 0.1031 + seed * 37.719), b = fract(lane * 0.257 + seed * 91.137 + 0.5);
  return fract((a + b) * (a * 33.33 + b * 17.17 + 1.0) * 7.0);
}
void main() {
  int k = int(vClass + 0.5);
  vec3 color = k == 0 ? uColors[0] : k == 1 ? uColors[1] : uColors[2];
  vec3 model = k == 0 ? uModel[0] : k == 1 ? uModel[1] : uModel[2];
  // By the load, the street's own point (its axis) asks the traffic scenario; nothing where it says nothing
  if (uByLoad > 0.5) { vec4 ll = loadLight(vWorld); color = ll.rgb * ll.a; }
  float a = abs(vAcross);
  // the line is the ribbon's inner part, the rest is its halo
  float line = 1.0 - smoothstep(${(0.72 / SKIRT).toFixed(3)}, ${(1.15 / SKIRT).toFixed(3)}, a);
  float halo = uHalo * exp(-a * a * 7.0) * (1.0 - smoothstep(0.8, 1.0, a));
  // the cycles: one lane each way, a head where s / slot is a whole number, the tail behind it
  float lane = vAcross >= 0.0 ? 1.0 : -1.0;
  // With uTaper (the flights) each line has its own slot (0.6 .. 1.4) and
  // speed (0.8 .. 1.2), so no two lines share a rhythm; the slots on or off stay the random draw (uneven gaps)
  float org = uTaper > 0.0 ? 1.0 : 0.0;
  float slot = model.x * uLength * mix(1.0, 0.6 + 0.8 * fract(sin(vSeed * 91.7) * 43758.5453), org);
  float spd = model.z * mix(1.0, 0.8 + 0.4 * fract(sin(vSeed * 37.3) * 24634.6345), org);
  // The pattern runs toward growing s, so the tail (s just under
  // the head's) stays BEHIND the head on both lanes; it ran the other way before, the tail in front
  float s = vD * lane - uTime * spd + vSeed * slot * 7.3;
  float n = floor(s / slot), f = fract(s / slot);
  float on = step(slotDraw(n, vSeed, lane), clamp(model.y * uDensity, 0.0, 1.0)) * (1.0 - uByLoad);
  // one slow pulse round a point (core/cyber-city.ts soloOn): one lane, a pulse every uSolo.w slots, no draw
  if (uByLoad < 0.5 && uSolo.z > 0.0 && distance(vWorld, uSolo.xy) < uSolo.z) on = lane > 0.0 && mod(n, max(1.0, uSolo.w)) < 0.5 ? 1.0 : 0.0;
  float tailShare = clamp(uTail * uLength / slot, 0.02, 0.95);
  float tail = on * pow(smoothstep(1.0 - tailShare, 1.0, f), 2.0);
  float head = on * smoothstep(1.0 - tailShare * 0.12, 1.0, f);
  // Metres only: each way in its own lane off the axis, the head a
  // round soft dot as wide as the line (pow(1 - d / r, k): 1:1 on the ground), a short soft tail behind it
  // (core/cyber-city.ts laneCentre, pulseHead, pulseTailAt); the overview (pixels) keeps the single line above
  vec3 tint = color;
  // With uTaper > 0 the tail narrows from the head's width to
  // uTaper of it at its end (pixels mode); 0 = the tail as wide as the line, as before
  float tProg = smoothstep(1.0 - tailShare, 1.0, f);
  float tW = uTaper > 0.0 ? mix(uTaper, 1.0, tProg) : 1.0;
  float tLine = 1.0 - smoothstep(tW * ${(0.72 / 3.2).toFixed(3)}, tW * ${(1.15 / 3.2).toFixed(3)}, a);
  float ffHead = 0.0;
  if (uTaper > 0.0) {
    float hl = max(1.0, tailShare * 0.12 * slot);
    float d = length(vec2((1.0 - f) * slot / hl, a * ${(3.2 / 1.15).toFixed(3)})) * 0.5;
    // each pulse its own size (+-25 %) and its own breathing period
    float pk = fract(sin(n * 12.9898 + vSeed * 78.233) * 43758.5453);
    ffHead = on * (0.75 + 0.5 * pk) * (pow(max(0.0, 1.0 - d), 10.0) + 0.45 * pow(max(0.0, 1.0 - d), 3.0)) * (1.0 + 0.1 * sin(uTime * (0.9 + 0.9 * pk) + n * 1.7 + vSeed * 6.2832));
    head = 0.0;
  }
  bool metric = uMetres > 0.0;
  if (metric) {
    float r = (k == 0 ? uWidthM.x : k == 1 ? uWidthM.y : uWidthM.z) * uMetres * 0.5;
    float laneOff = uLanes > 1.5 ? (k == 0 ? uLaneOff.x : k == 1 ? uLaneOff.y : uLaneOff.z) * uMetres : 0.0;
    float dx = abs(vAcross) * vHalfM - laneOff;
    float u = f > 0.5 ? -(1.0 - f) * slot : f * slot;
    line = exp(-2.0 * (dx / r) * (dx / r));
    halo = uHalo * exp(-(dx * dx) / (r * r * 6.0));
    head = on * pow(max(0.0, 1.0 - length(vec2(u, dx)) / r), max(0.5, uHeadK));
    tail = on * (u > 0.0 ? 0.0 : pow(clamp(1.0 + u / max(0.5, uPulseTail), 0.0, 1.0), 2.0)) * exp(-(dx * dx) / (r * r * 0.5));
    tint = mix(color, lane > 0.0 ? vec3(1.0, 0.9, 0.7) : vec3(1.0, 0.3, 0.22), clamp(uLaneTint, 0.0, 1.0) * 0.6);
  }
  // the scan ring
  float dist = distance(vWorld, uScan.xy);
  float off = (dist - uScan.z) / max(1.0, uScan.w);
  float ring = uScanOn * exp(-off * off);
  float inside = (1.0 - smoothstep(uScan.z - uScan.w * 0.5, uScan.z + uScan.w * 0.5, dist)) * step(0.5, uScan.z);
  float shown = uScanMode > 0.5 && uScanMode < 1.5 ? inside : 1.0;
  float day = uScanMode > 1.5 && uScanMode < 2.5 ? max(uDay * (1.0 - uScanOn), inside) : uDay;
  // night: light added to the frame
  vec3 night = metric
    ? tint * (uCore * line + tail * (1.3 + halo) + uCore * 0.5 * halo) + mix(tint, vec3(1.0), 0.55) * head * 1.4
    : color * (uCore * line + tail * (1.4 * tLine + halo * tW) + uCore * 0.5 * halo) + vec3(1.0) * head * line * 0.9 + color * ffHead;
  night *= uGain * shown;
  // day: the streets that point at the Sun gleam, the cycles are glints, the class stays as a thin line
  float gleam = pow(abs(dot(normalize(vDir), uSun)), ${GLEAM_POWER.toFixed(1)}) * uGleam;
  float glint = head * uGlint;
  float dayA = clamp(line * (uPaint + gleam * 0.75 + glint) + halo * gleam * 0.35, 0.0, 1.0) * shown;
  vec3 dayC = mix(color, uSunColor, clamp((gleam * 0.75 + glint) / max(0.001, uPaint + gleam * 0.75 + glint), 0.0, 1.0));
  // the ring itself: white-hot in the class colour, in both treatments
  vec3 ringC = mix(color, vec3(1.0), 0.65) * ring * (line * 1.6 + halo);
  vec4 nightOut = vec4(night + ringC, 0.0);
  vec4 dayOut = vec4(dayC * dayA + ringC, dayA);
  gl_FragColor = mix(nightOut, dayOut, day) * vCover * vFade;   // A lesser street fades into a crossing
  if (gl_FragColor.r + gl_FragColor.g + gl_FragColor.b + gl_FragColor.a < 0.004) discard;
}`;

// The ground beside the streets at night, a ribbon spillReach metres each side:
// the neon's coloured spill on the asphalt, falling off with the distance (core/cyber-city.ts spillAt), and a drawn
// mist low along the street, drifting on the clip's clock. Added light (alpha 0), faded out by day.
const GROUND_VERT = /* glsl */ `
attribute vec2 aSide; attribute float aAcross; attribute float aClass;
uniform float uReach; uniform float uLift;
varying float vAcross; varying float vClass; varying vec2 vWorld;
void main() {
  vAcross = aAcross; vClass = aClass;
  vec2 p = position.xy + aSide * uReach * aAcross;
  vWorld = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, position.z + uLift * 0.5, 1.0);
}`;
const GROUND_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColors[3]; uniform float uSpill; uniform float uReach; uniform float uFall; uniform float uMist; uniform vec3 uMistColor;
uniform float uDrift; uniform float uMistScale; uniform float uTime; uniform float uDay;
uniform sampler2D uWater; uniform vec4 uWaterBox; // the basemap's water under the light (core/cyber-city.ts waterMask): none falls on it
uniform float uByLoad;
${LOAD_GLSL}
varying float vAcross; varying float vClass; varying vec2 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() {
  int k = int(vClass + 0.5);
  vec3 color = k == 0 ? uColors[0] : k == 1 ? uColors[1] : uColors[2];
  // By the load, the spill and the mist in the color of the load of the street nearest this point of the ground
  vec3 mistC = uMistColor;
  if (uByLoad > 0.5) { vec4 ll = loadLight(vWorld); color = ll.rgb * ll.a; mistC = color; }
  float d = abs(vAcross) * uReach, q = d / max(0.01, uFall);
  float spill = (1.0 - smoothstep(uReach * 0.8, uReach, d)) / (1.0 + q * q);
  vec2 w = vWorld / max(1.0, uMistScale) + vec2(uTime * uDrift / max(1.0, uMistScale), uTime * uDrift * 0.37 / max(1.0, uMistScale));
  float m = noise(w) * 0.65 + noise(w * 2.3 + 7.1) * 0.35;
  float mist = uMist * smoothstep(0.25, 0.85, m) * (1.0 - abs(vAcross) * abs(vAcross));
  vec2 wq = (vWorld - uWaterBox.xy) / max(vec2(1e-3), uWaterBox.zw - uWaterBox.xy);
  float wet = all(greaterThanEqual(wq, vec2(0.0))) && all(lessThanEqual(wq, vec2(1.0))) ? texture2D(uWater, wq).r : 0.0;
  vec3 c = (color * uSpill * spill + mistC * mist) * (1.0 - uDay) * (1.0 - wet);
  if (c.r + c.g + c.b < 0.002) discard;
  gl_FragColor = vec4(c, 0.0);
}`;
// The least luminance (fx.cyberCity.floor): one full-frame screen blend of floorColor, so nothing is pure black.
const FLOOR_VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FLOOR_FRAG = /* glsl */ `precision highp float; uniform vec3 uFloor; void main() { gl_FragColor = vec4(uFloor, 1.0); }`;

/** A CSS colour as the shader writes it (no linear conversion: the colour goes on the canvas as it is). */
const asIs = (target: THREE.Color, css: string) => target.setStyle(css, THREE.LinearSRGBColorSpace);
const MODE = { off: 0, boot: 1, dawn: 2, pulse: 3 } as const;
/** The water mask's side (texels): 1024 over the streets in view, a few metres a texel up close. */
const WATER_PX = 1024;

export class CyberCityLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private toLocal: ToLocal;
  private uniforms = {
    uScale: { value: 1 }, uWidth: { value: 1 }, uLift: { value: 0.8 }, uTime: { value: 0 }, uMotion: { value: 1 }, uGain: { value: 1 }, uCore: { value: 0.38 }, uHalo: { value: 0.5 }, uDensity: { value: 1 }, uLength: { value: 1 }, uTail: { value: 90 },
    uColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uModel: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uDay: { value: 0 }, uSun: { value: new THREE.Vector2(0, 1) }, uSunColor: { value: new THREE.Color() }, uGleam: { value: 0.9 }, uGlint: { value: 1 }, uPaint: { value: 0.3 },
    uScan: { value: new THREE.Vector4(0, 0, 0, 300) }, uScanMode: { value: 0 }, uScanOn: { value: 0 },
    uViewport: { value: new THREE.Vector2(1, 1) }, uMinPx: { value: 1.5 }, uLanes: { value: 2 }, uLaneOff: { value: new THREE.Vector3(2, 1.5, 1) }, uLaneTint: { value: 0 }, uHeadK: { value: 8 }, uPulseTail: { value: 6 }, uTaper: { value: 0 }, uMetres: { value: 0 }, uWidthM: { value: new THREE.Vector3(CYBER_CLASSES.main.widthM, CYBER_CLASSES.connecting.widthM, CYBER_CLASSES.local.widthM) }, uSolo: { value: new THREE.Vector4(0, 0, 0, 3) },
  };
  // The traffic layer's load field, shared by the lines and the ground
  private load = { uByLoad: { value: 0 }, uLoadMap: { value: null as THREE.Texture | null }, uLoadTex: { value: null as THREE.Texture | null }, uLoadBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLoadDim: { value: new THREE.Vector2(1, 1) }, uLoadCols: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uLoadOn: { value: 0 } };
  private loadField?: LoadField;
  private loadColors?: string[];
  private ground = {
    ...this.load,
    uColors: this.uniforms.uColors, uTime: this.uniforms.uTime, uDay: this.uniforms.uDay, uLift: this.uniforms.uLift,
    uWater: { value: null as THREE.DataTexture | null }, uWaterBox: { value: new THREE.Vector4(0, 0, 0, 0) },
    uSpill: { value: 0 }, uReach: { value: 14 }, uFall: { value: 4 }, uMist: { value: 0 }, uMistColor: { value: new THREE.Color() }, uDrift: { value: 0.3 }, uMistScale: { value: 34 },
  };
  private groundMaterial = new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms: this.ground, transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private groundMesh?: THREE.Mesh;
  private floorUniforms = { uFloor: { value: new THREE.Color() } };
  // screen: out = floor + frame * (1 - floor) (core/cyber-city.ts floorBlend)
  private floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, uniforms: this.floorUniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }));
  // premultiplied output: alpha 0 adds light (night), alpha > 0 covers (day)
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...this.uniforms, ...this.load }, transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  private still = prefersReducedMotion();
  private tiles = 0;
  private builtKey = '';
  /** The clip's seconds when the scan of this look started (the step that set it). */
  private scanStart = 0;
  private scanKey = '';
  private sunKey = '';
  /** The drawn metres by class (the tiles in view), for the tests and the perf notes. */
  metres = { main: 0, connecting: 0, local: 0 };

  private source: string;
  private look: CyberCityLook;
  private sunOf: () => { altitude: number; azimuth: number };

  // A second instance under its own id
  constructor(source: string, centre: [number, number], look: CyberCityLook, sunOf: () => { altitude: number; azimuth: number }, id = 'three:cyber-city') {
    this.id = id;
    this.source = source; this.look = look; this.sunOf = sunOf;
    this.toLocal = localFrame(centre, this.origin);
    this.floorMesh.frustumCulled = false; this.floorMesh.renderOrder = 10; this.floorMesh.visible = false;
    this.scene.add(this.floorMesh);
    this.apply(true);
  }

  setLook(look: CyberCityLook) { this.look = look; this.apply(false); this.map?.triggerRepaint(); }

  /** Another basemap style may name its vector source otherwise: the streets are read again from it. */
  setSource(source: string) { if (source === this.source) return; this.source = source; this.builtKey = ''; this.build(); }

  private apply(first: boolean) {
    const u = this.uniforms, l = this.look;
    const echo = cyberLoadGain(l); // 'load' draws everything at the echo's level (LOAD_LEVELS)
    this.load.uByLoad.value = l.colorBy === 'load' ? 1 : 0;
    u.uWidth.value = l.width; u.uGain.value = l.gain * echo; u.uCore.value = l.core; u.uHalo.value = l.halo; u.uDensity.value = l.density; u.uLength.value = Math.max(0.05, l.lengthScale); u.uTail.value = l.tail;
    u.uMinPx.value = Math.max(0, l.minPx ?? 1.5); u.uMetres.value = Math.max(0, l.metres ?? 0);
    u.uLanes.value = Math.round(l.lanes ?? 2); u.uLaneOff.value.set(l.laneOffset?.main ?? 2, l.laneOffset?.connecting ?? 1.5, l.laneOffset?.local ?? 1);
    u.uLaneTint.value = Math.max(0, l.laneTint ?? 0); u.uHeadK.value = l.headK ?? 8; u.uPulseTail.value = Math.max(0, l.pulseTail ?? 6); u.uTaper.value = Math.max(0, Math.min(1, (l as { taper?: number }).taper ?? 0));
    const so = l.solo, sc = so?.centre?.length === 2 ? this.toLocal(so.centre[0], so.centre[1]) : null;
    u.uSolo.value.set(sc ? sc[0] : 0, sc ? sc[1] : 0, sc ? Math.max(0, so.radius) : 0, Math.max(1, Math.round(so?.every ?? 3)));
    const gr = this.ground;
    gr.uSpill.value = Math.max(0, l.spill ?? 0) * echo; gr.uReach.value = Math.max(1, l.spillReach ?? 14); gr.uFall.value = Math.max(0.01, l.spillFall ?? 4);
    gr.uMist.value = Math.max(0, l.mist ?? 0) * echo; asIs(gr.uMistColor.value, l.mistColor || '#7d8798'); gr.uDrift.value = this.still ? 0 : l.mistDrift ?? 0.3; gr.uMistScale.value = l.mistScale ?? 34;
    if (this.groundMesh) this.groundMesh.visible = gr.uSpill.value > 0 || gr.uMist.value > 0;
    if ((gr.uSpill.value > 0 || gr.uMist.value > 0) && !this.water && this.mesh) this.buildWater(this.mesh.geometry.getAttribute('position').array as Float32Array);
    const fl = Math.min(0.3, Math.max(0, l.floor ?? 0));
    asIs(this.floorUniforms.uFloor.value, l.floorColor || '#1a2230');
    // the colour scaled so its brightest channel is the floor asked
    const mx = Math.max(1e-3, this.floorUniforms.uFloor.value.r, this.floorUniforms.uFloor.value.g, this.floorUniforms.uFloor.value.b);
    this.floorUniforms.uFloor.value.multiplyScalar(fl / mx);
    this.floorMesh.visible = fl > 0;
    u.uGleam.value = l.dayGleam; u.uGlint.value = l.dayGlint; u.uPaint.value = l.dayPaint; u.uMotion.value = this.still ? 0 : 1;
    cyberColors(l).forEach((c, i) => asIs(u.uColors.value[i], c));
    CYBER_ORDER.forEach((id, i) => { const r = CYBER_CLASSES[id]; u.uModel.value[i].set(r.slot, r.fill, r.speed * l.timeScale); });
    asIs(u.uSunColor.value, CYBER_SUN);
    const s = l.scan, c = s.centre?.length === 2 ? this.toLocal(s.centre[0], s.centre[1]) : [0, 0];
    u.uScan.value.set(c[0], c[1], 0, Math.max(1, s.width)); u.uScanMode.value = MODE[s.mode] ?? 0;
    // a new scan starts its own clock: the step that sets it is its second 0
    const key = `${s.mode}|${s.at}|${s.seconds}|${s.radius}|${s.centre?.join(',')}`;
    if (first || key !== this.scanKey) { this.scanKey = key; this.scanStart = animSeconds(); }
    this.sunKey = '';
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map; this.renderer = mapRenderer(map, gl);
    this.scanStart = animSeconds();
    this.onMove(); this.build();
    map.on('move', this.onMove); map.on('idle', this.build); map.on('sourcedata', this.onTile);
  }

  onRemove() {
    this.map?.off('move', this.onMove); this.map?.off('idle', this.build); this.map?.off('sourcedata', this.onTile);
    this.dropMesh(); this.material.dispose(); this.groundMaterial.dispose(); this.water?.dispose(); this.water = undefined;
    this.floorMesh.geometry.dispose(); (this.floorMesh.material as THREE.Material).dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  private onMove = () => { const m = this.map; if (m) this.uniforms.uScale.value = metresPerPixel(m.getZoom(), m.getCenter().lat); };
  private onTile = (e: { sourceId?: string; tile?: unknown }) => { if (e.tile && e.sourceId === this.source) this.tiles++; };
  private dropMesh() {
    if (this.groundMesh) { this.scene.remove(this.groundMesh); this.groundMesh = undefined; }
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = undefined; }
    this.builtKey = '';
  }

  /** The basemap's roads in the loaded tiles as ribbons; rebuilt when the map rests on other tiles or another ground. */
  private build = () => {
    const m = this.map;
    if (!m || !m.getStyle() || !m.getSource(this.source)) return;
    const c = m.getCenter(), t = m.getTerrain();
    const key = `${c.lng.toFixed(2)},${c.lat.toFixed(2)},${Math.floor(m.getZoom())},${this.tiles},${t ? `${t.source}:${t.exaggeration}` : 'flat'},${this.look.max}`;
    if (key === this.builtKey && this.mesh) return;
    const lines: (CyberLine & { near: number })[] = [], seen = new Set<string>();
    // A fed layer's lines (the flights) instead of the roads: one class, filtered by look.feedOnly
    const fed = !!this.look.feed;
    const feats = fed ? m.querySourceFeatures(this.source).filter((f) => !this.look.feedOnly || !!f.properties?.[this.look.feedOnly]) : finestFeatures(m, this.source, 'transportation');
    // With feedShare, the sample is taken within a bundle only (the lines
    // that start and end in the same ~2 km cells, the approach corridors); a line alone in its bundle always pulses
    const bundleOf = (f: { geometry: GeoJSON.Geometry }) => { const ls = linesOf(f.geometry) as [number, number][][]; const a = ls[0]?.[0], b = ls[ls.length - 1]?.[ls[ls.length - 1].length - 1]; return a && b ? `${Math.round(a[0] * 50)},${Math.round(a[1] * 50)}|${Math.round(b[0] * 50)},${Math.round(b[1] * 50)}` : ''; };
    const bundleSize = new Map<string, number>();
    if (fed) for (const f of feats) { const k = bundleOf(f); bundleSize.set(k, (bundleSize.get(k) ?? 0) + 1); }
    for (const f of feats) {
      const cls = fed ? 'main' : cyberClassOf(String(f.properties?.class ?? ''));
      if (!cls || f.properties?.brunnel === 'tunnel') continue;
      for (const part of linesOf(f.geometry) as [number, number][][]) {
        const p0 = part[0];
        if (!p0 || part.length < 2) continue;
        const id = `${p0[0].toFixed(6)},${p0[1].toFixed(6)},${part.length}`;
        if (seen.has(id)) continue;
        seen.add(id);
        // On a fed layer only a sample of the lines (feedShare, by seed) carries the pulses
        if (fed && this.look.feedShare < 1 && (bundleSize.get(bundleOf(f)) ?? 1) > 1 && seedOf(id) >= this.look.feedShare) continue;
        const z = t ? part.map(([lng, lat]) => m.queryTerrainElevation([lng, lat]) ?? 0) : undefined;
        lines.push({ coords: part.map(([lng, lat]) => this.toLocal(lng, lat)), cls, seed: seedOf(id), z, near: Math.hypot(p0[0] - c.lng, (p0[1] - c.lat) * 1.46) });
      }
    }
    // the cap keeps what is nearest the view's centre; the order drawn does not depend on the tiles' arrival
    lines.sort((a, b) => a.near - b.near || a.seed - b.seed);
    const r = buildCyberRibbons(lines.slice(0, Math.max(0, this.look.max)));
    this.dropMesh();
    this.metres = r.metres;
    if (!r.segments) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(r.side, 2));
    g.setAttribute('aAcross', new THREE.BufferAttribute(r.across, 1));
    g.setAttribute('aD', new THREE.BufferAttribute(r.d, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(r.seed, 1));
    g.setAttribute('aClass', new THREE.BufferAttribute(r.cls, 1));
    g.setAttribute('aW', new THREE.BufferAttribute(r.width, 1));
    g.setAttribute('aFade', new THREE.BufferAttribute(r.fade, 1));
    g.setIndex(new THREE.BufferAttribute(r.index, 1));
    // the basemap's water in view as a mask under the ground's light (the spill and the mist never light the river)
    if (this.ground.uSpill.value > 0 || this.ground.uMist.value > 0) this.buildWater(r.position);
    // the ground's spill and mist share the geometry, drawn first (under the lines)
    this.groundMesh = new THREE.Mesh(g, this.groundMaterial);
    this.groundMesh.frustumCulled = false; this.groundMesh.renderOrder = 0;
    this.groundMesh.visible = this.ground.uSpill.value > 0 || this.ground.uMist.value > 0;
    this.scene.add(this.groundMesh);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.scene.add(this.mesh);
    this.builtKey = key;
    m.triggerRepaint();
  };

  private water?: THREE.DataTexture;
  /** The water polygons of the loaded tiles over the ribbons' extent (plus the spill's reach), WATER_PX square. */
  private buildWater(pos: Float32Array) {
    const m = this.map;
    if (!m || !pos.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); }
    const pad = this.ground.uReach.value + 2, box: [number, number, number, number] = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    const polys: [number, number][][][] = [];
    for (const f of finestFeatures(m, this.source, 'water')) for (const p of polygonsOf(f.geometry)) polys.push(p.map((ring) => ring.map(([lng, lat]) => this.toLocal(lng, lat) as [number, number])));
    const mask = waterMask(polys, box, WATER_PX);
    this.water?.dispose();
    this.water = new THREE.DataTexture(mask, WATER_PX, WATER_PX, THREE.RedFormat, THREE.UnsignedByteType);
    this.water.magFilter = THREE.LinearFilter; this.water.minFilter = THREE.LinearFilter; this.water.needsUpdate = true;
    this.ground.uWater.value = this.water; this.ground.uWaterBox.value.set(...box);
  }

  /** The traffic layer's field into the uniforms, its box in this layer's frame. No field (no scenario drawn, or
   *  outside its window): uLoadOn 0, and nothing is lit in the load's name. */
  private applyLoadField() {
    const L = this.load, f = L.uByLoad.value > 0.5 ? loadFieldOf(this.map) : undefined;
    L.uLoadOn.value = f?.live ? 1 : 0;
    if (!f) return;
    if (f !== this.loadField) {
      this.loadField = f;
      const a = this.toLocal(f.box[0], f.box[1]), b = this.toLocal(f.box[2], f.box[3]);
      L.uLoadBox.value.set(a[0], a[1], b[0], b[1]); L.uLoadMap.value = f.map; L.uLoadTex.value = f.classes; L.uLoadDim.value.set(f.dim[0], f.dim[1]);
    }
    // the ramp as the traffic layer's own ribbons write it (THREE.Color.set), so the echo is the bundles' hue
    if (f.colors !== this.loadColors) { this.loadColors = f.colors; f.colors.forEach((c, i) => L.uLoadCols.value[i]?.set(c)); }
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh) return;
    this.uniforms.uViewport.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // not on the globe
    const u = this.uniforms, now = animSeconds();
    u.uTime.value = this.still ? 0 : now;
    const sun = this.sunOf(), sk = `${sun.altitude.toFixed(2)},${sun.azimuth.toFixed(1)}`;
    if (sk !== this.sunKey) { this.sunKey = sk; u.uDay.value = cyberDay(this.look, sun.altitude); const g = sunGround(sun.azimuth); u.uSun.value.set(g[0], g[1]); }
    // A scan with `tau` runs on the traffic scenario's clock (the clip's, or the layer's last frame outside a clip)
    const scan = scanAtTau(this.look.scan, trafficClock() ?? trafficOn(this.map)?.tau, this.still) ?? scanAt(this.look.scan, Math.max(0, now - this.scanStart), this.still);
    this.applyLoadField();
    u.uScan.value.z = scan.radius; u.uScanOn.value = scan.active ? 1 : 0;
    // the ring's mode only while it matters: a 'boot' hides the streets until the ring has passed and shows them all
    // once it is done; a 'dawn' splits night and day at the ring while it runs and leaves the day behind it
    const mode = this.look.scan.mode;
    u.uScanMode.value = mode === 'boot' ? (scan.k >= 1 ? 0 : MODE.boot) : mode === 'dawn' ? (scan.active ? MODE.dawn : 0) : MODE[mode] ?? 0;
    if (mode === 'dawn' && scan.k >= 1 && this.look.mode !== 'night') u.uDay.value = 1;
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
    if (!this.still) this.map?.triggerRepaint();
  }
}
