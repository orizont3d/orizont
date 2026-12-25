// The hex board on the map (core/hex-board.ts): one instanced prism per resolution 9 part and per apron hexagon, each
// with its place, radius, turn, height and top color at BOTH ends of the step's one transition, so seven small prisms
// glide into their parent and end exactly coincident; the low-poly symbols as three more instanced meshes. Both sides
// of every face are drawn (the map's matrix mirrors y). Flat shading from the template's own face normals, a neutral
// light from the north-west; the top face is the data color as it is (never shaded), the sides the neutral tone. Per
// frame only uniforms change. Its own chunk, loaded by map/hex-board.ts.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRAY_SEA_OVER, LOWPOLY_TINTS, NO_DATA_COLOR, PIECE_COLORS, PIECE_COLORS_LOWPOLY, RIM_SHADE, WATER_LAYER, SIDE_SHADE, type BoardPhase, type BoardRes, type Piece, type PrismInstance } from '../core/hex-board';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';

const RISE = /* glsl */ `
float riseEase(float t, float delay, float span) {
  float u = span > 0.0 ? clamp((t - delay) / span, 0.0, 1.0) : step(delay, t);
  return 1.0 - pow(1.0 - u, 3.0);
}`;


export const LIGHT_GLSL = /* glsl */ `
precision highp sampler2DShadow;
uniform vec3 uSH[9]; uniform float uEnvK; uniform vec3 uAmbL; uniform vec3 uKeyL; uniform float uExposure;
uniform sampler2DShadow uShadow; uniform float uUseShadow; uniform float uShadowPx;
varying vec4 vSh; varying vec3 vN;
vec3 shIrr(vec3 n) {
  return uSH[0] * 0.282095 + uSH[1] * 0.488603 * n.y + uSH[2] * 0.488603 * n.z + uSH[3] * 0.488603 * n.x
    + uSH[4] * 1.092548 * n.x * n.y + uSH[5] * 1.092548 * n.y * n.z + uSH[6] * 0.315392 * (3.0 * n.z * n.z - 1.0)
    + uSH[7] * 1.092548 * n.x * n.z + uSH[8] * 0.546274 * (n.x * n.x - n.y * n.y);
}
float shadowAt() {
  if (uUseShadow < 0.5) return 1.0;
  vec3 c = vSh.xyz / vSh.w * 0.5 + 0.5;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  float z = c.z - 0.0015, s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += textureLod(uShadow, vec3(c.xy + vec2(float(i), float(j)) * uShadowPx, z), 0.0);
  return s / 9.0;
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(c, vec3(1.0 / 2.2)); }
vec3 herLight(vec3 albedo, float ndl) {
  vec3 l = uAmbL + uEnvK * max(shIrr(normalize(vN)), vec3(0.0)) + uKeyL * ndl * shadowAt();
  return toSrgb(aces(toLin(albedo) * l * uExposure));
}`;

export const PRISM_VERT = /* glsl */ `
attribute float aFace;   // 1 on the top face, 0 on the sides
attribute float aRad;    // 0 at the top's centre, 1 on its outline
attribute vec4 aA;       // from: x, y (local metres), radius, turn
attribute vec4 aB;       // to
attribute vec4 aH;       // height from, height to, the rise's delay (s), 1 = terrain only
attribute vec4 aCa;      // top color from, hatched
attribute vec4 aCb;      // top color to, hatched
attribute vec2 aHide;    // 1 = hidden, from and to
attribute vec2 aT;
attribute float aW;      // the cell's turn in the fade's wave, 0 at the city's middle, 1 at its farthest cell
uniform float uK; uniform float uTime; uniform float uCellRise; uniform float uGap; uniform vec3 uSun; uniform vec2 uShade; uniform vec3 uKeyDir; uniform float uHK;
varying vec3 vTop; varying float vHatch; varying float vFace; varying float vRad; varying float vShade; varying vec2 vLocal; varying float vR;
varying float vZ; varying float vNdl; varying vec2 vAlong;
varying vec4 vColA; varying vec4 vColB; varying vec2 vLayers;
uniform mat4 uLightVP; uniform float uDepthPass; uniform float uLift; uniform vec2 uShift; uniform vec2 uClip; varying vec4 vSh; varying vec3 vN; uniform float uFloor;
uniform float uWave; uniform float uMix; varying float vWave;
${RISE}
void main() {
  vec4 g = mix(aA, aB, uK);
  float hide = mix(aHide.x, aHide.y, uK);
  float r = g.z * (1.0 - uGap) * (1.0 - hide);
  float c = cos(g.w), s = sin(g.w);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
  vec2 nrm = vec2(c * normal.x - s * normal.y, s * normal.x + c * normal.y);
  float e = riseEase(uTime, aH.z, uCellRise);
  // Not yet risen: a flat plate one metre thick, its color on the map (the flat map the board rises from). The heights
  // follow the size transition, or (the style day's fade, uHK >= 0) the fade from terrain to residents. The fade as a
  // wave from the city's middle out, each cell on its own turn (aW), its height easing out with a small overshoot, its
  // color arriving with it (vWave).
  float hk = uHK > -0.5 ? uHK : uK;
  vWave = uMix;
  if (uWave > 0.0 && uHK > -0.5) {
    float t = clamp(uHK * (1.0 + uWave) - aW * uWave, 0.0, 1.0), o = t - 1.0;
    hk = 1.0 + o * o * o; // ease-out cubic, no overshoot
    vWave = uMix > -0.5 ? clamp(uMix * (1.0 + uWave) - aW * uWave, 0.0, 1.0) : uMix;
  }
  float h = max(mix(aH.x, aH.y, hk) * e, uLift > 0.0 ? 0.0 : 1.0) * (1.0 - hide);
  if (uLift > 0.0 && e <= 0.0) r = 0.0;
  // A cell that has no place on the end's map (alpha 2 at the end) is gone once its turn in the fade is over
  // (in the shadow pass too); the fragment shader dissolves it on the way.
  if (aCb.w > 1.5 && aCb.w < 2.5 && (uMix > -0.5 ? vWave : 1.0) >= 0.999) r = 0.0;
  // On the tray a rising cell comes up from the floor through the water: its base and its top both grow with it. On
  // the tray every prism reaches down to the tray's floor (uFloor) under the see-through water; its top stays where it
  // was (the lift plus its height).
  float zTop = h + uLift * e, zBase = uFloor * e;
  vec3 pos = vec3(g.xy + r * q, zBase + position.z * (zTop - zBase));
  vec4 col = mix(aCa, aCb, uK);
  vTop = col.rgb; vHatch = col.a; vFace = aFace; vRad = aRad; vLocal = pos.xy; vR = max(g.z, 1.0);
  vShade = mix(uShade.x, uShade.y, clamp(dot(normalize(vec3(nrm, normal.z)), uSun) / 0.7071, 0.0, 1.0));
  vColA = aCa; vColB = aCb; vLayers = aT; vZ = pos.z;
  vNdl = max(0.0, dot(normalize(vec3(nrm, normal.z)), uKeyDir));
  // Along the side face: the position's run along the face's own direction (a texture coordinate that does not stretch).
  vAlong = vec2(dot(pos.xy, vec2(-nrm.y, nrm.x)), pos.z);
  vN = normalize(vec3(nrm, normal.z));
  vSh = uLightVP * vec4(pos, 1.0);
  // The shadow pass draws the board from the key light.
  // The second tray at the end (uShift): the same board again beside the first; its shadows read where it stands.
  gl_Position = uDepthPass > 0.5 ? vSh : projectionMatrix * modelViewMatrix * vec4(pos + vec3(uShift, 0.0), 1.0);
  // Moved on the screen after the projection.
  if (uDepthPass < 0.5) gl_Position.xy += uClip * gl_Position.w;
}`;

