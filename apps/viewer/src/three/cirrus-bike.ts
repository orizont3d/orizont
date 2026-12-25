// "Cirrus": an original electric concept motorcycle, procedural, no model file and no licence. A
// monocoque body (an extruded side profile tapered to the tail), two hubless wheels (a fixed band, a lit ring split in 12
// ticks like a graphic scale, the tyre turning round it), a single-sided rear arm on the left and a cantilever front arm
// on the right, a low-poly rider with a cyan visor, one cyan line along the body's top and an orange tail bar. Palette
// #1B2430 / #22D3EE / #FF8A3D. Faces +y, x right, ground z = 0, metres. The lights are on the bloom layer.
// Everything that moves is a function of the distance ridden (`setDistance`), never of the frame before.
// Stage 3: the ring is one torus whose 12 ticks are drawn in the shader (soft edges, a dim ring between them),
// with a painted glow annulus inside the wheel; the tail bar has a painted halo; the dark surfaces get a rim light from
// the camera's side (`setCamera`); the trail is additive light that fades and narrows (`cirrusTrailMesh`). The painted
// glows are NOT on the bloom layer (one or the other, never both at full: the usual rule for baked light and bloom).
// Stage 4: the spine's light breathes on the export's clock (`setTime`); one ground quad under the machine
// carries the painted light on the road (a cyan pool under each wheel, the headlight's warm cone ahead by night,
// `setNight`), kept flat through a bend (`setLean`); the trail is a camera-facing ribbon at the tail bar's height.
// Stage 5: one
// continuous lofted shell from the nose over both wheels (rounded-rectangle sections, glossy on top, matte armour on the
// flanks with panel seams), closed disc wheels with wide block-tread tyres, a metal rim lip and a large segmented cyan
// circle on each face plus a thin line on the tyre's edge, curved light lines following the shell (the spine over the
// tank and one on each flank down towards the motor and up over the rear wheel), two amber eyes, a reflected sky (a
// gradient in the shader, no HDRI) with a clear coat's Fresnel, a contact shadow on the ground quad, a rider low in a
// black armoured suit and a closed full-face helmet, smoked glass, and the trail as a thin tall wall of light. By day
// every light is scaled down under the bloom threshold (`setNight`), by golden hour and night it comes on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOOM_LAYER } from './bloom-layer';
import { CIRRUS, rotorAngle, tyreProfile, wheelAngle } from '../core/cirrus';
import { TRAIL, trailRibbon } from '../core/cirrus-pose';
import type { BikeModel } from './bike-model';

const C = CIRRUS;

/** A light that ignores the scene's lights and the tone mapping, as the colour times its multiplier (linear). */
function glow(hex: string, k: number, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false, side });
}
const onBloom = <T extends THREE.Object3D>(o: T): T => { o.layers.enable(BLOOM_LAYER); return o; };

