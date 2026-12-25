// The realism themes' one light in the shaders of the map's Three layers, after slop-newyork (MIT),
// js/lighting.js; core/realism-light.ts and core/sun-cascades.ts are the tested twins of the formulas here. His scene
// lights standard materials (a Sun with two shadow cascades, a hemisphere light, an environment baked from the sky);
// these layers draw with their own GLSL, so the same sum is written out: every layer that includes RL_GLSL reads the
// same Sun, the same hemisphere, the same baked sky and the same shadow maps (one set of uniforms per map, set in
// three/realism-light-layer.ts). uRl = 0 leaves a layer's own light as it was (every theme that is not a realism one).
import * as THREE from 'three';
import { registerRlShared } from '../map/realism-light-uniforms';

/** The baked sky's size (px per cube face) and what three's PMREM sampler needs to know of it (WebGLProgram.js
 *  generateCubeUVSize, for a cubeUV texture 4 x size tall). */
export const ENV_SIZE = 128;
const ENV_HEIGHT = 4 * ENV_SIZE, ENV_MAX_MIP = Math.log2(ENV_HEIGHT) - 2;
const ENV_TEXEL_W = 1 / (3 * Math.max(Math.pow(2, ENV_MAX_MIP), 7 * 16)), ENV_TEXEL_H = 1 / ENV_HEIGHT;

export const RL_UNIFORMS_GLSL = /* glsl */ `
uniform float uRl;             // 1 = the realism light, 0 = the layer's own
uniform vec3 uRlSun;           // to the real Sun, unit (local frame: x east, y north, z up)
uniform vec3 uRlSunColor;      // the Sun's colour x its strength / pi (linear; 0 once it is under the horizon)
uniform vec3 uRlHemiSky;       // the hemisphere's sky and ground x its strength / pi (linear)
uniform vec3 uRlHemiGround;
uniform float uRlEnvK;         // the environment's weight (his envIntensity)
uniform float uRlExposure;     // the scale before the display curve
uniform vec3 uRlTop;           // the sky as two colours (linear): the environment's twin and its fallback
uniform vec3 uRlHorizon;
uniform float uRlEnvOn;        // 1 once the sky is baked
uniform float uRlEnvMix;       // the baked sky's share over its two-colour twin (core/realism-light.ts envShare)
uniform sampler2D uRlEnv;      // the baked sky (PMREM, cubeUV)
uniform float uRlGlow;         // the windows' glow at night (his interiorGlow; 1 = as they were)
uniform float uRlCsmOn;        // 1 while the two cascades hold the Sun's shadows
uniform sampler2D uRlCsm0;
uniform sampler2D uRlCsm1;
uniform mat4 uRlCsmMat0;       // this layer's local metres to each cascade's clip space
uniform mat4 uRlCsmMat1;
uniform vec4 uRlCsmBias;       // the normal offsets (m) of the two cascades, then their depth biases
uniform float uRlCsmTexel;     // 1 / the maps' size`;

/** rlEnv(dir, roughness): the sky along a direction (local frame: x east, y north, z up), from the baked environment
 *  or its two-colour twin. rlHaze(viewDir): the colour the haze takes, the sky just above the horizon that way.
 *  rlLight(...): the factor a surface's colour is multiplied by. rlShadow(...): 1 lit, 0 in the Sun's shadow. */
