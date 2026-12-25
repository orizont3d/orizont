precision highp float;

varying float vLife;
varying float vShock; 
varying vec3 vColor;
varying float vIntensity;
varying float vInstanceId;

uniform float uFocusId;

void main() {
  float bloomGain = 6.0;
  if (abs(uFocusId - vInstanceId) < 0.1) bloomGain = 12.0;

  // Core color
  vec3 coreCol = vColor * vLife * vIntensity * bloomGain;

  // Shockwave ring: Only visible if vShock > 0
  // We simulate a ring by looking at the distance from the center (UVs or position)
  // Since this is an InstancedMesh of Spheres, we can use the alpha to create the ring
  float ring = smoothstep(0.4, 0.5, vShock) * (1.0 - smoothstep(0.5, 0.6, vShock));
  vec3 shockCol = vColor * ring * vShock * 15.0;

  gl_FragColor = vec4(coreCol + shockCol, max(vLife, ring * vShock));
}