export const PRISM_FRAG = /* glsl */ `
precision highp sampler2DArray;
${LIGHT_GLSL}
uniform float uDepthPass;
uniform vec3 uKeyDir;
uniform vec3 uSide; uniform vec3 uNoData; uniform float uOpacity; uniform float uRim;
uniform sampler2DArray uTex; uniform float uUseTex; uniform float uTexM; uniform float uLow; uniform vec3 uAmb; uniform vec3 uKey; uniform vec3 uWater;
varying vec3 vTop; varying float vHatch; varying float vFace; varying float vRad; varying float vShade; varying vec2 vLocal; varying float vR;
varying float vZ; varying float vNdl; varying vec2 vAlong;
varying vec4 vColA; varying vec4 vColB; varying vec2 vLayers;
/** 0 = the colors of the start, 1 = of the end; driven by the size transition, or by the style fade (uFade). */
uniform float uMix; uniform float uWave; varying float vWave;
// The texture's derivatives, taken in main() outside every branch (inside one they are undefined).
vec2 gdx; vec2 gdy;
vec3 material(vec2 uv, vec3 tint, float layer) {
  if (uUseTex < 0.5) return tint;
  // A layer + 10: the same material's texture in gray (over its own mean) times the class's color; then the
  // relief's path unchanged.
  float L = layer > 9.5 ? layer - 10.0 : layer;
  vec3 t = textureGrad(uTex, vec3(uv / uTexM, L), gdx, gdy).rgb;
  if (layer > 9.5) {
    float m = L < 0.5 ? 0.147 : L < 1.5 ? 0.81 : L < 2.5 ? 0.569 : L < 3.5 ? 0.342 : 0.569;
    return tint * clamp(dot(t, vec3(0.2126, 0.7152, 0.0722)) / m, 0.5, 1.5);
  }
  return layer > 4.5 ? uWater * (0.8 + 0.4 * t.r) : t;
}
vec3 herLightHue(vec3 albedo, float ndl) {
  vec3 lw = vec3(0.2126, 0.7152, 0.0722);
  vec3 top = uAmbL + uEnvK * max(shIrr(vec3(0.0, 0.0, 1.0)), vec3(0.0)) + uKeyL * max(uKeyDir.z, 0.0);
  vec3 here = uAmbL + uEnvK * max(shIrr(normalize(vN)), vec3(0.0)) + uKeyL * ndl * shadowAt();
  vec3 l = top * (dot(here, lw) / max(dot(top, lw), 1e-4));
  return toSrgb(aces(toLin(albedo) * l * uExposure));
}
// The same light's strength without its hue (white): for a color that must stay as written (a cell with no value).
vec3 herLightWhite(vec3 albedo, float ndl) {
  vec3 here = uAmbL + uEnvK * max(shIrr(normalize(vN)), vec3(0.0)) + uKeyL * ndl * shadowAt();
  return toSrgb(aces(toLin(albedo) * vec3(dot(here, vec3(0.2126, 0.7152, 0.0722))) * uExposure));
}
vec3 lit(vec3 c) { return uLow > 0.5 ? herLightHue(c, vNdl) : c; }
vec3 endOf(vec4 col, float layer, float w) {
  float rim = step(0.001, uRim) * smoothstep(0.94 - w, 0.94, vRad);
  if (layer > -0.5) {
    vec3 c = vFace > 0.5 ? material(vLocal, col.rgb, layer) * mix(1.0, 0.82, rim) : material(vAlong, col.rgb, layer);
    return uLow > 0.5 ? (layer > 9.5 ? herLightWhite(c, vNdl) : lit(c)) : c * (vFace > 0.5 ? 1.0 : vShade);
  }
  // A data end's sides in its own color, a little darker (0.85) for the turn of the face; never lit (a data color
  // is never tinted).
  if (vFace < 0.5) return col.rgb * 0.85;
  vec3 c = mix(col.rgb, uNoData, col.a * step(0.6, fract((vLocal.x + vLocal.y) / (vR * 0.3))));
  // A data color is never lit.
  return mix(c, uSide * uRim, rim);
}
void main() {
  // The derivative outside the branch (inside one it is undefined where a pixel quad spans a top and a side), and never
  // zero (smoothstep with equal edges is undefined).
  float w = max(fwidth(vRad) * 1.5, 1e-4);
  vec2 uvT = (vFace > 0.5 ? vLocal : vAlong) / uTexM;
  gdx = dFdx(uvT); gdy = dFdy(uvT);
  if (uDepthPass > 0.5) { gl_FragColor = vec4(1.0); return; }
  vec3 c;
  if (vLayers.x > -0.5 || vLayers.y > -0.5 || uMix > -0.5) {
    // The style day: each end's look, mixed.
    float m = uMix > -0.5 ? (uWave > 0.0 ? vWave : uMix) : 0.0;
    // A cell with no place on the end's map (alpha 2 at the end) dissolves with its turn of the fade (a fixed
    // dither, so it does not shimmer) and shows its start's look until it is gone.
    if (vColB.a > 1.5 && vColB.a < 2.5) {
      if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < m) discard;
      c = endOf(vColA, vLayers.x, w);
    } else
    c = m <= 0.0 ? endOf(vColA, vLayers.x, w) : m >= 1.0 ? endOf(vColB, vLayers.y, w) : mix(endOf(vColA, vLayers.x, w), endOf(vColB, vLayers.y, w), m);
    // A cell with no value seen as under shallow clear water: its soil, the water's color over it.
    if (vColB.a > 2.5) c = mix(c, uWater * 0.92, 0.2 * clamp(m, 0.0, 1.0));
  } else if (vFace > 0.5) {
    c = vTop;
    // No residents: diagonal stripes of the no-data gray over the neutral tone (in the board's own metres, so they hold still).
    float stripe = step(0.6, fract((vLocal.x + vLocal.y) / (vR * 0.3)));
    c = mix(c, uNoData, vHatch * stripe);
    // A thin neutral outline inside the top face keeps two cells of one class apart.
    c = mix(c, uSide * uRim, step(0.001, uRim) * smoothstep(0.94 - w, 0.94, vRad));
  } else {
    c = uLow > 0.5 ? lit(uSide) : uSide * vShade;
  }
  gl_FragColor = vec4(c, uOpacity);
}`;

export const PIECE_VERT = /* glsl */ `
attribute vec4 aP;   // x, y, the top of its prism (m), turn
attribute vec4 aS;   // footprint radius (m), height (m), its size's resolution (-1 = always), the rise's delay (s)
uniform float uK; uniform float uResA; uniform float uResB; uniform float uTime; uniform float uCellRise; uniform vec3 uSun; uniform vec3 uKeyDir;
uniform mat4 uLightVP; uniform float uDepthPass; uniform float uLift; uniform vec2 uShift; uniform vec2 uClip; varying vec4 vSh; varying vec3 vN;
varying float vShade; varying float vNdl;
${RISE}
void main() {
  float own = aS.z < 0.0 ? 1.0 : (abs(aS.z - uResA) < 0.5 ? 1.0 - uK : 0.0) + (abs(aS.z - uResB) < 0.5 ? uK : 0.0);
  // The symbols of a size are there only near that size's end of the transition.
  float w = smoothstep(0.6, 1.0, own);
  float e = riseEase(uTime, aS.w, uCellRise);
  float pop = uCellRise > 0.0 ? clamp((uTime - aS.w - uCellRise) / 0.3, 0.0, 1.0) : 1.0;
  float k = w * pop;
  float c = cos(aP.w), s = sin(aP.w);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y);
  vec2 nrm = vec2(c * normal.x - s * normal.y, s * normal.x + c * normal.y);
  vec3 pos = vec3(aP.xy + q * aS.x * k, max(aP.z * e, 1.0) + position.z * aS.y * k + uLift * e);
  vShade = 0.66 + 0.34 * max(0.0, dot(normalize(vec3(nrm, normal.z)), uSun));
  vNdl = max(0.0, dot(normalize(vec3(nrm, normal.z)), uKeyDir));
  vN = normalize(vec3(nrm, normal.z));
  vSh = uLightVP * vec4(pos, 1.0);
  // The second tray at the end (uShift): the same board again beside the first; its shadows read where it stands.
  gl_Position = uDepthPass > 0.5 ? vSh : projectionMatrix * modelViewMatrix * vec4(pos + vec3(uShift, 0.0), 1.0);
  // Moved on the screen after the projection.
  if (uDepthPass < 0.5) gl_Position.xy += uClip * gl_Position.w;
}`;

export const PIECE_FRAG = /* glsl */ `
${LIGHT_GLSL}
uniform vec3 uColor; uniform float uOpacity; uniform float uLow; uniform float uDepthPass; uniform float uMatte;
varying float vShade; varying float vNdl;
void main() {
  if (uDepthPass > 0.5) { gl_FragColor = vec4(1.0); return; }
  // Mostly their own color, a little of the light's shading.
  vec3 c = uLow > 0.5 ? herLight(uColor, vNdl) : uColor * vShade;
  gl_FragColor = vec4(mix(c, uColor * (0.86 + 0.14 * vNdl), uMatte), uOpacity);
}`;

