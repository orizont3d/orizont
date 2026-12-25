import { insidePark, parkBox, parkFootprint, onParkFootprint } from '../core/inside-park';
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { setEye, type AerialUniforms } from './aerial';
import { PATTERN_GLSL, PULSE_GLSL } from './pattern-glsl';
import { finestFeatures, linesOf, polygonsOf } from '../core/tiles';
import { clipLineToDisc, discKey, discOf } from '../core/disc-clip';
import { seedOf } from './walls';
import { ROAD_METRES } from './roads';
import { EDGE_CLASSES, LANE_CLASSES } from '../core/street';
import { REALISM_MAX_GLSL } from './realism-max-glsl';
import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';
import { setRlCsm } from './realism-light-layer';
import { wetReflection } from './wet-reflection';
import { REALISM_MAX, RMAX, groundOrigin, groundWetness, realismMaxValues, type RealismMaxLook } from '../core/realism-max';
import { profileFor, setRoadProfiles } from '../core/road-profile';
import { drawnLine, isOuter, loadLanes, localLanes, type LaneFile } from '../core/lane-store';
import { dataUrl } from '@orizont3d/data/data';
import { AreaGrid, buildStreetSurface, centreSolid, clipMarkings, findJunctions, DASH, densify, EdgeGrid, fitAlong, MARK, STREET_SURFACE, surfaceHeight, surfaceIndex, type StreetSurfaceLook, type SurfaceBuffers, type SurfaceIndex, type SurfaceLine, withRoundabout } from '../core/street-surface';

