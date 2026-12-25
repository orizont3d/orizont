// Two more "how it's made" views: the depth as grey with contour bands, and the UV coordinates as red/green with a
// checker. They replace every Three.js layer's materials the way the wireframe and normals views do
// (three/layer-camera.ts). The GLSL is plain, with no GLSL ES 3 keyword used as a name.
import * as THREE from 'three';

export const DEPTH_VERT = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/** Depth 0..1 from gl_FragCoord.z: near is dark, far light, the steep end of the range stretched, with thin bands. */
export const DEPTH_FRAG = /* glsl */ `
void main() {
  float zed = gl_FragCoord.z;
  float stretched = 1.0 - pow(clamp(1.0 - zed, 0.0, 1.0), 0.15);
  float band = smoothstep(0.0, 0.08, abs(fract(stretched * 24.0) - 0.5) * 2.0 - 0.0);
  vec3 grey = vec3(stretched);
  gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.2), grey, band), 1.0);
}
`;
export const UV_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
/** UV as red (u) and green (v), a checker of 8 x 8 darkening every other cell so stretching shows. */
export const UV_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  vec2 cell = floor(vUv * 8.0);
  float checker = mod(cell.x + cell.y, 2.0);
  gl_FragColor = vec4(vec3(vUv, 0.15) * mix(1.0, 0.6, checker), 1.0);
}
`;

export function depthMaterial(): THREE.ShaderMaterial { return new THREE.ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG }); }
export function uvMaterial(): THREE.ShaderMaterial { return new THREE.ShaderMaterial({ vertexShader: UV_VERT, fragmentShader: UV_FRAG }); }