export const SOLID_VERT = /* glsl */ `
uniform mat4 uLightVP; uniform float uDepthPass; uniform float uWall; uniform float uR; uniform vec3 uKeyDir; uniform vec2 uC; uniform vec2 uZ; uniform vec2 uShift; uniform vec2 uClip;
varying vec4 vSh; varying vec3 vN; varying float vNdl; varying vec2 vUvW; varying vec3 vPos;
void main() {
  vec3 pos = position; vPos = pos;
  vN = normalize(normal); vNdl = max(0.0, dot(vN, uKeyDir));
  // Once around the wall and once up it, once across a cap.
  vec2 d = pos.xy - uC;
  vUvW = uWall > 0.5 && abs(vN.z) < 0.5 ? vec2(atan(d.y, d.x) / 6.2831853 + 0.5, (pos.z - uZ.x) / max(uZ.y, 1.0)) : d / (2.0 * uR) + 0.5;
  vSh = uLightVP * vec4(pos, 1.0);
  // The second tray at the end (uShift): the same board again beside the first; its shadows read where it stands.
  gl_Position = uDepthPass > 0.5 ? vSh : projectionMatrix * modelViewMatrix * vec4(pos + vec3(uShift, 0.0), 1.0);
  // Moved on the screen after the projection.
  if (uDepthPass < 0.5) gl_Position.xy += uClip * gl_Position.w;
}`;
export const SOLID_FRAG = /* glsl */ `
precision highp sampler2DArray;
${LIGHT_GLSL}
uniform float uDepthPass; uniform sampler2DArray uTex; uniform float uUseTex; uniform float uTexM; uniform float uLayer; uniform vec3 uTint; uniform float uAlpha;
uniform sampler2D uEnvMap; uniform float uUseEnv; uniform vec3 uCam; uniform float uCatcher; uniform vec3 uBg; uniform vec2 uShift; uniform vec3 uKeyDir; uniform float uGrain;
varying float vNdl; varying vec2 vUvW; varying vec3 vPos;
const float PI = 3.14159265;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec2 uv = vUvW / uTexM, dx = dFdx(uv), dy = dFdy(uv);
  if (uDepthPass > 0.5) { gl_FragColor = vec4(1.0); return; }
  // The ground under the tray: the background's own color, darkened only where the tray's shadow falls.
  if (uCatcher > 0.5) { gl_FragColor = vec4(uBg * 0.55, (1.0 - shadowAt()) * 0.45 * uAlpha); return; }
  vec3 t = uUseTex > 0.5 ? textureGrad(uTex, vec3(uv, uLayer), dx, dy).rgb : uTint;
  if (uGrain > 0.5) {
    float l = dot(t, vec3(0.2126, 0.7152, 0.0722)) / 0.81;
    float fade = 1.0 - smoothstep(3.0, 8.0, max(length(dx), length(dy)) * 512.0);
    // 18:32: and a second, large level, soft patches of sand (value noise on the ground, ~600 m, about +-20 %), so the
    // bed reads as sand from the steps' distance too; no edge and no fine frequency, so nothing shimmers.
    float patches = (vnoise(vPos.xy / 600.0) * 0.65 + vnoise(vPos.xy / 260.0 + 17.0) * 0.35) * 2.0 - 1.0;
    vec3 c = uTint * (1.0 + clamp(l - 1.0, -0.3, 0.3) * 5.5 * fade * (uUseTex > 0.5 ? 1.0 : 0.0)) * (1.0 + 0.2 * patches);
    gl_FragColor = vec4(herLight(c, vNdl), uAlpha);
    return;
  }
  if (uLayer > 4.5) {
    vec3 v = normalize(vPos + vec3(uShift, 0.0) - uCam);
    vec3 n = normalize(vec3((t.r - 0.5) * 0.08, (t.g - 0.5) * 0.08, 1.0));
    vec3 r = reflect(v, n);
    vec2 e = vec2(atan(-r.y, r.x) / (2.0 * PI) + 0.5, asin(clamp(r.z, -1.0, 1.0)) / PI + 0.5);
    vec3 sky = uUseEnv > 0.5 ? textureGrad(uEnvMap, e, vec2(0.0), vec2(0.0)).rgb : uTint;
    vec3 base = herLight(uTint * (0.8 + 0.4 * (uUseTex > 0.5 ? t.r : 0.5)), vNdl);
    float f0 = 0.028, fr = f0 + (1.0 - f0) * pow(1.0 - abs(dot(-v, n)), 5.0);
    vec3 c = mix(vec3(0.33, 0.66, 0.86) * (0.88 + 0.24 * t.r), min(sky * 1.45, vec3(1.0)), 0.45 + 0.4 * fr);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(mix(vec3(l), c, 1.3), 0.0, 1.0);
    c += vec3(1.0, 0.8, 0.56) * pow(max(dot(r, uKeyDir), 0.0), 60.0) * 0.55;
    c = min(c, vec3(1.0));
    gl_FragColor = vec4(c, uAlpha * clamp(0.42 + 0.55 * fr, 0.0, 0.68));
    return;
  }
  gl_FragColor = vec4(herLight(t, vNdl), uAlpha);
}`;
export const DOME_VERT = /* glsl */ `
varying vec3 vP; varying vec3 vN;
void main() { vP = position; vN = normalize(normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const DOME_FRAG = /* glsl */ `
uniform float uR; uniform float uOpacity;
varying vec3 vP; varying vec3 vN;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float rim = pow(1.0 - abs(vN.z), 2.5);
  vec2 q = vP.xy / uR * 18.0;
  float frost = mix(hash(floor(q)), hash(floor(q) + 1.0), 0.5);
  float a = (0.05 + 0.32 * rim + 0.05 * frost) * uOpacity;
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.82, 0.95, 1.0), rim), a);
}`;

/** A flag's cloth or a sign's board: a quad turned to the camera about the vertical, its text from one atlas; it rises
 *  with its cell (nothing before its turn). */
export const BANNER_VERT = /* glsl */ `
attribute vec4 aB;   // x, y, the top of its cell (m), the rise's delay (s)
attribute vec4 aS;   // width, height, mast height (m), 1 = a sign (beside its post, a little off it), 0 = a flag (beside its mast)
attribute vec4 aUv;  // its text in the atlas: u0, v0, u1, v1
attribute float aTray; // 0 on every tray, 1 only on the first, 2 only on the second (the end's two titles)
uniform vec3 uCam; uniform float uTime; uniform float uCellRise; uniform float uLift; uniform vec2 uShift; uniform vec2 uClip; uniform float uPass;
varying vec2 vUv;
${RISE}
void main() {
  float e = riseEase(uTime, aB.w, uCellRise);
  float pop = uCellRise > 0.0 ? clamp((uTime - aB.w - uCellRise) / 0.3, 0.0, 1.0) : 1.0;
  vec2 to = uCam.xy - aB.xy - uShift; to = length(to) > 1e-3 ? normalize(to) : vec2(0.0, -1.0);
  // To the viewer's right when facing the camera (the text reads left to right, not mirrored).
  vec2 right = vec2(-to.y, to.x);
  float on = aTray < 0.5 || abs(aTray - 1.0 - uPass) < 0.5 ? 1.0 : 0.0;
  float w = aS.x * pop * on, h = aS.y * pop * on, x0 = aS.w > 0.5 ? 0.04 : 0.0; // a sign hangs just beside its post, never across its text
  vec2 xy = aB.xy + uShift + right * (x0 + position.x) * w;
  float top = (aB.z + uLift) * e + aS.z * pop;
  float z = top - h + position.y * h;
  vUv = mix(aUv.xy, aUv.zw, position.xy);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(xy, z, 1.0);
  gl_Position.xy += uClip * gl_Position.w;
}`;
export const BANNER_FRAG = /* glsl */ `
uniform sampler2D uAtlas; uniform float uOpacity;
varying vec2 vUv;
void main() { vec4 t = texture2D(uAtlas, vUv); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb, uOpacity); }`;

/** Points falling on the step's clock, wrapping at the board's foot. */
export const SNOW_VERT = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform float uU; uniform float uTop; uniform float uFall; uniform float uPx;
void main() {
  vec3 p = position;
  p.z = mod(p.z - uU * uFall * (0.6 + 0.8 * aSeed), uTop);
  p.x += sin(uU * 0.6 + aSeed * 6.283) * 40.0;
  gl_PointSize = aSize * uPx;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
export const SNOW_FRAG = /* glsl */ `
uniform sampler2D uSprite; uniform vec3 uColor; uniform float uOpacity;
// The three.js sprites are white on black (made for additive blending): their brightness is the flake's alpha.
void main() { vec4 t = texture2D(uSprite, gl_PointCoord); float a = max(t.r, max(t.g, t.b)) * t.a; if (a < 0.05) discard; gl_FragColor = vec4(uColor, a * uOpacity); }`;

/** The unit prism: radius 1, first vertex at angle 0, z from 0 to 1; the top as a fan, six side quads, no floor. */
export function prismTemplate(): { position: Float32Array; normal: Float32Array; face: Float32Array; rad: Float32Array } {
  const p: number[] = [], n: number[] = [], f: number[] = [], r: number[] = [];
  const v = (i: number): [number, number] => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)];
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, face: number, rad: number) => { p.push(x, y, z); n.push(nx, ny, nz); f.push(face); r.push(rad); };
  for (let i = 0; i < 6; i++) {
    const a = v(i), b = v(i + 1);
    put(0, 0, 1, 0, 0, 1, 1, 0); put(a[0], a[1], 1, 0, 0, 1, 1, 1); put(b[0], b[1], 1, 0, 0, 1, 1, 1);
    const mid = ((i + 0.5) * Math.PI) / 3, nx = Math.cos(mid), ny = Math.sin(mid);
    put(a[0], a[1], 0, nx, ny, 0, 0, 1); put(b[0], b[1], 0, nx, ny, 0, 0, 1); put(b[0], b[1], 1, nx, ny, 0, 0, 1);
    put(a[0], a[1], 0, nx, ny, 0, 0, 1); put(b[0], b[1], 1, nx, ny, 0, 0, 1); put(a[0], a[1], 1, nx, ny, 0, 0, 1);
  }
  return { position: new Float32Array(p), normal: new Float32Array(n), face: new Float32Array(f), rad: new Float32Array(r) };
}

/** A template with flat faces: z up, footprint radius 1, height 1. */
function flat(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)).map((x) => { x.deleteAttribute('uv'); return x; }))!;
  g.computeVertexNormals();
  return g;
}
const zUp = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);

export function treeTemplate(): THREE.BufferGeometry {
  const hc = 1 / 2.25;
  return flat([[1, 0], [1.15 / 1.5, 0.6], [0.8 / 1.5, 1.25]].map(([r, at]) => zUp(new THREE.ConeGeometry(r, hc, 3)).translate(0, 0, hc / 2 + at * hc)));
}
/** A house: a block with a four-sided roof. */
export function houseTemplate(): THREE.BufferGeometry {
  return flat([new THREE.BoxGeometry(1.4, 1.4, 0.62).translate(0, 0, 0.31), zUp(new THREE.ConeGeometry(1.12, 0.38, 4)).rotateZ(Math.PI / 4).translate(0, 0, 0.62 + 0.19)]);
}
export function cloudTemplate(): THREE.BufferGeometry {
  return flat([[1, -1.55], [1.2, 0], [0.8, 1.55]].map(([r, x]) => new THREE.IcosahedronGeometry(r / 1.2, 1).translate(x / 1.2, 0, 0)));
}

/** A label's surface in the atlas: a sign's board as planks of wood with their grain, a flag's cloth woven, with
 *  the soft light and shade of its folds; a thin dark edge round both. */
function paintSurface(g: CanvasRenderingContext2D, kind: 'flag' | 'sign', x: number, y: number, w: number, h: number, seed: number) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (kind === 'sign') {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#c99e6a'); grad.addColorStop(0.5, '#b88b58'); grad.addColorStop(1, '#a47848');
    g.fillStyle = grad; g.fillRect(x, y, w, h);
    // The grain: long wavy lines along the board, some darker, from the label's own seed (the same each time).
    for (let k = 0; k < 14; k++) {
      const yy = y + ((k + 0.5) / 14) * h, a = 0.8 + ((k * 37 + seed * 11) % 7) * 0.35, ph = (k * 1.7 + seed) % 6.28;
      g.strokeStyle = k % 3 === 0 ? 'rgba(80, 48, 22, 0.35)' : 'rgba(110, 70, 36, 0.18)'; g.lineWidth = k % 3 === 0 ? 1.4 : 0.8;
      g.beginPath();
      for (let xx = x; xx <= x + w; xx += 6) { const yv = yy + Math.sin(xx / (18 + k) + ph) * a; if (xx === x) g.moveTo(xx, yv); else g.lineTo(xx, yv); }
      g.stroke();
    }
    // Two planks: the seam across the middle.
    g.strokeStyle = 'rgba(60, 36, 16, 0.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
  } else {
    g.fillStyle = '#f3ead8'; g.fillRect(x, y, w, h);
    // The weave: fine threads both ways.
    g.strokeStyle = 'rgba(120, 100, 70, 0.07)'; g.lineWidth = 1;
    for (let xx = x; xx < x + w; xx += 3) { g.beginPath(); g.moveTo(xx + 0.5, y); g.lineTo(xx + 0.5, y + h); g.stroke(); }
    for (let yy = y; yy < y + h; yy += 3) { g.beginPath(); g.moveTo(x, yy + 0.5); g.lineTo(x + w, yy + 0.5); g.stroke(); }
    // The folds: soft vertical bands of light and shade.
    const grad = g.createLinearGradient(x, 0, x + w, 0);
    for (let k = 0; k <= 6; k++) grad.addColorStop(k / 6, k % 2 ? 'rgba(90, 70, 40, 0.10)' : 'rgba(255, 255, 255, 0.10)');
    g.fillStyle = grad; g.fillRect(x, y, w, h);
  }
  g.restore();
  g.strokeStyle = kind === 'sign' ? '#4a3220' : '#26322e'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
}

/** A flag's mast or a sign's post: a thin six-sided pole, radius 1, height 1. */
export function mastTemplate(): THREE.BufferGeometry {
  return flat([zUp(new THREE.CylinderGeometry(1, 1, 1, 6)).translate(0, 0, 0.5)]);
}
/** A small low-poly sphere, flattened. */
export function stoneTemplate(): THREE.BufferGeometry {
  return flat([new THREE.IcosahedronGeometry(1, 0).scale(1, 1, 0.8).translate(0, 0, 0.5)]);
}

let skyTex: Promise<THREE.Texture | null> | null = null;
function envSky(): Promise<THREE.Texture | null> {
  if (!skyTex) skyTex = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/lowpoly/envmap-ldr.jpg`).then((t) => { t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t as THREE.Texture; }, () => null);
  return skyTex;
}

