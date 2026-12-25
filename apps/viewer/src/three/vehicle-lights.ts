// The scenario's vehicles lit at street level. After slop-newyork (MIT, see THIRD_PARTY.md), js/vehicle-lights.js: a
// restrained pair of low beams (his HEADLIGHTS: the color 0xfff8ec, a cone of 0.14 rad with a 0.85 penumbra, pitched
// 0.145 rad down, toed out 0.005, reaching 36 m, inverse-square decay), handed out from a pool to the vehicles nearest
// the camera only (headlightDistance: a vehicle behind or beside the camera counts as farther), their strength rising
// with the dark (headlightBeamScale). See THIRD_PARTY.md. What is ours: his are Three.js SpotLights in a clustered
// WebGPU lighting pass; on the map's WebGL layer there is no lighting pass, so each pooled vehicle draws its two beams
// on the road as one quad (the spot's cone, penumbra and distance falloff evaluated per fragment for a flat road), its
// lamps as two upright faces, and its brake lights from the vehicle's own track: a vehicle that slows down, or stands
// in a queue, shows them (brakeAt). On wet asphalt (fx.wetStreets, illustrative) each pair of lamps leaves a streak
// stretched towards the viewer (a rough mirror at a grazing angle; no reflection pass), as core/wet-streets.ts does
// for the hourly ribbons. How much of it the asphalt gives back is after the wet ground of threejs-conference (MIT,
// see THIRD_PARTY.md, src/world/ground/createGround.js): the reflection is added as light, times the wetness (1 -
// roughness), the roughness scaled down by his roughnessScale 0.55 where the ground is wet (wetMirror). The roughness
// is read per fragment from the asphalt's own wetness masks (three/realism-max-glsl.ts rmPuddleField / rmWetMasks /
// rmWetRough, the same field the street surface draws its pools from), so a streak is glossy over a pool and dull on
// the dry grain beside it. His planar reflection pass, his textures, his rain ripples and his grade are not taken.
// Pure numbers and GLSL; tested.

import { REALISM_MAX_GLSL } from './realism-max-glsl';

export const HEADLIGHTS = {
  color: 0xfff8ec,
  distance: 36,
  angle: 0.14,
  penumbra: 0.85,
  pitch: 0.145,
  toeOut: 0.005,
  noseOffset: 0.08,
  /** Ours: the lamps' height over the road and their half spacing on the drawn car (m), the nose at +2.2. */
  height: 0.65,
  half: 0.6,
};
/** The most vehicles lit at once (his pool is handed out the same way; the size is the look's `headlights`). */
export const MAX_POOL = 32;

/** js/vehicle-lights.js headlightBeamScale: how strongly the beams shine for the city's interior glow: off by day,
 *  fading in at dusk. */
export const headlightBeamScale = (glow: number) => Math.max(0, Math.min(1.28, (glow - 0.6) * 1.45));
/** The glow of his time presets from the map's night (0 day .. 1 night): Midday to Night. */
export const glowOfNight = (night: number) => 0.24 + (1.55 - 0.24) * Math.min(1, Math.max(0, night));

/** js/vehicle-lights.js headlightDistance: how far a vehicle `distance` m from the camera ranks for a light from the
 *  pool; those behind or beside the camera (`ahead`: its distance along the camera's forward direction) count as farther. */
export const headlightDistance = (distance: number, ahead: number) => distance + Math.max(0, 5.0 - ahead) * 3.2;

/**
 * The `pool` vehicles of a sample (x, y, ... per `stride`) that rank nearest the eye, written into `out` (indices into
 * the sample, nearest first); a tie keeps the sample's own order, so the same frame picks the same vehicles. Returns
 * how many were written.
 */
