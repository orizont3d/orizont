attribute float aBirth;
attribute float aPeak;
attribute float aDeath;
attribute float aIntensity;
attribute vec3 aColor;

uniform float uTime;      // Current simulation time
uniform float uFocusId;   // Selected quake ID
uniform float uIdleTime;  // Wall-clock seconds for pulse when paused

varying float vLife; 
varying float vShock;     // New: Pass shockwave intensity to fragment
varying vec3 vColor;
varying float vIntensity;
varying float vInstanceId;

void main() {
  vColor = aColor;
  vIntensity = aIntensity;
  vInstanceId = float(gl_InstanceID);

  // --- GPU CULLING: Collapse vertices outside lifecycle range ---
  // This ensures zero fragments are processed for inactive eruptions
  if (uTime < aBirth || uTime > aDeath) {
    gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    vLife = 0.0;
    vShock = 0.0;
    return;
  }

  float life = 0.0;
  float shockLife = 0.0;

  // --- Core Eruption Life ---
  float denomRise = max(0.0001, (aPeak - aBirth));
  float denomFall = max(0.0001, (aDeath - aPeak));
  if (uTime < aPeak) {
    life = (uTime - aBirth) / denomRise;
  } else {
    life = 1.0 - (uTime - aPeak) / denomFall;
  }

  // --- Shockwave Life ---
  // The shockwave happens quickly during the 'rise' phase
  float shockDuration = (aPeak - aBirth) * 1.5; 
  shockLife = clamp((uTime - aBirth) / shockDuration, 0.0, 1.0);
  
  float easedLife = smoothstep(0.0, 1.0, life);
  vLife = easedLife;
  
  // The shockwave expands from 1.0 to 4.0 scale and fades out
  // Use a 'sqrt' or 'pow' to make the expansion feel like it has momentum
  vShock = (1.0 - smoothstep(0.0, 1.0, shockLife)); 

  // --- Selection Pulse (uIdleTime so pulse continues when sim paused) ---
  float pulseScale = 1.0;
  if (abs(uFocusId - vInstanceId) < 0.1) {
    pulseScale = 1.0 + sin(uIdleTime * 10.0) * 0.4;
  }

  // Combine scaling:
  // Base geometry is scaled by the core lifecycle. 
  // We can "extrude" the geometry for the shockwave by using vShock in the fragment shader.
  vec3 transformed = position * easedLife * pulseScale;

  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
}