let layersTex: Promise<THREE.DataArrayTexture | null> | null = null;
export function lowpolyLayers(): Promise<THREE.DataArrayTexture | null> {
  if (!layersTex) layersTex = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const S = img.width, n = Math.round(img.height / S), cv = document.createElement('canvas');
        cv.width = S; cv.height = S * n;
        const g = cv.getContext('2d')!; g.drawImage(img, 0, 0);
        const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, S, S * n).data.buffer), S, S, n);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
        t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
        resolve(t);
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = `${import.meta.env.BASE_URL}textures/lowpoly/lowpoly-layers.jpg`;
  });
  return layersTex;
}
let flakes: Promise<THREE.Texture[]> | null = null;
function snowflakes(): Promise<THREE.Texture[]> {
  if (!flakes) {
    const l = new THREE.TextureLoader();
    flakes = Promise.all([1, 2, 3, 4, 5].map((i) => l.loadAsync(`${import.meta.env.BASE_URL}textures/lowpoly/snowflake${i}.png`).then((t) => t as THREE.Texture, () => null))).then((a) => a.filter((t): t is THREE.Texture => t !== null));
  }
  return flakes;
}

export interface BoardLabel { x: number; y: number; top: number; delay: number; text: string; kind: 'flag' | 'sign'; mast: number; h: number; /** 0 every tray, 1 the first only, 2 the second only. */ tray?: number }

export interface BoardDraw {
  prisms: PrismInstance[];
  /** The symbols of every size in use, each with the top of its prism (m) and its cell's rise delay (s). */
  pieces: (Piece & { top: number; delay: number })[];
  clouds: { x: number; y: number; z: number; r: number; turn: number }[];
  from: BoardRes; to: BoardRes;
  sideColor: string; gap: number; cellRise: number; opacity: number;
  labels?: BoardLabel[];
  style?: { textures: boolean; texMeters: number; light: 'neutral' | 'lowpoly'; snow: boolean; lowpoly: boolean;
    /** A circle of radius r (m) about cx, cy; the sea's top and the wall's top (m). */
    globe?: { r: number; cx: number; cy: number; seaTop: number; wallTop: number; /** The glass dome. */ dome?: boolean;
      /** The end: a second tray this far east (m), the park access on it. */ twin?: number; /** Seconds over which the two trays come to be seen the same. */ align?: number }; /** The top faces fade from the start's look to the end's on the step's clock (BoardPhase.fade). */ fade?: boolean;
    /** The fade as a wave from the middle out; the share of the fade the wave's spread takes (0 = all at once). */ wave?: number };
}