// The lit ring: TorusGeometry's uv.x runs once round the ring, so cos(2 pi x ticks x u) is +1 on a tick's middle and
// -1 between two; the smoothstep makes soft edges without derivatives (no seam at u = 0). Between the ticks a dim ring
// (uDim of the full colour) keeps the circle readable without blooming (its luminance stays under the threshold).
// Stage 5: the ticks are long segments with short gaps (a large broken circle, read as a whole one from afar), and a
// vertex attribute `aSolid` (1) marks the thin unbroken line on the tyre's edge merged into the same mesh.
const RING_VERT = /* glsl */ `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_SOLID_VERT = /* glsl */ `attribute float aSolid; varying vec2 vU; varying float vSolid; void main() { vU = uv; vSolid = aSolid; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uTicks; uniform float uDim; varying vec2 vU; varying float vSolid;
void main() {
  float tick = max(smoothstep(-0.8, -0.6, cos(6.28318530718 * uTicks * vU.x)), vSolid);
  gl_FragColor = vec4(uColor * mix(uDim, 1.0, tick), 1.0);
  #include <colorspace_fragment>
}`;
// The painted glow inside the wheel: an annulus in the wheel's plane (object space x, y before the rotation), a
// Gaussian round the ring's radius plus a softer tail inward (the light fills the empty hub), the ticks softened to a
// pulse (0.45..1) so the glow turns with the wheel but stays a ring. Additive, no depth write: light, not a disc.
const GLOW_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uTicks; uniform float uR; uniform float uR0; varying vec2 vP;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x);
  float d = r - uR;
  float ring = exp(-d * d / (2.0 * 0.018 * 0.018));
  float inward = (1.0 - smoothstep(uR0, uR, r)) * 0.35 * smoothstep(uR0 - 0.02, uR0 + 0.03, r);
  float tick = smoothstep(-0.3, 0.3, cos(uTicks * a));
  float k = (ring + inward) * mix(0.45, 1.0, tick);
  gl_FragColor = vec4(uColor * k, 1.0);
  #include <colorspace_fragment>
}`;
const GLOW_VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Stage 5: the wheel's glow lies on its two faces (the y-z plane, the wheel's axis x).
const GLOW_WHEEL_VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.yz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The spine's pulse (stage 4): TubeGeometry's uv.x runs along the tube, so a cosine in (u - t / period) is a wave that
// travels from the nose to the tail, one wavelength over the spine, one wave every `period` seconds; the light
// breathes between uLow and 1 of its colour (uPulse 0 holds it at 1: reduced motion). The clock is a uniform the layer
// sets from anim-clock.
const PULSE_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uLow; uniform float uTime; uniform float uPeriod; uniform float uPulse; varying vec2 vU;
void main() {
  float wave = 0.5 + 0.5 * cos(6.28318530718 * (vU.x - uTime / uPeriod));
  float k = mix(uLow, 1.0, mix(1.0, wave, uPulse));
  gl_FragColor = vec4(uColor * k, 1.0);
  #include <colorspace_fragment>
}`;
// The light on the road (stage 4), one quad on the ground in the machine's frame (object space x across, y forward): a
// cyan Gaussian pool under each wheel (the rings' light on the asphalt, read from any side), and the headlight's cone
// from the nose forward, narrow at the lamp and wide ahead, fading as (1 - t)^2, scaled by the night. Additive. Stage
// 5: the same quad carries the contact shadow: a rounded rectangle's signed distance under the machine, soft from
// inside to 0.3 m out, and a darker ellipse under each tyre (after slop-newyork tsl-materials.js B6, MIT, in GLSL
// here); the light goes out as rgb and the shadow as alpha, blended One / OneMinusSrcAlpha: the road is darkened by
// the shadow and lit by the pools in one pass.
const GROUND_FRAG = /* glsl */ `uniform vec3 uCyan; uniform vec3 uWarm; uniform float uNight; uniform vec2 uWheelY; uniform vec2 uPoolR; uniform float uNose; uniform float uLen; uniform vec2 uHalf; uniform float uLit; uniform float uShadow; uniform vec2 uShadowHalf; uniform float uShadowR; varying vec2 vP;
float sdRoundBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  float d = sdRoundBox(vP, uShadowHalf, uShadowR);
  vec2 c0 = vec2(vP.x / 0.09, (vP.y - uWheelY.x) / 0.2), c1 = vec2(vP.x / 0.08, (vP.y - uWheelY.y) / 0.18);
  float sh = 0.7 * (1.0 - smoothstep(-0.1, 0.3, d)) + 0.5 * (exp(-dot(c0, c0)) + exp(-dot(c1, c1)));
  vec2 q0 = vec2(vP.x / uPoolR.x, (vP.y - uWheelY.x) / uPoolR.y), q1 = vec2(vP.x / uPoolR.x, (vP.y - uWheelY.y) / uPoolR.y);
  float pools = exp(-0.5 * dot(q0, q0)) + exp(-0.5 * dot(q1, q1));
  float t = clamp((vP.y - uNose) / uLen, 0.0, 1.0);
  float s = vP.x / mix(uHalf.x, uHalf.y, t);
  float beam = (1.0 - t) * (1.0 - t) * exp(-3.0 * s * s) * smoothstep(0.0, 0.06, t) * step(vP.y, uNose + uLen);
  gl_FragColor = vec4(uCyan * (pools * uLit) + uWarm * (beam * uNight), clamp(uShadow * sh, 0.0, 0.85));
  #include <colorspace_fragment>
}`;
// The tail bar's painted halo: a quad behind the bar, a Gaussian in uv round its middle, wider than tall. Additive.
// Stage 5: one mesh, two quads (the tail's orange halo and the amber eyes' halo at the nose), the colour per vertex.
const HALO_VERT = /* glsl */ `attribute vec3 aColor; varying vec2 vU; varying vec3 vC; void main() { vU = uv; vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HALO_FRAG = /* glsl */ `uniform float uLit; varying vec2 vU; varying vec3 vC;
void main() {
  vec2 q = (vU - 0.5) * vec2(2.2, 3.2);
  float k = exp(-dot(q, q));
  gl_FragColor = vec4(vC * (k * uLit), 1.0);
  #include <colorspace_fragment>
}`;
// The trail, stage 5: a thin tall WALL of light. The ribbon's points (the tail bar's, leaning, core/cirrus-pose.ts) are
// the wall's top edge; each pair's second vertex (side -1) drops to the road, uH under it, and the first (side +1)
// rises uTop over it: a vertical panel along the path (the light-cycle wall, a generic SF trait, drawn our own way).
// Along (0 tail, 1 head) raised to uFade for the fade; across, a translucent body under a brighter top edge, soft at
// the road. Additive, both sides; scaled by the day (uLit). Stage 4 faced the camera (after spite's MeshLine, MIT).
const TRAIL_VERT = /* glsl */ `attribute float aAlong; attribute float aSide; uniform float uH; uniform float uTop; varying float vA; varying float vS;
void main() {
  vA = aAlong; vS = aSide;
  vec3 p = position;
  p.z = aSide > 0.0 ? position.z + uTop : position.z - uH + 0.01;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const TRAIL_FRAG = /* glsl */ `uniform vec3 uColor; uniform float uOpacity; uniform float uFade; uniform float uLit; varying float vA; varying float vS;
void main() {
  float v = 0.5 + 0.5 * vS;
  float edge = exp(-pow((1.0 - v) / 0.07, 2.0));
  float k = pow(vA, uFade) * (0.3 + 0.7 * edge) * smoothstep(0.0, 0.1, v) * uOpacity * uLit;
  gl_FragColor = vec4(uColor * k, 1.0);
  #include <colorspace_fragment>
}`;

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;

/** Stage 5: what every surface material of one Cirrus shares: the eye in the layer's metres (a MapLibre custom layer's
 *  view matrix is the identity, so three's own cameraPosition would point at the vehicle, not the eye), the sky it
 *  reflects (zenith, horizon, ground: colours that follow the night in `setNight`), the sun's direction (the layer's
 *  directional light) and how much day it is (the sun's glint on the clear coat), the rim light's colour. */
interface Shared {
  uCam: { value: THREE.Vector3 }; uSkyZ: { value: THREE.Color }; uSkyH: { value: THREE.Color }; uSkyG: { value: THREE.Color };
  uSun: { value: THREE.Vector3 }; uDay: { value: number }; uRimColor: { value: THREE.Color }; uRim: { value: number }; uRimPower: { value: number };
}
interface PaintOpts { key: string; coat: number; gloss?: boolean; seams?: boolean; tread?: number; matteRoughness?: number }

const PAINT_PARS = /* glsl */ `uniform vec3 uCam; uniform vec3 uRimColor; uniform float uRim; uniform float uRimPower;
uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uSkyG; uniform vec3 uSun; uniform float uDay;
uniform float uCoat; uniform float uEnv; uniform float uMatteR; uniform float uTread;
varying vec3 vWorld; varying vec3 vObj;
#ifdef CIRRUS_GLOSS
varying float vGloss;
#endif
vec3 cirrusSky(vec3 d) { return d.z >= 0.0 ? mix(uSkyH, uSkyZ, smoothstep(0.0, 0.6, d.z)) : mix(uSkyH, uSkyG, smoothstep(0.0, 0.2, -d.z)); }
`;
// Before the lights: the gloss mask (glossy shell on top, matte armour on the flanks), the panel seams, the tread.
const PAINT_SURFACE = /* glsl */ `#include <roughnessmap_fragment>
  float cGloss = 1.0;
  #ifdef CIRRUS_GLOSS
  cGloss = vGloss;
  roughnessFactor = mix(uMatteR, roughnessFactor, cGloss);
  #endif
  #ifdef CIRRUS_SEAMS
  {
    float dy = min(min(abs(vObj.y + 0.62), abs(vObj.y + 0.02)), abs(vObj.y - 0.55));
    float dz = abs(vObj.z - 0.62) + step(abs(vObj.x), 0.1);
    diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(0.003, 0.009, min(dy, dz)));
  }
  #endif
  #ifdef CIRRUS_TREAD
  {
    float r = length(vObj.yz), ang = atan(vObj.z, vObj.y);
    float on = smoothstep(uTread - 0.03, uTread - 0.015, r);
    float cell = fract(ang * 5.7295779 + (vObj.x > 0.0 ? 0.5 : 0.0));
    float groove = max(step(cell, 0.28), step(abs(vObj.x), 0.012)) * on;
    diffuseColor.rgb *= mix(1.0, 0.4, groove);
    roughnessFactor = mix(roughnessFactor, 1.0, groove);
  }
  #endif`;