export const RL_GLSL = /* glsl */ `
#ifndef ENVMAP_TYPE_CUBE_UV
#define ENVMAP_TYPE_CUBE_UV
#endif
#define CUBEUV_TEXEL_WIDTH ${ENV_TEXEL_W}
#define CUBEUV_TEXEL_HEIGHT ${ENV_TEXEL_H}
#define CUBEUV_MAX_MIP ${ENV_MAX_MIP.toFixed(1)}
${THREE.ShaderChunk.cube_uv_reflection_fragment}
vec3 rlSkyTwin(vec3 d) {
  vec3 s = mix(uRlHorizon, uRlTop, clamp(d.z * 1.4, 0.0, 1.0));
  return mix(s, uRlHemiGround * 0.5, clamp(-d.z * 4.0, 0.0, 1.0));
}
vec3 rlEnv(vec3 d, float roughness) {
  vec3 twin = rlSkyTwin(d);
  if (uRlEnvOn < 0.5 || uRlEnvMix <= 0.0) return twin;
  // the baked sky's frame: x east, y up, z south
  return mix(twin, textureCubeUV(uRlEnv, vec3(d.x, d.z, -d.y), roughness).rgb, uRlEnvMix);
}
// the same sky through the display curve, for the layers whose colours are written as they are shown
vec3 rlEnvD(vec3 d, float roughness) { return pow(max(rlEnv(d, roughness), vec3(0.0)), vec3(1.0 / 2.2)); }
vec3 rlHaze(vec3 viewDir) { return rlEnv(normalize(vec3(viewDir.xy, max(viewDir.z, 0.015))), 0.0); }
vec3 rlHemi(vec3 n) { return mix(uRlHemiGround, uRlHemiSky, 0.5 * n.z + 0.5); }
float rlUnpack(vec4 v) { return dot(v, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
float rlTap(sampler2D map, vec2 uv, float ref) {
  float lit = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) lit += step(ref, rlUnpack(texture2D(map, uv + vec2(float(i), float(j)) * uRlCsmTexel)));
  return lit / 9.0;
}
// 1 in the Sun, 0 in a cast shadow; the fallback where no cascade covers the point (or with the cascades off)
float rlShadow(vec3 p, vec3 n, float fallback) {
  if (uRlCsmOn < 0.5) return fallback;
  vec3 s = (uRlCsmMat0 * vec4(p + n * uRlCsmBias.x, 1.0)).xyz * 0.5 + 0.5;
  if (s.x > 0.01 && s.x < 0.99 && s.y > 0.01 && s.y < 0.99 && s.z > 0.0 && s.z < 1.0) return rlTap(uRlCsm0, s.xy, s.z - uRlCsmBias.z);
  s = (uRlCsmMat1 * vec4(p + n * uRlCsmBias.y, 1.0)).xyz * 0.5 + 0.5;
  if (s.x > 0.01 && s.x < 0.99 && s.y > 0.01 && s.y < 0.99 && s.z > 0.0 && s.z < 1.0) return rlTap(uRlCsm1, s.xy, s.z - uRlCsmBias.w);
  return fallback;
}
// the Sun (ndl its cosine on the face, lit from rlShadow), the hemisphere and the baked sky's light on a face of
// normal n, occluded by ao; his sum, scaled, through the display curve (he tone maps after, these layers do not)
vec3 rlLight(vec3 n, float ndl, float lit, float ao) {
  vec3 sum = uRlSunColor * ndl * lit + (rlHemi(n) + rlEnv(n, 1.0) * uRlEnvK) * ao;
  return pow(max(sum * uRlExposure, vec3(0.0)), vec3(1.0 / 2.2));
}`;

export type RlUniforms = ReturnType<typeof rlUniforms>;

/** A set of the uniforms above with the light off: a layer starts with its own, then adopts its map's shared set. */
export function rlUniforms() {
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t as THREE.Texture; };
  return {
    uRl: { value: 0 }, uRlSun: { value: new THREE.Vector3(0, 0, 1) }, uRlSunColor: { value: new THREE.Color(0, 0, 0) }, uRlHemiSky: { value: new THREE.Color(0, 0, 0) }, uRlHemiGround: { value: new THREE.Color(0, 0, 0) },
    uRlEnvK: { value: 0 }, uRlExposure: { value: 0.44 }, uRlTop: { value: new THREE.Color(0, 0, 0) }, uRlHorizon: { value: new THREE.Color(0, 0, 0) },
    uRlEnvOn: { value: 0 }, uRlEnvMix: { value: 0 }, uRlEnv: { value: blank() }, uRlGlow: { value: 1 },
    uRlCsmOn: { value: 0 }, uRlCsm0: { value: blank() }, uRlCsm1: { value: blank() },
    uRlCsmMat0: { value: new THREE.Matrix4() }, uRlCsmMat1: { value: new THREE.Matrix4() },
    uRlCsmBias: { value: new THREE.Vector4(0.05, 0.05, 0.001, 0.001) }, uRlCsmTexel: { value: 1 / 2048 },
  };
}

/** The names a layer shares with its map's set; the two matrices stay the layer's own (they hold its origin). */
export const RL_SHARED = ['uRl', 'uRlSun', 'uRlSunColor', 'uRlHemiSky', 'uRlHemiGround', 'uRlEnvK', 'uRlExposure', 'uRlTop', 'uRlHorizon', 'uRlEnvOn', 'uRlEnvMix', 'uRlEnv', 'uRlGlow', 'uRlCsmOn', 'uRlCsm0', 'uRlCsm1', 'uRlCsmBias', 'uRlCsmTexel'] as const;

const shared = new WeakMap<object, RlUniforms>();
/** The one set of a map (made on first ask, the light off until the realism light's layer sets it). */
export function rlShared(map: object): RlUniforms {
  let u = shared.get(map);
  if (!u) { u = rlUniforms(); shared.set(map, u); }
  return u;
}
// the map's light (map/realism-light.ts) reaches these holders through map/realism-light-uniforms.ts, without three.js
registerRlShared(rlShared);

/** A layer's uniforms take its map's shared holders (call in onAdd): from then on the layer reads the map's light. */
export function adoptRl(own: Record<string, { value: unknown }>, map: object) {
  const s = rlShared(map) as unknown as Record<string, { value: unknown }>;
  for (const k of RL_SHARED) own[k] = s[k];
}

/** The depth a caster writes into a cascade, packed in four channels (core/sun-cascades.ts packDepth). */
export const RL_DEPTH_VERT = /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const RL_DEPTH_FRAG = /* glsl */ `
vec4 rlPack(float d) {
  vec4 e = fract(d * vec4(1.0, 255.0, 65025.0, 16581375.0));
  e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
  return e;
}
void main() { gl_FragColor = rlPack(min(gl_FragCoord.z, 0.99999)); }`;
