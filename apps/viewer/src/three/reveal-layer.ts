// The reveal by year (M3): the buildings in view as walls and roofs in the map's WebGL context, each rising in its
// build year as the counter runs (a uniform: no geometry changes per frame), coloured by era from the theme's ramp,
// the newest ones in the accent and hatched, the ones without a year low and grey. Replaces the map's own
// extrusions while it runs; the city layer's windows and edges stay. Where a building has no year (all of Cluj),
// the GHSL built-up epoch of its 100 m cell stands in, drawn with vertical stripes and said in the legend: the
// area's epoch, never the building's year; "before 1975" is there from the start, at no year.
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { finestFeatures, polygonsOf } from '../core/tiles';
import { revealClock, type RevealLook } from '../core/reveal';
import { buildWalls, type Ring } from './walls';
import { drawLayer, localFrame } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { FOOT_SINK, groundRange, outlineSamples } from '../core/drape';
import { SLOPE_BUILDINGS_FLAG } from '../core/slope-buildings-flag';

const VERT = /* glsl */ `
attribute float aGround;   // The terrain's height under the building (m), 0 without 3D terrain
attribute float aDrop;     // How far its walls' foot goes under aGround: to its lowest ground on a slope (core/drape.ts)
attribute vec2 aWall;      // Metres along the wall and the wall's length; x = -1 on a roof
attribute float aEave;     // the eave's height (m); 0 = the old prisms
attribute float aKind;     // A house modeled after its photographs (1 Casa Matia, 2 Casa Aurarului, 3 Palatul Josika, 4 Palatul Reduta); +0.5 on its main wall
varying float vKind;
attribute vec3 aTint;      // The flat colour of a modeled element (a window, a portal, a column), where aWall.x < -1.5
varying vec3 vTint;
varying vec2 vWall;
varying float vEave;
attribute float aYear;     // 0 = unknown, 1 = there from the start (GHSL "before 1975")
attribute float aEst;      // 1 = the year is the GHSL epoch of the building's cell
varying float vEst;
uniform float uYear;
uniform float uRise;
uniform float uUnknownAt;  // The year the undated appear (0 = always there)
uniform float uGlassV;
uniform float uTw;         // The TimeWalk look (timewalk_history/tw/tw-0-done, src/main.js)
varying vec3 vLocal;
varying float vYear;
varying float vK;
varying float vTop;
void main() {
  vTop = position.z; vWall = aWall; vEave = aEave; vKind = aKind; vTint = aTint;
  float k = aYear <= 0.0 ? 1.0 : (uRise <= 0.0 ? step(aYear, uYear) : clamp((uYear - aYear) / uRise, 0.0, 1.0));
  // TimeWalk, ours: the undated appear only at the end of the run (fx.reveal.unknownAt), all at once, grey.
  if (uTw > 0.5 && aYear <= 0.0 && uUnknownAt > 0.0) k = step(uUnknownAt, uYear);
  // With the glass on, the undated are the glass mesh's; here only their footprint
  if (uTw > 0.5 && aYear <= 0.0 && uGlassV > 0.0) k = 0.0;
  vec3 p = position;
  // TimeWalk: smoothstep(from, to + fade, year), and a building not yet built is its footprint (0.09 m), never gone.
  if (uTw > 0.5 && aYear > 0.0) { k = smoothstep(aYear, aYear + max(uRise, 0.001), uYear); p.z = p.z * k + (1.0 - k) * 0.09; }
  else p.z *= k;
  // On a slope the walls' foot down to the lowest ground (as the building rises), never a wall floating downhill.
  if (position.z < 0.01) p.z -= aDrop * k;
  vK = k; vYear = aYear; vLocal = p; vEst = aEst;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xy, p.z + aGround, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColors[4];
uniform float uStops[4];
uniform int uEras;
uniform vec3 uUnknown;
uniform vec3 uNew;
uniform float uNewSince;
uniform float uHatch;
uniform float uYear;
uniform vec3 uSun;
uniform float uTw;
uniform float uNoFill;
uniform float uDetail;
varying vec2 vWall;
varying float vEave;
varying float vKind;
varying vec3 vTint;
uniform float uGlass;    // Years a risen building stays thick glass before it takes its colour (0 = no glass)
uniform float uRiseF;
uniform vec3 uView;       // the view direction in the local frame (from the camera into the scene)
varying float vTop;
varying vec3 vLocal;
varying float vYear;
varying float vK;
varying float vEst;
void main() {
  // No footprints on the map, a building shows only from its own year (the demo kept the footprints)
  if (vK <= 0.02) discard;
  vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  float lit = max(dot(n, uSun), dot(-n, uSun));
  float shade = 0.68 + 0.32 * max(0.0, lit);
  vec3 c = uUnknown;
  if (vYear > 0.0) {
    c = uColors[0];
    for (int i = 1; i < 4; i++) if (i < uEras && vYear >= uStops[i]) c = uColors[i];
    if (vYear >= uYear - uNewSince) {
      c = uNew;
      if (uHatch > 0.5) {
        float h = fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0);
        if (h < 0.3) c = mix(c, vec3(1.0), 0.5);
      }
    }
  }
  if (uTw > 0.5) {
    // TimeWalk (tw-0-done main.js ERA, the unknown grey, the footprint before the rise, gold for the last 15 years)
    vec3 e = vec3(0.910, 0.882, 0.827);                                  // #e8e1d3, 1945 and later
    if (vYear + 0.5 < 1945.0) e = vec3(0.851, 0.761, 0.608);           // #d9c29b
    if (vYear + 0.5 < 1850.0) e = vec3(0.788, 0.604, 0.302);           // #c99a4d
    if (vYear + 0.5 < 1700.0) e = vec3(0.710, 0.392, 0.235);           // #b5643c
    if (vYear + 0.5 < 1500.0) e = vec3(0.557, 0.231, 0.173);           // #8e3b2c
    float age = uYear - vYear;
    float newness = vYear > 0.0 ? smoothstep(15.0, 0.0, age) * step(0.0, age) : 0.0;
    vec3 base = vYear > 0.0 ? mix(e, vec3(0.949, 0.714, 0.188), newness * 0.75) : vec3(0.553, 0.580, 0.604); // #f2b630, #8d949a
    c = mix(vec3(0.796, 0.706, 0.549), base, smoothstep(0.02, 0.25, vK));      // #cbb48c footprint
    vec3 outc = c * shade; float a = 1.0;
    if (uDetail > 0.5 && vYear > 0.0) {
      // Third-party code: see THIRD_PARTY.md.
      float hsh = fract(sin(vYear * 12.9898 + floor((vEave > 0.0 ? vEave : vTop) * 7.0) * 78.233) * 43758.5453);   // one plaster per building (the eave, not the vertex)
      vec3 pl = vec3(0.910, 0.863, 0.682);                                   // #e8dcae cream
      if (hsh > 0.2) pl = vec3(0.890, 0.812, 0.690);                         // #e3cfb0
      if (hsh > 0.4) pl = vec3(0.886, 0.706, 0.604);                         // #e2b49a salmon
      if (hsh > 0.6) pl = vec3(0.839, 0.678, 0.420);                         // #d6ad6b ochre
      if (hsh > 0.8) pl = vec3(0.914, 0.875, 0.769);                         // #e9dfc4
      float kind = floor(vKind + 0.01), mainW = step(0.25, fract(vKind + 0.01));
      if (kind > 0.5) pl = vec3(0.929, 0.922, 0.902);                        // Casa Matia: white lime (#EDEBE6, the visual study)
      if (kind > 1.5) pl = vec3(0.914, 0.863, 0.824);                        // Casa Aurarului: pale pink beige (#E9DCD2)
      if (kind > 2.5) pl = vec3(0.769, 0.416, 0.333);                        // Palatul Josika: brick coral (#C46A55)
      if (kind > 3.5) pl = vec3(0.60, 0.73, 0.84);                           // Palatul Reduta: its blue facade
      vec3 col;
      float eaveH = vEave > 0.0 ? vEave : max(vTop, 0.5);
      bool isRoof = vEave > 0.0 ? (vWall.x < -0.5 && vWall.x > -1.5) : abs(n.z) > 0.7;
      if (isRoof) {
        // red clay tile: rows across the roof, tiles staggered row by row, a tone per tile, darker joints
        vec2 hn = normalize(n.xy + 1e-5);
        vec2 tq = vEave > 0.0 ? vec2(dot(vLocal.xy, vec2(-hn.y, hn.x)), (vLocal.z - eaveH) / max(0.25, 1.0 - abs(n.z))) : vec2(vLocal.x * 0.92 + vLocal.y * 0.39, -vLocal.x * 0.39 + vLocal.y * 0.92);
        float row = floor(tq.y / 0.36), tx = tq.x / 0.24 + 0.5 * mod(row, 2.0);
        float tone = fract(sin(dot(vec2(floor(tx), row), vec2(41.3, 289.1))) * 43758.5453);
        float joint = smoothstep(0.0, 0.12, fract(tx)) * smoothstep(0.0, 0.14, fract(tq.y / 0.36));
        col = mix(vec3(0.40, 0.19, 0.14), mix(vec3(0.60, 0.29, 0.20), vec3(0.74, 0.39, 0.27), tone), joint);
        col *= 0.80 + 0.20 * fract(tq.y / 0.36);                               // each row's own shade: the courses read
        if (kind > 0.5 && kind < 1.5) col *= vec3(0.357, 0.227, 0.165) / vec3(0.62, 0.30, 0.21);          // Casa Matia: dark brown tile (#5B3A2A)
        if (kind > 1.5 && kind < 2.5) col *= vec3(0.353, 0.275, 0.251) / vec3(0.62, 0.30, 0.21);          // Casa Aurarului (#5A4640)
        if (kind > 2.5 && kind < 3.5) col = vec3(0.812, 0.498, 0.431) * (0.80 + 0.20 * smoothstep(0.0, 0.10, fract(tq.x / 0.6)));   // Palatul Josika: red standing-seam metal (#CF7F6E)
      } else {
        vec2 tg = normalize(vec2(-n.y, n.x) + 1e-5);
        float wl = vWall.y, uu = wl > 0.0 ? vWall.x : dot(vLocal.xy, tg), vv = vLocal.z;
        float gn = fract(sin(dot(floor(vec2(uu, vv) * 14.0), vec2(127.1, 311.7))) * 43758.5453) * 2.0 - 1.0;
        float grain = pow(abs(gn), 0.5);                                     // |noise| ^ density, density 0.5 (after tsl-textures, concrete)
        col = pl * (0.88 + 0.12 * grain);
        float st = eaveH < 5.0 ? eaveH : 3.2, bay = wl > 0.0 ? wl / max(1.0, floor(wl / 2.4)) : 2.4;   // windows centred on their own wall
        float bayId = floor(uu / bay), storey = floor(vv / st);
        vec2 cell = vec2(fract(uu / bay), fract(vv / st));
        float storeys = max(1.0, floor(eaveH / st + 0.3));
        float inRow = step(vv, storeys * st);
        float bh = fract(sin(bayId * 91.7 + hsh * 37.0) * 43758.5453);
        // the door: one bay in about five on the ground floor, wood, with a light arch above
        float isDoor = step(0.8, bh) * (1.0 - step(0.5, storey)) * (1.0 - step(0.5, kind));
        float door = isDoor * step(0.24, cell.x) * step(cell.x, 0.76) * step(cell.y, 0.74);
        float arch = isDoor * step(0.20, cell.x) * step(cell.x, 0.80) * step(0.74, cell.y) * step(cell.y, 0.82);
        // the window: glass with a cross of glazing bars, a surround, a sill casting a soft shadow, shutters on some
        float win = (1.0 - isDoor) * step(0.30, cell.x) * step(cell.x, 0.70) * step(0.30, cell.y) * step(cell.y, 0.80) * inRow;
        float sur = (1.0 - isDoor) * step(0.24, cell.x) * step(cell.x, 0.76) * step(0.24, cell.y) * step(cell.y, 0.86) * inRow;
        float sill = (1.0 - isDoor) * step(0.20, cell.x) * step(cell.x, 0.80) * step(0.20, cell.y) * step(cell.y, 0.25) * inRow;
        float sillSh = (1.0 - isDoor) * step(0.22, cell.x) * step(cell.x, 0.78) * smoothstep(0.20, 0.10, cell.y) * step(0.08, cell.y) * inRow;
        float shut = (1.0 - isDoor) * step(0.55, fract(bh * 7.0)) * (step(0.16, cell.x) * step(cell.x, 0.24) + step(0.76, cell.x) * step(cell.x, 0.84)) * step(0.30, cell.y) * step(cell.y, 0.80) * inRow;
        float mull = clamp(step(abs(cell.x - 0.5), 0.018) + step(abs(cell.y - 0.58), 0.014), 0.0, 1.0);
        float lit = step(0.72, fract(bh * 13.0 + storey * 0.37));           // a few windows catching the sky
        vec3 glassC = mix(vec3(0.16, 0.22, 0.29), vec3(0.50, 0.63, 0.74), cell.y);
        glassC = mix(glassC, vec3(0.80, 0.88, 0.93), 0.45 * lit);
        col = mix(col, col * 0.80, sillSh * 0.7);
        col = mix(col, vec3(0.95, 0.93, 0.88), sur * 0.9);
        col = mix(col, mix(glassC, vec3(0.94, 0.93, 0.89), mull), win);
        col = mix(col, vec3(0.97, 0.95, 0.90), sill);
        col = mix(col, vec3(0.30, 0.38, 0.30) * (0.85 + 0.15 * step(0.5, fract(cell.y * 18.0))), shut);   // green louvred shutters
        col = mix(col, vec3(0.36, 0.24, 0.16) * (0.85 + 0.15 * step(0.5, fract(cell.x * 8.0))), door);    // a planked wooden door
        col = mix(col, vec3(0.95, 0.93, 0.88), arch);
        col = mix(col, col * 0.9, step(abs(fract(vv / st) - 0.02), 0.012) * step(0.5, storey));             // the string course between storeys
        float pj = step(0.9, vv) ;
        vec3 stone = vec3(0.62, 0.58, 0.52) * (0.9 + 0.1 * step(0.5, fract(uu / 0.8 + 0.5 * floor(vv / 0.45))));
        col = mix(stone * (0.92 + 0.08 * step(0.06, fract(vv / 0.45))), col, pj);                           // a stone plinth with joints
        col = mix(col, vec3(0.96, 0.94, 0.89), step(eaveH - 0.38, vv) * step(vv, eaveH + 0.02));               // the cornice, at the eave
        col = mix(col, pl * (0.86 + 0.14 * grain), step(eaveH + 0.02, vv));                                    // the gable above it: plain plaster
        col *= 1.0 - 0.12 * smoothstep(eaveH - 0.9, eaveH - 0.38, vv) * step(vv, eaveH);                       // its shadow on the wall
        if (kind > 0.5 && kind < 3.5) col = pl * (0.88 + 0.12 * grain);   // a modeled house: the plain wall; its windows, bands and portal are built pieces (below, aTint)
        if (kind > 3.5) {   // the house's own entrance, in the middle of its main wall: an ogival stone portal (Casa Matia), a round gate (Casa Aurarului), a plain door
          float du = abs(uu - wl * 0.5), dw = kind < 1.5 ? 0.85 : kind < 2.5 ? 1.25 : 1.0, dh = kind < 1.5 ? 1.5 : kind < 2.5 ? 1.5 : 2.4;
          float ah = kind < 1.5 ? 1.732 * dw : kind < 2.5 ? dw : 0.0, tp = vv - dh;
          float hw = tp <= 0.0 ? dw : kind < 1.5 ? sqrt(max(0.0, 4.0 * dw * dw - tp * tp)) - dw : kind < 2.5 ? sqrt(max(0.0, dw * dw - tp * tp)) : -1.0;
          float hw2 = tp <= 0.0 ? dw + 0.24 : kind < 1.5 ? sqrt(max(0.0, 4.0 * (dw + 0.24) * (dw + 0.24) - tp * tp)) - dw - 0.24 + 0.24 : kind < 2.5 ? sqrt(max(0.0, (dw + 0.24) * (dw + 0.24) - tp * tp)) : (tp < 0.24 ? dw + 0.24 : -1.0);
          float inD = mainW * step(du, hw) * step(tp, ah), fr = mainW * step(du, hw2) * step(tp, ah + 0.24);
          col = mix(col, vec3(0.80, 0.78, 0.72) * (0.9 + 0.1 * grain), fr);
          col = mix(col, vec3(0.30, 0.20, 0.13) * (0.82 + 0.18 * step(0.5, fract(uu * 3.0))), inD);
        }
        if (vWall.x < -1.5) col = vTint * (0.93 + 0.07 * grain);   // a modeled element in its own flat colour
      }
      outc = col * shade;
    }
    if (uGlass > 0.0 && vYear > 0.0 && vK > 0.02) {
      // Glass while it rises and for uGlass years after (the physical mesh), then the colour fills in from the ground up.
      float t = clamp((uYear - (vYear + uRiseF)) / uGlass, 0.0, 1.0);
      float hgt = max(vTop, 0.5), rel = clamp(vLocal.z / hgt, 0.0, 1.0);
      float fill = smoothstep(rel - 0.15, rel + 0.15, t * 1.3 - 0.15);            // the colour climbing the wall
      if (uNoFill > 0.5 || fill < 0.01) discard;       // the glass is the physical mesh below (glassMaterial); here only the colour climbing
      a = fill;
    }
    gl_FragColor = vec4(outc, a);
    return;
  }
  // An epoch standing in for a year: vertical stripes, paler.
  if (vEst > 0.5 && fract(gl_FragCoord.x / 7.0) < 0.35) c = mix(c, vec3(1.0), 0.45);
  gl_FragColor = vec4(c * shade, 1.0);
}`;