// The rim light (stage 3): 1 - dot(toCamera, normal), raised, a pale cool edge (after
// fake-glow-material, MIT).
const PAINT_RIM = /* glsl */ `#include <emissivemap_fragment>
  float rimF = pow(1.0 - saturate(dot(normalize(uCam - vWorld), normal)), uRimPower);
  totalEmissiveRadiance += uRimColor * (uRim * rimF);`;
// After the lights: the reflected sky. The view reflected on the normal reads the gradient (sharp for a clear coat,
// towards the sky's average with the roughness); a Schlick Fresnel (0.04 head-on, 1 at grazing) weighs the clear coat
// over the base, as three's own clear coat does (meshphysical.glsl: outgoing x (1 - coat Fcc) + coat specular); a metal
// reflects the sky tinted by its colour; the sun's glint on the coat by day. An imitation of an environment map, no
// HDRI, no PMREM pass in the map's context.
const PAINT_ENV = /* glsl */ `{
    vec3 V = normalize(uCam - vWorld);
    vec3 env = cirrusSky(reflect(-V, normal));
    vec3 envBlur = mix(env, mix(uSkyH, uSkyZ, 0.4), roughnessFactor);
    float Fc = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, V)), 5.0);
    vec3 spec = mix(vec3(Fc) * (1.0 - roughnessFactor), diffuseColor.rgb, metalnessFactor);
    float coat = uCoat * cGloss;
    outgoingLight = outgoingLight * (1.0 - coat * Fc) + envBlur * spec * uEnv + env * (coat * Fc);
    outgoingLight += vec3(1.0, 0.96, 0.9) * (coat * uDay * 1.5 * pow(saturate(dot(normal, normalize(uSun + V))), 300.0));
  }
  #include <opaque_fragment>`;

/** A lit surface of the Cirrus (stage 5, replaces stage 3's `rimmed`): three's standard material for the scene's
 *  lights, plus in its shader the rim light, the reflected sky with a clear coat's Fresnel and, as asked, the gloss mask
 *  (attribute aGloss), the panel seams or the tyre's block tread (object space, so the blocks turn with the wheel). */
function paint(mat: THREE.MeshStandardMaterial, u: Shared, o: PaintOpts): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uCoat: { value: o.coat }, uEnv: { value: C.sky.env }, uMatteR: { value: o.matteRoughness ?? 0.75 }, uTread: { value: o.tread ?? 0 } });
    const defs = (o.gloss ? '#define CIRRUS_GLOSS\n' : '') + (o.seams ? '#define CIRRUS_SEAMS\n' : '') + (o.tread ? '#define CIRRUS_TREAD\n' : '');
    sh.vertexShader = defs + 'varying vec3 vWorld; varying vec3 vObj;\n#ifdef CIRRUS_GLOSS\nattribute float aGloss; varying float vGloss;\n#endif\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vObj = transformed;
  #ifdef CIRRUS_GLOSS
  vGloss = aGloss;
  #endif`);
    sh.fragmentShader = defs + PAINT_PARS + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', PAINT_SURFACE)
      .replace('#include <emissivemap_fragment>', PAINT_RIM)
      .replace('#include <opaque_fragment>', PAINT_ENV);
  };
  mat.customProgramCacheKey = () => `cirrus-paint-${o.key}`;
  return mat;
}

