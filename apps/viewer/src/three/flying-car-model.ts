// The flying car as one smooth hull and the light it leaves on the ground. No model file, no licence.
// - The hull: a loft of superellipse sections along core/flying-cars.ts carSection (a low wedge nose, the cabin's bump,
//   a cut tail), ~2,500 triangles, one geometry for every car (one InstancedMesh, one material).
// - The paint (one ShaderMaterial): pearl silver lit by the Sun, the sky of the moment in its clear coat (a Schlick
//   Fresnel mix towards the sky dome's gradient of three/sky-env.ts, after the IBL baked from its own sky in
//   slop-newyork, MIT), a cool pearl shift where the surface turns from the eye, a sharp sun glint; the smoked
//   canopy, the cyan line round the waist, the orange tail and the cyan hover pads drawn in the same shader from the
//   hull's uv (u nose..tail, v round the section). The eye is a uniform in the layer's metres, as on Cirrus (a
//   MapLibre custom layer's view matrix is the identity).
// - The lights on the bloom layer without a mesh of their own: the bloom pass renders the hull with lights only (black
//   elsewhere, so the hull hides its own far side's line), the switch read from the camera's layers in onBeforeRender.
// - The ground (one InstancedMesh, one quad per car, premultiplied blending): the soft shadow by day (a rounded-box
//   SDF, after the car shadows of slop-newyork, MIT, as three/cars-layer.ts), cast along the Sun and softened
//   with the height; the cyan hover glow, added, stronger in the evening. Not on the bloom layer (painted light).
import * as THREE from 'three';
import { BLOOM_LAYER } from './bloom-layer';
import { FLYING_CAR_LOOK as K, carSection, carStations } from '../core/flying-cars';

/** The superellipse's exponent of a section (2 an ellipse; higher, squarer shoulders). */
const SQUARE = 2.6;

/** The hull: x forward (nose at +length / 2), y left, z up, the origin mid-height; uv = (u nose 0..tail 1, v round the
 *  section from the belly 0 through the right side 0.25, the roof 0.5, the left side 0.75, back to the belly 1). */
export function flyingCarGeometry(): THREE.BufferGeometry {
  const us = carStations(), M = K.ring, e = 2 / SQUARE;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const u of us) {
    const { w, top, bottom } = carSection(u);
    const zc = (top + bottom) / 2, h = (top - bottom) / 2;
    // the cabin narrows the upper half over 0.2..0.75 (a tumblehome, so the roof does not read as a slab)
    const cab = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.2) / 0.55)));
    for (let j = 0; j <= M; j++) {
      const v = j / M, th = 2 * Math.PI * v - Math.PI / 2;
      const c = Math.cos(th), s = Math.sin(th);
      const sx = Math.sign(c) * Math.abs(c) ** e, sz = Math.sign(s) * Math.abs(s) ** e;
      const k = 1 - 0.36 * Math.max(sz, 0) ** 1.5 * cab;
      pos.push(K.length / 2 - u * K.length, -w * sx * k, zc + h * sz);
      uv.push(u, v);
    }
  }
  const R = M + 1;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
    idx.push(a, b, c, b, d, c); // outward (counter-clockwise seen from outside)
  }
  // The tail's face: a fan to its centre.
  const last = us.length - 1, end = carSection(us[last]);
  const centre = pos.length / 3;
  pos.push(K.length / 2 - K.length, 0, (end.top + end.bottom) / 2); uv.push(1, 0.5);
  for (let j = 0; j < M; j++) idx.push(last * R + j, last * R + j + 1, centre);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const SKY_GLSL = /* glsl */ `
vec3 skyCol(vec3 d) {
  vec3 up = mix(uHorizon, uZenith, pow(clamp(d.z, 0.0, 1.0), 0.6));
  return d.z >= 0.0 ? up : mix(uHorizon * 0.6, uGround, smoothstep(0.0, 0.25, -d.z));
}`;