const SUN = new THREE.Vector3(-0.5, 0.5, 0.707).normalize();
const KEY_DIR = new THREE.Vector3(0.41, -0.41, 0.82).normalize();
const AMB = new THREE.Color(0xa2ffff).multiplyScalar(0.42).lerp(new THREE.Color(1, 1, 1).multiplyScalar(0.42), 0.5);
const KEY = new THREE.Color(0xffcb8e).multiplyScalar(0.72);
export const ENV_SH = [1.5047, 1.3662, 1.6358, -0.0313, 0.0361, 0.1149, 0.8542, 0.8853, 1.2194, 0.1729, 0.1548, 0.1887, 0.1389, 0.1339, 0.1578, 0.0090, 0.0389, 0.0780, 0.2185, 0.2509, 0.3777, 0.0230, 0.0369, 0.0619, 0.0837, 0.0793, 0.0930];
const lin = (hex: number, k: number) => new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(k);
/** The light's strengths in linear light: ambient 0xa2ffff, the environment, the key. */
const HER = { amb: lin(0xa2ffff, 0.25), env: 0.35, key: lin(0xffcb8e, 1.1), exposure: 1 };
const SHADOW_PX = 2048;
// The colors as they are written to the map's canvas (as MapLibre writes its own): no conversion.
const raw = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export class HexBoardLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private data: BoardDraw;
  private meshes: THREE.Mesh[] = [];
  private prism?: THREE.ShaderMaterial;
  private ghost?: THREE.ShaderMaterial;
  private ghostMesh?: THREE.Mesh;
  private pieceMats: THREE.ShaderMaterial[] = [];
  private snowMats: THREE.ShaderMaterial[] = [];
  private bannerMats: THREE.ShaderMaterial[] = [];
  /** Uniforms every material shares (one object each, so one write reaches them all). */
  private shared = {
    uLightVP: { value: new THREE.Matrix4() }, uDepthPass: { value: 0 }, uLift: { value: 0 }, uFloor: { value: 0 }, uShift: { value: new THREE.Vector2(0, 0) }, uClip: { value: new THREE.Vector2(0, 0) },
    uSH: { value: Array.from({ length: 9 }, (_, i) => new THREE.Vector3(ENV_SH[i * 3], ENV_SH[i * 3 + 1], ENV_SH[i * 3 + 2])) },
    uEnvK: { value: HER.env }, uAmbL: { value: HER.amb }, uKeyL: { value: HER.key }, uExposure: { value: HER.exposure },
    uShadow: { value: null as THREE.DepthTexture | null }, uUseShadow: { value: 0 }, uShadowPx: { value: 1 / SHADOW_PX },
  };
  private shadowRT?: THREE.WebGLRenderTarget;
  private sky = { value: null as THREE.Texture | null }; private useSky = { value: 0 };
  /** The map camera's position in the board's metres (the water's reflection), each frame. */
  private camPos = { value: new THREE.Vector3(0, 0, 1e5) };
  /** Which tray is drawn now (0 the first, 1 the second). */
  private pass = { value: 0 };
  private shadowKey = '';
  private phaseNow: BoardPhase;
  private warned = false;
  /** False once the layer could not draw (map/hex-board.ts then takes it away). */
  ok = true;

  constructor(id: string, centre: [number, number], data: BoardDraw) {
    this.id = id; this.data = data;
    this.phaseNow = { riseT: 1e6, from: data.from, to: data.to, k: 1, crossfade: false };
    localFrame(centre, this.origin);
  }

  /** Another step: the instances again (a few thousand numbers), the clock's uniforms kept. */
  set(data: BoardDraw) { this.data = data; if (this.map) this.build(); }

  /** The step's phase: uniforms only. */
  phase(p: BoardPhase) {
    this.phaseNow = p;
    this.apply();
    this.map?.triggerRepaint();
  }

  private apply() {
    const p = this.phaseNow, d = this.data;
    if (this.prism) {
      const u = this.prism.uniforms;
      u.uTime.value = p.riseT; u.uK.value = p.crossfade ? 0 : p.k; u.uOpacity.value = d.opacity * (p.crossfade ? 1 - p.k : 1);
      u.uMix.value = d.style ? (d.style.globe?.twin ? 0 : d.style.fade ? p.fade ?? 0 : u.uK.value < 0.5 ? 0 : 1) : -1;
      u.uHK.value = d.style?.fade ? (d.style.globe?.twin ? 0 : p.fade ?? 0) : -1;
      const see = p.crossfade || d.opacity < 1;
      if (this.prism.transparent !== see) { this.prism.transparent = see; this.prism.needsUpdate = true; }
    }
    if (this.ghost && this.ghostMesh) {
      // Reduced motion: the size the step ends on, fading in over the size it starts from; nothing glides.
      this.ghostMesh.visible = p.crossfade && p.k > 0;
      this.ghost.uniforms.uTime.value = p.riseT; this.ghost.uniforms.uK.value = 1; this.ghost.uniforms.uOpacity.value = d.opacity * p.k;
      this.ghost.uniforms.uMix.value = d.style ? 1 : -1;
    }
    // The tray's solid parts share the list (for the shadow pass) without the rise's clock.
    for (const m of this.pieceMats) { if (!m.uniforms.uTime) continue; m.uniforms.uTime.value = p.riseT; m.uniforms.uK.value = p.crossfade ? (p.k < 0.5 ? 0 : 1) : p.k; }
    for (const m of this.snowMats) if (m.uniforms.uU) m.uniforms.uU.value = p.u ?? 0;
    for (const m of this.bannerMats) m.uniforms.uTime.value = p.riseT;
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    try { this.renderer = mapRenderer(map, gl); } catch { this.ok = false; return; }
    this.build();
  }

  onRemove() {
    this.clear();
    this.shadowRT?.dispose(); this.shadowRT = undefined;
    releaseMapRenderer(this.renderer); this.renderer = undefined; this.map = undefined;
  }

  private clear() {
    for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); }
    if (this.ghostMesh) this.scene.remove(this.ghostMesh);
    this.meshes = [];
    for (const m of [this.prism, this.ghost, ...this.pieceMats, ...this.snowMats, ...this.bannerMats]) { (m?.uniforms?.uAtlas?.value as THREE.Texture | undefined)?.dispose(); m?.dispose(); }
    this.prism = undefined; this.ghost = undefined; this.ghostMesh = undefined; this.pieceMats = []; this.snowMats = []; this.bannerMats = [];
  }

  private build() {
    this.clear();
    const d = this.data, n = d.prisms.length;
    if (!n) return;
    const t = prismTemplate();
    const aA = new Float32Array(n * 4), aB = new Float32Array(n * 4), aH = new Float32Array(n * 4), aCa = new Float32Array(n * 4), aCb = new Float32Array(n * 4), aHide = new Float32Array(n * 2), aT = new Float32Array(n * 2), aW = new Float32Array(n);
    // The wave's order: each city cell's distance from the city cells' middle, 0..1 (the terrain-only ones last).
    let wx = 0, wy = 0, wn = 0, wf = 1;
    for (const p of d.prisms) if (p.kind !== 'terrain') { wx += p.to.x; wy += p.to.y; wn += 1; }
    wx /= Math.max(1, wn); wy /= Math.max(1, wn);
    for (const p of d.prisms) if (p.kind !== 'terrain') wf = Math.max(wf, Math.hypot(p.to.x - wx, p.to.y - wy));
    d.prisms.forEach((p, i) => {
      aW[i] = p.kind === 'terrain' ? 1 : Math.min(1, Math.hypot(p.to.x - wx, p.to.y - wy) / wf);
      aA.set([p.from.x, p.from.y, p.from.radius, p.from.rot], i * 4);
      aB.set([p.to.x, p.to.y, p.to.radius, p.to.rot], i * 4);
      aH.set([p.from.height, p.to.height, p.delay, p.kind === 'terrain' ? 1 : 0], i * 4);
      const ca = raw(p.from.color), cb = raw(p.to.color);
      aCa.set([ca.r, ca.g, ca.b, p.from.outline ? 2 : p.from.wet ? 3 : p.from.hatch ? 1 : 0], i * 4);
      aCb.set([cb.r, cb.g, cb.b, p.to.outline ? 2 : p.to.wet ? 3 : p.to.hatch ? 1 : 0], i * 4);
      aHide.set([p.from.hidden ? 1 : 0, p.to.hidden ? 1 : 0], i * 2);
      aT.set([p.from.layer ?? -1, p.to.layer ?? -1], i * 2);
    });
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(t.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(t.normal, 3));
    geo.setAttribute('aFace', new THREE.BufferAttribute(t.face, 1));
    geo.setAttribute('aRad', new THREE.BufferAttribute(t.rad, 1));
    for (const [name, arr, size] of [['aA', aA, 4], ['aB', aB, 4], ['aH', aH, 4], ['aCa', aCa, 4], ['aCb', aCb, 4], ['aHide', aHide, 2], ['aT', aT, 2], ['aW', aW, 1]] as const) geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
    geo.instanceCount = n;
    const st = d.style, low = st?.light === 'lowpoly' ? 1 : 0;
    // Here the lowest prism (the plinth, 30 m; a river cell 25 m) a little above it.
    this.shared.uLift.value = st?.globe ? st.globe.r * 0.0373 - TRAY_SEA_OVER : 0;
    this.shared.uFloor.value = st?.globe ? st.globe.r * 0.0093 : 0;
    const uniforms = () => ({ ...this.shared, uTex: { value: null as THREE.DataArrayTexture | null }, uUseTex: { value: 0 }, uTexM: { value: st?.texMeters ?? 160 }, uLow: { value: low }, uMix: { value: -1 }, uHK: { value: -1 }, uWave: { value: st?.wave ?? 0 }, uAmb: { value: AMB }, uKey: { value: KEY }, uKeyDir: { value: KEY_DIR }, uWater: { value: raw('#55aaff') }, uK: { value: 1 }, uTime: { value: 1e6 }, uCellRise: { value: d.cellRise }, uGap: { value: d.gap }, uSun: { value: SUN }, uSide: { value: raw(d.sideColor) }, uNoData: { value: raw(NO_DATA_COLOR) }, uShade: { value: new THREE.Vector2(SIDE_SHADE[0], SIDE_SHADE[1]) }, uOpacity: { value: d.opacity }, uRim: { value: RIM_SHADE } });
    this.prism = new THREE.ShaderMaterial({ vertexShader: PRISM_VERT, fragmentShader: PRISM_FRAG, uniforms: uniforms(), transparent: d.opacity < 1, depthWrite: true, side: THREE.DoubleSide });
    this.ghost = new THREE.ShaderMaterial({ vertexShader: PRISM_VERT, fragmentShader: PRISM_FRAG, uniforms: uniforms(), transparent: true, depthWrite: true, side: THREE.DoubleSide });
    const main = new THREE.Mesh(geo, this.prism);
    this.ghostMesh = new THREE.Mesh(geo, this.ghost);
    this.ghostMesh.visible = false; this.ghostMesh.renderOrder = 1;
    this.add(main); this.add(this.ghostMesh);
    // The geometry is shared by the two meshes: disposed once.
    this.meshes = [main];
    if (st?.textures) {
      const mats = [this.prism, this.ghost];
      void lowpolyLayers().then((t) => { if (!t) return; for (const m of mats) { if (!m) continue; m.uniforms.uTex.value = t; m.uniforms.uUseTex.value = 1; } this.map?.triggerRepaint(); });
    }

    const pc = st?.lowpoly ? PIECE_COLORS_LOWPOLY : { ...PIECE_COLORS, stone: PIECE_COLORS_LOWPOLY.stone };
    const kinds: [Piece['kind'], THREE.BufferGeometry, string][] = [['tree', treeTemplate(), pc.tree], ['house', houseTemplate(), pc.house], ['stone', stoneTemplate(), pc.stone], ['bankstone', stoneTemplate(), PIECE_COLORS_LOWPOLY.bankstone]];
    for (const [kind, template, color] of kinds) {
      const list = d.pieces.filter((p) => p.kind === kind);
      if (!list.length) { template.dispose(); continue; }
      const aP = new Float32Array(list.length * 4), aS = new Float32Array(list.length * 4);
      list.forEach((p, i) => { aP.set([p.x, p.y, p.top, p.turn], i * 4); aS.set([p.r, p.h, p.res, p.delay], i * 4); });
      this.addPieces(template, aP, aS, list.length, color, 1);
    }
    if (d.clouds.length) {
      const aP = new Float32Array(d.clouds.length * 4), aS = new Float32Array(d.clouds.length * 4);
      d.clouds.forEach((c, i) => { aP.set([c.x, c.y, c.z, c.turn], i * 4); aS.set([c.r, c.r, -1, 0], i * 4); });
      this.addPieces(cloudTemplate(), aP, aS, d.clouds.length, PIECE_COLORS.cloud, d.style?.lowpoly ? 1 : 0.85, d.style?.lowpoly ? 0.8 : 0);
    }
    if (d.labels?.length) this.addLabels(d.labels);
    if (st?.globe) { this.addGlobe(st.globe); console.info(`hex board tray: radius ${Math.round(st.globe.r)} m at ${Math.round(st.globe.cx)}, ${Math.round(st.globe.cy)}, water top ${st.globe.seaTop.toFixed(0)} m, ${this.meshes.length} meshes`); }
    if (st?.snow) this.addSnow(d.prisms.reduce((m, p) => Math.max(m, p.to.height), 0));
    this.fitLight(low === 1);
    this.apply();
    this.map?.triggerRepaint();
  }

  /** The flags and signs: the masts as one more instanced symbol (they cast shadows), the cloths as camera-facing quads
   *  with their texts drawn once into one atlas (one draw for all). */
  private addLabels(labels: NonNullable<BoardDraw['labels']>) {
    const n = labels.length;
    const aP = new Float32Array(n * 4), aS = new Float32Array(n * 4);
    labels.forEach((l, i) => { aP.set([l.x, l.y, l.top, 0], i * 4); aS.set([l.h * 0.045, l.mast, -1, l.delay], i * 4); });
    this.addPieces(mastTemplate(), aP, aS, n, PIECE_COLORS_LOWPOLY.mast, 1);
    // The end's titles (one per tray): their posts stand on both trays (the second pass draws them shifted), as
    // the cloths do.
    if (labels.some((l) => l.tray)) this.meshes[this.meshes.length - 1].userData.symbol = false;
    const PX = 64, PAD = 22, font = `600 ${Math.round(PX * 0.62)}px "Noto Sans", "Open Sans", sans-serif`;
    const cv = document.createElement('canvas'), g = cv.getContext('2d')!;
    g.font = font;
    const widths = labels.map((l) => Math.ceil(g.measureText(l.text).width) + 2 * PAD);
    cv.width = Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(...widths, 64)))); cv.height = 2 ** Math.ceil(Math.log2(n * PX));
    g.font = font; g.textBaseline = 'middle';
    const aB = new Float32Array(n * 4), aSz = new Float32Array(n * 4), aUv = new Float32Array(n * 4), aTray = new Float32Array(n);
    labels.forEach((l, i) => {
      const w = Math.min(widths[i], cv.width), y = i * PX;
      paintSurface(g, l.kind, 0, y + 2, w, PX - 4, i);
      // The text cut into the surface: a light edge below, the cut's shadow above, the cut itself darker.
      const ty = y + PX / 2 + 1;
      g.fillStyle = l.kind === 'sign' ? 'rgba(255, 236, 200, 0.55)' : 'rgba(255, 255, 250, 0.8)'; g.fillText(l.text, PAD + 1.2, ty + 1.6);
      g.fillStyle = l.kind === 'sign' ? '#2b1d12' : '#26322e'; g.fillText(l.text, PAD - 0.6, ty - 0.8);
      g.fillStyle = l.kind === 'sign' ? '#4a3220' : '#3a4642'; g.fillText(l.text, PAD, ty);
      aB.set([l.x, l.y, l.top, l.delay], i * 4); aTray[i] = l.tray ?? 0;
      aSz.set([l.h * (w / PX), l.h, l.mast, l.kind === 'sign' ? 1 : 0], i * 4);
      aUv.set([0, 1 - (y + PX) / cv.height, w / cv.width, 1 - y / cv.height], i * 4);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aSz, 4)); geo.setAttribute('aUv', new THREE.InstancedBufferAttribute(aUv, 4)); geo.setAttribute('aTray', new THREE.InstancedBufferAttribute(aTray, 1));
    geo.instanceCount = n;
    const m = new THREE.ShaderMaterial({ vertexShader: BANNER_VERT, fragmentShader: BANNER_FRAG, side: THREE.DoubleSide, transparent: false,
      uniforms: { uCam: this.camPos, uTime: { value: this.phaseNow.riseT }, uCellRise: { value: this.data.cellRise }, uLift: this.shared.uLift, uShift: this.shared.uShift, uClip: this.shared.uClip, uPass: this.pass, uAtlas: { value: tex }, uOpacity: { value: 1 } } });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = 2; mesh.userData.banner = true; mesh.userData.symbol = true;
    this.add(mesh); this.meshes.push(mesh); this.bannerMats.push(m);
  }

  /** The sea disc (water), the open wall (soil), the floor (dark soil), the glass dome over it all. */
  private addGlobe(gb: NonNullable<NonNullable<BoardDraw['style']>['globe']>) {
    const tex = { value: null as THREE.DataArrayTexture | null }, use = { value: 0 };
    void lowpolyLayers().then((t) => { if (!t) return; tex.value = t; use.value = 1; this.map?.triggerRepaint(); });
    void envSky().then((t) => { if (!t) return; this.sky.value = t; this.useSky.value = 1; this.map?.triggerRepaint(); });
    const zUpAt = (g: THREE.BufferGeometry, z: number) => g.rotateX(Math.PI / 2).translate(gb.cx, gb.cy, z);
    const solid = (g: THREE.BufferGeometry, layer: number, tint: string, wall: boolean, alpha: number, side: THREE.Side, catcher = false, z: [number, number] = [0, 1]) => {
      const m = new THREE.ShaderMaterial({ vertexShader: SOLID_VERT, fragmentShader: SOLID_FRAG, transparent: alpha < 1 || catcher, depthWrite: !catcher, side,
        uniforms: { ...this.shared, uTex: tex, uUseTex: use, uTexM: { value: 1 }, uC: { value: new THREE.Vector2(gb.cx, gb.cy) }, uZ: { value: new THREE.Vector2(z[0], z[1]) }, uLayer: { value: layer }, uTint: { value: raw(tint) }, uAlpha: { value: alpha }, uWall: { value: wall ? 1 : 0 }, uR: { value: gb.r }, uKeyDir: { value: KEY_DIR },
          uEnvMap: this.sky, uUseEnv: this.useSky, uCam: this.camPos, uCatcher: { value: catcher ? 1 : 0 }, uBg: { value: raw('#FFEECC') }, uGrain: { value: 0 } } });
      const mesh = new THREE.Mesh(g, m);
      if (catcher) { mesh.renderOrder = -1; mesh.userData.catcher = true; }
      this.add(mesh); this.meshes.push(mesh); this.pieceMats.push(m as THREE.ShaderMaterial);
      return mesh;
    };
    const R = gb.r, floorH = R * 0.0093, wallH = R * 0.0583, seaTop = R * 0.0373;
    solid(zUpAt(new THREE.CircleGeometry(R * 1.9, 96).rotateX(-Math.PI / 2), 0.5), 0, '#FFEECC', false, 1, THREE.DoubleSide, true);
    solid(zUpAt(new THREE.CylinderGeometry(R * 1.05, R * 1.05, floorH, 96), floorH / 2), 0, LOWPOLY_TINTS[0], true, 1, THREE.FrontSide, false, [0, floorH]);
    const bed = solid(zUpAt(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), floorH + 1), 1, '#2f6f8f', false, 1, THREE.DoubleSide);
    const bu = (bed.material as THREE.ShaderMaterial).uniforms; bu.uGrain = { value: 1 }; bu.uTexM = { value: 200 / (2 * R) };
    solid(zUpAt(new THREE.CylinderGeometry(R * 1.01, R * 1.01, wallH, 96, 1, true), wallH / 2), 3, LOWPOLY_TINTS[3], true, 1, THREE.DoubleSide, false, [0, wallH]);
    solid(zUpAt(new THREE.CylinderGeometry(R, R, seaTop, 96, 1, true), seaTop / 2), WATER_LAYER, '#55aaff', false, 0.999, THREE.FrontSide);
    // The water's top as its own disc (the cylinder above is only its side): translucent, drawn after the board.
    const top = solid(zUpAt(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), seaTop), WATER_LAYER, '#55aaff', false, 1, THREE.DoubleSide);
    (top.material as THREE.ShaderMaterial).transparent = true; (top.material as THREE.ShaderMaterial).depthWrite = false; top.renderOrder = 3;
    if (!gb.dome) return;
    const domeG = new THREE.SphereGeometry(gb.r, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(gb.cx, gb.cy, 0);
    for (const side of [THREE.BackSide, THREE.FrontSide]) {
      const m = new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, transparent: true, depthWrite: false, side, uniforms: { uR: { value: gb.r }, uOpacity: { value: 1 } } });
      const mesh = new THREE.Mesh(domeG, m);
      mesh.renderOrder = side === THREE.BackSide ? 4 : 5; mesh.userData.dome = true;
      this.add(mesh); this.meshes.push(mesh); this.snowMats.push(m);
    }
  }

  private fitLight(on: boolean) {
    this.shadowKey = '';
    if (!on) { this.shared.uUseShadow.value = 0; return; }
    const d = this.data;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, top = 0;
    for (const p of d.prisms) { const r = p.to.radius; x0 = Math.min(x0, p.to.x - r); x1 = Math.max(x1, p.to.x + r); y0 = Math.min(y0, p.to.y - r); y1 = Math.max(y1, p.to.y + r); top = Math.max(top, p.to.height, p.from.height); }
    for (const c of d.clouds) top = Math.max(top, c.z + c.r);
    top += this.shared.uLift.value;
    const gb = d.style?.globe;
    if (gb) { x0 = Math.min(x0, gb.cx - gb.r * 1.9); x1 = Math.max(x1, gb.cx + gb.r * 1.9); y0 = Math.min(y0, gb.cy - gb.r * 1.9); y1 = Math.max(y1, gb.cy + gb.r * 1.9); }
    const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0), far = Math.hypot(x1 - x0, y1 - y0) + top * 2;
    const cam = new THREE.OrthographicCamera();
    cam.up.set(0, 0, 1); cam.position.copy(c).addScaledVector(KEY_DIR, far); cam.lookAt(c); cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity, n = Infinity, m = -Infinity;
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, top]) { const v = new THREE.Vector3(x, y, z).applyMatrix4(inv); a = Math.min(a, v.x); b = Math.max(b, v.x); e = Math.min(e, v.y); f = Math.max(f, v.y); n = Math.min(n, -v.z); m = Math.max(m, -v.z); }
    cam.left = a; cam.right = b; cam.bottom = e; cam.top = f; cam.near = Math.max(1, n - 10); cam.far = m + 10; cam.updateProjectionMatrix();
    this.shared.uLightVP.value.multiplyMatrices(cam.projectionMatrix, inv);
    if (!this.shadowRT) {
      const dt = new THREE.DepthTexture(SHADOW_PX, SHADOW_PX);
      dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
      this.shadowRT = new THREE.WebGLRenderTarget(SHADOW_PX, SHADOW_PX, { depthTexture: dt, depthBuffer: true });
    }
    this.shared.uShadow.value = this.shadowRT.depthTexture; this.shared.uUseShadow.value = 1;
  }

  /** The shadow map again, only when something moved (the rise, the size transition) or the board changed; then the
   *  map's own framebuffer and viewport back as they were. */
  private shadowPass(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    const r = this.renderer, rt = this.shadowRT, p = this.phaseNow;
    if (!r || !rt || !this.shared.uUseShadow.value) return;
    const key = `${this.data.cellRise > 0 && p.riseT < 1e5 ? Math.round(p.riseT * 30) : 'up'}|${p.k.toFixed(3)}|${(p.fade ?? 0).toFixed(3)}|${this.meshes.length}`;
    if (key === this.shadowKey) return;
    this.shadowKey = key;
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING), vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const all = [this.prism, ...this.pieceMats].filter((m): m is THREE.ShaderMaterial => !!m);
    const kept = all.map((m) => [m.transparent, m.depthWrite] as const);
    const hidden = this.scene.children.filter((o) => (o as THREE.Points).isPoints || o === this.ghostMesh || o.userData.dome || o.userData.banner);
    const vis = hidden.map((o) => o.visible);
    for (const m of all) { m.transparent = false; m.depthWrite = true; }
    for (const o of hidden) o.visible = false;
    this.shared.uDepthPass.value = 1;
    r.resetState();
    r.setRenderTarget(rt); r.clear(false, true, false);
    r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    this.shared.uDepthPass.value = 0;
    all.forEach((m, i) => { m.transparent = kept[i][0]; m.depthWrite = kept[i][1]; });
    hidden.forEach((o, i) => { o.visible = vis[i]; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    r.resetState();
  }

  /** Five sprites, a few hundred points each, over the board's box, falling on the step's clock. */
  private addSnow(top: number) {
    const d = this.data;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of d.prisms) { x0 = Math.min(x0, p.to.x); x1 = Math.max(x1, p.to.x); y0 = Math.min(y0, p.to.y); y1 = Math.max(y1, p.to.y); }
    if (!Number.isFinite(x0)) return;
    const H = Math.max(top, 600) * 2.2, per = 260;
    let seed = 0x5eed;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const sizes = [20, 10, 10, 8, 5];
    void snowflakes().then((tex) => {
      if (!this.map) return;
      tex.forEach((t, k) => {
        const pos = new Float32Array(per * 3), size = new Float32Array(per), sd = new Float32Array(per);
        const gb = d.style?.globe;
        for (let i = 0; i < per; i++) {
          let x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
          // A point in the disc (the dome's height above it).
          if (gb) { const a = rnd() * Math.PI * 2, rr = gb.r * 0.95 * Math.sqrt(rnd()); x = gb.cx + rr * Math.cos(a); y = gb.cy + rr * Math.sin(a); }
          pos.set([x, y, rnd() * (gb ? gb.r * 0.6 : H)], i * 3); size[i] = sizes[k] * (0.6 + 0.4 * rnd()); sd[i] = rnd(); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
        const m = new THREE.ShaderMaterial({ vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false, uniforms: { uU: { value: this.phaseNow.u ?? 0 }, uTop: { value: d.style?.globe ? d.style.globe.r * 0.6 : H }, uFall: { value: (d.style?.globe ? d.style.globe.r * 0.6 : H) / 14 }, uPx: { value: Math.min(2, window.devicePixelRatio || 1) }, uSprite: { value: t }, uColor: { value: raw('#7fc9d6') }, uOpacity: { value: 0.9 } } });
        const pts = new THREE.Points(g, m);
        pts.frustumCulled = false; pts.renderOrder = 3;
        this.scene.add(pts);
        this.meshes.push(pts as unknown as THREE.Mesh); this.snowMats.push(m);
      });
      this.map.triggerRepaint();
    });
  }

  private add(mesh: THREE.Mesh) { mesh.frustumCulled = false; this.scene.add(mesh); }

  private addPieces(template: THREE.BufferGeometry, aP: Float32Array, aS: Float32Array, n: number, color: string, opacity: number, matte = 0) {
    const d = this.data;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', template.getAttribute('position'));
    geo.setAttribute('normal', template.getAttribute('normal'));
    geo.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4));
    geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, transparent: opacity < 1, depthWrite: opacity >= 1, side: THREE.DoubleSide,
      uniforms: { ...this.shared, uMatte: { value: matte }, uLow: { value: d.style?.light === 'lowpoly' ? 1 : 0 }, uAmb: { value: AMB }, uKey: { value: KEY }, uKeyDir: { value: KEY_DIR }, uK: { value: 1 }, uResA: { value: d.from }, uResB: { value: d.to }, uTime: { value: 1e6 }, uCellRise: { value: d.cellRise }, uSun: { value: SUN }, uColor: { value: raw(color) }, uOpacity: { value: opacity * d.opacity } },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    // Trees, houses, stones and masts (not the clouds) are symbols on the relief: the end's second tray leaves them out.
    if (matte === 0) mesh.userData.symbol = true;
    this.add(mesh);
    this.meshes.push(mesh); this.pieceMats.push(mat);
  }

  /** For the checks: what the layer draws now. */
  stats() { return { prisms: this.data.prisms.length, pieces: this.data.pieces.length, clouds: this.data.clouds.length, draws: this.meshes.length + (this.ghostMesh?.visible ? 1 : 0) }; }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.ok || !this.meshes.length) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) { if (!this.warned) { this.warned = true; console.info('hex board: not drawn while the globe projection is on'); } return; }
    try {
      if (this.data.style?.globe) {
        // The camera's centre: the point every clip coordinate's x, y and w vanish at (the inverse of the full matrix).
        setLayerCamera(this.camera, args, this.origin);
        const c = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(this.camera.projectionMatrix.clone().invert());
        if (Math.abs(c.w) > 1e-9) this.camPos.value.set(c.x / c.w, c.y / c.w, c.z / c.w);
      }
      const gb = this.data.style?.globe, twin = gb?.twin;
      // At the end each tray is drawn as if it stood under the camera (uShift), then moved on the screen to where it
      // stands (uClip), so both are seen from the same angle; eased in over the end's flight (twinAlign s), at once
      // under reduced motion.
      let a = 0, g = new THREE.Vector2(), n1 = new THREE.Vector2(), n2 = new THREE.Vector2(), ng = new THREE.Vector2();
      if (twin && gb) {
        const p = this.phaseNow, span = gb.align ?? 0;
        // After the camera has landed (span s, the end's flight), over 1.5 s: during the flight a tray brought under
        // a camera still close would fill the frame.
        a = p.still || !(span > 0) ? 1 : Math.min(1, Math.max(0, ((p.u ?? 0) - span) / 1.5));
        a = a * a * (3 - 2 * a);
        const P = this.camera.projectionMatrix, Pi = P.clone().invert();
        const near = new THREE.Vector4(0, 0, -1, 1).applyMatrix4(Pi), far = new THREE.Vector4(0, 0, 1, 1).applyMatrix4(Pi);
        const n0 = new THREE.Vector3(near.x / near.w, near.y / near.w, near.z / near.w), f0 = new THREE.Vector3(far.x / far.w, far.y / far.w, far.z / far.w);
        const t = Math.abs(f0.z - n0.z) > 1e-9 ? -n0.z / (f0.z - n0.z) : 0;
        g = new THREE.Vector2(n0.x + (f0.x - n0.x) * t, n0.y + (f0.y - n0.y) * t);
        const ndc = (x: number, y: number) => { const v = new THREE.Vector4(x, y, 0, 1).applyMatrix4(P); return new THREE.Vector2(v.x / v.w, v.y / v.w); };
        ng = ndc(g.x, g.y); n1 = ndc(gb.cx, gb.cy); n2 = ndc(gb.cx + twin, gb.cy);
        this.shared.uShift.value.set((g.x - gb.cx) * a, (g.y - gb.cy) * a); this.shared.uClip.value.set((n1.x - ng.x) * a, (n1.y - ng.y) * a);
      }
      this.shadowPass(_gl); drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
      if (twin && gb && this.prism) {
        // The second tray: the same instances east of the first, its tops at the end state of the fade (the people).
        const keep = this.prism.uniforms.uMix.value, keepH = this.prism.uniforms.uHK.value;
        // The symbols stand on the relief's heights: not on the residents' tray. The titles stay (aTray picks its own).
        const symbols = this.scene.children.filter((o) => o.userData.symbol && !o.userData.banner), vis = symbols.map((o) => o.visible);
        for (const o of symbols) o.visible = false;
        this.pass.value = 1; this.prism.uniforms.uMix.value = 1; this.prism.uniforms.uHK.value = 1;
        // Its own shadows (the people's heights), as the first tray has its own: the shadow map drawn again for it.
        this.shared.uShift.value.set(0, 0); this.shared.uClip.value.set(0, 0); this.shadowKey = ''; this.shadowPass(_gl);
        const sx = twin + (g.x - gb.cx - twin) * a, sy = (g.y - gb.cy) * a;
        this.shared.uShift.value.set(sx, sy); this.shared.uClip.value.set((n2.x - ng.x) * a, (n2.y - ng.y) * a);
        drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
        this.shared.uShift.value.set(0, 0); this.shared.uClip.value.set(0, 0); this.pass.value = 0; this.prism.uniforms.uMix.value = keep; this.prism.uniforms.uHK.value = keepH;
        symbols.forEach((o, i) => { o.visible = vis[i]; });
        this.shadowKey = '';
      } } catch (e) { console.info('hex board: not drawn', e); this.ok = false; }
  }
}
