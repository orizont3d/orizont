// The fog slices as Three geometry (N16): horizontal translucent planes, premultiplied, depth-tested but not written,
// fading out towards their edge so the stack has no visible rim. Shared by the map's fog layer and the diorama.
import * as THREE from 'three';
import { fogGlow, fogSlices, groundTint, type HeightFog } from '../core/height-fog';
import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';

const VERT = /* glsl */ `varying vec2 vLocal; varying vec3 vWorld; void main() { vLocal = position.xy; vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// UGlow is the city's light scattered in the slice (core/height-fog.ts fogGlow), added on top of
// the veil, so the low air reads lit from the streets (thick, magenta / warm) and the high air stays the sky's blue.
// With uAerial the slice's opacity follows the view's path through its layer (core/height-fog.ts
// aerialAlpha), with uSunGlow it is lit from behind by the Sun (sunGlow, after Quick_Grass sky.glsl, MIT), with uClear
// the metres round the camera stay clear. All off: the slice as before. Map only (up 'z': east, north, up).
export const FRAG = /* glsl */ `uniform vec3 uColor; uniform vec3 uGlow; uniform float uAlpha; uniform float uRadius; uniform float uAerial; uniform vec3 uCam; uniform vec3 uSunDir;
uniform float uSunGlow; uniform vec3 uSunGlowColor; uniform float uSunGlowPower; uniform float uClear; uniform float uDisc; varying vec2 vLocal; varying vec3 vWorld;
${RL_UNIFORMS_GLSL}
${RL_GLSL}
void main() {
  float a = uAlpha;
  vec3 v = vWorld - uCam; float d = max(length(v), 1e-3); vec3 vd = v / d;
  if (uAerial > 0.5) a = min(0.95, 1.0 - pow(1.0 - min(0.95, uAlpha), 1.0 / clamp(abs(vd.z), 0.03, 1.0)));
  // The slices are the disc's cylinder, cut at its radius (nothing drawn outside the globe), a 3 m soft rim;
  // otherwise the square's soft fade towards its edge.
  float rr = length(vLocal);
  if (uDisc > 0.5) { if (rr > uRadius) discard; a *= smoothstep(uRadius, uRadius - 3.0, rr); }
  else a *= smoothstep(uRadius, uRadius * 0.6, rr);
  if (uClear > 0.0) a *= smoothstep(uClear * 0.4, uClear, d);
  if (a < 0.002) discard;
  vec3 col = uColor + uGlow;
  // The veil takes the baked sky's colour just
  // above the horizon in the view's direction (the Sun's glow in it is the sky's own), not one flat colour
  if (uRl > 0.5 && uAerial > 0.5) col = rlHaze(vd) + uGlow;
  else if (uSunGlow > 0.0) { float c = max(dot(vd, uSunDir), 0.0); col += uSunGlowColor * uSunGlow * (0.65 * pow(c, uSunGlowPower) + 0.35 * pow(c, max(1.0, uSunGlowPower * 0.25))); }
  gl_FragColor = vec4(col * a, a); }`;

/** The slice's own colour: the fog's, towards fx.fogHeight.groundColor near the floor (core/height-fog.ts groundTint). */
const tintOf = (f: HeightFog, color: string, h: number) => { const c = new THREE.Color(color), w = groundTint(f, h); return w > 0 ? c.lerp(new THREE.Color(f.groundColor), w) : c; };

/** The slice's glow colour times its weight (black = no glow: the slice as it was). */
const glowOf = (f: HeightFog, h: number) => { const w = fogGlow(f, h); return w > 0 ? new THREE.Color(f.glow).multiplyScalar(w) : new THREE.Color(0, 0, 0); };

export interface FogStack { group: THREE.Group; setColor: (c: string) => void; dispose: () => void;
  /** The camera (scene units) and the unit direction to the Sun, every frame on the map. */
  setView: (cam: THREE.Vector3, sunDir: THREE.Vector3) => void;
  /** The slices read the map's realism light (three/realism-light-glsl.ts), on the map only. */
  adopt: (map: object) => void }

/** Slices in a square of `radius` metres around the origin, `up` = the scene's up axis ('z' on the map, 'y' in the
 *  diorama), standing on `floor` (scene units). With `disc` a circle of `radius` round the origin instead, every
 *  fragment past it discarded: the fog of the glass dome's cylinder. */
/** What a slice's material reads when another renderer makes it. */
export interface SliceUniforms { uColor: THREE.Color; uGlow: THREE.Color; uAlpha: number; uRadius: number }

export function fogStack(f: HeightFog, color: string, radius: number, up: 'y' | 'z', floor = 0, make?: (u: SliceUniforms) => THREE.Material, disc = false): FogStack {
  const group = new THREE.Group();
  const geom = disc ? new THREE.CircleGeometry(radius, 128) : new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mats: THREE.Material[] = [];
  const tints: THREE.Color[] = [];
  const heights: number[] = [];
  // Shared by every slice: set once per frame.
  const cam = new THREE.Vector3(0, 0, 1e6), sun = new THREE.Vector3(0, 0, 1);
  // the realism light's uniforms, one set for the stack (off until the map's own set is adopted)
  const rl = rlUniforms() as unknown as Record<string, { value: unknown }>;
  for (const s of fogSlices(f)) {
    const uColor = tintOf(f, color, s.height), uGlow = glowOf(f, s.height);
    const mat = make ? make({ uColor, uGlow, uAlpha: s.alpha, uRadius: radius }) : new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { ...rl, uColor: { value: uColor }, uGlow: { value: uGlow }, uAlpha: { value: s.alpha }, uRadius: { value: radius }, uAerial: { value: up === 'z' && f.aerial ? 1 : 0 }, uCam: { value: cam }, uSunDir: { value: sun },
        uSunGlow: { value: up === 'z' ? f.sunGlow ?? 0 : 0 }, uSunGlowColor: { value: new THREE.Color(f.sunGlowColor || '#ffc98f') }, uSunGlowPower: { value: f.sunGlowPower ?? 6 }, uClear: { value: up === 'z' ? f.clearNear ?? 0 : 0 }, uDisc: { value: disc ? 1 : 0 } },
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    mats.push(mat); tints.push(uColor); heights.push(s.height);
    const m = new THREE.Mesh(geom, mat);
    m.frustumCulled = false;
    m.renderOrder = 10;
    if (up === 'z') m.position.z = floor + s.height;
    else { m.rotation.x = -Math.PI / 2; m.position.y = floor + s.height; }
    group.add(m);
  }
  return {
    group,
    setColor: (c) => { tints.forEach((t, i) => t.copy(tintOf(f, c, heights[i]))); },
    dispose: () => { geom.dispose(); for (const m of mats) m.dispose(); },
    setView: (c, d) => { cam.copy(c); sun.copy(d); },
    adopt: (map) => { for (const m of mats) if (m instanceof THREE.ShaderMaterial) adoptRl(m.uniforms as Record<string, { value: unknown }>, map); },
  };
}