const VERT = /* glsl */ `
attribute vec3 aRoad;
attribute vec4 aLine;
attribute vec2 aDir;
varying vec3 vRoad;
varying vec4 vLine;
varying vec2 vDir;
varying vec3 vPos;
varying vec3 vN;
void main() {
  vRoad = aRoad; vLine = aLine; vDir = aDir; vPos = position; vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const COMMON = /* glsl */ `
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform float uNight;
uniform float uFade;
uniform float uRange;
uniform float uKerb;
uniform float uWear;
uniform float uGloss;
// fx.realismMax (core/realism-max.ts): the ground's share of the closest level of detail, every strength 0 = off
uniform float uRmWet;
uniform float uRmTar;
uniform float uRmOil;
uniform float uRmGum;
uniform vec2 uRmOrigin;      // this build's local origin in the ground's own metres (the patterns stay put between builds)
// The lights mirrored about the road, drawn before the map; xy = one over the drawing buffer's size, z = the strength
// (0 = none this frame)
uniform sampler2D uMirrorTex;
uniform vec3 uMirror;
varying vec3 vRoad;
varying vec4 vLine;
varying vec2 vDir;
varying vec3 vPos;
varying vec3 vN;
${RL_UNIFORMS_GLSL}
${RL_GLSL}
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Octave i at frequency f (cycles per metre) counts only while a cell is wider than ~3 px: its mean (0) beyond.
float octave(vec2 p, float f, float px) { return (vnoise(p * f) - 0.5) * (1.0 - smoothstep(0.15, 0.4, px * f)); }
// The sky and the Sun on a surface of colour c, normal n, roughness r: diffuse + GGX sheen with Schlick's Fresnel.
vec3 shade(vec3 c, vec3 n, float r, float ao, float shadow, float gloss) {
  vec3 L = normalize(uSun);
  vec3 V = normalize(uEye - vPos);
  float day = 1.0 - uNight;
  float ndl = max(dot(n, L), 0.0) * step(0.0, uSun.z) * (1.0 - shadow);
  vec3 amb = mix(vec3(0.16, 0.17, 0.2), mix(vec3(0.78), uSky, 0.25), day) * ao;
  vec3 col = c * (amb + uSunCol * ndl * 0.7);
  // His Sun, hemisphere and baked sky on the ground, the
  // Sun's shadow cascades over it (the kerb's own shadow stays)
  if (uRl > 0.5) { float lit = rlShadow(vPos, n, 1.0) * (1.0 - shadow); col = c * rlLight(n, max(dot(n, L), 0.0), lit, ao); ndl = max(dot(n, L), 0.0) * step(0.0, uSun.z) * lit; }
  vec3 H = normalize(L + V);
  float a = r * r, a2 = a * a;
  float nh = max(dot(n, H), 0.0), vh = max(dot(V, H), 0.0), nv = max(dot(n, V), 1e-3);
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * dd * dd);
  float F = 0.04 + 0.96 * pow(clamp(1.0 - vh, 0.0, 1.0), 5.0);
  // Smith's height-correlated visibility (Heitz 2014) instead of 1 / (4 L.H^2), which blew up with the Sun at 3
  // degrees (the white footway of the golden hour); capped so a grazing sheen stays a sheen.
  float Vis = 0.5 / (ndl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(ndl * ndl * (1.0 - a2) + a2) + 1e-4);
  float spec = min(D * Vis * F * ndl, 1.5);
  col += uSunCol * spec * gloss * uGloss * 0.6;
  // The sky in the asphalt at a grazing view (Fresnel of the view), faint.
  float fv = pow(clamp(1.0 - dot(n, V), 0.0, 1.0), 5.0);
  // (fx.realismLight: the baked sky along the mirrored view, blurred by the surface's roughness)
  col = mix(col, uRl > 0.5 ? rlEnvD(reflect(-V, n), r) : uSky * day + vec3(0.04) * uNight, fv * 0.25 * (1.0 - r) * gloss);
  return col;
}
${REALISM_MAX_GLSL}
// fx.realismMax: the sky in a wet ground (a pool fully, a damp stain partly, the film barely), by water's Fresnel.
vec3 wetSky(vec3 col, vec3 m) {
  vec3 V = normalize(uEye - vPos);
  return mix(col, uRl > 0.5 ? rlEnvD(reflect(-V, vec3(0.0, 0.0, 1.0)), 0.05) : uSky * (1.0 - uNight) + vec3(0.04) * uNight, rmWetMirror(V.z, m));
}
// The mirrored lights at this fragment's own place on the screen (Reflector's sampling), stretched a little down the
// screen as a rough mirror does, times the wetness of the spot (1 - roughness).
vec3 mirrorLight(float rough) {
  if (uMirror.z <= 0.0) return vec3(0.0);
  // On wet asphalt a light is not a sharp mirrored image but a long vertical streak (the micro-ripples spread it along
  // the view). 12 taps up the screen, falling off with distance, the streak longer where the spot is rougher; a hair
  // of sideways spread so it is not a hard line.
  vec2 uv = gl_FragCoord.xy * uMirror.xy;
  float len = mix(40.0, 160.0, clamp(rough, 0.0, 1.0));
  vec3 r = vec3(0.0); float wsum = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = float(i) / 11.0;
    float w = exp(-3.0 * f);
    float side = (fract(sin(dot(gl_FragCoord.xy + float(i), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 3.0;
    r += texture2D(uMirrorTex, uv + vec2(side * uMirror.x, f * len * uMirror.y)).rgb * w;
    wsum += w;
  }
  r /= wsum;
  return r * (1.0 - 0.6 * clamp(rough, 0.0, 1.0)) * uMirror.z;
}
float fadeOut() {
  float d = length(vPos.xy - uEye.xy);
  return uFade * (1.0 - smoothstep(uRange * 0.7, uRange, d));
}
`;

const ROAD_FRAG = /* glsl */ `
uniform vec3 uAsphalt;
uniform vec3 uPaint;
${COMMON}
${PULSE_GLSL}
float bit(float v, float b) { return mod(floor(v / b), 2.0); }
// A painted line of 'w' metres centred at x = 0, dashed (period, duty) along u, or solid with period 0.
float paintLine(float x, float w, float u, float period, float duty) {
  float px = max(fwidth(x), 1e-4);
  float ww = max(w, 1.5 * px);
  float cov = clamp((ww * 0.5 - abs(x)) / px + 0.5, 0.0, 1.0) * (w / ww);
  if (period > 0.0) cov *= filteredPulse(u / period, 0.0, duty, fwidth(u) / period);
  return cov;
}
void main() {
  float u = vRoad.x, across = vRoad.y;
  float W = vLine.x, halfW = W * 0.5, marks = vLine.z, seed = vLine.w;
  vec2 p = vec2(u, across) + seed * 917.0;
  float px = max(fwidth(u), fwidth(across));
  // The aggregate and the blotches: five octaves from 2 cm to 7 m, each faded to its mean once under a few pixels.
  float g = octave(p, 45.0, px) * 0.9 + octave(p, 11.0, px) * 0.6 + octave(p, 2.7, px) * 0.35 + octave(p, 0.6, px) * 0.4 + octave(p, 0.14, px) * 0.5;
  vec3 c = uAsphalt * (1.0 + 0.22 * g);
  float rough = 0.62 - 0.08 * g;
  // The wheel tracks: two per lane (the lanes of roads.ts laneLayout), darker and polished.
  float lanes = max(1.0, floor((halfW - 0.5) / 2.75));
  float laneW = (halfW - 0.5) / lanes;
  float acr = abs(across) - 0.5;
  float inLane = mod(max(acr, 0.0), laneW) - laneW * 0.5;
  // Squared by hand: GLSL pow of a negative base is undefined in GLSL (NaN on some drivers: black pixels).
  float ta = (inLane - 0.85) / 0.32, tb = (inLane + 0.85) / 0.32;
  float track = (exp(-ta * ta) + exp(-tb * tb)) * step(0.0, acr) * uWear;
  c *= 1.0 - 0.1 * track;
  rough -= 0.2 * track;
  // Patches: now and then a lane's stretch relaid (darker, smoother, a lighter seam).
  float cell = floor((u + seed * 53.0) / 13.0);
  float ph = h21(vec2(cell, seed * 7.0));
  float side = sign(across + 1e-3);
  if (ph > 0.8 && uWear > 0.0 && side == (h21(vec2(cell, 3.0)) > 0.5 ? 1.0 : -1.0)) {
    float u0 = cell * 13.0 - seed * 53.0 + 2.0 + 3.0 * h21(vec2(cell, 5.0));
    float len = 2.5 + 4.0 * h21(vec2(cell, 9.0));
    float a0 = 0.4, a1 = min(halfW - 0.2, 0.4 + laneW);
    float du = min(u - u0, u0 + len - u), da = min(abs(across) - a0, a1 - abs(across));
    float inside = step(0.0, du) * step(0.0, da);
    float seam = inside * (1.0 - smoothstep(0.0, 0.06 + px, min(du, da)));
    c = mix(c, c * 0.82, inside * uWear);
    rough -= 0.08 * inside;
    c = mix(c, c * 1.25, seam * 0.6 * uWear);
  }
  // Cracks: thin dark lines on an iso-line of a noise, only where a second noise says so (sparse), faded far away.
  float cn = vnoise(p * 0.8) * 0.65 + vnoise(p * 2.3) * 0.35;
  float cw = 0.01 + px;
  float crack = (1.0 - smoothstep(0.0, cw, abs(cn - 0.55))) * smoothstep(0.72, 0.86, vnoise(p * 0.11 + 4.0)) * (1.0 - smoothstep(0.02, 0.08, px));
  c *= 1.0 - 0.25 * crack * uWear;
  // fx.realismMax (after slop-newyork, MIT): the sealed cracks, glossy black bands over the wider cracks,
  // and the oil drips, satin blots a hand or two across; both on the ground's own coordinates.
  vec2 gw = vPos.xy + uRmOrigin;
  if (uRmTar > 0.0) { float tar = rmTarSnakes(gw, px) * uRmTar; c *= 1.0 - ${RMAX.tarDark.toFixed(2)} * tar; rough -= ${RMAX.tarGloss.toFixed(2)} * tar; }
  if (uRmOil > 0.0) { float oil = rmOilDrip(gw, px) * uRmOil; c *= 1.0 - ${RMAX.oilDark.toFixed(2)} * oil; rough -= ${RMAX.oilGloss.toFixed(2)} * oil; }
  // The kerb's shadow on the asphalt (the Sun behind the kerb) and its contact darkening at the foot.
  vec2 left = vec2(-vDir.y, vDir.x);
  vec2 outDir = left * side;
  float toward = dot(uSun.xy, outDir);
  float kerbLen = (uSun.z > 0.0 && toward > 0.0) ? min(3.0, uKerb * toward / max(uSun.z, 0.02)) : 0.0;
  float x = halfW - abs(across);
  float shadow = (1.0 - smoothstep(kerbLen - 0.04 - px, kerbLen + 0.06 + px, x)) * step(0.001, kerbLen) * step(0.0, vLine.y - 0.01);
  float ao = 1.0 - 0.3 * exp(-x / 0.12) * step(0.01, vLine.y);
  // The markings, by the rules of core/street.ts streetLayers (no new one): worn paint.
  float paint = 0.0;
  // Town dashes (DASH: 3 m on, 6 m off), continuous in the curves and by the junctions (bit 8, per
  // segment, core/street-surface.ts centreSolid).
  float period = bit(marks, 8.0) > 0.5 ? 0.0 : ${(DASH.on + DASH.off).toFixed(1)}, duty = ${(DASH.on / (DASH.on + DASH.off)).toFixed(4)};
  if (bit(marks, 1.0) > 0.5) paint = max(paint, paintLine(across, 0.15, u, period, duty));
  if (bit(marks, 2.0) > 0.5) paint = max(paint, paintLine(abs(across) - halfW * 0.5, 0.12, u, period, duty));
  if (bit(marks, 4.0) > 0.5) paint = max(paint, paintLine(abs(across) - (halfW - 0.3), 0.12, u, 0.0, 0.0));
  paint *= 1.0 - uWear * (0.25 + 0.35 * smoothstep(0.35, 0.75, vnoise(p * 3.0))) - 0.3 * track * uWear;
  c = mix(c, uPaint, clamp(paint, 0.0, 1.0));
  rough = mix(rough, 0.5, paint);
  // fx.realismMax (after slop-newyork, MIT, roadWetMasks): damp stains, then pools that grow and merge as the
  // wetness rises, a film over all; the water darkens the asphalt, smooths it and mirrors the sky.
  vec3 wet = vec3(0.0); float roughMin = 0.25;
  if (uRmWet > 0.0) { wet = rmWetMasks(rmPuddleField(gw), uRmWet, 0.0); c *= rmWetDark(wet); rough = rmWetRough(rough, wet); roughMin = mix(0.25, 0.1, max(wet.y, wet.x * 0.5)); }
  vec3 col = shade(c, vec3(0.0, 0.0, 1.0), clamp(rough, roughMin, 0.8), ao, shadow, 1.0);
  if (uRmWet > 0.0) { col = wetSky(col, wet); col += mirrorLight(rough); }
  float a = fadeOut();
  gl_FragColor = vec4(col * a, a);
}`;

const WALK_FRAG = /* glsl */ `
uniform vec3 uFootway;
uniform vec3 uKerbCol;
uniform float uSlab;
${COMMON}
${PATTERN_GLSL}
void main() {
  float u = vRoad.x, across = vRoad.y, up = vRoad.z;
  float halfW = vLine.x * 0.5, seed = vLine.w;
  float e = abs(across) - halfW;                 // metres from the kerb's face, onto the footway
  float px = max(fwidth(u), fwidth(e));
  vec2 p = vec2(u, e) + seed * 613.0;
  vec3 n = normalize(vN);
  vec3 c; float rough; float ao = 1.0;
  float speck = octave(p, 60.0, px) * 0.8 + octave(p, 9.0, px) * 0.5 + octave(p, 1.3, px) * 0.4;
  if (n.z < 0.5) {
    // The kerb's face: granite, darker at its foot.
    c = uKerbCol * (0.92 + 0.25 * speck);
    rough = 0.55;
    ao = 0.75 + 0.25 * smoothstep(0.0, uKerb, up);
  } else if (e < 0.18) {
    // The kerb's top (18 cm of granite) and the light line on its arris.
    c = uKerbCol * (1.0 + 0.25 * speck);
    rough = 0.5;
    float arris = 1.0 - smoothstep(0.0, 0.02 + px, e);
    c += arris * 0.08;
    c *= 1.0 - 0.35 * joints(u, 1.0, 0.008);
  } else {
    // Slabs of uSlab metres with antialiased joints; each slab its own tone, a weathering over all.
    float s = uSlab;
    vec2 q = vec2(u, e - 0.18);
    vec2 id = floor(q / s);
    float tone = (h21(id + seed) - 0.5) * 0.09 * cells(s, q);
    float j = max(joints(q.x, s, 0.008), joints(q.y, s, 0.008));
    c = uFootway * (1.0 + tone + 0.18 * speck + 0.1 * octave(p, 0.25, px) * uWear);
    c *= 1.0 - 0.38 * j;
    rough = 0.7;
    // fx.realismMax (after slop-newyork, MIT): flattened gum, a dark fresh blob here and there, grey ghosts of older ones
    if (uRmGum > 0.0) { vec2 gum = rmGum(vPos.xy + uRmOrigin, px, uRmGum); c = rmGumColour(c, gum); rough -= 0.25 * gum.x; }
    ao = 1.0 - 0.15 * exp(-(e - 0.18) / 0.05);
  }
  // fx.realismMax: the flags after the rain (their own field; they drain better than the carriageway)
  vec3 wet = vec3(0.0); float gloss = 0.15;
  if (uRmWet > 0.0 && n.z > 0.5) {
    wet = rmWetMasks(rmWalkField(vPos.xy + uRmOrigin), uRmWet, ${RMAX.walkDrainage.toFixed(2)});
    wet.y *= smoothstep(0.5, 0.9, n.z);
    c *= mix(1.0, ${RMAX.dampDark.toFixed(2)}, max(wet.x, wet.y)) * mix(1.0, ${RMAX.filmDark.toFixed(2)}, wet.z);
    rough = mix(mix(rough, rough * ${(0.55 / 0.9).toFixed(4)}, max(wet.z, wet.x * 0.7)), 0.2, wet.y);
    gloss = mix(0.15, 1.0, max(wet.y, wet.z * 0.4));
  }
  vec3 col = shade(c, n, rough, ao, 0.0, gloss);
  if (uRmWet > 0.0) col = wetSky(col, vec3(0.0, wet.y, wet.z * 2.0));
  float a = fadeOut();
  gl_FragColor = vec4(col * a, a);
}`;

/** THREE.Color.set takes a hex as sRGB and stores it linear, but these shaders write their colour straight out
 *  (no colour-space chunk), so #56585b came out as ~#181a1b. The hex kept as it is. */
function raw(c: THREE.Color, hex: string): THREE.Color { return c.setStyle(hex, THREE.LinearSRGBColorSpace); }

const SURFACE_ATTR: [keyof SurfaceBuffers, string, number][] = [['positions', 'position', 3], ['normals', 'normal', 3], ['road', 'aRoad', 3], ['line', 'aLine', 4], ['dir', 'aDir', 2]];

export class StreetSurfaceLayer implements CustomLayerInterface {
  readonly id = 'three:street-surface';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private look: StreetSurfaceLook = { ...STREET_SURFACE };
  private common = {
    uEye: { value: new THREE.Vector3(0, 0, 1e4) }, uSun: { value: new THREE.Vector3(0.3, -0.5, 0.8).normalize() }, uSunCol: { value: new THREE.Color(1, 0.96, 0.9) },
    uSky: { value: raw(new THREE.Color(), '#c9d6e3') }, uNight: { value: 0 }, uFade: { value: 0 }, uRange: { value: STREET_SURFACE.range },
    uKerb: { value: STREET_SURFACE.kerbHeight }, uWear: { value: 1 }, uGloss: { value: 1 },
    uRmWet: { value: 0 }, uRmTar: { value: 0 }, uRmOil: { value: 0 }, uRmGum: { value: 0 }, uRmOrigin: { value: new THREE.Vector2(0, 0) }, uMirrorTex: { value: null as THREE.Texture | null }, uMirror: { value: new THREE.Vector3(0, 0, 0) },
    ...rlUniforms(),
  };
  private roadUniforms = { ...this.common, uAsphalt: { value: new THREE.Color() }, uPaint: { value: new THREE.Color() } };
  private walkUniforms = { ...this.common, uFootway: { value: new THREE.Color() }, uKerbCol: { value: new THREE.Color() }, uSlab: { value: 0.5 } };
  private blend = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide } as const;
  private walkMaterial = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: WALK_FRAG, uniforms: this.walkUniforms, ...this.blend });
  private roadMaterial = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: ROAD_FRAG, uniforms: this.roadUniforms, ...this.blend });
  private walk?: THREE.Mesh;
  private road?: THREE.Mesh;
  private built: { lng: number; lat: number; key: string; ground: number | null; missing: number } | null = null;
  /** The carriageway's triangles binned for heightAt, and the frame they are in. */
  private roadIndex?: SurfaceIndex;
  private toLocal?: (lng: number, lat: number) => [number, number];

  private lanesUrl = '';
  private lanesFile: LaneFile | null = null;
  private source: string;
  constructor(source: string, look: Partial<StreetSurfaceLook>) { this.source = source; this.setLook(look); }

  setLook(look: Partial<StreetSurfaceLook>) {
    const next = { ...STREET_SURFACE, ...look };
    const rebuild = next.kerbHeight !== this.look.kerbHeight || next.range !== this.look.range || next.walkWidth !== this.look.walkWidth || JSON.stringify(next.roundabouts) !== JSON.stringify(this.look.roundabouts) || JSON.stringify(next.profiles) !== JSON.stringify(this.look.profiles);
    this.look = next;
    const L = this.look;
    // The uniforms are shared objects between the two materials (one spread of `common`).
    this.common.uRange.value = L.range; this.common.uKerb.value = L.kerbHeight; this.common.uWear.value = L.wear; this.common.uGloss.value = L.gloss;
    raw(this.roadUniforms.uAsphalt.value, L.asphalt); raw(this.roadUniforms.uPaint.value, L.paint);
    raw(this.walkUniforms.uFootway.value, L.footway); raw(this.walkUniforms.uKerbCol.value, L.kerb); this.walkUniforms.uSlab.value = Math.max(0.1, L.slab);
    setRoadProfiles(this.look.profiles, this.look.roundabouts);
    // The lane store, loaded once, then the surface built again from it.
    if (this.look.lanes && this.lanesUrl !== this.look.lanes) {
      this.lanesUrl = this.look.lanes;
      void loadLanes(dataUrl(this.look.lanes)).then((f) => { this.lanesFile = f; this.built = null; this.map?.triggerRepaint(); });
    } else if (!this.look.lanes) { this.lanesUrl = ''; this.lanesFile = null; }
    if (rebuild) this.built = null;
    this.map?.triggerRepaint();
  }

  /** fx.realismMax (core/realism-max.ts): the ground's share of the closest level of detail (the wetness and its
   *  pools, the sealed cracks, the oil drips, the gum); every strength 0 while the level is off. */
  setMax(look: Partial<RealismMaxLook> | undefined) {
    this.max = { ...REALISM_MAX, ...look };
    const v = realismMaxValues(this.max);
    this.common.uRmWet.value = groundWetness(this.max, this.weather); this.common.uRmTar.value = v.tar; this.common.uRmOil.value = v.oil; this.common.uRmGum.value = v.gum;
    this.map?.triggerRepaint();
  }
  private max: RealismMaxLook = { ...REALISM_MAX };
  private weather: { wet: boolean; rainMm: number } | null = null;

  /** The weather at the clock's hour (the place's snapshot; null without one): with fx.realismMax.wetSource 'real' the
   *  ground is wet only while it says so. */
  setWeather(weather: { wet: boolean; rainMm: number } | null) {
    this.weather = weather;
    const wet = groundWetness(this.max, weather);
    if (wet !== this.common.uRmWet.value) { this.common.uRmWet.value = wet; this.map?.triggerRepaint(); }
  }

  /** The Sun (unit, local east / north / up), the night's weight (0 day, 1 night) and the sky's horizon colour. */
  setSun(sun: [number, number, number], night: number, sky?: string) {
    this.common.uSun.value.set(sun[0], sun[1], sun[2]).normalize();
    const alt = Math.asin(Math.max(-1, Math.min(1, sun[2]))) * 180 / Math.PI;
    const up = Math.max(0, Math.min(1, (alt + 1) / 6)), warm = Math.max(0, Math.min(1, (alt - 2) / 30));
    // The Sun's colour as the trees take it (ez-trees-layer sunLight): orange at the horizon, white high up.
    raw(this.common.uSunCol.value, '#ff9d55').lerp(raw(new THREE.Color(), '#fff2dc'), warm).multiplyScalar(1.5 * up);
    this.common.uNight.value = Math.max(0, Math.min(1, night));
    if (sky) raw(this.common.uSky.value, sky);
    this.map?.triggerRepaint();
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    // The map's one light on both materials (their uniforms were spread from `common`)
    for (const u of [this.common, this.roadUniforms, this.walkUniforms]) adoptRl(u as unknown as Record<string, { value: unknown }>, map);
    map.on('idle', this.onIdle);
    // The park's footprint came or went (core/inside-park.ts): built again without (or with) its ways.
    this.offPark = onParkFootprint(() => { this.built = null; this.build(); this.map?.triggerRepaint(); });
  }

  private offPark?: () => void;

  onRemove() {
    this.offPark?.(); this.offPark = undefined;
    this.map?.off('idle', this.onIdle);
    for (const mesh of [this.walk, this.road]) mesh?.geometry.dispose();
    this.walkMaterial.dispose(); this.roadMaterial.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  // At rest, built again (the finer tiles that came in, the terrain's tiles refined).
  private onIdle = () => { if (this.map && this.map.getZoom() >= this.look.fromZoom - 0.5) { this.built = null; this.build(); this.map.triggerRepaint(); } };

  private needsBuild(m: MLMap): boolean {
    if (!this.built) return true;
    const c = m.getCenter();
    const dy = (c.lat - this.built.lat) * 111320, dx = (c.lng - this.built.lng) * 111320 * Math.cos((c.lat * Math.PI) / 180);
    return Math.hypot(dx, dy) > this.look.range / 3;
  }

  private build() {
    const m = this.map;
    if (!m || !m.getSource(this.source)) return;
    const c = m.getCenter();
    const terrain = !!m.getTerrain();
    const disc = discOf(m);
    const key = `${c.lng.toFixed(5)},${c.lat.toFixed(5)},${discKey(disc)}`;
    if (this.built?.key === key && !this.groundMoved(m)) return;
    const toLocal = localFrame(c, this.origin);
    this.common.uRmOrigin.value.fromArray(groundOrigin(c.lng, c.lat));
    const R = this.look.range, R2 = R * R;
    const lines: SurfaceLine[] = [];
    const seen = new Set<string>();
    let missing = 0;
    const feats = finestFeatures(m, this.source, 'transportation');
    // Where streets meet (a vertex shared by three or more arms: an end counts one, a through vertex two), the
    // centre line runs continuous (centreSolid); the buildings' edges within the range, so no footway enters one.
    const arms = new Map<string, number>();
    const llKey = (p: ArrayLike<number>) => `${(p[0] as number).toFixed(6)},${(p[1] as number).toFixed(6)}`;
    for (const f of feats) {
      if (!ROAD_METRES[String(f.properties?.class ?? '')]) continue;
      for (const part of linesOf(f.geometry)) part.forEach((p, k) => { const key = llKey(p); arms.set(key, (arms.get(key) ?? 0) + (k === 0 || k === part.length - 1 ? 1 : 2)); });
    }
    const bsrc = Object.keys(m.getStyle().sources).find((k) => k.endsWith('/buildings'));
    const rings: [number, number][][] = [];
    if (bsrc && this.look.walkWidth > 0) {
      const RB = (R + 60) * (R + 60);
      for (const f of finestFeatures(m, bsrc, 'buildings')) for (const poly of polygonsOf(f.geometry)) {
        const ring = (poly[0] ?? []).map(([lng, lat]) => toLocal(lng as number, lat as number));
        if (ring.length > 2 && ring.some(([x, y]) => x * x + y * y < RB)) rings.push(ring);
      }
    }
    const grid = rings.length ? new EdgeGrid(rings) : null;
    // The sidewalks OpenStreetMap tags, drawn by fx.kerbs (map/kerbs.ts) when its layer is on: this footway gives way.
    const ksrc = m.getLayer('fx:sidewalks') ? Object.keys(m.getStyle().sources).find((k) => k.endsWith('/blocks')) : undefined;
    const walks: [number, number][][] = [];
    if (ksrc) for (const f of finestFeatures(m, ksrc, 'sidewalks')) for (const poly of polygonsOf(f.geometry)) walks.push((poly[0] ?? []).map(([lng, lat]) => toLocal(lng as number, lat as number)));
    const tagged = walks.length ? new AreaGrid(walks) : null;
    // On a step where the car park is a park, its ways go.
    const park = parkFootprint(), pbox = parkBox(park);
    for (const f of feats) {
      const cls = String(f.properties?.class ?? '');
      // The profile's width where one is set (core/road-profile.ts), the class's elsewhere.
      const width = (() => { const g = linesOf(f.geometry)[0] as [number, number][] | undefined; return (g && profileFor(cls, g)?.width) || ROAD_METRES[cls]; })();
      // The service ways (car park aisles, driveways, side by side) stay the basemap's; so do tunnels and bridges
      // (the ground's height is not theirs).
      if (!width || cls === 'service' || f.properties?.brunnel === 'tunnel' || f.properties?.brunnel === 'bridge') continue;
      const oneway = f.properties?.oneway === 1;
      // Two-way: the centre line; one-way: a lane divider down the middle only on the wide classes (two lanes or more).
      const centre = cls !== 'service' && (!oneway || (width >= 7 && cls !== 'minor'));
      const marks = (centre ? MARK.centre : 0) | (LANE_CLASSES.includes(cls) ? MARK.lanes : 0) | (EDGE_CLASSES.includes(cls) ? MARK.edges : 0);
      for (const part of linesOf(f.geometry).flatMap((l) => clipLineToDisc(disc, l as [number, number][]))) {
        const p0 = part[0];
        if (!p0) continue;
        const key2 = `${(p0[0] as number).toFixed(6)},${(p0[1] as number).toFixed(6)},${part.length}`;
        if (seen.has(key2)) continue;
        seen.add(key2);
        if (pbox && (part as [number, number][]).some(([x, y]) => x >= pbox[0] && x <= pbox[2] && y >= pbox[1] && y <= pbox[3])
          && insidePark({ coords: part as [number, number][], service: f.properties?.service as string | undefined }, park)) continue;
        const local = (part as [number, number][]).map(([lng, lat]) => ({ ll: [lng, lat] as [number, number], xy: toLocal(lng, lat) }));
        // Only the stretch within the range (a tile's way can run far beyond it), one vertex past each end.
        const inside = local.map(({ xy }) => xy[0] * xy[0] + xy[1] * xy[1] < R2);
        const first = inside.indexOf(true), last = inside.lastIndexOf(true);
        if (first < 0) continue;
        const run = local.slice(Math.max(0, first - 1), Math.min(local.length, last + 2));
        // Densified in lng / lat (about 6 m), so the ground is sampled under every vertex.
        const ll = densify(run.map((p) => p.ll), 6 / 111320);
        const xy = ll.map(([lng, lat]) => toLocal(lng, lat));
        const walk = Math.max(0, this.look.walkWidth);
        let z: number[] | undefined, zSide: [number, number][] | undefined;
        if (terrain) {
          // The ground under the centre and under both outer edges.
          z = []; zSide = [];
          const reach = width / 2 + walk, kx = 1 / (111320 * Math.cos((c.lat * Math.PI) / 180)), ky = 1 / 111320;
          for (let i = 0; i < ll.length; i++) {
            const a = xy[Math.max(0, i - 1)], b = xy[Math.min(xy.length - 1, i + 1)];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
            const q = ll[i];
            const g = m.queryTerrainElevation(q);
            if (g === null || g === undefined) missing++;
            z.push(g ?? 0);
            zSide.push([
              m.queryTerrainElevation([q[0] + nx * reach * kx, q[1] + ny * reach * ky]) ?? g ?? 0,
              m.queryTerrainElevation([q[0] - nx * reach * kx, q[1] - ny * reach * ky]) ?? g ?? 0,
            ]);
          }
        }
        const solid = marks & MARK.centre ? centreSolid(xy, ll.map((p) => (arms.get(llKey(p)) ?? 0) >= 3)) : undefined;
        // Motorways and trunks have no footway; the others keep one, narrowed (or the carriageway) by the buildings.
        const fw = cls === 'motorway' || cls === 'trunk' ? 0 : walk;
        // A profiled stretch keeps its whole width (the vehicles are set against it), not narrowed by the buildings.
        const profiled = !!profileFor(cls, part as [number, number][]);
        const fit = profiled ? { hw: xy.map(() => width / 2), left: xy.map(() => fw), right: xy.map(() => fw) } : fitAlong(xy, width / 2, fw, grid, 0.1, tagged);
        lines.push({ coords: xy, z, zSide, width, footway: fw, marks, seed: seedOf(key2), solid, hw: fit.hw, walkL: fit.left, walkR: fit.right });
      }
      if (lines.length > 1500) break;
    }
    // A plain asphalt polygon where three or more arms meet, every marking stopping at its edge and over another
    // carriageway it crosses without a node (core: findJunctions, clipMarkings; as Streets GL / OSM2World /
    // CityEngine). Within the lane store's radius the asphalt and the kerb are its lanes, the tiles' roads there left
    // out; the junctions' polygons as plain asphalt fans.
    let all = lines;
    const storeJunctions: import('../core/street-surface').Junction[] = [];
    const lf = this.lanesFile;
    if (lf) {
      // A tile's road gives way where the store has lanes: half its points within 8 m of a store lane (a 20 m grid of
      // the lanes' segments), the roundabout's radius and the ride's corridor alike.
      const segs = new Map<string, [number, number, number, number][]>();
      for (const sl of localLanes(lf, toLocal as (lng: number, lat: number) => [number, number]).values()) {
        const p = drawnLine(sl);
        for (let i = 0; i < p.length - 1; i++) {
          const seg: [number, number, number, number] = [p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]];
          for (let gx = Math.floor(Math.min(seg[0], seg[2]) / 20) - 1; gx <= Math.floor(Math.max(seg[0], seg[2]) / 20) + 1; gx++)
            for (let gy = Math.floor(Math.min(seg[1], seg[3]) / 20) - 1; gy <= Math.floor(Math.max(seg[1], seg[3]) / 20) + 1; gy++) {
              const k = `${gx}:${gy}`; const l = segs.get(k); if (l) l.push(seg); else segs.set(k, [seg]);
            }
        }
      }
      const nearStore = (q: [number, number]) => (segs.get(`${Math.floor(q[0] / 20)}:${Math.floor(q[1] / 20)}`) ?? []).some(([ax, ay, bx, by]) => {
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L2));
        return Math.hypot(ax + u * dx - q[0], ay + u * dy - q[1]) < 8;
      });
      all = all.filter((l) => l.coords.filter(nearStore).length < l.coords.length / 2);
      const walk = Math.max(0, this.look.walkWidth);
      const zAt = (lng: number, lat: number) => (terrain ? m.queryTerrainElevation([lng, lat]) ?? 0 : 0);
      for (const ll of localLanes(lf, toLocal as (lng: number, lat: number) => [number, number]).values()) {
        if (ll.length < 0.5) continue;
        const coords = drawnLine(ll), outer = isOuter(ll.lane);
        // A boulevard traffic lane is marked on both its edges: by the axis the two ways' lines make the double line,
        // by the parking lane the line that keeps it off the parked row.
        const marked = ll.lane.role === 'traffic' && ll.shift !== 0;
        all.push({ coords, z: ll.lane.coords.map(([lng, lat]) => zAt(lng, lat)), width: ll.width, footway: outer ? walk : 0, marks: marked ? MARK.edges : 0, seed: (ll.id.length * 0.137) % 1,
          hw: coords.map(() => ll.width / 2), walkL: coords.map(() => 0), walkR: coords.map(() => (outer ? walk : 0)) });
      }
      for (const j of lf.junctions) {
        if (j.coords.length < 3) continue;
        const ring = j.coords.map(([lng, lat]) => toLocal(lng, lat) as [number, number]);
        const x = ring.reduce((a, p) => a + p[0], 0) / ring.length, y = ring.reduce((a, p) => a + p[1], 0) / ring.length;
        storeJunctions.push({ x, y, z: zAt(...j.coords[0]), ring, zRing: j.coords.map(([lng, lat]) => zAt(lng, lat)), ramp: false });
      }
    }
    // Each roundabout of the look as one ring (core/street-surface.ts withRoundabout); not with the lane store (its
    // ring is the SUMO ring's lanes).

    for (const rb of lf ? [] : this.look.roundabouts ?? []) {
      const [x, y] = toLocal(rb.at[0], rb.at[1]);
      if (x * x + y * y > R2) continue;
      const k = 111320 * Math.cos((c.lat * Math.PI) / 180);
      const zAt = (px: number, py: number) => (terrain ? m.queryTerrainElevation([rb.at[0] + (px - x) / k, rb.at[1] + (py - y) / 110540]) ?? 0 : 0);
      all = withRoundabout(all, { x, y, r: rb.r, hw: rb.hw }, zAt);
    }
    const junctions = [...findJunctions(all), ...storeJunctions];
    const b = buildStreetSurface(clipMarkings(all, junctions), this.look.kerbHeight, junctions);
    this.walk = this.mesh(this.walk, b.walk, this.walkMaterial, 0);
    this.road = this.mesh(this.road, b.road, this.roadMaterial, 1);
    this.roadIndex = surfaceIndex(b.road.positions);
    this.toLocal = toLocal as (lng: number, lat: number) => [number, number];
    // The ground's height at the centre when built: if the terrain's tiles come in finer (or at all) afterwards, the
    // height there changes and the surface is built again.
    this.built = { lng: c.lng, lat: c.lat, key, ground: terrain ? m.queryTerrainElevation(c) ?? null : 0, missing };
  }

  /** The drawn carriageway's height (metres, as queryTerrainElevation plus
   *  the surface's lift) under a point, so a vehicle stands ON it; null where the surface is not drawn (below its
   *  zoom, waiting for the terrain) or off the asphalt. The same build the frame draws. */
  heightAt(lng: number, lat: number): number | null {
    const m = this.map;
    if (!m || !this.roadIndex || !this.toLocal || !this.road) return null;
    if (m.getZoom() < this.look.fromZoom - 0.5) return null;
    if (this.built && this.built.ground === null && m.getTerrain()) return null;
    const [x, y] = this.toLocal(lng, lat);
    return surfaceHeight(this.roadIndex, x, y);
  }

  private groundMoved(m: MLMap): boolean {
    const b = this.built;
    if (!b || !m.getTerrain()) return false;
    const g = m.queryTerrainElevation([b.lng, b.lat]) ?? null;
    if (g === null) return false;
    // (Points still without a height elsewhere are taken at the next idle, not here: off-screen tiles may never come.)
    return b.ground === null || Math.abs(g - b.ground) > 0.25;
  }

  private mesh(old: THREE.Mesh | undefined, buf: SurfaceBuffers, material: THREE.ShaderMaterial, order: number): THREE.Mesh {
    const geom = new THREE.BufferGeometry();
    for (const [k, name, size] of SURFACE_ATTR) geom.setAttribute(name, new THREE.BufferAttribute(buf[k] as Float32Array, size));
    if (old) { old.geometry.dispose(); old.geometry = geom; return old; }
    const mesh = new THREE.Mesh(geom, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const m = this.map;
    if (!this.renderer || !m) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return; // not on the globe
    const z = m.getZoom(), from = this.look.fromZoom;
    if (z < from - 0.5) return;
    if (this.needsBuild(m) || this.groundMoved(m)) { if (this.built) this.built.key = ''; this.build(); }
    if (!this.road) return;
    // The mirrored lights of this frame, when a layer drew them (three/wet-reflection.ts).
    this.common.uMirrorTex.value = wetReflection.texture;
    this.common.uMirror.value.set(1 / wetReflection.width, 1 / wetReflection.height, wetReflection.texture ? wetReflection.strength : 0);
    // Not drawn while the terrain is set but has no height here yet (the strip would stand at sea level or float).
    if (this.built && this.built.ground === null && m.getTerrain()) return;
    const t = Math.max(0, Math.min(1, (z - (from - 0.5)) / 0.5));
    this.common.uFade.value = t * t * (3 - 2 * t);
    setLayerCamera(this.camera, args, this.origin);
    setEye(this.common as unknown as AerialUniforms, this.camera);
    setRlCsm(m, this.origin, this.common);
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
