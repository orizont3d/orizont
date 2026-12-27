// The night clouds (off by default; `nightclouds=1` in the link turns them on). The day clouds are lit by the Sun only,
// so the night side is bare; here the same cloud texture goes on over the night, faint and grey-blue, lit by the Moon
// by its phase at the moment of the link; only the dense clouds, at most 0.12 to 0.18, so the city lights stay. Day and
// night meet through the terminator's gradient; no warm band. A child of the cloud shell, so it turns with it.
import * as THREE from "three";
import { moonPhase } from "@orizont3d/viewer/core/moon-phase";
import { computeSunDirection, getGlobeMoment } from "./utils/sun";

// Off by default (a grey veil over the night otherwise); nightclouds=1 turns it on.
export const nightCloudsOn = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("nightclouds") === "1";

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uMoonLit;
varying vec2 vUv;
varying vec3 vN;
void main() {
  vec4 t = texture2D(uClouds, vUv);
  float cover = min(t.r, t.a);
  // 1 on the night side, 0 on the day side, through the terminator's own gradient.
  float night = smoothstep(0.18, -0.12, dot(normalize(vN), uSun));
  vec3 col = vec3(0.30, 0.36, 0.48) * (0.35 + 0.65 * uMoonLit);
  // Only the dense clouds (alpha over 0.45), at most 0.12 to 0.18 with the Moon, so the city lights stay.
  float dense = smoothstep(0.45, 0.85, cover);
  float alpha = dense * (0.12 + 0.06 * uMoonLit) * night;
  gl_FragColor = vec4(col, alpha);
}`;

/** The night clouds' shell, a child of the cloud shell (scene/clouds.ts), just over it. */
export function createNightClouds(map: THREE.Texture): { mesh: THREE.Mesh; frame: () => void; dispose: () => void } {
  const uniforms = { uClouds: { value: map }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uMoonLit: { value: 0.5 } };
  const geometry = new THREE.SphereGeometry(1, 64, 64);
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false });
  // Just over the day clouds (a child of their shell, radius 1.01).
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(1.0006);
  return {
    mesh,
    frame: () => {
      computeSunDirection(uniforms.uSun.value);
      uniforms.uMoonLit.value = moonPhase(getGlobeMoment()).lit;
    },
    dispose: () => { geometry.dispose(); material.dispose(); },
  };
}
