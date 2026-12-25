// The aerial perspective shared by the Three layers on the map (core/volumes.ts aerialMean / aerialFog are its tested
// twins): the far city takes the sky's haze colour by distance and height. The volumes, the facades and the lit windows
// carry the same uniforms and call the same GLSL, so one fx.aerial setting fogs the whole building at once.
import * as THREE from 'three';
import type { AerialLook } from '../core/volumes';
import type { SunwardUniformValues } from '../core/aerial-sun';

export const AERIAL_UNIFORMS_GLSL = /* glsl */ `
uniform vec3 uEye;           // the camera, local metres
uniform vec3 uFogColor;      // the sky palette's fog colour
uniform float uFogDensity;   // per metre at the ground
uniform float uFogHeight;    // metres over which the haze thins by e
uniform float uFogStrength;  // 0 = off
uniform vec3 uFogSun;
uniform vec3 uFogWarm;       // the warm, bright haze toward it
uniform vec3 uFogCool;       // the cool haze away from it
uniform vec4 uFogSunLook;    // strength (0 = off: the fog colour as it was), lobe exponent, cool share, the sun's height weight`;

/** `aerialMix(world)`: how much of the haze colour a point takes (0..1); `aerial(c, world)`: the colour through it. */
export const AERIAL_GLSL = /* glsl */ `
float aerialMix(vec3 world) {
  if (uFogStrength <= 0.0) return 0.0;
  float za = max(uEye.z, 0.0), zb = max(world.z, 0.0);
  float mean = abs(zb - za) < 1.0 ? exp(-za / uFogHeight) : (exp(-za / uFogHeight) - exp(-zb / uFogHeight)) * uFogHeight / (zb - za);
  float tau = uFogDensity * length(world - uEye) * mean;
  return (1.0 - exp(-tau * tau)) * uFogStrength;
}
// The haze's colour along the view to \`world\` (core/aerial-sun.ts sunwardWeights / sunwardColor and core/volumes.ts
// aerialTint are its tested twins): \`base\` cooled away from the sun, then warmed in a lobe around it; \`base\`
// itself while the look is off. The base is the fog colour, or the realism light's haze (rlHaze) on the volumes.
vec3 aerialTint(vec3 base, vec3 world) {
  if (uFogSunLook.x <= 0.0) return base;
  vec3 d = world - uEye;
  float l = length(d);
  float c = l > 1e-3 ? clamp(dot(d / l, uFogSun), -1.0, 1.0) : 0.0;
  float k = uFogSunLook.x * uFogSunLook.w;
  vec3 cooled = mix(base, uFogCool, k * uFogSunLook.z * max(-c, 0.0));
  return mix(cooled, uFogWarm, k * pow(max(c, 0.0), uFogSunLook.y));
}
vec3 aerialColor(vec3 world) { return aerialTint(uFogColor, world); }
vec3 aerial(vec3 c, vec3 world) { return mix(c, aerialColor(world), aerialMix(world)); }`;

export type AerialUniforms = { uEye: { value: THREE.Vector3 }; uFogColor: { value: THREE.Color }; uFogDensity: { value: number }; uFogHeight: { value: number }; uFogStrength: { value: number };
  uFogSun: { value: THREE.Vector3 }; uFogWarm: { value: THREE.Color }; uFogCool: { value: THREE.Color }; uFogSunLook: { value: THREE.Vector4 } };
export const aerialUniforms = (): AerialUniforms => ({ uEye: { value: new THREE.Vector3() }, uFogColor: { value: new THREE.Color('#cfd8dc') }, uFogDensity: { value: 0 }, uFogHeight: { value: 1500 }, uFogStrength: { value: 0 },
  uFogSun: { value: new THREE.Vector3(0, 0, 1) }, uFogWarm: { value: new THREE.Color('#ffffff') }, uFogCool: { value: new THREE.Color('#93a7bd') }, uFogSunLook: { value: new THREE.Vector4(0, 6, 0, 0) } });

/** The haze toward the sun (core/aerial-sun.ts sunwardUniforms); null turns it off. */
export function applyAerialSun(u: AerialUniforms, v: SunwardUniformValues | null) {
  if (!v) { u.uFogSunLook.value.x = 0; return; }
  u.uFogSun.value.set(...v.dir);
  u.uFogWarm.value.set(v.warm);
  u.uFogCool.value.set(v.cool);
  u.uFogSunLook.value.set(...v.look);
}

export function applyAerial(u: AerialUniforms, look: AerialLook) {
  u.uFogStrength.value = look.enabled ? look.strength : 0;
  u.uFogDensity.value = look.density / 1000;
  u.uFogHeight.value = Math.max(1, look.height);
}

const inv = new THREE.Matrix4(), eye = new THREE.Vector4();
/** The eye in the layer's local metres from the camera set by setLayerCamera: M^-1 (0, 0, 1, 0), the point the
 *  view-projection sends to clip w = 0 on the view's axis. Left as it was when the matrix has no finite eye. */
export function setEye(u: AerialUniforms, camera: THREE.Camera) {
  inv.copy(camera.projectionMatrix).invert();
  eye.set(0, 0, 1, 0).applyMatrix4(inv);
  if (Math.abs(eye.w) > 1e-12) u.uEye.value.set(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w);
}