export function pickNearest(sample: ArrayLike<number>, n: number, stride: number, eye: { x: number; y: number }, fwd: { x: number; y: number }, out: Int32Array, score: Float32Array, pool = out.length): number {
  const cap = Math.min(pool, out.length, score.length);
  let m = 0;
  for (let i = 0; i < n && cap > 0; i++) {
    const dx = sample[i * stride] - eye.x, dy = sample[i * stride + 1] - eye.y;
    const s = headlightDistance(Math.hypot(dx, dy), dx * fwd.x + dy * fwd.y);
    if (m === cap && s >= score[m - 1]) continue;
    let j = m < cap ? m++ : m - 1;
    while (j > 0 && score[j - 1] > s) { score[j] = score[j - 1]; out[j] = out[j - 1]; j--; }
    score[j] = s; out[j] = i;
  }
  return m;
}

/** createGround.js: the wet ground's roughness is the dry one times this. */
export const WET_ROUGHNESS_SCALE = 0.55;
/** The share of a reflection the asphalt gives back, after createGround.js (reflection x wetness, wetness = 1 -
 *  roughness): the asphalt's dry roughness `dry` scaled towards his 0.55 by the ground's wetness (0 dry .. 1 soaked). */
export const wetMirror = (wetness: number, dry = 0.9) => 1 - dry * (1 + (WET_ROUGHNESS_SCALE - 1) * Math.min(1, Math.max(0, wetness)));

export const BRAKE = {
  /** Seconds ahead on the track the driver is already braking for. */
  look: 1.2,
  /** A slowing under this (m/s over `look`) shows no brake light; `full` more than it shows them fully. */
  from: 0.4,
  full: 1.2,
  /** Under this speed (m/s) the vehicle stands: its brake lights stay on until it pulls away. */
  still: 0.3,
};

/** The speed (m/s) of the track's stretch at tau; -1 outside the track. */
function stretchSpeed(t: ArrayLike<number>, x: ArrayLike<number>, y: ArrayLike<number>, tau: number): number {
  const n = t.length;
  if (n < 2 || tau < t[0] || tau > t[n - 1]) return -1;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid] <= tau) lo = mid; else hi = mid - 1; }
  const k = Math.min(lo, n - 2);
  return Math.hypot(x[k + 1] - x[k], y[k + 1] - y[k]) / Math.max(t[k + 1] - t[k], 1e-9);
}

/** The brake lights of a vehicle at tau, 0..1, from its own track: on while its next stretch is slower than this one
 *  (it is braking into it), and while it stands and does not pull away within `look` seconds. A pure function of tau. */
export function brakeAt(t: ArrayLike<number>, x: ArrayLike<number>, y: ArrayLike<number>, tau: number): number {
  const v0 = stretchSpeed(t, x, y, tau);
  if (v0 < 0) return 0;
  const ahead = stretchSpeed(t, x, y, tau + BRAKE.look), v1 = ahead < 0 ? v0 : ahead;
  if (v0 < BRAKE.still) return v1 < BRAKE.still ? 1 : 0;
  return Math.min(1, Math.max(0, (v0 - v1 - BRAKE.from) / BRAKE.full));
}

const f = (v: number) => v.toFixed(4);