function glassMaterial(u: { uYear: { value: number }; uRise: { value: number }; uGlass: { value: number }; uUnknownAt: { value: number }; uUnknownSpan: { value: number }; uSun: { value: THREE.Vector3 }; uView: { value: THREE.Vector3 } }): THREE.ShaderMaterial {
  // 19:50 ("the glass does not read as lit white glass"): the physical material could not be lit
  // reliably in the map's context (the layer's camera is the map's whole matrix, so its view vectors are not a camera's).
  // The glass is drawn here instead, every term ours: a white body lit from the sky, cooler on the shaded faces, a bright
  // rim along the top edges and a denser foot (thickness), light gathering at grazing angles, the Sun's glint, floor
  // lines seen through. The rise by year and the fade as the colour fills in are as before.
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uYear: u.uYear, uRise: u.uRise, uGlass: u.uGlass, uUnknownAt: u.uUnknownAt, uUnknownSpan: u.uUnknownSpan, uSun: u.uSun, uView: u.uView },
    vertexShader: /* glsl */ `
attribute float aYear;
attribute float aRnd;
attribute float aGround;
attribute float aDrop;
uniform float uYear; uniform float uRise; uniform float uGlass; uniform float uUnknownAt; uniform float uUnknownSpan;
varying float vOn; varying float vRel; varying vec3 vP; varying float vTopH;
void main() {
  vRel = position.z > 0.01 ? 1.0 : 0.0; vTopH = position.z;
  float gk = aYear > 0.0 ? smoothstep(aYear, aYear + max(uRise, 0.001), uYear) : 0.0;
  float gfill = clamp((uYear - (aYear + uRise)) / max(uGlass, 0.001), 0.0, 1.0);
  vOn = 1.0 - smoothstep(0.55, 1.0, gfill);
  if (aYear <= 0.0) { float u0 = uUnknownAt + aRnd * uUnknownSpan; gk = uUnknownAt > 0.0 ? smoothstep(u0, u0 + max(uUnknownSpan * 0.1, 0.4), uYear) : 1.0; vOn = 1.0; }
  vec3 p = position; p.z *= gk;
  if (gk < 0.02) p = vec3(0.0); else if (position.z < 0.01) p.z -= aDrop * gk;
  vP = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xy, p.z + (gk < 0.02 ? 0.0 : aGround), 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uSun; uniform vec3 uView;
varying float vOn; varying float vRel; varying vec3 vP; varying float vTopH;
void main() {
  if (vOn <= 0.01) discard;
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  vec3 v = -normalize(uView);
  if (dot(n, v) < 0.0) n = -n;
  float up = clamp(n.z, 0.0, 1.0);
  float sun = max(dot(n, normalize(uSun)), 0.0);
  float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
  vec3 lit = vec3(1.0, 1.0, 1.0), shadeC = vec3(0.66, 0.77, 0.87);          // white in the light, a cool pale blue in its own shade
  vec3 body = mix(shadeC, lit, clamp(0.25 + 0.55 * up + 0.5 * sun, 0.0, 1.0));
  body = mix(body, vec3(0.86, 0.93, 0.97), 0.25 * (1.0 - vRel));                  // denser, cooler towards the foot (thickness)
  float floors = step(0.9, fract(vP.z / 3.2)) * (1.0 - up);
  body = mix(body, vec3(0.70, 0.80, 0.88), 0.35 * floors);                       // the floors seen through
  float rim = smoothstep(0.90, 1.0, vRel) * (1.0 - up) + 0.5 * smoothstep(0.08, 0.0, vRel);
  vec3 h = normalize(normalize(uSun) + v);
  float spec = pow(max(dot(n, h), 0.0), 60.0);
  vec3 col = body + vec3(1.0) * (0.35 * rim + 0.45 * fres + 0.9 * spec);
  float a = clamp(0.62 + 0.2 * up + 0.3 * rim + 0.3 * fres + 0.4 * spec, 0.0, 0.97);
  gl_FragColor = vec4(min(col, vec3(1.0)), a * vOn);
}`,
  });
}

