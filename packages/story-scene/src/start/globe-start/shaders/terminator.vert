precision highp float;

varying vec2 vUv;
varying vec3 vNormal;

void main() {
  vUv = uv;
  // The normal in the globe's own frame, as the Sun (uLightDir, scene/surface.ts), not in the camera's (normalMatrix):
  // there the day would follow the camera round the globe, not the Sun. Uniform scale only, so mat3 is enough.
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