// The shell (stage 5): one lofted surface from the tail to the nose. Keys along y (forward): the top line, the bottom
// line and the half width; both ends close to a point. Over each wheel the bottom stays at ~0.52 m, so the shell
// closes over the wheel's top like a fairing and a big rear fender; between them it drops to the belly (0.20 m).
const SHELL: [number, number, number, number][] = [
  [-1.24, 0.70, 0.70, 0.0], [-1.18, 0.79, 0.56, 0.08], [-1.02, 0.84, 0.50, 0.13], [-0.73, 0.85, 0.52, 0.15],
  [-0.45, 0.81, 0.40, 0.155], [-0.20, 0.85, 0.24, 0.17], [0.15, 0.98, 0.20, 0.20], [0.45, 0.96, 0.36, 0.18],
  [0.73, 0.86, 0.52, 0.155], [0.98, 0.76, 0.52, 0.12], [1.12, 0.67, 0.55, 0.06], [1.17, 0.61, 0.61, 0.0],
];
// The flank lines' path (stage 5): the section angle along y, nose to tail: high on the nose, down to the motor's
// height behind the tank, back up along the rear fender to the tail.
const FLANK: [number, number][] = [[1.04, 0.3], [0.75, 0.05], [0.4, -0.35], [0.05, -0.7], [-0.25, -0.55], [-0.5, -0.1], [-0.8, 0.12], [-1.1, 0.25]];
const SE_N = 2.8; // the sections' superellipse exponent: a rounded rectangle, between a tube (2) and a box
const se = (c: number) => Math.sign(c) * Math.abs(c) ** (2 / SE_N);
interface Section { y: number; top: number; bot: number; hw: number }
const shellA = new THREE.CatmullRomCurve3(SHELL.map(([y, t, b]) => new THREE.Vector3(y, t, b)));
const shellB = new THREE.CatmullRomCurve3(SHELL.map(([y, , , w]) => new THREE.Vector3(y, w, 0)));
function sectionAtU(u: number): Section {
  const a = shellA.getPoint(u), b = shellB.getPoint(u);
  return { y: a.x, top: a.y, bot: Math.min(a.z, a.y), hw: Math.max(0, b.y) };
}
const SECTIONS = Array.from({ length: 401 }, (_, i) => sectionAtU(i / 400));
/** The shell's section at `y` (interpolated in a dense table of the loft's own curves). */
export function shellAt(y: number): Section {
  const T = SECTIONS;
  if (y <= T[0].y) return T[0];
  for (let i = 1; i < T.length; i++) if (T[i].y >= y) {
    const a = T[i - 1], b = T[i], k = (y - a.y) / (b.y - a.y || 1);
    return { y, top: a.top + (b.top - a.top) * k, bot: a.bot + (b.bot - a.bot) * k, hw: a.hw + (b.hw - a.hw) * k };
  }
  return T[T.length - 1];
}
/** A point on the section at angle `th` (-pi/2 the bottom, 0 the right flank, pi/2 the top), `off` m proud of it. */
function onShell(s: Section, th: number, off = 0, side = 1): THREE.Vector3 {
  const mid = (s.top + s.bot) / 2, hh = (s.top - s.bot) / 2;
  return new THREE.Vector3(side * (s.hw + off) * se(Math.cos(th)), s.y, mid + (hh + off) * se(Math.sin(th)));
}
function shellGeometry(): THREE.BufferGeometry {
  const S = 32, M = 20;
  const pos: number[] = [], gloss: number[] = [], idx: number[] = [];
  for (let i = 0; i < S; i++) {
    const s = sectionAtU(i / (S - 1));
    for (let j = 0; j < M; j++) {
      const th = -Math.PI / 2 + (2 * Math.PI * j) / M;
      const p = onShell(s, th);
      pos.push(p.x, p.y, p.z);
      gloss.push(THREE.MathUtils.smoothstep(Math.sin(th), 0.15, 0.5)); // the top glossy, the flanks matte
    }
  }
  for (let i = 0; i < S - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + ((j + 1) % M), d = (i + 1) * M + j;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aGloss', new THREE.Float32BufferAttribute(gloss, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Outward normals: the top of the middle section must face up, or the winding is turned.
  const top = Math.floor(S / 2) * M + M / 2;
  if ((g.attributes.normal as THREE.BufferAttribute).getZ(top) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    g.setIndex(idx); g.computeVertexNormals();
  }
  g.computeBoundingBox();
  return g;
}

/** A surface of revolution round the x axis (a wheel), from polylines of (radius, x) each with its material group;
 *  the parts are separate rows, so the edge between two materials is a crease. Closed round (no seam column). */
function lathe(parts: { g: number; pts: [number, number][] }[], segs: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const geo = new THREE.BufferGeometry();
  let base = 0;
  for (const part of parts) {
    const start = idx.length;
    for (const [r, x] of part.pts) for (let i = 0; i < segs; i++) { const a = (2 * Math.PI * i) / segs; pos.push(x, r * Math.cos(a), r * Math.sin(a)); }
    for (let j = 0; j < part.pts.length - 1; j++) for (let i = 0; i < segs; i++) {
      const a = base + j * segs + i, b = base + j * segs + ((i + 1) % segs), c = base + (j + 1) * segs + ((i + 1) % segs), d = base + (j + 1) * segs + i;
      idx.push(a, b, c, a, c, d);
    }
    geo.addGroup(start, idx.length - start, part.g);
    base += part.pts.length * segs;
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
/** A closed disc wheel (stage 5): a wide tyre with a rounded block-tread crown (material 0), a metal rim lip and hub
 *  (material 1) and a dark cover over each face (material 2), `w` the tyre's half width, `t` its radial depth. */
function wheelGeometry(w: number, t: number): THREE.BufferGeometry {
  const R = C.R, lip = R - t - C.rimLip, face = w * 0.62;
  const tyre = tyreProfile(w, t, R); // core/cirrus.ts, shared with tyreLift
  return lathe([
    { g: 0, pts: tyre },
    { g: 1, pts: [[lip, -face], [R - t, -w * 0.8]] }, { g: 1, pts: [[R - t, w * 0.8], [lip, face]] },
    { g: 2, pts: [[0.06, -face], [lip, -face]] }, { g: 2, pts: [[lip, face], [0.06, face]] },
    { g: 1, pts: [[0, -face - 0.012], [0.06, -face]] }, { g: 1, pts: [[0.06, face], [0, face + 0.012]] },
  ], 32);
}
/** A torus round the x axis at `x`, with `aSolid` (1 an unbroken line, 0 the segmented circle). */
function ringAt(r: number, tube: number, x: number, solid: number, tubular = 40): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 3, tubular).rotateY(Math.PI / 2).translate(x, 0, 0);
  g.setAttribute('aSolid', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(solid), 1));
  return g;
}