// The road under a pooled vehicle: one quad in the car's own frame (x ahead, y left, the nose at +2.2), 76 x 64 m, so
// the beams (36 m ahead) and the streaks (towards the viewer, any side) fit. uEye is the camera in the layer's metres.
export const ROAD_LIGHT_VERT = /* glsl */ `
attribute float aBrake;
uniform vec3 uEye;
uniform vec2 uRmOrigin;
varying vec2 vCar;
varying vec3 vEye;
varying float vBrake;
varying vec2 vGround;
void main() {
  vec2 p = vec2(4.0, 0.0) + position.xy * vec2(76.0, 64.0);
  vCar = p; vBrake = aBrake;
  // The ground's own metres (core/realism-max.ts groundOrigin): where the asphalt's pools are.
  vGround = (instanceMatrix * vec4(p, 0.0, 1.0)).xy + uRmOrigin;
  // The camera in the car's frame: the instance is a turn about z and a place.
  vec3 e = uEye - instanceMatrix[3].xyz;
  vEye = vec3(dot(e.xy, instanceMatrix[0].xy), dot(e.xy, instanceMatrix[1].xy), e.z);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 0.05, 1.0);
}`;
export const ROAD_LIGHT_FRAG = /* glsl */ `
${REALISM_MAX_GLSL}
uniform vec3 uHead;
uniform vec3 uTail;
uniform float uOn;
uniform float uWet;
uniform float uWetLen;
uniform float uMirror;
uniform float uRmWet;
varying vec2 vGround;
varying vec2 vCar;
varying vec3 vEye;
varying float vBrake;
// One low beam on a flat road, from a lamp at 'side' of the nose.
float beam(vec2 p, float side) {
  vec3 lamp = vec3(${f(2.2 + HEADLIGHTS.noseOffset)}, side * ${f(HEADLIGHTS.half)}, ${f(HEADLIGHTS.height)});
  vec3 v = vec3(p, 0.0) - lamp;
  float r = length(v);
  vec3 axis = normalize(vec3(${f(Math.cos(HEADLIGHTS.pitch))}, side * ${f(HEADLIGHTS.toeOut)}, ${f(-Math.sin(HEADLIGHTS.pitch))}));
  float cone = smoothstep(${f(Math.cos(HEADLIGHTS.angle))}, ${f(Math.cos(HEADLIGHTS.angle * (1 - HEADLIGHTS.penumbra)))}, dot(v / r, axis));
  float cut = clamp(1.0 - pow(r / ${f(HEADLIGHTS.distance)}, 4.0), 0.0, 1.0);
  float lit = cone * cut * cut * (${f(HEADLIGHTS.height)} / r) / max(r * r, 0.01);
  // The frame is not tone mapped: the inverse-square pool is compressed (a square root) so its far end still reads.
  return sqrt(lit * 100.0);
}
// The streak of a pair of lamps (their foot at 'foot', 'h' m up) on the wet road: along the line from the lamps to
// the viewer, from the mirror point on towards the viewer, wider as it runs.
float streak(vec2 p, vec2 foot, float h) {
  vec2 toEye = vEye.xy - foot;
  float D = max(length(toEye), 0.001);
  vec2 d = toEye / D, q = p - foot;
  float along = dot(q, d), across = q.x * d.y - q.y * d.x;
  float mirror = D * h / (h + max(vEye.z, 0.3));
  float run = smoothstep(mirror * 0.35 - 0.4, mirror, along) * exp(-max(0.0, along - mirror) / (0.4 * uWetLen)) * step(along, D);
  float w = 0.75 + 0.03 * max(0.0, along);
  return run * exp(-(across * across) / (w * w));
}
void main() {
  vec3 c = uHead * (beam(vCar, 1.0) + beam(vCar, -1.0)) * 0.55;
  // The tail lights' glow on the road behind; fuller and wider while braking.
  vec2 b = vCar - vec2(-3.4, 0.0);
  c += uTail * exp(-dot(b, b) / (2.2 + 2.6 * vBrake)) * (0.10 + 0.42 * vBrake);
  if (uWet > 0.0) {
    // How grazing the view of this point is (core/wet-streets.ts wetStrength): a quarter from above, all of it low.
    float g = 1.0 - clamp(vEye.z / max(length(vec3(vCar, 0.0) - vEye), 0.001), 0.0, 1.0);
    // After createGround.js: the reflection times the wetness, 1 - roughness; the roughness is the asphalt's own here
    // (dry 0.9, a film 0.68, a damp stain 0.4, a pool 0.1), scaled by his 0.55 where it is wet at all.
    vec3 wm = rmWetMasks(rmPuddleField(vGround), uRmWet, 0.0);
    float rough = rmWetRough(0.9, wm) * mix(1.0, ${f(WET_ROUGHNESS_SCALE)}, max(wm.y, max(wm.x, wm.z)));
    float k = uWet * uMirror * (1.0 - rough) * 1.6 * (0.25 + 0.75 * g * g);
    vec2 toEye = normalize(vEye.xy + vec2(1e-4, 0.0));
    // The headlights are seen from ahead of the car, the tail lights from behind it.
    c += uHead * streak(vCar, vec2(2.2, 0.0), ${f(HEADLIGHTS.height)}) * smoothstep(0.0, 0.5, toEye.x) * k * 0.7;
    c += uTail * streak(vCar, vec2(-2.2, 0.0), 0.8) * smoothstep(0.0, 0.5, -toEye.x) * k * (0.30 + 0.70 * vBrake);
  }
  c *= uOn;
  if (max(c.r, max(c.g, c.b)) < 0.004) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

// The lamps themselves, seen from the street: two upright faces per pooled vehicle, just off its nose and its tail
// (position.x < 0: the tail; the face spans y and z in metres). The tail lamps glow dimly and light up while braking,
// with the third brake light under the rear window.
export const LAMP_VERT = /* glsl */ `
attribute float aBrake;
varying vec2 vFace;
varying float vRear;
varying float vBrake;
void main() {
  vFace = position.yz; vRear = step(position.x, 0.0); vBrake = aBrake;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
export const LAMP_FRAG = /* glsl */ `
uniform vec3 uHead;
uniform vec3 uTail;
uniform float uOn;
varying vec2 vFace;
varying float vRear;
varying float vBrake;
float spot(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
void main() {
  float pair = spot(vFace, vec2(0.62, 0.72), vec2(0.17, 0.10)) + spot(vFace, vec2(-0.62, 0.72), vec2(0.17, 0.10));
  float halo = spot(vFace, vec2(0.62, 0.72), vec2(0.42, 0.30)) + spot(vFace, vec2(-0.62, 0.72), vec2(0.42, 0.30));
  float third = spot(vFace, vec2(0.0, 1.12), vec2(0.22, 0.035));
  vec3 rear = uTail * (pair * (0.45 + 0.85 * vBrake) + halo * 0.35 * vBrake + third * vBrake);
  vec3 front = uHead * (pair + halo * 0.22);
  vec3 c = mix(front, rear, vRear) * uOn;
  if (max(c.r, max(c.g, c.b)) < 0.004) discard;
  gl_FragColor = vec4(c, 0.0);
}`;

/** The two upright faces of LAMP_VERT as positions and indices (metres in the car's frame): 2.6 m wide, 0.3 to 1.35 m up. */
export function lampFaces(): { positions: Float32Array; index: Uint16Array } {
  const face = (x: number) => [x, -1.3, 0.3, x, 1.3, 0.3, x, 1.3, 1.35, x, -1.3, 1.35];
  return { positions: Float32Array.from([...face(2.24), ...face(-2.24)]), index: Uint16Array.from([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]) };
}

// ---- the conflicts' ring: one pulse on the asphalt, about the junction ----

/** The ring `k` (0..1) into its pulse: its radius and the half width of its band, in metres; null outside the pulse.
 *  It runs out from the junction to `radius` and thins to nothing: opaque all the way, it ends by its width. */
export function ringAt(k: number, radius: number): { r: number; half: number } | null {
  if (!(k > 0 && k < 1)) return null;
  const out = 1 - (1 - k) ** 3;
  return { r: radius * (0.2 + 0.8 * out), half: Math.max(0, 0.9 * (1 - k) ** 0.6 * Math.min(1, k / 0.12)) };
}
export const RING_VERT = /* glsl */ `
uniform float uOuter;
varying vec2 vAt;
void main() {
  vAt = position.xy * 2.0 * uOuter;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * 2.0 * uOuter, position.z, 1.0);
}`;
export const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uR;
uniform float uHalf;
varying vec2 vAt;
void main() {
  if (abs(length(vAt) - uR) > uHalf) discard;
  gl_FragColor = vec4(uColor, 1.0);
}`;