const BODY_VERT = /* glsl */ `varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vUv = uv;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BODY_FRAG = /* glsl */ `uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uGround;
uniform vec3 uPaint; uniform vec3 uPearl; uniform vec3 uGlass; uniform vec3 uCyan; uniform vec3 uOrange;
uniform float uBand; uniform float uTail; uniform float uUnder; uniform float uLightsOnly;
uniform vec4 uHole; uniform float uHoleOn;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
${SKY_GLSL}
float line(float v, float c, float hw) { return 1.0 - smoothstep(hw * 0.5, hw, abs(v - c)); }
void main() {
  // W5b (car lift): below the ground plane uHole.w the hull shows only where the eye sees it through the shaft's
  // opening (centre uHole.xy, radius uHole.z): the ray from the eye to the fragment crosses the plane inside it.
  if (uHoleOn > 0.5 && vW.z < uHole.w) {
    float k = (uCam.z - uHole.w) / max(uCam.z - vW.z, 1e-4);
    if (length(uCam.xy + (vW.xy - uCam.xy) * k - uHole.xy) > uHole.z) discard;
  }
  float u = vUv.x, v = vUv.y;
  // The lights from the hull's uv: the waist line on both sides (meeting round the nose), the tail across the upper
  // rear, the hover pads along the belly.
  float waist = (line(v, 0.27, 0.014) + line(v, 0.73, 0.014)) * smoothstep(0.004, 0.012, u) * (1.0 - smoothstep(0.93, 0.95, u));
  float tail = smoothstep(0.985, 0.995, u) * line(v, 0.5, 0.2);
  float under = (line(v, 0.0, 0.05) + line(v, 1.0, 0.05)) * smoothstep(0.18, 0.22, u) * (1.0 - smoothstep(0.78, 0.82, u));
  vec3 emis = uCyan * (waist * uBand + under * uUnder) + uOrange * (tail * uTail);
  float lm = clamp(waist + tail + under, 0.0, 1.0);
  if (uLightsOnly > 0.5) {
    gl_FragColor = vec4(emis * lm, 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  float nv = max(dot(N, V), 0.0), nl = max(dot(N, uSun), 0.0);
  vec3 R = reflect(-V, N);
  float F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  float rl = max(dot(R, uSun), 0.0);
  float spec = pow(rl, 220.0) * 6.0 + pow(rl, 24.0) * 0.25;
  vec3 env = skyCol(R);
  // Pearl silver: a cool shift where the surface turns from the eye; darker under the belly (the sky does not reach).
  vec3 paint = mix(uPaint, uPearl, pow(1.0 - nv, 1.5) * 0.6);
  float ao = mix(0.45, 1.0, smoothstep(-0.7, 0.3, N.z));
  vec3 col = paint * (uSunCol * nl + skyCol(N) * 0.65) * ao;
  col = mix(col, env, clamp(F * 0.9 + 0.12, 0.0, 1.0)) + uSunCol * spec;
  // The canopy: smoked glass, mostly the sky's reflection.
  float glass = 1.0 - smoothstep(0.8, 1.0, length(vec2((u - 0.42) / 0.2, (v - 0.5) / 0.13)));
  vec3 gcol = uGlass * (skyCol(N) * 0.25 + 0.04);
  gcol = mix(gcol, env, 0.25 + 0.7 * F) + uSunCol * spec * 1.2;
  col = mix(col, gcol, glass);
  // The hover pads' light bounced on the belly.
  col += uCyan * (uUnder * 0.25 * max(-N.z, 0.0));
  col = mix(col, emis, lm);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const GROUND_VERT = /* glsl */ `attribute float aHover; varying vec2 vRel; varying vec2 vAxis; varying float vK; varying float vH;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vRel = w.xy - m[3].xy;
  vK = length(m[0].xyz);
  vAxis = m[0].xy / max(vK, 1e-5);
  vH = aHover;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GROUND_FRAG = /* glsl */ `uniform vec3 uSun; uniform vec3 uCyan; uniform float uGlow; uniform float uShadow;
uniform float uRadius; uniform float uGlowHalf; uniform float uShadowHalf; uniform float uReach;
varying vec2 vRel; varying vec2 vAxis; varying float vK; varying float vH;
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec2 inCar(vec2 p) { return vec2(dot(p, vAxis), dot(p, vec2(-vAxis.y, vAxis.x))) / vK; }
void main() {
  float h = max(vH, 0.0);
  // The hover glow: an ellipse along the car, wider and fainter with the height.
  float r0 = uRadius * (1.0 + 0.6 * h / uGlowHalf);
  vec2 q = inCar(vRel) * vK / vec2(r0 * 1.5, r0); // metres: the display scale does not spread the glow
  float g = uGlow / (1.0 + (h / uGlowHalf) * (h / uGlowHalf)) * max(exp(-1.2 * dot(q, q)) - 0.02, 0.0) / 0.98; // to 0 at its edge, no step
  // The shadow: along the Sun from under the car (no further than uReach), softer and fainter with the height.
  vec2 off = -h * uSun.xy / max(uSun.z, 0.2);
  float lo = length(off);
  if (lo > uReach) off *= uReach / lo;
  float soft = 0.6 + 0.07 * h;
  float d = sdRound(inCar(vRel - off), vec2(2.1, 0.85), 0.7);
  float a = uShadow / (1.0 + h / uShadowHalf) * (1.0 - smoothstep(-soft, soft, d));
  if (g <= 0.0 && a < 0.004) discard;
  gl_FragColor = vec4(uCyan * g, a);
  #include <colorspace_fragment>
}`;

export interface FlyingCarParts {
  body: THREE.InstancedMesh;
  ground: THREE.InstancedMesh;
  /** The per-car height above the ground (m), for the ground's glow and shadow. */
  hover: THREE.InstancedBufferAttribute;
  /** The light of the moment: Sun (unit, local metres), its colour, the sky's horizon and zenith, the ground, and how
   *  lit the cars' lights are (0 day .. 1 night, core/flying-cars.ts carLightsOn). Colours as hex (sRGB). */
  setMoment(m: { sun: [number, number, number]; sunColor: string; sunK: number; horizon: string; zenith: string; ground: string; lit: number }): void;
  /** The eye in the layer's metres. */
  setCamera(x: number, y: number, z: number): void;
  /** Hide the hull below the plane z (layer metres) except through a round opening (centre x, y, radius r); null: off.
 */
  setHole(h: { x: number; y: number; r: number; z: number } | null): void;
  dispose(): void;
}

export function buildFlyingCars(max: number): FlyingCarParts {
  const c = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const sun = { value: new THREE.Vector3(0.3, -0.4, 0.86).normalize() };
  const body = new THREE.ShaderMaterial({
    vertexShader: BODY_VERT, fragmentShader: BODY_FRAG,
    uniforms: {
      uCam: { value: new THREE.Vector3(0, -30, 10) }, uSun: sun, uSunCol: { value: c('#fff6e8', 0.9) },
      uHorizon: { value: c('#8ea3c6') }, uZenith: { value: c('#3d5878') }, uGround: { value: c('#2b3038') },
      uPaint: { value: c(K.color.paint) }, uPearl: { value: c(K.color.pearl) }, uGlass: { value: c(K.color.glass) },
      uCyan: { value: c(K.color.cyan) }, uOrange: { value: c(K.color.orange) },
      uBand: { value: K.emissive.band[0] }, uTail: { value: K.emissive.tail[0] }, uUnder: { value: K.emissive.under[0] }, uLightsOnly: { value: 0 }, uHole: { value: new THREE.Vector4() }, uHoleOn: { value: 0 },
    },
  });
  const geo = flyingCarGeometry();
  const bodyMesh = new THREE.InstancedMesh(geo, body, max);
  bodyMesh.count = 0; bodyMesh.frustumCulled = false;
  bodyMesh.layers.enable(BLOOM_LAYER);
  bodyMesh.onBeforeRender = (_r, _s, cam) => { body.uniforms.uLightsOnly.value = cam.layers.isEnabled(0) ? 0 : 1; };

  const G = K.groundHalf * 2;
  const gGeo = new THREE.PlaneGeometry(G, G);
  const hover = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  hover.setUsage(THREE.DynamicDrawUsage);
  gGeo.setAttribute('aHover', hover);
  const ground = new THREE.ShaderMaterial({
    vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
    uniforms: {
      uSun: sun, uCyan: { value: c(K.color.cyan) }, uGlow: { value: K.glow.peak[0] }, uShadow: { value: K.shadow.strength },
      uRadius: { value: K.glow.radius }, uGlowHalf: { value: K.glow.halfAt }, uShadowHalf: { value: K.shadow.halfAt }, uReach: { value: K.shadow.reach },
    },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const groundMesh = new THREE.InstancedMesh(gGeo, ground, max);
  groundMesh.count = 0; groundMesh.frustumCulled = false; groundMesh.renderOrder = -1;

  return {
    body: bodyMesh, ground: groundMesh, hover,
    setMoment(m) {
      sun.value.set(m.sun[0], m.sun[1], Math.max(m.sun[2], 0.05)).normalize();
      body.uniforms.uSunCol.value.set(m.sunColor).multiplyScalar(m.sunK);
      body.uniforms.uHorizon.value.set(m.horizon); body.uniforms.uZenith.value.set(m.zenith); body.uniforms.uGround.value.set(m.ground);
      const at = (p: readonly [number, number]) => p[0] + (p[1] - p[0]) * m.lit;
      body.uniforms.uBand.value = at(K.emissive.band); body.uniforms.uTail.value = at(K.emissive.tail); body.uniforms.uUnder.value = at(K.emissive.under);
      ground.uniforms.uGlow.value = at(K.glow.peak);
      // the shadow by day only: the Sun's light, gone with it
      ground.uniforms.uShadow.value = K.shadow.strength * m.sunK;
      // The ground quad's hard-edged cyan sheet was fixed at its cause (W5b); by day it carries the cars' shadow
      // again (05: "they look stuck on the roofs"), the glow from the evening on.
      groundMesh.visible = true;
    },
    setCamera(x, y, z) { body.uniforms.uCam.value.set(x, y, z); },
    setHole(h) { body.uniforms.uHoleOn.value = h ? 1 : 0; if (h) body.uniforms.uHole.value.set(h.x, h.y, h.r, h.z); },
    dispose() { geo.dispose(); body.dispose(); gGeo.dispose(); ground.dispose(); },
  };
}