/** A flat plate in the y-z plane through `pts`, `thick` metres across x, centred on x = `x` (an arm). */
function plate(pts: [number, number][], thick: number, x: number, mat: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (const q of pts.slice(1)) s.lineTo(q[0], q[1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i) - thick / 2 + x, p.getX(i), p.getY(i));
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

type P = [number, number, number];
/** A capsule from a to b (a limb of the suit), as geometry to merge. */
function capsule(a: P, b: P, r: number): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const g = new THREE.CapsuleGeometry(r, va.distanceTo(vb), 2, 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

export interface CirrusModel extends BikeModel {
  /** Metres ridden on the track: sets the wheels, the lit ticks and the rotor (the pure function of the distance). */
  setDistance(d: number): void;
  /** The camera in the layer's metres (x east, y north, z up, the vehicle at the origin): the rim light's side. */
  setCamera(x: number, y: number, z: number): void;
  /** The light meshes on the bloom layer. */
  lights: THREE.Object3D[];
  /** The painted glows (additive, not on the bloom layer): the wheels' annuli, the tail's halo, the light on the road. */
  glows: THREE.Object3D[];
  /** Stage 4: the export's clock in seconds for the spine's pulse; `pulse` 0 holds the line still (reduced motion). */
  setTime(seconds: number, pulse: number): void;
  /** Stage 4: the machine's bank in radians (+ right): the light on the road stays flat on it. */
  setLean(rollRad: number): void;
  /** Stage 4: how dark it is (0 day, 1 night): the headlight's cone on the road comes on with it. */
  setNight(night: number): void;
  /** The eye in the layer's metres (the uniform `setCamera` fills), shared with the trail's ribbon. */
  camera: { value: THREE.Vector3 };
  /** Stage 5: the lights' level (`litAt` of the night), shared with the trail's wall. */
  lit: { value: number };
}

export function buildCirrus(): CirrusModel {
  const group = new THREE.Group();
  const cam = { value: new THREE.Vector3(0, -30, 10) };
  const lit = { value: 1 };
  const u: Shared = {
    uCam: cam, uSkyZ: { value: new THREE.Color(C.sky.dayZ) }, uSkyH: { value: new THREE.Color(C.sky.dayH) }, uSkyG: { value: new THREE.Color(C.sky.dayG) },
    uSun: { value: new THREE.Vector3(30, 20, 60).normalize() }, uDay: { value: 1 },
    uRimColor: { value: new THREE.Color(C.rim.color) }, uRim: { value: C.rim.strength }, uRimPower: { value: C.rim.power },
  };
  // Stage 5 materials: the shell (glossy top with a clear coat, matte armour flanks with seams), the wheel covers and
  // the helmet (painted), the suit (matte, a little sheen), the tyres (rubber, block tread), brushed metal, smoked glass.
  const body = paint(new THREE.MeshStandardMaterial({ color: C.color.body, roughness: 0.28, metalness: 0.15 }), u, { key: 'shell', coat: C.sky.coat, gloss: true, seams: true, matteRoughness: 0.72 });
  const cover = paint(new THREE.MeshStandardMaterial({ color: C.color.body, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }), u, { key: 'cover', coat: 0.25 });
  const helmetMat = paint(new THREE.MeshStandardMaterial({ color: C.color.body, roughness: 0.25, metalness: 0.1 }), u, { key: 'helmet', coat: 1 });
  const riderMat = paint(new THREE.MeshStandardMaterial({ color: C.color.rider, roughness: 0.7, metalness: 0.05 }), u, { key: 'suit', coat: 0.12 });
  const tyreMat = paint(new THREE.MeshStandardMaterial({ color: C.color.tyre, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), u, { key: 'tyre', coat: 0, tread: C.R });
  const metal = paint(new THREE.MeshStandardMaterial({ color: C.color.metal, roughness: 0.3, metalness: 1, side: THREE.DoubleSide }), u, { key: 'metal', coat: 0 });
  const glass = paint(new THREE.MeshStandardMaterial({ color: C.color.glass, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.88, side: THREE.DoubleSide }), u, { key: 'glass', coat: 1 });
  const lights: THREE.Object3D[] = [];
  const glows: THREE.Object3D[] = [];
  const cyan = new THREE.Color(C.color.cyan), orange = new THREE.Color(C.color.orange), amber = new THREE.Color(C.color.eye);

  // The shell: one continuous lofted surface from the nose over both wheels.
  const bg = shellGeometry();
  const bodyMesh = new THREE.Mesh(bg, body);
  group.add(bodyMesh);
  const box = bg.boundingBox!;

  // Wheels: a closed disc wheel (tyre, rim lip, covers, hub) in one mesh, the lights in another (the large segmented
  // circle on each face and a thin unbroken line on each tyre edge), the painted glow on each face; all turn together.
  const wy = C.wheelbase / 2;
  const ringMat = new THREE.ShaderMaterial({ vertexShader: RING_SOLID_VERT, fragmentShader: RING_FRAG, uniforms: { uColor: { value: cyan.clone().multiplyScalar(C.emissive.ring) }, uTicks: { value: C.ticks }, uDim: { value: C.emissive.ringDim } } });
  const glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_WHEEL_VERT, fragmentShader: GLOW_FRAG, uniforms: { uColor: { value: cyan.clone().multiplyScalar(C.emissive.glow) }, uTicks: { value: C.ticks }, uR: { value: C.ringR }, uR0: { value: C.glowR0 } }, ...additive });
  const faceOf = (i: number) => (i === 0 ? C.tyreWR : C.tyreWF) * 0.62;
  const wheels = [-wy, wy].map((y, i) => {
    const t = i === 0 ? C.tyreR : C.tyreF, w = i === 0 ? C.tyreWR : C.tyreWF, face = faceOf(i);
    const wg = new THREE.Group();
    wg.add(new THREE.Mesh(wheelGeometry(w, t), [tyreMat, metal, cover]));
    const ringGeo = mergeGeometries([ringAt(C.ringR, C.ringT, -face - 0.004, 0), ringAt(C.ringR, C.ringT, face + 0.004, 0), ringAt(C.R - t * 0.5, 0.004, -w - 0.001, 1, 48), ringAt(C.R - t * 0.5, 0.004, w + 0.001, 1, 48)])!;
    const ring = onBloom(new THREE.Mesh(ringGeo, ringMat));
    lights.push(ring); wg.add(ring);
    const disc = (x: number) => new THREE.RingGeometry(C.glowR0, C.glowR1, 40, 1).rotateY(Math.PI / 2).translate(x, 0, 0);
    const glowDisc = new THREE.Mesh(mergeGeometries([disc(-face - 0.006), disc(face + 0.006)])!, glowMat);
    glowDisc.renderOrder = 2;
    glows.push(glowDisc); wg.add(glowDisc);
    wg.position.set(0, y, C.R);
    group.add(wg);
    return wg;
  });

  // The rear arm, single-sided on the left, from under the shell to the rear hub; the front arm on the right. Metal.
  group.add(plate([[-0.30, 0.46], [-0.50, 0.50], [-wy - 0.03, C.R + 0.035], [-wy + 0.05, C.R - 0.03], [-0.25, 0.34]], 0.02, -(C.tyreWR + 0.014), metal));
  group.add(plate([[0.50, 0.42], [0.62, 0.52], [wy + 0.03, C.R + 0.035], [wy - 0.05, C.R - 0.03], [0.62, 0.36]], 0.02, C.tyreWF + 0.014, metal));

  // The rotor on the rear wheel's left cover: three metal blades that turn slower than the wheel.
  const cranks = new THREE.Group();
  cranks.position.set(0, -wy, C.R);
  for (let k = 0; k < 3; k++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.08), metal);
    bar.position.set(-faceOf(0) - 0.006, 0, 0.1);
    const holder = new THREE.Group();
    holder.rotation.x = (k * 2 * Math.PI) / 3;
    holder.add(bar);
    cranks.add(holder);
  }
  group.add(cranks);

  // The light lines, one mesh: the spine over the tank and the tail, and one curved line on each flank, from the nose
  // down towards the motor and up along the rear fender (lines that follow the shell, not straight).
  const spinePts = [0.98, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8, -1.1].map((y) => new THREE.Vector3(0, y, shellAt(y).top + 0.008));
  const flankTh = new THREE.CatmullRomCurve3(FLANK.map(([y, th]) => new THREE.Vector3(y, th, 0)));
  const flank = (side: number) => new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, k) => { const q = flankTh.getPoint(k / 23); return onShell(shellAt(q.x), q.y, 0.006, side); }));
  const linesGeo = mergeGeometries([
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 36, 0.009, 3),
    new THREE.TubeGeometry(flank(-1), 48, 0.007, 3), new THREE.TubeGeometry(flank(1), 48, 0.007, 3),
  ])!;
  const spineMat = new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: PULSE_FRAG, uniforms: { uColor: { value: cyan.clone().multiplyScalar(C.emissive.spine) }, uLow: { value: C.pulse.low / C.emissive.spine }, uTime: { value: 0 }, uPeriod: { value: C.pulse.period }, uPulse: { value: 0 } } });
  const spine = onBloom(new THREE.Mesh(linesGeo, spineMat));
  group.add(spine); lights.push(spine);
  // The headlights: two amber eyes on the nose, facing forward and a little out.
  const eyeMat = glow(C.color.eye, C.emissive.eye, THREE.DoubleSide);
  const eyes = [-1, 1].map((s) => {
    const p = onShell(shellAt(1.02), 0.25, 0.004, s);
    const eye = onBloom(new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), eyeMat));
    eye.scale.set(1.5, 0.8, 1);
    eye.position.copy(p); eye.lookAt(p.clone().add(new THREE.Vector3(s * 0.5, 1, 0.1)));
    group.add(eye); lights.push(eye);
    return eye;
  });
  // The tail bar: orange, across the tip of the tail (wider than the closing shell there, a light across its end).
  const tailMat = glow(C.color.orange, C.emissive.tail);
  const tail = onBloom(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.025), tailMat));
  tail.position.set(0, box.min.y + 0.012, 0.71);
  group.add(tail); lights.push(tail);
  // The painted halos, one mesh: the tail's (orange, behind the bar) and the eyes' (amber, before the nose).
  const quad = (w: number, h: number, m: THREE.Matrix4, c: THREE.Color) => {
    const g = new THREE.PlaneGeometry(w, h).applyMatrix4(m);
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  const rx = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const haloGeo = mergeGeometries([
    quad(0.6, 0.3, new THREE.Matrix4().makeTranslation(0, box.min.y - 0.012, 0.71).multiply(rx), orange.clone().multiplyScalar(C.emissive.halo)),
    quad(0.6, 0.26, new THREE.Matrix4().makeTranslation(0, box.max.y + 0.02, 0.63).multiply(rx), amber.clone().multiplyScalar(C.emissive.eyeHalo)),
  ])!;
  const haloMat = new THREE.ShaderMaterial({ vertexShader: HALO_VERT, fragmentShader: HALO_FRAG, uniforms: { uLit: lit }, ...additive });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.renderOrder = 2;
  group.add(halo); glows.push(halo);
  // The light and the shadow on the road (stages 4 and 5): one quad from behind the rear wheel to the end of the
  // headlight's cone, 3 cm over the ground, counter-rotated in `setLean` so it stays flat while the machine banks.
  const gy0 = -wy - 0.9, gy1 = box.max.y + C.beam.length;
  const groundGeo = new THREE.PlaneGeometry(2 * C.beam.half1 + 0.4, gy1 - gy0).translate(0, (gy0 + gy1) / 2, 0);
  const ground = new THREE.Mesh(groundGeo, new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GROUND_FRAG, uniforms: {
    uCyan: { value: cyan.clone().multiplyScalar(C.emissive.pool) }, uWarm: { value: new THREE.Color(C.color.beam).multiplyScalar(C.emissive.beam) }, uNight: { value: 0 },
    uWheelY: { value: new THREE.Vector2(-wy, wy) }, uPoolR: { value: new THREE.Vector2(C.pool.rx, C.pool.ry) }, uNose: { value: box.max.y }, uLen: { value: C.beam.length }, uHalf: { value: new THREE.Vector2(C.beam.half0, C.beam.half1) },
    uLit: lit, uShadow: { value: C.shadow.day }, uShadowHalf: { value: new THREE.Vector2(C.shadow.half[0], C.shadow.half[1]) }, uShadowR: { value: C.shadow.r } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  ground.position.z = 0.03; ground.renderOrder = 1;
  group.add(ground); glows.push(ground);
  // The windscreen: a small bent pane of smoked glass before the rider, tilted back.
  const wsGeo = new THREE.PlaneGeometry(0.24, 0.18, 6, 1);
  const wp = wsGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) wp.setZ(i, -1.6 * wp.getX(i) ** 2);
  wsGeo.computeVertexNormals();
  const screen = new THREE.Mesh(wsGeo, glass);
  screen.rotation.x = 2.5; // its top edge leans back towards the rider
  screen.position.set(0, 0.6, shellAt(0.6).top + 0.05);
  group.add(screen);

  // The rider, stage 5: low over the tank, one merged suit (torso and limbs, a black armoured suit with the rim light),
  // a closed full-face helmet (painted, glossy) with a smoked visor, and an orange line along the back.
  const r = new THREE.Group();
  const hip: P = [0, -0.5, 0.92], shoulder: P = [0, 0.06, 1.1];
  const suitParts = [capsule(hip, shoulder, 0.15)];
  for (const s of [-1, 1]) {
    suitParts.push(
      capsule([s * 0.17, 0.04, 1.08], [s * 0.21, 0.3, 0.99], 0.045), capsule([s * 0.21, 0.3, 0.99], [s * 0.19, 0.56, 0.96], 0.04),
      capsule([s * 0.11, -0.48, 0.9], [s * 0.21, -0.1, 0.68], 0.075), capsule([s * 0.21, -0.1, 0.68], [s * 0.19, -0.44, 0.42], 0.06),
    );
  }
  const suit = new THREE.Mesh(mergeGeometries(suitParts)!, riderMat);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), helmetMat);
  helmet.scale.set(1, 1.15, 0.95); helmet.position.set(0, 0.22, 1.14);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.139, 12, 4, Math.PI / 6, (2 * Math.PI) / 3, Math.PI / 2 - 0.2, 0.42), glass);
  visor.rotation.x = -Math.PI / 2; visor.scale.set(1, 0.95, 1.15); visor.position.copy(helmet.position);
  const dir = new THREE.Vector3(...shoulder).sub(new THREE.Vector3(...hip));
  const dorsal = onBloom(new THREE.Mesh(new THREE.BoxGeometry(0.022, dir.length() * 0.8, 0.01), glow(C.color.orange, C.emissive.dorsal)));
  dorsal.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  dorsal.position.set(0, (hip[1] + shoulder[1]) / 2, (hip[2] + shoulder[2]) / 2).add(new THREE.Vector3(0, -dir.z, dir.y).normalize().multiplyScalar(0.15));
  lights.push(dorsal);
  r.add(suit, helmet, visor, dorsal);
  group.add(r);

  const setDistance = (d: number) => {
    const a = wheelAngle(d);
    for (const w of wheels) w.rotation.x = -a;
    cranks.rotation.x = -rotorAngle(d);
  };
  const setCamera = (x: number, y: number, z: number) => { cam.value.set(x, y, z); };
  const setTime = (seconds: number, pulse: number) => { spineMat.uniforms.uTime.value = seconds; spineMat.uniforms.uPulse.value = pulse; };
  const setLean = (rollRad: number) => { ground.rotation.y = -rollRad; };
  const groundU = (ground.material as THREE.ShaderMaterial).uniforms;
  const sky = { dayZ: new THREE.Color(C.sky.dayZ), nightZ: new THREE.Color(C.sky.nightZ), dayH: new THREE.Color(C.sky.dayH), goldH: new THREE.Color(C.sky.goldH), nightH: new THREE.Color(C.sky.nightH), dayG: new THREE.Color(C.sky.dayG), nightG: new THREE.Color(C.sky.nightG) };
  // Stage 5: the night (0 day, 1 night) sets the lights' level (`litAt`), the sky the shell reflects (the horizon
  // through a warm golden hour at 0.5), the sun's glint and the contact shadow's darkness, besides stage 4's cone.
  const setNight = (night: number) => {
    const n = THREE.MathUtils.clamp(night, 0, 1), k = litAt(n);
    groundU.uNight.value = night;
    groundU.uShadow.value = THREE.MathUtils.lerp(C.shadow.day, C.shadow.night, n);
    lit.value = k;
    (ringMat.uniforms.uColor.value as THREE.Color).copy(cyan).multiplyScalar(C.emissive.ring * k);
    (glowMat.uniforms.uColor.value as THREE.Color).copy(cyan).multiplyScalar(C.emissive.glow * k);
    (spineMat.uniforms.uColor.value as THREE.Color).copy(cyan).multiplyScalar(C.emissive.spine * k);
    eyeMat.color.copy(amber).multiplyScalar(C.emissive.eye * k);
    tailMat.color.copy(orange).multiplyScalar(C.emissive.tail * k);
    ((dorsal.material as THREE.MeshBasicMaterial).color).copy(orange).multiplyScalar(C.emissive.dorsal * k);
    u.uSkyZ.value.lerpColors(sky.dayZ, sky.nightZ, n);
    if (n < 0.5) u.uSkyH.value.lerpColors(sky.dayH, sky.goldH, n * 2); else u.uSkyH.value.lerpColors(sky.goldH, sky.nightH, n * 2 - 1);
    u.uSkyG.value.lerpColors(sky.dayG, sky.nightG, n);
    u.uDay.value = 1 - n;
  };
  setNight(0);
  void eyes;
  return { group, wheels, cranks, rider: r, lights, glows, setDistance, setCamera, setTime, setLean, setNight, camera: cam, lit };
}