const GROWTH = 'fx:reveal:growth';
/** Whether a point is inside a ring (even-odd). */
export function inRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface RevealPalette { eras: number[]; colors: string[]; unknown: string; accent: string }

export class RevealLayer implements CustomLayerInterface {
  readonly id = 'three:reveal';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private glass?: THREE.Mesh;
  private lit = false;
  private origin = new THREE.Matrix4();
  private sourceKey: string;
  private look: RevealLook;
  private palette: RevealPalette;
  private lastKey = '';
  private tiles = 0;
  private uniforms = {
    uYear: { value: 3000 }, uRise: { value: 3 }, uTw: { value: 0 }, uUnknownAt: { value: 0 }, uUnknownSpan: { value: 0 }, uNoFill: { value: 0 }, uDetail: { value: 0 }, uGlass: { value: 0 }, uGlassV: { value: 0 }, uRiseF: { value: 3 }, uView: { value: new THREE.Vector3(0, 0.7, -0.7) }, uColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uStops: { value: [0, 0, 0, 0] },
    uEras: { value: 1 }, uUnknown: { value: new THREE.Color('#c9ccd1') }, uNew: { value: new THREE.Color('#0b6f86') }, uNewSince: { value: 10 }, uHatch: { value: 1 }, uSun: { value: new THREE.Vector3(0.3, 0.3, 0.9) },
  };
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide });
  private rebuild = () => this.build();
  private onTile = (e: { sourceId?: string; tile?: unknown }) => { if (e.tile && (e.sourceId === this.sourceKey || e.sourceId === GROWTH)) this.tiles++; };
  private growthUrl?: string;
  /** The dated buildings' whole footprints (data/<place>/dated-buildings.geojson), read once; null until it is in */
  private datedUrl?: string;
  private dated: { id: string; name: string; ring: [number, number][]; h: number | null; year: number }[] | null = null;

  constructor(sourceKey: string, look: RevealLook, palette: RevealPalette, growthUrl?: string, datedUrl?: string) {
    this.sourceKey = sourceKey; this.look = look; this.palette = palette; this.growthUrl = growthUrl; this.datedUrl = datedUrl;
    this.apply();
  }

  /** The counter's year: one uniform, no rebuild. */
  setYear(year: number) { this.uniforms.uYear.value = year; revealClock.year = year; this.map?.triggerRepaint(); }

  /** The look (fx.reveal) and the colours of the eras; a new unknown height rebuilds the geometry. */
  setLook(look: RevealLook, palette: RevealPalette) {
    // The style decides what a building's year is (TimeWalk: no GHSL epoch in place of a missing year), so a change of style builds again;
    // else a building with no year kept the epoch it was given before the step's look arrived, and stood as if dated
    const rebuild = look.unknownHeight !== this.look.unknownHeight || (look as { style?: string }).style !== (this.look as { style?: string }).style
      // a new step of the tour (its years start elsewhere): build again from the tiles loaded now, so a building cut by a tile edge has both its pieces before it rises
      || (look as { from?: number }).from !== (this.look as { from?: number }).from;
    this.look = look; this.palette = palette;
    this.apply();
    if (rebuild) { this.lastKey = ''; this.build(); }
    this.map?.triggerRepaint();
  }

  /** The sun's direction in the local frame (x east, y north, z up), for the shading. */
  setSun(sun: [number, number, number]) { this.uniforms.uSun.value.set(sun[0], sun[1], sun[2]).normalize(); this.map?.triggerRepaint(); }

  private apply() {
    const u = this.uniforms, p = this.palette, l = this.look;
    u.uTw.value = (l as { style?: string }).style === 'timewalk' ? 1 : 0;
    u.uUnknownAt.value = Number((l as { unknownAt?: number }).unknownAt) || 0; u.uUnknownSpan.value = Number((l as { unknownSpan?: number }).unknownSpan) || 0;
    u.uGlass.value = Number((l as { glassYears?: number }).glassYears) || 0; u.uGlassV.value = u.uGlass.value; u.uNoFill.value = (l as { fill?: string }).fill === 'realism' ? 1 : 0;
    u.uDetail.value = (l as { detail?: boolean }).detail ? 1 : 0;
    revealClock.gate = u.uTw.value > 0.5 && u.uNoFill.value > 0.5 ? l.rise + 0.7 * u.uGlass.value : 0;
    revealClock.onlyDated = u.uTw.value > 0.5 && u.uNoFill.value > 0.5; u.uRiseF.value = l.rise;
    this.material.transparent = u.uGlass.value > 0;
    if (this.glass) this.glass.visible = u.uTw.value > 0.5 && u.uGlass.value > 0;
    u.uRise.value = l.rise; u.uNewSince.value = l.newSince; u.uHatch.value = l.hatchNew ? 1 : 0;
    u.uUnknown.value.set(l.unknown || p.unknown); u.uNew.value.set(l.newColor || p.accent);
    const eras = p.eras.length ? p.eras.slice(0, 4) : [0];
    u.uEras.value = eras.length;
    for (let i = 0; i < 4; i++) { u.uStops.value[i] = eras[Math.min(i, eras.length - 1)]; u.uColors.value[i].set(p.colors[Math.min(i, p.colors.length - 1)] ?? p.accent); }
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    // The GHSL cells, as a hidden source of its own (an invisible layer, so its tiles load).
    if (this.growthUrl && !map.getSource(GROWTH)) {
      try {
        map.addSource(GROWTH, { type: 'vector', url: this.growthUrl });
        map.addLayer({ id: GROWTH, type: 'fill', source: GROWTH, 'source-layer': 'growth', paint: { 'fill-opacity': 0 } });
      } catch { /* the style is changing: the reveal goes without the epochs */ }
    }
    if (this.datedUrl && !this.dated) {
      void fetch(this.datedUrl).then((r) => (r.ok ? r.json() : null)).then((fc: { features?: { geometry: { type: string; coordinates: unknown }; properties: { id?: string; name?: string; year?: number; h?: number | null } }[] } | null) => {
        if (!fc?.features) return;
        const out: { id: string; name: string; ring: [number, number][]; h: number | null; year: number }[] = [];
        for (const f of fc.features) for (const poly of polygonsOf(f.geometry as never)) if (typeof f.properties.year === 'number') out.push({ id: String(f.properties.id ?? ''), name: String(f.properties.name ?? ''), ring: poly[0] as [number, number][], h: typeof f.properties.h === 'number' ? f.properties.h : null, year: f.properties.year });
        this.dated = out; this.lastKey = ''; this.build();
      }).catch(() => undefined);
    }
    this.build();
  }

  onRemove() {
    revealClock.year = 1e9; revealClock.gate = 0; revealClock.onlyDated = false;
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    try { if (this.map?.getLayer(GROWTH)) this.map.removeLayer(GROWTH); if (this.map?.getSource(GROWTH)) this.map.removeSource(GROWTH); } catch { /* gone with the style */ }
    this.mesh?.geometry.dispose();
    this.material.dispose();
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** The buildings in view: walls (buildWalls, no outward offset) and roofs (triangulated outer rings), with the year. */
  /** Far out the buildings are built in batches of 9,000, nearest first, one batch a frame, each its own pair of meshes */
  private extras: THREE.Mesh[] = [];
  private pending = 0;
  private stale: THREE.Mesh[] = [];
  private build(batch = 0) {
    const m = this.map;
    if (!m || !m.getSource(this.sourceKey) || m.getZoom() < 12.5) { if (this.mesh) this.mesh.visible = false; return; }
    const c = m.getCenter();
    // Close up the view is a few dozen metres, so the key is finer and the
    // margin is at least ~400 m, else a building cut by a tile edge lost the piece whose first corner fell outside it
    const far = m.getZoom() < 15.2, kd = far ? 2 : 4;   // Far out the whole view is built, and rebuilt only when the centre moves ~1 km
    const key = `${c.lng.toFixed(kd)},${c.lat.toFixed(kd)},${Math.floor(m.getZoom())},${this.tiles},${m.getTerrain() ? Math.round(m.queryTerrainElevation(c) ?? -1) : 'flat'}`;
    if (!batch) {
      if (key === this.lastKey && this.mesh) { this.mesh.visible = true; return; }
      this.lastKey = key; this.pending = 0;
      // the batches of the view before stay drawn until the new ones are all in (a part of the city went out and came back)
      this.stale.push(...this.extras);
      this.extras = [];
    }
    const toLocal = localFrame(c, this.origin);
    const b = m.getBounds();
    const padX = Math.max((b.getEast() - b.getWest()) * (far ? 0.3 : 0.15), 0.0055), padY = Math.max((b.getNorth() - b.getSouth()) * (far ? 0.3 : 0.15), 0.0038);
    const inView = (lng: number, lat: number) => lng > b.getWest() - padX && lng < b.getEast() + padX && lat > b.getSouth() - padY && lat < b.getNorth() + padY;
    const seen = new Set<string>();
    const found: { ring: Ring; height: number; year: number; est: number; d: number; rnd: number; ground: number; drop: number }[] = [];
    const terrain = !!m.getTerrain();
    const tw = (this.look as { style?: string }).style === 'timewalk';
    const epochAt = tw ? null : this.epochIndex(m); // TimeWalk: an unknown year stays unknown, no GHSL epoch in its place
    for (const f of finestFeatures(m, this.sourceKey, 'buildings')) {
      const id = String(f.properties?.id ?? f.id ?? '');
      const polys = polygonsOf(f.geometry);
      const first = (polys[0]?.[0]?.[0] ?? null) as [number, number] | null;
      if (!id || !first || !inView(first[0], first[1])) continue;
      // (Casa Matia, cut by a tile edge: both pieces start at the same corner, so one was taken for a copy of the
      // other and half the house was missing): a piece is told by its whole outline, not by its first corner
      const r0 = (polys[0]?.[0] ?? []) as [number, number][], mid = r0[Math.floor(r0.length / 2)] ?? first;
      const piece = `${id}@${first[0].toFixed(6)},${first[1].toFixed(6)}@${r0.length}@${mid[0].toFixed(6)},${mid[1].toFixed(6)}`;
      if (seen.has(piece)) continue;
      seen.add(piece);
      const h = typeof f.properties?.h === 'number' ? (f.properties.h as number) : null;
      let year = typeof f.properties?.year === 'number' && f.properties.year > 0 ? (f.properties.year as number) : 0;
      if (year && this.dated) continue;   // a dated building comes whole from dated-buildings.geojson (below), never as tile pieces
      let est = 0;
      if (!year && epochAt) {
        const ring0 = polys[0]?.[0] as [number, number][] | undefined;
        const e = ring0 ? epochAt(ring0.reduce((a, p) => a + p[0], 0) / ring0.length, ring0.reduce((a, p) => a + p[1], 0) / ring0.length) : null;
        if (e) { year = e <= 1975 ? 1 : e; est = 1; }
      }
      // A building without a year stands low and grey (never guessed); one with a year but no height takes a modest one.
      // TimeWalk: the undated at their full height, always visible (in grey).
      const height = year || tw ? (h ?? 9) : Math.min(h ?? this.look.unknownHeight, this.look.unknownHeight);
      for (const poly of polys) {
        // the ground at the highest of a few corners (as the volumes layer), so the building stands on the relief
        let ground = 0;
        let drop = 0;
        // (core/slope-buildings-flag.ts off: no drop, the ground at the highest of a few corners as before)
        if (terrain && SLOPE_BUILDINGS_FLAG.enabled) { const g = groundRange(outlineSamples(poly[0] as [number, number][]).map((q) => m.queryTerrainElevation(q))); if (g) { ground = g.hi; drop = g.hi - g.lo + FOOT_SINK; } }
        else if (terrain) { const rr = poly[0] as [number, number][], stp = Math.max(1, Math.ceil(rr.length / 8)); ground = -Infinity; for (let q = 0; q < rr.length; q += stp) { const z = m.queryTerrainElevation(rr[q]); if (z != null && z > ground) ground = z; } if (!Number.isFinite(ground)) ground = 0; }
        const ring = (poly[0] as [number, number][]).map(([x, y]) => toLocal(x, y));
        const hs = Math.sin(first[0] * 12989.8 + first[1] * 78233.0) * 43758.5453; // a stable number 0..1 per building (its turn among the undated)
        found.push({ ring, height, year, est, d: Math.hypot(ring[0][0], ring[0][1]), rnd: hs - Math.floor(hs), ground, drop, id } as typeof found[number]);
      }
    }
    const KINDS: Record<string, number> = { 'Casa Matia': 1, 'Casa Aurarului': 2, 'Palatul Jósika': 3, 'Palatul Reduta': 4 };
    const whole: { ring: Ring; height: number; year: number; ground: number; drop: number; kind: number }[] = [];
    if (this.dated) for (const d of this.dated) {
      if (!d.ring.length || !inView(d.ring[0][0], d.ring[0][1])) continue;
      let ground = 0;
      let drop = 0;
      if (terrain && SLOPE_BUILDINGS_FLAG.enabled) { const g = groundRange(outlineSamples(d.ring).map((q) => m.queryTerrainElevation(q))); if (g) { ground = g.hi; drop = g.hi - g.lo + FOOT_SINK; } }
      else if (terrain) { const stp = Math.max(1, Math.ceil(d.ring.length / 8)); ground = -Infinity; for (let q = 0; q < d.ring.length; q += stp) { const z = m.queryTerrainElevation(d.ring[q]); if (z != null && z > ground) ground = z; } if (!Number.isFinite(ground)) ground = 0; }
      whole.push({ ring: d.ring.map(([x, y]) => toLocal(x, y)) as Ring, height: d.h ?? 6, year: d.year, ground, drop, kind: KINDS[d.name] ?? 0 });
    }
    // The
    // pieces of one building overlap, and drawing both made the shared half twice as dense, so "half the house" stood out.
    // A piece whose box lies inside a larger piece of the same building is dropped.
    { const byId = new Map<string, { x0: number; y0: number; x1: number; y1: number }[]>(), kept: typeof found = [];
      const boxOf = (r: Ring) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
      const withBox = found.map((f) => ({ f, b: boxOf(f.ring) })).sort((p, q) => (q.b.x1 - q.b.x0) * (q.b.y1 - q.b.y0) - (p.b.x1 - p.b.x0) * (p.b.y1 - p.b.y0));
      for (const { f, b: bx } of withBox) {
        const id = (f as { id?: string }).id ?? '', list = byId.get(id) ?? [];
        if (id && list.some((k) => bx.x0 >= k.x0 - 0.5 && bx.y0 >= k.y0 - 0.5 && bx.x1 <= k.x1 + 0.5 && bx.y1 <= k.y1 + 0.5)) continue;
        list.push(bx); byId.set(id, list); kept.push(f);
      }
      found.length = 0; found.push(...kept); }
    const sorted = found.sort((p, q) => p.d - q.d), buildings = sorted.slice(batch * 9000, (batch + 1) * 9000);
    this.pending = far && sorted.length > (batch + 1) * 9000 && batch < 7 ? batch + 1 : 0;
    const w = buildWalls(buildings.map((x) => ({ ring: x.ring, height: x.height, lit: 0, seed: 0 })), 0);
    // Years per wall vertex: buildWalls keeps the buildings' order and skips rings under 4 points and edges under 0.5 m,
    // so the years are rebuilt by walking the same way.
    const years: number[] = [], ests: number[] = [], rnds: number[] = [], grounds: number[] = [], drops: number[] = [];
    for (const x of buildings) {
      const r = x.ring;
      if (r.length < 4) continue;
      for (let i = 0; i < r.length - 1; i++) { if (Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]) < 0.5) continue; for (let k = 0; k < 6; k++) { years.push(x.year); ests.push(x.est); rnds.push(x.rnd); grounds.push(x.ground); drops.push(x.drop); } }
    }
    const pos: number[] = Array.from(w.positions);
    // Roofs: the outer ring triangulated at the roof height.
    for (const x of buildings) {
      const r = x.ring;
      if (r.length < 4) continue;
      const pts = r.slice(0, -1).map(([px, py]) => new THREE.Vector2(px, py));
      let tris: number[][] = [];
      try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch { tris = []; }
      for (const [a, bb, cc] of tris) { for (const i of [a, bb, cc]) { pos.push(pts[i].x, pts[i].y, x.height); years.push(x.year); ests.push(x.est); rnds.push(x.rnd); grounds.push(x.ground); drops.push(x.drop); } }
    }
    // Each dated building as a house, from its whole
    // footprint: walls with their own coordinates (the facade is drawn per wall), a pitched roof over the long axis of
    // the footprint (the ridge illustrative: 35 degrees, steeper before 1500), gable walls up to it. The eave is the
    // height the data gives; nothing is made taller than the map says, the roof stands on top.
    const walls2: number[] = new Array((pos.length / 3) * 2).fill(0), eaves: number[] = new Array(pos.length / 3).fill(0), kinds: number[] = new Array(pos.length / 3).fill(0), tints: number[] = new Array(pos.length).fill(0);
    // What no photo shows stays a plain wall. Colours are flat tokens read off the photos; sizes hold to 10-15 %.
    type P2 = [number, number];
    const hex = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
    const modelled = (b: typeof whole[number]) => {
      const r0 = b.ring.slice(0, b.ring.length > 1 && b.ring[0][0] === b.ring[b.ring.length - 1][0] && b.ring[0][1] === b.ring[b.ring.length - 1][1] ? -1 : undefined) as P2[];
      if (r0.length < 3) return;
      const cx = r0.reduce((a, q) => a + q[0], 0) / r0.length, cy = r0.reduce((a, q) => a + q[1], 0) / r0.length;
      const SP = b.kind === 1 ? { lat: 46.771035, lng: 23.587497, az: 158.7 } : b.kind === 2 ? { lat: 46.768801, lng: 23.593303, az: 168.7 } : { lat: 46.768858, lng: 23.589449, az: 61 };
      const o0 = toLocal(SP.lng, SP.lat) as P2, a = (SP.az * Math.PI) / 180, q1 = toLocal(SP.lng + (Math.sin(a) * 1e-4) / Math.cos((SP.lat * Math.PI) / 180), SP.lat + Math.cos(a) * 1e-4) as P2;
      const nl = Math.hypot(q1[0] - o0[0], q1[1] - o0[1]) || 1, n: P2 = [(q1[0] - o0[0]) / nl, (q1[1] - o0[1]) / nl];
      let tv: P2 = [-n[1], n[0]]; if ((cx - o0[0]) * tv[0] + (cy - o0[1]) * tv[1] < 0) tv = [n[1], -n[0]];
      const o = r0.reduce((best, q) => (Math.hypot(q[0] - o0[0], q[1] - o0[1]) < Math.hypot(best[0] - o0[0], best[1] - o0[1]) ? q : best), r0[0]);   // the study's corner, snapped to the footprint's own
      const at = (s: number, d: number): P2 => [o[0] + tv[0] * s + n[0] * d, o[1] + tv[1] * s + n[1] * d];
      const sOf = (q: P2) => (q[0] - o[0]) * tv[0] + (q[1] - o[1]) * tv[1];
      // how far out the wall itself stands at s (the footprint's jogs and projections), so a piece sits on it
      const wallD = (s: number) => { const p0 = at(s, 8); let best = Infinity; for (let i = 0; i < r0.length; i++) { const u = r0[i], v = r0[(i + 1) % r0.length], ex = v[0] - u[0], ey = v[1] - u[1], den = -n[0] * ey + n[1] * ex; if (Math.abs(den) < 1e-9) continue; const k = ((u[0] - p0[0]) * ey - (u[1] - p0[1]) * ex) / den, w = ((u[0] - p0[0]) * -n[1] - (u[1] - p0[1]) * -n[0]) / den; if (k >= 0 && w >= 0 && w <= 1 && k < best) best = k; } return Number.isFinite(best) ? 8 - best : 0; };
      let eaveNow = b.height;
      const put = (x: number, y: number, z: number, u: number, len: number, tint?: [number, number, number]) => { pos.push(x, y, z); years.push(b.year); ests.push(0); rnds.push(0); grounds.push(b.ground); drops.push(b.drop); walls2.push(u, len); eaves.push(eaveNow); kinds.push(b.kind); tints.push(...(tint ?? [0, 0, 0])); };
      const quad = (c: [P2, P2, P2, P2], z: [number, number, number, number], tint: [number, number, number]) => { for (const i of [0, 1, 2, 0, 2, 3]) put(c[i][0], c[i][1], z[i], -3, 0, tint); };
      const rect = (s0: number, s1: number, z0: number, z1: number, colour: string, lift = 0.06) => {
        const tint = hex(colour), parts = Math.max(1, Math.ceil((s1 - s0) / 1.5));
        for (let i = 0; i < parts; i++) { const a0 = s0 + ((s1 - s0) * i) / parts, a1 = s0 + ((s1 - s0) * (i + 1)) / parts, d = wallD((a0 + a1) / 2) + lift; quad([at(a0, d), at(a1, d), at(a1, d), at(a0, d)], [z0, z0, z1, z1], tint); }
      };
      const poly = (pts: [number, number][], colour: string, lift: number) => { const tint = hex(colour), sc = pts.reduce((m, q) => m + q[0], 0) / pts.length, zc = pts.reduce((m, q) => m + q[1], 0) / pts.length, d = wallD(sc) + lift, c = at(sc, d); for (let i = 0; i < pts.length; i++) { const u = pts[i], v = pts[(i + 1) % pts.length], pu = at(u[0], d), pv = at(v[0], d); put(c[0], c[1], zc, -3, 0, tint); put(pu[0], pu[1], u[1], -3, 0, tint); put(pv[0], pv[1], v[1], -3, 0, tint); } };
      const box = (s0: number, s1: number, d0: number, d1: number, z0: number, z1: number, colour: string) => {
        const tint = hex(colour), c = [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)] as [P2, P2, P2, P2];
        for (let i = 0; i < 4; i++) quad([c[i], c[(i + 1) % 4], c[(i + 1) % 4], c[i]], [z0, z0, z1, z1], tint);
        quad(c, [z1, z1, z1, z1], tint); quad(c, [z0, z0, z0, z0], tint);
      };
      const column = (s: number, d: number, r: number, z0: number, z1: number, colour: string) => { const tint = hex(colour), N = 10, c = at(s, d); for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, u: P2 = [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r], v: P2 = [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r]; quad([u, v, v, u], [z0, z0, z1, z1], tint); } };
      const win = (sc: number, w: number, z0: number, z1: number, frame: string, fw = 0.15, cross = true) => { rect(sc - w / 2 - fw, sc + w / 2 + fw, z0 - fw, z1 + fw, frame, 0.06); rect(sc - w / 2, sc + w / 2, z0, z1, '#2E3236', 0.09); if (cross) { rect(sc - 0.04, sc + 0.04, z0, z1, frame, 0.11); rect(sc - w / 2, sc + w / 2, (z0 + z1) / 2 - 0.04, (z0 + z1) / 2 + 0.04, frame, 0.11); } };
      const arch = (sc: number, hw: number, hs: number, ha: number): [number, number][] => { const out: [number, number][] = [[sc - hw, 0], [sc - hw, hs]]; for (let i = 1; i < 6; i++) { const u = i / 6; out.push([sc - hw * (1 - Math.pow(u, 1.6)), hs + (ha - hs) * Math.sin((u * Math.PI) / 2)]); } out.push([sc, ha]); for (let i = 5; i >= 1; i--) { const u = i / 6; out.push([sc + hw * (1 - Math.pow(u, 1.6)), hs + (ha - hs) * Math.sin((u * Math.PI) / 2)]); } out.push([sc + hw, hs], [sc + hw, 0]); return out; };
      // one body: its walls to the eave and a hipped roof up to the ridge A-B
      const body = (ring: P2[], eave: number, A: P2, B: P2, zr: number) => {
        eaveNow = eave;
        const R = (q: P2): P2 => { const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / l2)); return [A[0] + u * dx, A[1] + u * dy]; };
        for (let i = 0; i < ring.length; i++) {
          const u = ring[i], v = ring[(i + 1) % ring.length], len = Math.hypot(v[0] - u[0], v[1] - u[1]);
          if (len < 0.05) continue;
          put(u[0], u[1], 0, 0, len); put(v[0], v[1], 0, len, len); put(v[0], v[1], eave, len, len);
          put(u[0], u[1], 0, 0, len); put(v[0], v[1], eave, len, len); put(u[0], u[1], eave, 0, len);
          const ru = R(u), rv = R(v);
          put(u[0], u[1], eave, -1, 0); put(v[0], v[1], eave, -1, 0); put(ru[0], ru[1], zr, -1, 0);
          if (Math.hypot(ru[0] - rv[0], ru[1] - rv[1]) > 0.05) { put(v[0], v[1], eave, -1, 0); put(rv[0], rv[1], zr, -1, 0); put(ru[0], ru[1], zr, -1, 0); }
        }
      };
      const clip = (ring: P2[], keep: (s: number) => number): P2[] => { const out: P2[] = []; for (let i = 0; i < ring.length; i++) { const u = ring[i], v = ring[(i + 1) % ring.length], ku = keep(sOf(u)), kv = keep(sOf(v)); if (ku >= 0) out.push(u); if (ku * kv < 0) { const w = ku / (ku - kv); out.push([u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w]); } } return out; };
      // the body on the street and what lies behind it (the wings round the court) are roofed apart: one hip over the whole
      // deep footprint made a single huge slope. The rear's heights are illustrative.
      const dOf = (q: P2) => (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1];
      const clipD = (ring: P2[], keep: (d: number) => number): P2[] => { const out: P2[] = []; for (let i = 0; i < ring.length; i++) { const u = ring[i], v = ring[(i + 1) % ring.length], ku = keep(dOf(u)), kv = keep(dOf(v)); if (ku >= 0) out.push(u); if (ku * kv < 0) { const w = ku / (ku - kv); out.push([u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w]); } } return out; };
      const split = (depth: number, eave: number, s0: number, s1: number, zr: number, rearEave: number) => {
        const front = clipD(r0, (d) => d + depth), rear = clipD(r0, (d) => -depth - d);
        if (rear.length >= 3) {
          const ss = rear.map(sOf), ds = rear.map(dOf), sa = Math.min(...ss), sb = Math.max(...ss), dm = (Math.min(...ds) - depth) / 2, hd = Math.max(1, (-depth - Math.min(...ds)) / 2), run = Math.min(hd, (sb - sa) / 2 - 0.5);
          body(rear, rearEave, at(sa + run, dm), at(sb - run, dm), rearEave + Math.min(4, hd * 0.47));
        }
        body(front.length >= 3 ? front : r0, eave, at(s0, -depth / 2), at(s1, -depth / 2), zr);
      };
      if (b.kind === 1) {   // Casa Matia: white walls, the big dark tile roof with its row of white chimneys, the ogival stone portal
        const stone = '#CDB78F';
        split(11.5, 7.4, 0.3, 13.45, 13.0, 6.6);
        rect(4.75, 5.25, 0, 7.3, stone);                                             // the vertical chain of stone
        win(2.5, 1.2, 1.2, 2.8, stone); win(6.2, 1.2, 1.2, 2.8, stone); win(16.6, 1.25, 1.0, 2.6, stone);
        for (const s of [2.7, 6.3, 9.5]) win(s, 1.2, 4.5, 6.05, stone);
        for (const s of [13.6, 16.5]) { win(s, 1.7, 4.2, 6.15, stone); rect(s - 1.05, s + 1.05, 6.3, 6.5, stone, 0.12); }   // the two Renaissance windows and their stone cornices
        poly(arch(9.5, 1.55, 1.4, 3.2), stone, 0.07); poly(arch(9.5, 1.15, 1.3, 2.8), '#67391B', 0.11);   // the Gothic portal and its wooden gate
        rect(7.4, 8.0, 2.3, 2.7, '#3F3A33', 0.07); rect(12.3, 13.3, 1.6, 3.3, '#3F3A33', 0.07); rect(14.2, 15.2, 1.7, 3.2, '#3F3A33', 0.07);   // the plaques
        for (const s of [5.6, 6.9, 9.1, 12.0]) box(s - 0.3, s + 0.3, -6.05, -5.45, 12.4, 14.5, '#EDEBE6');
        box(12.1, 12.7, -2.8, -2.2, 9.6, 11.8, '#EDEBE6');
      } else if (b.kind === 2) {   // Casa Aurarului: the small tall corner body with its steep roof, the lower wing and annex beside it
        const cornerRing = clip(r0, (s) => 9.2 - s), rest = clip(r0, (s) => s - 9.2), stone = '#CDB48C', trim = '#F3EDE6';
        if (rest.length >= 3) body(rest, 5.0, at(12, -9), at(26, -9), 7.5);          // the wing and the annex: heights illustrative
        if (cornerRing.length >= 3) body(cornerRing, 7.0, at(4.6, -4.2), at(4.6, -5.3), 12.0);
        eaveNow = 7.0;
        rect(0, 9.1, 3.4, 3.7, trim, 0.08);                                          // the double cornice between the floors
        for (const s of [2.0, 4.6, 7.3]) { win(s, 0.9, 1.0, 2.4, trim, 0.1, false); rect(s - 0.7, s + 0.7, 2.45, 2.95, stone, 0.12); win(s, 0.75, 4.4, 5.5, trim, 0.1); }   // the three carved lintels (two carry 1724)
      } else {   // Palatul Josika: the portico of four free Tuscan columns carrying the balcony, coral walls with white bands, the red metal roof
        const trim = '#EDEDEA', iron = '#2B2B2B', L = 24.35;
        split(13, 13.0, 6.5, 17.85, 17.5, 10.0);
        rect(0, L, 0, 0.6, '#B8B2A8');
        for (const [z0, z1] of [[4.6, 4.9], [9.0, 9.3], [10.15, 10.25], [11.9, 12.05], [12.6, 13.0]]) rect(0, L, z0, z1, trim, 0.08);
        for (const s of [5.7, 19.5]) rect(s - 0.2, s + 0.2, 4.9, 12.6, trim, 0.07);
        const axes = [2.9, 7.7, 10.25, 12.8, 15.35, 17.9, 21.7];
        axes.forEach((s, i) => {
          win(s, 1.4, 5.5, 7.65, trim, 0.14); win(s, 1.3, 10.2, 11.65, trim, 0.12);
          if (i === 0 || i === 6) poly([[s - 0.95, 7.85], [s + 0.95, 7.85], [s, 8.6]], trim, 0.1); else rect(s - 0.85, s + 0.85, 7.85, 8.0, trim, 0.12);
        });
        rect(11.6, 14.0, 0, 3.6, '#1E1C1A', 0.07);                                    // the carriage gateway
        for (const s of [2.9, 6.6, 19.0, 21.9]) win(s, 2.0, 0.7, 3.5, trim, 0.12, false);   // shop windows: there on the photos, their division illustrative
        const cols = [8.75, 11.05, 14.55, 16.85], wd = wallD(12.8);
        for (const s of cols) { column(s, wd + 2.2, 0.31, 0, 4.2, trim); rect(s - 0.25, s + 0.25, 0, 4.2, trim, 0.05); }
        box(8.3, 17.3, wd, wd + 2.6, 4.2, 4.9, trim);                                // the entablature and the balcony's slab
        box(8.3, 17.3, wd + 2.5, wd + 2.6, 4.9, 5.9, iron); box(8.3, 8.4, wd, wd + 2.6, 4.9, 5.9, iron); box(17.2, 17.3, wd, wd + 2.6, 4.9, 5.9, iron);   // its wrought-iron railing
        box(9.4, 16.2, wd - 0.35, wd - 0.15, 13.0, 13.45, '#F2F0EA');                // the plate with the year at the foot of the roof
        for (const s of [3, 12.5, 21]) box(s - 0.3, s + 0.3, -6.8, -6.2, 17.0, 18.7, trim);
      }
    };
    for (const b of batch ? [] : whole) {
      if (b.kind >= 1 && b.kind <= 3) { modelled(b); continue; }
      const r0 = b.ring.slice(0, b.ring.length > 1 && b.ring[0][0] === b.ring[b.ring.length - 1][0] && b.ring[0][1] === b.ring[b.ring.length - 1][1] ? -1 : undefined) as [number, number][];
      if (r0.length < 3) continue;
      const cx = r0.reduce((a, p) => a + p[0], 0) / r0.length, cy = r0.reduce((a, p) => a + p[1], 0) / r0.length;
      let sxx = 0, sxy = 0, syy = 0; for (const [x, y] of r0) { sxx += (x - cx) ** 2; sxy += (x - cx) * (y - cy); syy += (y - cy) ** 2; }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(ang), ay = Math.sin(ang), bx = -ay, by = ax;   // the long axis, and across it
      let lo = Infinity, hi = -Infinity; for (const [x, y] of r0) { const v = (x - cx) * bx + (y - cy) * by; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const off = (lo + hi) / 2, half = Math.max(0.5, (hi - lo) / 2), dist = (p: [number, number]) => (p[0] - cx) * bx + (p[1] - cy) * by - off;
      const pitch = (b.year < 1500 ? 52 : 35) * Math.PI / 180, ridge = Math.min(half * Math.tan(pitch), b.year < 1500 ? 7 : 4.5);
      const zOf = (p: [number, number]) => b.height + ridge * Math.max(0, 1 - Math.abs(dist(p)) / half);
      // the walls, with a corner where the ridge crosses one (the gable's apex); each keeps its place along its own wall
      const segs: { p: [number, number]; q: [number, number]; u0: number; L: number; e: number }[] = [];
      for (let i = 0; i < r0.length; i++) {
        const p = r0[i], q = r0[(i + 1) % r0.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), dp = dist(p), dq = dist(q);
        if (dp * dq < -1e-6) { const tt = dp / (dp - dq), mid: [number, number] = [p[0] + (q[0] - p[0]) * tt, p[1] + (q[1] - p[1]) * tt]; segs.push({ p, q: mid, u0: 0, L, e: i }, { p: mid, q, u0: L * tt, L, e: i }); }
        else segs.push({ p, q, u0: 0, L, e: i });
      }
      const ring = segs.map((sg) => sg.p);
      // the main wall: the longest; Palatul Josika's is the one toward Piata Unirii (east of it)
      let area2 = 0; for (let i = 0; i < r0.length; i++) { const p = r0[i], q = r0[(i + 1) % r0.length]; area2 += p[0] * q[1] - q[0] * p[1]; }
      const outN = (p: [number, number], q: [number, number]): [number, number] => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, s = area2 > 0 ? 1 : -1; return [s * (q[1] - p[1]) / L, -s * (q[0] - p[0]) / L]; };
      let main = -1, best = -1;
      if (b.kind) for (let i = 0; i < r0.length; i++) { const p = r0[i], q = r0[(i + 1) % r0.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); const sc = b.kind === 3 ? L * Math.max(0.05, outN(p, q)[0]) : L; if (sc > best) { best = sc; main = i; } }
      const put = (x: number, y: number, z: number, u: number, len: number, k = b.kind) => { pos.push(x, y, z); years.push(b.year); ests.push(0); rnds.push(0); grounds.push(b.ground); drops.push(b.drop); walls2.push(u, len); eaves.push(b.height); kinds.push(k); tints.push(0, 0, 0); };
      for (const sg of segs) {
        const { p, q } = sg, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (len < 0.05) continue;
        const zp = zOf(p), zq = zOf(q), k = b.kind + (sg.e === main ? 0.5 : 0);
        put(p[0], p[1], 0, sg.u0, sg.L, k); put(q[0], q[1], 0, sg.u0 + len, sg.L, k); put(q[0], q[1], zq, sg.u0 + len, sg.L, k);
        put(p[0], p[1], 0, sg.u0, sg.L, k); put(q[0], q[1], zq, sg.u0 + len, sg.L, k); put(p[0], p[1], zp, sg.u0, sg.L, k);
      }
      if (b.kind === 3 && main >= 0) {   // "the house on legs": four Tuscan columns carrying the balcony, before the main wall
        const p = r0[main], q = r0[(main + 1) % r0.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L, [nx, ny] = outN(p, q);
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, span = Math.min(L * 0.5, 8), hc = Math.min(3.4, b.height * 0.55), d = 1.8;
        const at = (s: number, o: number): [number, number] => [mx + tx * s + nx * o, my + ty * s + ny * o];
        const box = (s0: number, s1: number, o0: number, o1: number, z0: number, z1: number) => {
          const c = [at(s0, o0), at(s1, o0), at(s1, o1), at(s0, o1)];
          for (let i = 0; i < 4; i++) { const a = c[i], bb = c[(i + 1) % 4]; put(a[0], a[1], z0, -2, 0); put(bb[0], bb[1], z0, -2, 0); put(bb[0], bb[1], z1, -2, 0); put(a[0], a[1], z0, -2, 0); put(bb[0], bb[1], z1, -2, 0); put(a[0], a[1], z1, -2, 0); }
          for (const z of [z0, z1]) for (const i of [0, 1, 2, 0, 2, 3]) put(c[i][0], c[i][1], z, -2, 0);
        };
        for (const f of [-0.5, -1 / 6, 1 / 6, 0.5]) box(f * span - 0.32, f * span + 0.32, d - 0.32, d + 0.32, 0, hc);
        box(-span / 2 - 0.6, span / 2 + 0.6, 0, d + 0.5, hc, hc + 0.35);
        box(-span / 2 - 0.6, span / 2 + 0.6, d + 0.38, d + 0.5, hc + 0.35, hc + 1.25);
      }
      for (const side of [1, -1]) {   // the two slopes: the footprint on each side of the ridge
        const part = ring.filter((p) => side * dist(p) >= -1e-4);
        if (part.length < 3) continue;
        let tris: number[][] = [];
        try { tris = THREE.ShapeUtils.triangulateShape(part.map(([x, y]) => new THREE.Vector2(x, y)), []); } catch { tris = []; }
        for (const tri of tris) for (const i of tri) put(part[i][0], part[i][1], zOf(part[i]), -1, 0);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(tints), 3));
    geom.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(kinds), 1));
    geom.setAttribute('aWall', new THREE.BufferAttribute(new Float32Array(walls2), 2));
    geom.setAttribute('aEave', new THREE.BufferAttribute(new Float32Array(eaves), 1));
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geom.setAttribute('aYear', new THREE.BufferAttribute(new Float32Array(years), 1));
    geom.setAttribute('aEst', new THREE.BufferAttribute(new Float32Array(ests), 1));
    geom.setAttribute('aRnd', new THREE.BufferAttribute(new Float32Array(rnds), 1));
    geom.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(grounds), 1));
    geom.setAttribute('aDrop', new THREE.BufferAttribute(new Float32Array(drops), 1));
    geom.computeBoundingSphere();
    if (batch) {
      const plain = new THREE.Mesh(geom, this.material), gl = new THREE.Mesh(geom, this.glass ? this.glass.material : this.material);
      plain.frustumCulled = false; gl.frustumCulled = false; gl.renderOrder = 2; gl.visible = !!this.glass?.visible;
      this.scene.add(plain); if (this.glass) { this.scene.add(gl); this.extras.push(plain, gl); } else this.extras.push(plain);
      this.map?.triggerRepaint();
      return;
    }
    if (this.glass) this.glass.geometry = geom;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else { this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
    if (!this.glass) {
      this.glass = new THREE.Mesh(geom, glassMaterial(this.uniforms)); this.glass.frustumCulled = false; this.glass.renderOrder = 2; this.scene.add(this.glass);
      if (!this.lit) { this.lit = true; const hemi = new THREE.HemisphereLight('#ffffff', '#7f97ab', 1.25) /* a cool underside: on the light parchment the white glass needs its shaded faces to read */; hemi.position.set(0, 0, 1); /* z is up here */ this.scene.add(new THREE.AmbientLight('#ffffff', 0.9), hemi); const sun = new THREE.DirectionalLight('#ffffff', 1.4); sun.position.copy(this.uniforms.uSun.value).multiplyScalar(1000); this.scene.add(sun); }
    }
    this.glass.visible = this.uniforms.uTw.value > 0.5 && this.uniforms.uGlass.value > 0;
    m.triggerRepaint();
  }

  /** The GHSL epoch at a point: the cell polygons loaded so far, in a grid of 0.005 degrees; null outside them. */
  private epochIndex(m: MLMap): ((lng: number, lat: number) => number | null) | null {
    if (!m.getSource(GROWTH)) return null;
    const G = 0.005, grid = new Map<string, { ring: [number, number][]; epoch: number }[]>();
    for (const f of finestFeatures(m, GROWTH, 'growth')) {
      const epoch = Number(f.properties?.epoch);
      if (!epoch) continue;
      for (const poly of polygonsOf(f.geometry)) {
        const ring = poly[0] as [number, number][];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        for (let gx = Math.floor(x0 / G); gx <= Math.floor(x1 / G); gx++) for (let gy = Math.floor(y0 / G); gy <= Math.floor(y1 / G); gy++) {
          const k = `${gx},${gy}`; if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push({ ring, epoch });
        }
      }
    }
    if (!grid.size) return null;
    return (lng, lat) => {
      for (const c of grid.get(`${Math.floor(lng / G)},${Math.floor(lat / G)}`) ?? []) if (inRing(lng, lat, c.ring)) return c.epoch;
      return null;
    };
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.renderer || !this.mesh?.visible) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    if (this.pending) this.build(this.pending);   // the next batch of the far view, one a frame
    else if (this.stale.length) { for (const x of this.stale) { this.scene.remove(x); if (x.renderOrder !== 2) x.geometry.dispose(); } this.stale = []; }
    for (const x of this.extras) if (x.renderOrder === 2) x.visible = !!this.glass?.visible;
    if (this.map) { const b = (this.map.getBearing() * Math.PI) / 180, p = (this.map.getPitch() * Math.PI) / 180; this.uniforms.uView.value.set(Math.sin(b) * Math.sin(p), Math.cos(b) * Math.sin(p), -Math.cos(p)); }
    drawLayer(this.renderer, this.scene, this.camera, args, this.origin);
  }
}
