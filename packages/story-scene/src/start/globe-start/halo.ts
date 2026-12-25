// The halo over the start globe's atmosphere: a back shell, additive, brightest at the planet's edge and fading
// outward, a crescent on the day side; the theme's rim colour (#8fb8e0, the night theme's accent-secondary), 0.06 of it
// on the night side; the warm dusk band stays out (uMie = 0). On by default; `halo=0` in the link turns it off. Drawn
// AFTER the effects, in a scene of its own, so the bloom does not amplify it.
import * as THREE from "three";
import { computeSunDirection } from "./utils/sun";

/** The values, in one place, to tune. */
// Soft and wide over the atmosphere: intensity 0.4, outer radius 1.04, power 2.2 (a long fade outward).
export const OLD_HALO = { rim: "#8fb8e0", power: 2.2, intensity: 0.4, outer: 1.04, nightRim: 0.06 };
const SHELL = 1.08;

const VERT = /* glsl */ `
uniform float uShell;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vNormal = normalize(position);
  vPos = position * uShell;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
}`;

const OLD_HALO_FRAG = /* glsl */ `
uniform vec3 uCamera;
uniform vec3 uSun;
uniform vec3 uRim;
uniform vec3 uWarm;
uniform vec3 uRimOuter;
uniform float uFade;
uniform float uPower;
uniform float uIntensity;
uniform float uOuter;
uniform float uNightRim;
uniform float uMie;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  // The shell behind the planet must not show through it: drop the fragment if the ray from the camera hits the unit
  // sphere before reaching it (the planet does not write depth, so the depth test cannot do this).
  vec3 ray = vPos - uCamera;
  float dist = length(ray);
  vec3 dir = ray / dist;
  float b = dot(uCamera, dir);
  float c = dot(uCamera, uCamera) - 1.0;
  float disc = b * b - c;
  if (disc > 0.0) {
    float t = -b - sqrt(disc);
    if (t > 0.0 && t < dist) discard;
  }
  float day = dot(vNormal, uSun);
  // The ray's closest approach to the centre says how high above the planet this pixel looks, 0 at the planet's edge,
  // 1 at the halo's: the rim's colour runs from the inner to the outer one along it.
  float height = clamp((sqrt(max(dot(uCamera, uCamera) - b * b, 0.0)) - 1.0) / max(uOuter - 1.0, 0.001), 0.0, 1.0);
  vec3 rim = mix(uRim, uRimOuter, height);
  // The terminator's band: the sun's warm colour pushed towards red, strongest just where day turns to night.
  float band = exp(-pow(day / 0.16, 2.0));
  vec3 dusk = mix(uWarm, vec3(1.0, 0.32, 0.14), 0.6);
  vec3 colour = mix(rim, dusk, band * uMie);
  // A crescent: the day side carries the glow, the night side keeps a faint trace of it.
  float lit = smoothstep(-0.28, 0.22, day);
  float strength = mix(uNightRim, 1.0, lit) + band * uMie * 0.35;
  float glow = pow(1.0 - height, uPower);
  float line = exp(-height * 16.0) * 0.45;
  gl_FragColor = vec4(colour, (glow + line) * strength * uIntensity * uFade);
}`;

export const oldHaloOn = () => typeof window === "undefined" || new URLSearchParams(window.location.search).get("halo") !== "0";

export interface Halo {
  /** Drawn over the finished frame (after the effects), as the old halo was over the map. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void;
  dispose(): void;
}

/** The halo in a scene of its own, outside the effects'. */
export function createHalo(): Halo {
  const uniforms = {
    uCamera: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) },
    uRim: { value: new THREE.Color(OLD_HALO.rim) }, uRimOuter: { value: new THREE.Color(OLD_HALO.rim) }, uWarm: { value: new THREE.Color("#ffd166") },
    uFade: { value: 1 }, uPower: { value: OLD_HALO.power }, uIntensity: { value: OLD_HALO.intensity }, uOuter: { value: OLD_HALO.outer },
    uNightRim: { value: OLD_HALO.nightRim }, uMie: { value: 0 }, uShell: { value: OLD_HALO.outer / SHELL },
  };
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(SHELL, 96, 64);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: OLD_HALO_FRAG, uniforms, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Mesh(geometry, material));
  return {
    render: (renderer, camera) => {
      uniforms.uCamera.value.copy(camera.position);
      computeSunDirection(uniforms.uSun.value);
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
    dispose: () => { geometry.dispose(); material.dispose(); },
  };
}
