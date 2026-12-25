// The LEAN water material for the diorama (slop-newyork item 12, core/lean-water.ts; after the water of
// slop-newyork, MIT, here in GLSL on a MeshStandardMaterial): the baked wave field sampled four times at
// incommensurate sizes and angles, drifting with time on the animation clock; the summed slopes make the normal, the
// slope variance the texture could not resolve makes the roughness (so distant water turns to a soft sheen rather than
// sparkle), a Fresnel term the metalness. Sober water (rule 127): the place's water colour, no caustics, no foam.
import * as THREE from 'three';
import { waveField, WAVE_LAYERS } from '../core/lean-water';

let cached: THREE.DataTexture | null = null;
/** The wave texture, baked once per page (half float, its own averaged mips). */
export function waveTexture(): THREE.DataTexture {
  if (cached) return cached;
  const f = waveField();
  const half = THREE.DataUtils.toHalfFloat;
  const mips = f.levels.map((level, i) => { const w = f.n >> i; const data = new Uint16Array(level.length); for (let k = 0; k < level.length; k++) data[k] = half(level[k]); return { data, width: w, height: w }; });
  const tex = new THREE.DataTexture(mips[0].data, f.n, f.n, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mipmaps = mips as unknown as THREE.DataTexture['mipmaps'];
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = false; tex.anisotropy = 8; tex.needsUpdate = true;
  cached = tex;
  return tex;
}

const LAYERS_GLSL = WAVE_LAYERS.map(([L, rot, sigma]) => {
  const c = Math.cos(rot), s = Math.sin(rot), speed = (0.8 * Math.sqrt(L / 9)) / L; // the tile's dominant waves' phase speed, tiles / s
  return `{ vec2 uv = vec2(p.x * ${c.toFixed(6)} - p.y * ${s.toFixed(6)}, p.x * ${s.toFixed(6)} + p.y * ${c.toFixed(6)}) / ${L.toFixed(2)} + vec2(${(Math.cos(0.3) * speed).toFixed(6)}, ${(Math.sin(0.3) * speed).toFixed(6)}) * uTime;
    vec4 smp = texture2D(uWaves, uv); float amp = energy * ${sigma.toFixed(4)};
    slope += vec2(smp.x * ${c.toFixed(6)} + smp.y * ${s.toFixed(6)}, smp.y * ${c.toFixed(6)} - smp.x * ${s.toFixed(6)}) * amp;
    variance += max(smp.z - dot(smp.xy, smp.xy), 0.0) * amp * amp; }`;
}).join('\n');

// The gust noise as a plain value-noise function (declared apart so the GLSL above stays readable).
const NOISE_GLSL = /* glsl */ `
float waterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float waterNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// vec4(mean slope x, mean slope z, unresolved slope variance, 0): four layers of the baked sea, with wind patches
// drifting over it so the energy varies and the tiling never shows.
vec4 leanWaves(vec2 p) {
  p *= uWaveScale;
  float gustA = waterNoise(p * 0.0047 + vec2(uTime * 0.011, -uTime * 0.007));
  float gustB = waterNoise(p * 0.0135 + vec2(-uTime * 0.009, uTime * 0.013) + 31.7);
  float energy = mix(0.45, 1.3, smoothstep(0.18, 0.82, gustA * 0.62 + gustB * 0.38));
  vec2 slope = vec2(0.0);
  float variance = energy * energy * 0.0022; // capillary ripples, always under a pixel
  ${LAYERS_GLSL}
  return vec4(slope, variance, 0.0);
}
vec4 g_waves; vec3 g_waterN;
`;

/** The wave field's GLSL (value noise, the four layers, `leanWaves(p)`), for another water shader (three/water-mirror.ts);
 *  it reads the uniforms uWaves, uTime and uWaveScale. */
export const waterNoiseGlsl = () => NOISE_GLSL;

/** The water's material: the place's water colour under LEAN waves; `span` sets how many metres the sea's tiles cover
 *  (the diorama is a scale model, so the waves are scaled with it). */
/** `up` 'y' is the diorama's frame; 'z' the map layers' local frame (x east, y north, z up, the Somes). */
export function leanWaterMaterial(color: string, time: { value: number }, scale = 1, up: 'y' | 'z' = 'y'): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.3 });
  const plane = up === 'z' ? 'vWaterPos.xy' : 'vWaterPos.xz';
  const normal = up === 'z' ? 'vec3(-g_waves.x, -g_waves.y, 1.0)' : 'vec3(-g_waves.x, 1.0, -g_waves.y)';
  const uniforms = { uWaves: { value: waveTexture() }, uTime: time, uWaveScale: { value: scale } };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uWaves; uniform float uTime; uniform float uWaveScale; varying vec3 vWaterPos;${NOISE_GLSL}`)
      // The roughness comes first in the standard shader: the waves are read there, the normal kept for the rest.
      .replace('#include <roughnessmap_fragment>', `g_waves = leanWaves(${plane});
        g_waterN = normalize((viewMatrix * vec4(normalize(${normal}), 0.0)).xyz);
        float roughnessFactor = clamp(pow(g_waves.z, 0.25), 0.08, 0.65);`)
      .replace('#include <metalnessmap_fragment>', `float waterFresnel = pow(1.0 - clamp(dot(g_waterN, normalize(vViewPosition)), 0.0, 1.0), 5.0) * 0.98 + 0.02;
        float metalnessFactor = clamp(waterFresnel * 1.6, 0.0, 0.9);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = g_waterN;');
  };
  mat.customProgramCacheKey = () => `lean-water-${up}`;
  return mat;
}