/** Stage 5: the lights' level at `night` (0 day .. 1 night): `lit.day` by day, 1 by night. */
export const litAt = (night: number) => C.lit.day + (1 - C.lit.day) * THREE.MathUtils.clamp(night, 0, 1);

/** The Cirrus trail's mesh, stage 5: a thin tall wall of additive orange light from the road to over the tail bar,
 *  fading along (core/cirrus-pose.ts trailRibbon gives the points), scaled by the day (`lit`, the model's own uniform);
 *  not on the bloom layer. `camera` is kept for the stage 4 signature. `setCirrusTrail` fills it; hidden with fewer
 *  than two points. */
export function cirrusTrailMesh(camera: { value: THREE.Vector3 } = { value: new THREE.Vector3(0, -30, 10) }, lit: { value: number } = { value: 1 }): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({ vertexShader: TRAIL_VERT, fragmentShader: TRAIL_FRAG, uniforms: { uColor: { value: new THREE.Color(C.color.orange).multiplyScalar(C.emissive.trail) }, uOpacity: { value: C.trail.opacity }, uFade: { value: C.trail.fade }, uH: { value: C.trail.height }, uTop: { value: C.trail.top }, uLit: lit, uCam: camera }, ...additive });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m;
}
export function setCirrusTrail(mesh: THREE.Mesh, points: { x: number; y: number; z?: number }[]) {
  const r = trailRibbon(points, TRAIL.width, C.trail.taper);
  const g = mesh.geometry;
  g.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
  g.setAttribute('aAlong', new THREE.BufferAttribute(r.along, 1));
  g.setAttribute('aSide', new THREE.BufferAttribute(r.side, 1));
  g.setAttribute('aWidth', new THREE.BufferAttribute(r.width, 1));
  g.setAttribute('aDir', new THREE.BufferAttribute(r.dir, 3));
  g.attributes.position.needsUpdate = true;
  mesh.visible = r.positions.length > 0;
}
