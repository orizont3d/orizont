// The day's board on the map, in MapLibre's own WebGL context, so the model stays on its streets at every frame.
// What stands on the map:
//  - the ground: an opaque sheet in the paper's color over the whole base map (no base label shows through), with the
//    block's soft shadow on it;
//  - the block: a piece of the city cut out as a model on a plinth, its sides in kraft with an ink edge;
//  - its top: the painted sheet (districts, water, names; map/taste-sheet.ts) and on it the data as stacked terraces
//    (one per class, flat color, an ink line at every edge), opaque everywhere;
import * as THREE from 'three';
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MLMap } from 'maplibre-gl';
import { beyondBeads, spicePlan, type SpicePlace } from '../core/spices';
import type { SideDishLook, SideDishTiming } from '../core/side-dishes';
import { gatherBead, gatherPlan, type GatherPlan } from '../core/spice-gather';
import { CABBAGE_GLSL, FILL_TINT, KEY_TINT, MOUND_GLSL, TERRACE_EDGE, bakeLight, cabbageField, cabbageHeights, cabbageSpot, fieldHeight, formState, gatherStart, leaderPlan, moundHeights, grainK, grainTurn, gridXY, keyDirection, reliefHeights, sampleField, slopes, spotHeight, topLevel, type CabbageSpot, type ReliefPoint, type TasteGrid, type TasteReliefLook, type TasteReliefState } from '../core/taste-relief';
import { TASTE_CARD, TASTE_KRAFT } from '../core/taste-palette';
import { ACES_GLSL, ENV_GLSL, WINDOW_GLSL, cameraOf, cardCorners, envTurn, grainRadius, irisRadius, menuPlace, plateScaleText, rimHeightAt, rimInkRadius, rimShape, roomLook, roomShows, sunTint, tableFrame, trayPlace, trayTexts, wallBoxes, wallExtras, windowGeom, type EnvLevels, type RoomLook, type TableFrame } from '../core/taste-scene';
import { WINDOW_VIEW_GLSL, windowViewLook, type WindowPanorama, type WindowViewLook } from '../core/window-view';
import { localFrame, setLayerCamera } from './layer-camera';
import { REALISM_MAX_GLSL } from './realism-max-glsl';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { buildSideDishes, type SideDishes } from './side-dishes';
import { buildSpiceGrains, buildTableBeads, type SpiceGrains, type TableBeads } from './spice-grains';
import { buildToothpickFlag, type ToothpickFlag } from './toothpick-flag';

/** Linear to the display's sRGB, and the shoulder over 0.8. */
const SRGB_GLSL = /* glsl */ `
vec3 shoulder(vec3 c) { vec3 over = max(c - 0.8, 0.0); return min(c, vec3(0.8)) + 0.2 * (1.0 - exp(-over / 0.2)); }
vec3 toSrgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 toLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
`;
const LIGHT = /* glsl */ `
uniform vec3 uKey; uniform vec3 uView; uniform vec3 uKeyTint; uniform vec3 uFillTint;
uniform float uShadow; uniform float uAo; uniform float uFill; uniform float uRim;
/** The matte shading of core/taste-relief.ts shade(): 1 on a flat face in the open. */
vec3 studio(vec3 n, float lit, float open) {
  float key = max(dot(n, uKey), 0.0) / uKey.z;
  float fill = max(dot(n, vec3(-uKey.xy, uKey.z)), 0.0) / uKey.z;
  vec3 even = (1.0 - uFill) * uKeyTint + uFill * uFillTint;
  vec3 s = ((1.0 - uFill) * key * (1.0 - uShadow * (1.0 - lit)) * uKeyTint + uFill * fill * uFillTint) / even;
  return s * (1.0 - uAo * (1.0 - open));
}
`;

const VERT = /* glsl */ `
attribute float aD; attribute float aM; attribute vec2 aG; attribute vec2 aL; attribute vec3 aBase; attribute vec4 aS;
attribute vec4 aT; attribute vec2 aG2; attribute vec2 aL2; uniform float uForm;
uniform float uRise; uniform float uPlinth; uniform float uTop; uniform float uTopLevel; uniform float uTopLift;
uniform float uLeafMode; uniform vec4 uLeaves; uniform float uHeight; uniform float uOnMap; uniform float uLeafWave; uniform vec4 uBreaks;
varying float vD; varying float vM; varying vec3 vN; varying vec2 vL; varying vec2 vUv; varying vec2 vP; varying vec3 vW;
/** The open cabbage (core/taste-relief.ts cabbageZ, the same line): the vertex's four shares, the leaves as they stand. */
${CABBAGE_GLSL}
/** The mounds (core/taste-relief.ts moundZ, the same line): height = density, class by class. */
${MOUND_GLSL}
void main() {
  float slab = uTop * smoothstep(uTopLevel, uTopLevel * 1.03, aD);
  // how far the data stands here, 0..1 of its full height: the whole surface on one rise, or the cabbage leaf by leaf
  float k = uRise, z = position.z * uRise, edgeLift = 0.0;
  // the cabbage's two forms on the same vertex (uForm: 0 the mounds, 1 the inverted cabbage), their heights mixed; the
  // slope and the baked light of each form are mixed the same way (the slope of a mix is the mix of the slopes)
  vec2 slope = aG; vec2 baked = aL;
  if (uLeafMode > 0.5) {
    // the sheet's edge waves a little, in HEIGHT only: an irregular wave (three unrelated lengths, each bent by the
    // other axis) that is 0 at and under each threshold and largest just inside it, so no contour moves in plan
    vec2 w = position.xy;
    float wave = 0.5 * sin(w.x / 43.0 + 1.7 * sin(w.y / 97.0)) + 0.32 * sin(w.y / 29.0 + 2.3 * sin(w.x / 71.0)) + 0.18 * sin((w.x + w.y) / 17.0 + 1.1 * sin((w.x - w.y) / 53.0));
    vec4 past = (vec4(aD) - uBreaks) / (0.22 * uBreaks);
    vec4 lip = step(0.0, past) * past * exp(1.0 - past * past) * 0.858;
    edgeLift = uLeafWave * wave * dot(lip, uLeaves) * step(0.001, aT.x + aS.x);
  }
  if (uLeafMode > 0.5) { z = max(0.0, edgeLift + mix(moundZ(aT, uLeaves, uHeight), cabbageZ(aS, uLeaves, uHeight), uForm)); k = dot(uLeaves, vec4(0.25)); slope = mix(aG2, aG, uForm); baked = mix(aL2, aL, uForm); }
  // the ground (aBase.z, its slope aBase.xy) stands from the first frame; the data rises on it. On the map (no board)
  // the ground is the map's own: its slope shades the surface, its height is not added
  vec3 p = vec3(position.xy, uPlinth + aBase.z * (1.0 - uOnMap) + z + uTopLift * slab + 0.5 * uOnMap);
  vD = aD; vM = aM; vN = vec3(-mix(aBase.xy, slope, k), 1.0); vL = mix(vec2(1.0), baked, k); vUv = uv; vP = position.xy; vW = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uEdges; uniform float uMask; uniform vec3 uRamp[4]; uniform vec3 uInk; uniform vec3 uRest; uniform vec3 uPaper;
uniform float uTop; uniform float uTopLevel; uniform float uMute; uniform float uLinePx; uniform float uRise; uniform float uSurface;
uniform float uLeafMode; uniform vec4 uLeaves; uniform float uOnMap; uniform vec2 uPeak; uniform float uRipple; uniform float uVeins; uniform float uRibs; uniform vec3 uDisc;
uniform sampler2D uSheet; uniform float uHasSheet; uniform float uGobo; uniform float uGoboLeaf; uniform float uEdgeGlow;
varying float vD; varying float vM; varying vec3 vN; varying vec2 vL; varying vec2 vUv; varying vec2 vP; varying vec3 vW;
${REALISM_MAX_GLSL}
${SRGB_GLSL}
${LIGHT}
${WINDOW_GLSL}
float over(float v, float edge) { float w = max(fwidth(v), 1e-6); return smoothstep(edge - 0.5 * w, edge + 0.5 * w, v); }
float iso(float v, float level, float px) { float w = max(fwidth(v), 1e-6); return 1.0 - smoothstep(0.5 * px - 0.5, 0.5 * px + 0.5, abs(v - level) / w); }
void main() {
  float d = vD;
  // the leaf's rippled edge (the cabbage): a drawn wave around the densest point that carries a contour at most uRipple
  // meters from where the data puts it (the wave is under 1 in size; the data's own slope turns meters into its unit)
  vec2 q = vP - uPeak; float th = atan(q.y, q.x), r = length(q);
  float perM = length(vec2(dFdx(d), dFdy(d))) / max(max(length(dFdx(vP)), length(dFdy(vP))), 1e-3);
  vec4 wave = uRipple * perM * (0.6 * sin(17.0 * th + vec4(0.0, 2.3, 4.6, 6.9)) + 0.4 * sin(7.0 * th - vec4(0.0, 1.1, 2.2, 3.3)));
  vec4 dw = vec4(d) + wave, on = uLeafMode > 0.5 ? step(0.001, uLeaves) : vec4(1.0);
  float m = uLeafMode > 0.5 ? dw.x : vM;
  // the classes, flat: each threshold a clean edge (a leaf not grown yet is not drawn)
  vec3 col = uRamp[0];
  col = mix(col, uRamp[1], over(dw.y, uEdges.x) * on.y);
  col = mix(col, uRamp[2], over(dw.z, uEdges.y) * on.z);
  col = mix(col, uRamp[3], over(dw.w, uEdges.z) * on.w);
  float inside = over(m, uMask) * uSurface * on.x;
  // the sheet under the data: the painted base (districts, water, names), or the bare paper
  vec3 sheet = uHasSheet > 0.5 ? toLin(texture2D(uSheet, vUv).rgb) : uPaper;
  vec3 albedo = mix(sheet, mix(col, uRest, uMute), inside);
  vec3 n = normalize(vN);
  // the leaf (the cabbage): its veins as raised ribs from the heart outward and a fine wrinkle, both from a drawn height
  // (meters) through the screen derivatives (three/realism-max-glsl.ts rmBump); a waxy surface with a soft highlight
  float turn = th * 40.0 / 6.2831853 + 0.08 * sin(r / 260.0);
  float rib = pow(max(cos(6.2831853 * (turn - 0.5)), 0.0), 8.0) * smoothstep(120.0, 420.0, r);
  float bump = uRibs * (rib + 0.25 * rmNoise(vP / 55.0) + 0.12 * rmNoise(vP / 17.0)) * uLeafMode * inside;
  n = rmBump(n, vW, bump);
  // ONE light: the window's frame shades the leaf as it shades the table around it, at the leaf's own height: one more
  // cast shadow of the key (a flat leaf in a pane's light is still exactly its class's color)
  float pane = uGobo > 0.5 ? windowAt(vP - uDisc.xy, vW.z) : 1.0, keyLit = vL.x * mix(1.0, pane, inside * uGoboLeaf);
  vec3 c = albedo * studio(n, keyLit, vL.y);
  // the ribs are a little paler than the leaf, as on a cabbage (drawn; under a tenth of the class's own color)
  c = mix(c, c + 0.08 * (vec3(1.0) - albedo), rib * uVeins * uLeafMode * inside);
  vec3 hv = normalize(uKey + uView);
  c += 0.07 * pow(max(dot(n, hv), 0.0), 18.0) * keyLit * uKeyTint * uLeafMode * inside;
  // the thin edge of a leaf lets the window's light through: a little warmth just inside each leaf's edge, on the pale leaves most
  vec3 thin = vec3(exp(-pow((dw.y - uEdges.x) / (0.06 * uEdges.x), 2.0)) * on.y, exp(-pow((dw.z - uEdges.y) / (0.06 * uEdges.y), 2.0)) * on.z, exp(-pow((dw.w - uEdges.z) / (0.06 * uEdges.z), 2.0)) * on.w);
  c += uEdgeGlow * max(thin.x, max(thin.y, thin.z)) * albedo * uKeyTint * keyLit * uLeafMode * inside;
  c += uRim * pow(1.0 - max(dot(n, uView), 0.0), 3.0) * vec3(1.0, 0.97, 0.92) * uRise * inside;
  // the ink: the foot's outline heavier, a line at each threshold, the proof's slab the heaviest
  float line = iso(m, uMask, mix(1.6, 1.0, uLeafMode) * uLinePx) * on.x;
  line = max(line, inside * max(iso(dw.y, uEdges.x, uLinePx) * on.y, max(iso(dw.z, uEdges.y, uLinePx) * on.z, iso(dw.w, uEdges.z, uLinePx) * on.w)));
  line = max(line, uTop * iso(d, uTopLevel, 3.0 * uLinePx));
  line *= step(0.01, uLinePx) * uSurface;
  // on the map (no board) only the surface is drawn, and around its foot the soft shade it casts on the map (a veil of the ink)
  float veil = uOnMap * (1.0 - inside) * 0.7 * clamp(1.0 - (1.0 - uShadow * (1.0 - vL.x)) * (1.0 - uAo * (1.0 - vL.y)), 0.0, 1.0);
  float a = uOnMap > 0.5 ? max(max(inside, line), veil) : 1.0;
  // on the plate only the map's own disc is kept
  if (uDisc.z > 0.0 && length(vP - uDisc.xy) > uDisc.z) discard;
  if (a < 0.01) discard;
  c = mix(uInk * 0.5, c, max(inside, 1.0 - uOnMap));
  gl_FragColor = vec4(mix(toSrgb(shoulder(c)), toSrgb(uInk), line), a);
}`;

/** The block's sides: kraft, lit by the same studio, an ink edge under the top and a fine one where the plinth ends. */
const WALL_VERT = /* glsl */ `
attribute float aTop; attribute float aZ; attribute float aBaseZ; attribute vec3 aN;
uniform float uRise; uniform float uPlinth;
varying vec3 vN; varying float vBelow; varying float vZ;
void main() {
  float top = uPlinth + aBaseZ + aZ * uRise;
  vec3 p = vec3(position.xy, aTop * top);
  vN = aN; vBelow = top - p.z; vZ = p.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const WALL_FRAG = /* glsl */ `
uniform vec3 uWall; uniform vec3 uInk; uniform float uPlinth; uniform float uInkM;
varying vec3 vN; varying float vBelow; varying float vZ;
${SRGB_GLSL}
${LIGHT}
void main() {
  vec3 n = normalize(vN);
  // a side wall never sees the sky straight up: the key and the fill by their own angles, a floor of light so it stays readable
  float key = max(dot(n, uKey), 0.0), fill = max(dot(n, vec3(-uKey.xy, uKey.z)), 0.0);
  vec3 c = uWall * (0.42 + 0.62 * key * uKeyTint + 0.3 * fill * uFillTint) * (0.86 + 0.14 * smoothstep(0.0, uPlinth, vZ));
  float w = max(fwidth(vBelow), 1e-4);
  float ink = 1.0 - smoothstep(uInkM - w, uInkM + w, vBelow);
  ink = max(ink, 0.6 * (1.0 - smoothstep(0.3 * uInkM - w, 0.3 * uInkM + w, abs(vZ - uPlinth))));
  gl_FragColor = vec4(mix(toSrgb(shoulder(c)), toSrgb(uInk), ink), 1.0);
}`;

/** The cabbage's scene: the map's own disc left open (the base map shows through it and nowhere else), around it the
 *  wooden table, opaque, out to its own edges; past them the floor far below (UNDER). The plate's rim is a mesh of its
 *  own (RIM). All of it drawn, none of it data: the wood's grain is procedural (three/realism-max-glsl.ts noise), the
 *  window's light and the plate's shade are plain geometry. Lengths from uPlate.x (the map disc's radius); uDisc.z is
 *  the open map's radius now (the closing in). */
const PLATE = /* glsl */ `
/** The scene's own surfaces (never a leaf): the ACES filmic curve, or the plain shoulder. */
vec3 finish(vec3 c) { return toSrgb(uAces > 0.5 ? decorTone(c, uAces) : shoulder(c)); }
float sdRound(vec2 p, vec2 b, float rr) { vec2 d = abs(p) - b + rr; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - rr; }
void plate() {
  vec2 q = vP - uDisc.xy; float r = length(q), R = uDisc.z, P = uPlate.x, rimOut = P * uPlate.y, aa = max(fwidth(r), 1e-3);
  vec2 toLight = normalize(uKey.xy);
  // the table's own frame: along the wall, toward the wall (plate radii)
  vec2 t = vec2(dot(q, vec2(uWinA.y, -uWinA.x)), dot(q, uWinA.xy)) / P;
  float edge = max(abs(t.x) - uTableDim.x, -t.y - uTableDim.y), edgeAa = max(fwidth(edge), 1e-5);
  // the daylight through the window here (the window's frame as geometry, seen or not), or -1: the painted patch below
  float sunW = uWallOn > 0.5 ? windowLight(q) : -1.0;
  // the eye's ray mirrored in a level, glossy surface: where it meets the window's wall (the window seen in the oil and the glaze)
  vec3 vv = normalize(uCam - vec3(vP, 1.0));
  // inside the open disc the map shows, under a thin glaze: the well's wall shades its edge (most on the window's side),
  // the window's bars lie faintly across it, and the window itself is a faint sheen in the glaze
  if (r < R) {
    float onPlate = step(r, P) * uRoom;
    float inShade = smoothstep(P * 0.95, P * 0.995, length(q + toLight * 0.05 * P)) * 0.34 * onPlate;
    inShade = max(inShade, 0.14 * smoothstep(0.95 * P, P, r) * onPlate);
    if (sunW >= 0.0) inShade = max(inShade, 0.3 * uWinDisc * (1.0 - sunW) * onPlate);
    vec3 rd = vec3(-vv.xy, vv.z); float kd = dot(rd.xy, uWinA.xy);
    float sheen = uWallOn > 0.5 && kd > 0.05 ? 0.07 * onPlate * windowThrough(q, dot(rd.xy, vec2(uWinA.y, -uWinA.x)) / kd, rd.z / kd, 6.0) : 0.0;
    float veil = max(inShade, sheen);
    if (veil < 0.01) discard;
    gl_FragColor = vec4(mix(toSrgb(uInk * 0.5), vec3(1.0, 0.97, 0.9), sheen / max(sheen + inShade, 1e-4)), veil); return;
  }
  // ---- the table: oiled wood. Planks along the window's wall, each row cut in boards; in a board the growth rings as
  // the contours of a slow warped field, the fibers along it; the fine terms fade before they are finer than a pixel
  float pw = uWood.x, rowf = t.y / pw, row = floor(rowf), fy = fract(rowf), fw = max(fwidth(t.y), 1e-5);
  float h1 = rmHash(vec2(row, 3.7)), h2 = rmHash(vec2(row, 11.3));
  float len = 5.0 + 3.0 * h2, bx = (t.x + 40.0 * h1) / len, hb = rmHash(vec2(floor(bx), row + 0.5));
  vec2 g = t + vec2(17.0 * hb, 9.0 * h1);
  float fine = 1.0 - smoothstep(0.25, 0.8, fw * 90.0), mid = 1.0 - smoothstep(0.25, 0.8, fw * 24.0);
  float warp = rmNoise(vec2(g.x * 0.35, g.y * 2.1));
  float field = (fy - 0.5 + 0.9 * (hb - 0.5)) * pw * 5.0 + 1.6 * (warp - 0.5) + 0.25 * rmNoise(vec2(g.x * 1.1, g.y * 6.0));
  float rings = smoothstep(0.3, 0.95, 0.5 + 0.5 * sin(field * 30.0)) * mid;
  float fiber = (rmNoise(vec2(g.x * 6.0, g.y * 90.0)) * 0.6 + rmNoise(vec2(g.x * 19.0, g.y * 220.0)) * 0.4 - 0.5) * fine;
  float seamD = min(fy, 1.0 - fy) * pw, endD = min(fract(bx), 1.0 - fract(bx)) * len, joint = min(seamD, endD);
  float gap = (1.0 - smoothstep(0.004, 0.012, joint)) * mid;
  // the boards' edges are worn pale, and the oil is worn dull in patches
  float wornEdge = (1.0 - smoothstep(0.012, 0.07, joint)) * (0.4 + 0.6 * rmNoise(g * vec2(1.3, 4.0)));
  float worn = smoothstep(0.45, 0.8, rmNoise(g * 0.45) * 0.6 + rmNoise(g * 1.7) * 0.4);
  vec3 albedo = uTable * (0.86 + 0.26 * (hb - 0.5)) * (1.0 - 0.3 * rings) * (1.0 + 0.22 * fiber) * (1.0 + 0.1 * wornEdge + 0.06 * worn) * (1.0 - 0.55 * gap);
  float gloss = uWood.y * (1.0 - 0.45 * worn) * (1.0 - 0.3 * rings) * (1.0 - gap);
  float relief = P * (0.0012 * fiber - 0.004 * gap - 0.0006 * rings);
  // ---- a linen napkin lying on it: its weave, a pressed crease, a hem, a soft shade at its edge
  float nap = 0.0, napShade = 0.0, napRelief = 0.0, cutlery = 0.0, cutShade = 0.0; vec3 linen = vec3(0.0);
  if (uNapB.z > 0.5) {
    vec2 np = t - uNapA.xy; np = vec2(np.x * uNapB.x + np.y * uNapB.y, -np.x * uNapB.y + np.y * uNapB.x);
    float sd = sdRound(np, uNapA.zw, 0.03), naa = max(fwidth(sd), 1e-5);
    nap = 1.0 - smoothstep(-naa, naa, sd);
    napShade = (1.0 - smoothstep(0.0, 0.07, sd)) * (1.0 - nap);
    float weave = (0.5 + 0.5 * sin(np.x * 520.0)) * (0.5 + 0.5 * sin(np.y * 520.0));
    weave = mix(0.25, weave, 1.0 - smoothstep(0.25, 0.8, max(fwidth(np.x), fwidth(np.y)) * 83.0));
    float crease = exp(-pow((np.x - 0.3 * uNapA.z) / 0.02, 2.0));
    float hem = 1.0 - smoothstep(0.004, 0.01, abs(sd + 0.06));
    linen = uNapCol * (0.9 + 0.1 * weave) * (0.93 + 0.1 * rmNoise(np * 2.3)) * (1.0 - 0.1 * crease) * (1.0 - 0.12 * hem);
    napRelief = P * 0.0015 * weave;
    // the cutlery on it (uNapB.w), white and matte, drawn: a knife and a fork along the napkin, each with a soft shade beside it
    if (uNapB.w > 0.5) {
      float L = 0.82 * uNapA.w, wk = 0.2 * uNapA.z;
      float knife = sdRound(np - vec2(wk, 0.0), vec2(0.034, L), 0.03);
      float fork = min(sdRound(np - vec2(-wk, -0.16 * L), vec2(0.016, 0.84 * L), 0.016), sdRound(np - vec2(-wk, 0.72 * L), vec2(0.046, 0.28 * L), 0.04));
      float sdc = min(knife, fork), caa = max(fwidth(sdc), 1e-5);
      cutlery = 1.0 - smoothstep(-caa, caa, sdc);
      cutShade = (1.0 - smoothstep(0.0, 0.035, sdc)) * (1.0 - cutlery) * nap;
    }
    albedo = mix(albedo, linen, nap); gloss = mix(gloss, 0.03, nap); relief = mix(relief, napRelief, nap);
  }
  // ---- or a white linen tablecloth over all of it (uWood.w: its folds): a very fine weave, soft folds, no pattern, matte
  float cloth = step(0.001, uWood.w);
  if (cloth > 0.5) {
    float weave = (0.5 + 0.5 * sin(t.x * 520.0)) * (0.5 + 0.5 * sin(t.y * 520.0));
    weave = mix(0.25, weave, 1.0 - smoothstep(0.25, 0.8, max(fwidth(t.x), fwidth(t.y)) * 83.0));
    albedo = uTable * (0.97 + 0.03 * weave); gloss = 0.02;
    relief = P * ((uWood.w - 0.001) * (0.012 * rmNoise(t * 0.9 + 3.1) + 0.004 * rmNoise(t * 2.7)) + 0.0006 * weave);
    // the napkin lies on the cloth (a step that asks for it): the same linen, a shade whiter than the cloth
    albedo = mix(albedo, linen, nap); relief = mix(relief, napRelief, nap);
  }
  albedo = mix(albedo * (1.0 - 0.16 * cutShade), vec3(0.9, 0.9, 0.89), cutlery); gloss = mix(gloss, 0.1, cutlery);
  vec3 nb = rmBump(vec3(0.0, 0.0, 1.0), vec3(vP, 0.0), relief);
  // the painted window (no window light at all): a patch of daylight lying across the table toward the room, its bars in shade
  vec2 side = vec2(-toLight.y, toLight.x);
  vec2 win = vec2(dot(q, side), dot(q, -toLight)) / P;
  float pane = smoothstep(-1.75, -1.6, win.x) * (1.0 - smoothstep(1.6, 1.75, win.x)) * smoothstep(-1.9, -1.7, win.y) * (1.0 - smoothstep(2.3, 2.9, win.y));
  float bars = (1.0 - smoothstep(0.03, 0.07, abs(win.x))) + (1.0 - smoothstep(0.03, 0.08, abs(win.y - 0.4)));
  float sun = sunW >= 0.0 ? sunW : pane * (1.0 - 0.75 * clamp(bars, 0.0, 1.0));
  // the plate's shade on the table: its edge's circle carried away from the window as far as the edge is high under this
  // light (a low sun: a long shade), softer at its far end; under the edge and just around it the table is dark (the
  // plate stands on its foot ring, its rim over the table)
  float reach = (uWallOn > 0.5 ? clamp(uPlate.z / max(uWinB.x, 0.12), 0.04, 0.6) : 0.07) * P;
  float along = clamp(dot(q, -toLight) / reach, 0.0, 1.0);
  float shade = 1.0 - smoothstep(-0.02 * P, 0.03 * P + 0.3 * reach * along, length(q + toLight * reach * along) - rimOut);
  float underLip = 1.0 - smoothstep(rimOut - 0.07 * P, rimOut + 0.09 * P, r);
  float sunHere = sun * (1.0 - min(1.0, 1.7 * uShadow) * shade);
  // the wood's own light: the room's ambient, the daylight, and in the oil the room, the window and the sun's glint
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(nb, vv), 0.0), 5.0);
  vec3 rv = reflect(-vv, nb), hv = normalize(uKey + vv); float kf = dot(rv.xy, uWinA.xy);
  float mirror = uWallOn > 0.5 && kf > 0.05 ? windowThrough(q, dot(rv.xy, vec2(uWinA.y, -uWinA.x)) / kf, rv.z / kf, 5.0) : 0.0;
  vec3 c = albedo * (0.74 + 0.36 * sunHere * uSun);
  // (the cloth: core/taste-scene.ts CLOTH_LIGHT, the daylight a tint and never a burn; its folds turn a little to and from the sun)
  if (cloth > 0.5) sunHere *= clamp(dot(nb, uKey) / max(uKey.z, 0.1), 0.7, 1.3);
  if (uEnvOn > 0.5) c = albedo * (mix(0.42, 0.5, cloth) * envAt(vec3(0.0, 0.0, 1.0), 1.0) + mix(0.95, 0.5, cloth) * sunHere * uSun) + gloss * fr * (envAt(rv, 0.5) + 3.0 * mirror * uSun) + 0.3 * gloss * sunHere * pow(max(dot(nb, hv), 0.0), 60.0) * uSun;
  // the drawn tray's soft shade at its foot, and the wall's at the table's far edge (a wall that is seen)
  vec2 tq = vec2(dot(vP - uTray.xy, vec2(uWinA.y, -uWinA.x)), dot(vP - uTray.xy, uWinA.xy)), td = abs(tq) - uTray.zw;
  float trayShade = uTrayUp * (1.0 - smoothstep(0.0, 0.07 * P, length(max(td, 0.0)) + min(max(td.x, td.y), 0.0)));
  float atWall = uWallOn > 0.5 && uOpen < 0.5 ? 1.0 - smoothstep(0.0, 0.12 * P, uWinA.z - dot(q, uWinA.xy)) : 0.0;
  c *= (1.0 - 0.72 * underLip) * (1.0 - 0.28 * trayShade) * (1.0 - 0.3 * atWall) * (1.0 - 0.3 * napShade);
  // far from the plate the table falls into the room's dusk (a table with no edge in the frame: warm, dark, never the map)
  float dusk = uOpen * smoothstep(0.45 * uWood.z, uWood.z, length(t));
  c = mix(c, mix(vec3(0.03, 0.019, 0.013), 0.3 * c, cloth), 0.85 * dusk);
  // the table's edge is rounded: a narrow band that catches the light, once the room is in (a table with edges only)
  float onTable = 1.0 - smoothstep(-edgeAa, edgeAa, edge);
  c *= 1.0 + 0.2 * uRoom * (1.0 - uOpen) * (1.0 - smoothstep(0.0, 0.04, -edge));
  // the ink line where the open map ends
  float px = max(uLinePx, 1.0);
  // (drawn on the open map only: in the room the plate's own well ends the map, no outline)
  float ink = (1.0 - smoothstep(0.5 * px, 0.5 * px + 1.0, abs(r - R) / aa)) * (1.0 - uRoom);
  // with its edges (the seen room) nothing of this plane is left past them: the floor shows, far below. Without, the
  // table is the whole plane: opaque everywhere around the disc, at any camera
  gl_FragColor = vec4(mix(finish(c), toSrgb(uInk), ink), smoothstep(R - aa, R + aa, r) * mix(1.0, onTable, uRoom * (1.0 - uOpen)));
}
`;

/** The wall behind the table and its window (core/taste-scene.ts wallBoxes, wallExtras): plaster, a wooden frame, and
 *  behind the opening the landscape (core/window-view.ts: a baked panorama looked up by the ray from the camera through
 *  the pane, so it moves behind the frame as a far thing does) or, without it, plain daylight. The room's side of a
 *  window wall is in its own shade: the room's ambient, what the table throws back and the glow around the opening;
 *  the reveals and the bars' sides that face the daylight take the sun. Drawn, not data. */
const ROOM_VERT = /* glsl */ `
attribute float aKind;
varying vec3 vN; varying float vKind; varying vec3 vW;
void main() { vN = normal; vKind = aKind; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0); }`;
const ROOM_FRAG = /* glsl */ `
uniform vec3 uPlaster; uniform vec3 uFrame; uniform vec3 uTable; uniform float uAces; uniform vec3 uDisc; uniform vec4 uPlate; uniform float uRoom; uniform vec3 uCam; uniform vec3 uSun;
varying vec3 vN; varying float vKind; varying vec3 vW;
${SRGB_GLSL}
${LIGHT}
${ACES_GLSL}
${ENV_GLSL}
${WINDOW_GLSL}
${WINDOW_VIEW_GLSL}
void main() {
  vec3 n = normalize(vN), c; float P = uPlate.x;
  // under the table's level nothing of the wall is drawn where the eye's ray crosses the open map (the map is never
  // covered from below: round 7's brown disc was the wall's foot seen through it)
  if (vW.z < 0.0) { vec2 q0 = uCam.xy + (vW.xy - uCam.xy) * (uCam.z / max(uCam.z - vW.z, 1e-3)) - uDisc.xy; if (length(q0) < uDisc.z) discard; }
  if (vKind > 1.5) {
    // the landscape: baked, already the display's colors
    if (uPanoOn > 0.5) { gl_FragColor = vec4(windowView(normalize(vW - uCam)), uRoom); return; }
    // or the daylight: over white on purpose, a little deeper toward the sill
    c = uSun * mix(2.0, 3.4, clamp((vW.z - uWinC.x) / max(uWinC.z - uWinC.x, 1.0), 0.0, 1.0));
  } else {
    vec3 albedo = vKind > 0.5 ? uFrame : uPlaster;
    float sun = max(dot(n, uKey), 0.0), fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, uView), 0.0), 5.0);
    float bounce = 0.3 * exp(-max(vW.z, 0.0) / max(0.6 * P, 1.0));
    // the light that spills around the opening onto the wall's own face
    vec2 w = vec2(dot(vW.xy - uDisc.xy, vec2(uWinA.y, -uWinA.x)), vW.z);
    float off = length(max(vec2(max(uWinD.x - w.x, w.x - uWinD.y), max(uWinC.x - w.y, w.y - uWinC.z)), 0.0));
    float spill = 0.22 * exp(-off / (0.45 * P)) * step(vKind, 0.5);
    c = albedo * (0.55 * envAt(n, 1.0) + 0.9 * sun * uSun + bounce * uTable + spill * uSun) + (vKind > 0.5 ? 0.5 : 0.08) * fr * envAt(reflect(-uView, n), 0.4);
    c *= 0.8 + 0.2 * smoothstep(0.0, 0.08 * P, vW.z);
    // the high wall falls into the room's dusk; under the table's level it is in the table's shade
    c *= mix(1.0, 0.5, smoothstep(uWinC.z, uWinC.z + 7.0 * P, vW.z)) * mix(0.4, 1.0, smoothstep(-0.3 * P, 0.0, vW.z));
  }
  gl_FragColor = vec4(toSrgb(uAces > 0.5 ? decorTone(c, uAces) : shoulder(c)), uRoom);
}`;

/** The plate (core/taste-scene.ts rimShape, turned): glazed porcelain around the map's disc. Its occlusion is
 *  baked per vertex (the foot under the lip, the inner slope by the disc); the sun on it is the window's own light at
 *  that point, so a mullion's shade crosses the rim where it crosses the table. */
const RIM_VERT = /* glsl */ `
attribute float aO;
varying vec3 vN; varying vec3 vW; varying float vO;
void main() { vN = normal; vW = position; vO = aO; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIM_FRAG = /* glsl */ `
uniform vec3 uCeramic; uniform vec3 uTable; uniform vec3 uDisc; uniform vec4 uPlate; uniform float uRoom; uniform vec3 uCam; uniform vec3 uSun; uniform float uAces; uniform float uWallOn;
uniform vec4 uNorth; uniform vec3 uNorthInk;
varying vec3 vN; varying vec3 vW; varying float vO;
${SRGB_GLSL}
${LIGHT}
${REALISM_MAX_GLSL}
${ACES_GLSL}
${ENV_GLSL}
${WINDOW_GLSL}
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
void main() {
  vec3 n0 = normalize(vN), v = normalize(uCam - vW);
  vec2 q = vW.xy - uDisc.xy; float P = uPlate.x;
  // the glaze is never perfect: a fine orange peel and a slow waviness (a height in meters, through the screen's derivatives)
  float peel = rmNoise(q / (0.012 * P)) * 0.6 + rmNoise(q / (0.045 * P)) * 0.4;
  vec3 n = rmBump(n0, vW, P * (0.00012 * peel + 0.0012 * rmNoise(q / (0.25 * P))));
  // north, as an inscription in the glaze: an N and a fine arrow on the broad rim, at the disc's own north (drawn in
  // the layer's meters: x east, y north), in units of the letter's height
  float mark = 0.0;
  if (uNorth.x > 0.5) {
    vec2 m = vec2(q.x, q.y - uNorth.y * P) / (uNorth.z * P) + vec2(0.0, 0.5);
    float dN = min(min(sdSeg(m, vec2(-0.32, -0.5), vec2(-0.32, 0.5)), sdSeg(m, vec2(-0.32, 0.5), vec2(0.32, -0.5))), sdSeg(m, vec2(0.32, -0.5), vec2(0.32, 0.5)));
    float dA = min(sdSeg(m, vec2(0.0, 0.78), vec2(0.0, 1.5)), min(sdSeg(m, vec2(0.0, 1.5), vec2(-0.17, 1.22)), sdSeg(m, vec2(0.0, 1.5), vec2(0.17, 1.22))));
    float ma = max(fwidth(m.x) + fwidth(m.y), 1e-4) * 0.5;
    mark = max(1.0 - smoothstep(0.065 - ma, 0.065 + ma, dN), 1.0 - smoothstep(0.04 - ma, 0.04 + ma, dA)) * step(0.3, n0.z) * step(0.0, q.y);
  }
  vec3 albedo = mix(uCeramic * (0.985 + 0.03 * (peel - 0.5)), uNorthInk, 0.88 * mark);
  float sun = uWallOn > 0.5 ? windowLight(q) : 1.0, wrap = max((dot(n, uKey) + 0.2) / 1.2, 0.0);
  float fr = 0.045 + 0.955 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  // porcelain: the room's ambient, the sun through the window (its bars cross the rim where they cross the table), the
  // table's wood thrown back under the edge
  vec3 c = albedo * (0.5 * envAt(n, 1.0) * mix(0.5, 1.0, vO) + 1.5 * sun * wrap * uSun * mix(0.35, 1.0, vO) + 0.22 * (1.0 - vO) * uTable);
  // the glaze: the room mirrored sharp, the window itself with its bars, and the sun as a thin bright line where the
  // surface turns (a tight lobe) inside a soft one
  vec3 rv = reflect(-v, n), hv = normalize(uKey + v); float kf = dot(rv.xy, uWinA.xy), ndh = max(dot(n, hv), 0.0);
  float mirror = uWallOn > 0.5 && kf > 0.05 ? windowThrough(q, dot(rv.xy, vec2(uWinA.y, -uWinA.x)) / kf, rv.z / kf, 2.5) : 0.0;
  float glaze = (1.0 - 0.5 * mark) * mix(0.45, 1.0, vO);
  c += glaze * (fr * (envAt(rv, 0.06) + 5.0 * mirror * uSun) + sun * (2.6 * pow(ndh, 420.0) + 0.22 * pow(ndh, 40.0)) * uSun);
  gl_FragColor = vec4(toSrgb(uAces > 0.5 ? decorTone(c, uAces) : shoulder(c)), uRoom);
}`;

/** Under the table's level: the table's sides and legs, and the floor far below. Their light is baked per vertex (the
 *  room's shade: no sun reaches them). Nothing of them is drawn where the ray from the camera crosses the still open
 *  map (the closing in), so the map is never covered from below. */
const UNDER_VERT = /* glsl */ `
attribute float aKind; attribute float aLit;
varying vec3 vW; varying float vKind; varying float vLit;
void main() { vW = position; vKind = aKind; vLit = aLit; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const UNDER_FRAG = /* glsl */ `
uniform vec3 uTable; uniform vec3 uFloor; uniform vec3 uDisc; uniform vec4 uPlate; uniform vec3 uCam; uniform float uAces; uniform vec4 uTableDim; uniform vec4 uWinA;
varying vec3 vW; varying float vKind; varying float vLit;
${SRGB_GLSL}
${REALISM_MAX_GLSL}
${ACES_GLSL}
void main() {
  // the ray's own point on the map's plane
  vec2 q0 = uCam.xy + (vW.xy - uCam.xy) * (uCam.z / max(uCam.z - vW.z, 1e-3)) - uDisc.xy;
  if (length(q0) < uDisc.z) discard;
  float P = uPlate.x;
  vec2 t = vec2(dot(vW.xy - uDisc.xy, vec2(uWinA.y, -uWinA.x)), dot(vW.xy - uDisc.xy, uWinA.xy)) / P;
  vec3 c;
  if (vKind < 0.5) {
    // the table's sides and legs: the same wood, its grain along each face
    float grain = rmNoise(vec2((t.x + t.y) * 3.0, vW.z / P * 46.0));
    c = uTable * (0.8 + 0.3 * grain) * vLit;
  } else {
    // the floor: dark boards, darkest under the table
    float boards = 0.88 + 0.12 * rmNoise(vec2(t.x * 1.3, t.y * 14.0));
    float under = 1.0 - 0.55 * (1.0 - smoothstep(-0.5, 2.0, max(abs(t.x) - uTableDim.x, -t.y - uTableDim.y)));
    c = uFloor * boards * under * vLit;
  }
  gl_FragColor = vec4(toSrgb(uAces > 0.5 ? decorTone(c, uAces) : shoulder(c)), 1.0);
}`;

/** The drawn tray (core/taste-scene.ts): a box of paper with ink outlines, its sides a section of equal layers, each
 *  with its own hatching; no class color, no light. An illustration. */
const TRAY_VERT = /* glsl */ `
attribute float aFace;
uniform vec4 uTray; uniform vec4 uWinA; uniform float uTrayH; uniform float uTrayUp;
varying vec2 vUv; varying float vFace;
void main() {
  vec2 f = uWinA.xy, a = vec2(f.y, -f.x);
  vec3 p = vec3(uTray.xy + a * position.x * uTray.z + f * position.y * uTray.w, 3.0 + position.z * uTrayH * uTrayUp);
  vUv = uv; vFace = aFace;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const TRAY_FRAG = /* glsl */ `
uniform vec4 uTray; uniform float uTrayH; uniform float uTrayUp; uniform vec3 uCard; uniform vec3 uInk; uniform vec3 uLayers; uniform float uLineM; uniform float uSpace;
varying vec2 vUv; varying float vFace;
${SRGB_GLSL}
float ln(float d, float w) { float fw = max(fwidth(d), 1e-4); return 1.0 - smoothstep(w - 0.5 * fw, w + 0.5 * fw, abs(d)); }
float rep(float v, float sp) { return mod(v + 0.5 * sp, sp) - 0.5 * sp; }
/** One layer's hatching (m): five ways of drawing with the same pen, none of them a color. */
float hatch(vec2 p, float kind) {
  float w = 0.5 * uLineM, sp = uSpace;
  if (kind < 0.5) return ln(rep(p.x + p.y, 1.4 * sp) * 0.7071, w);
  if (kind < 1.5) return ln(length(vec2(rep(p.x + 0.5 * sp * mod(floor(p.y / sp), 2.0), sp), rep(p.y, sp))), 1.6 * w);
  if (kind < 2.5) return ln(rep(p.y + 0.25 * sp * sin(p.x * 6.2831853 / (3.0 * sp)), sp), w);
  if (kind < 3.5) return max(ln(rep(p.x + p.y, 1.8 * sp) * 0.7071, w), ln(rep(p.x - p.y, 1.8 * sp) * 0.7071, w));
  return ln(rep(p.x, sp), w) * step(0.35, fract(p.y / (1.5 * sp) + 0.5 * mod(floor(p.x / sp + 0.5), 2.0)));
}
/** A section of n equal layers over the height H (the first at the top): the layers' hatching and the lines between them. */
float section(vec2 p, float n, float H) {
  float lh = H / max(n, 1.0), i = min(floor((H - p.y) / lh), n - 1.0);
  float inLayer = step(0.8 * uLineM, abs(rep(p.y, lh))) ;
  return max(ln(rep(p.y, lh), 0.6 * uLineM) * step(0.5 * lh, p.y) * step(p.y, H - 0.5 * lh), 0.75 * hatch(p, mod(i, 5.0)) * inLayer);
}
void main() {
  float W = 2.0 * (vFace < 0.5 ? uTray.z : vFace < 1.5 ? uTray.w : uTray.z), H = vFace < 1.5 ? uTrayH : 2.0 * uTray.w;
  vec2 p = vUv * vec2(W, H);
  float edge = min(min(p.x, W - p.x), min(p.y, H - p.y)), ink = 1.0 - smoothstep(uLineM, uLineM + max(fwidth(edge), 1e-4), edge);
  vec3 paper = uCard * (vFace < 0.5 ? 0.97 : vFace < 1.5 ? 0.9 : 1.0);
  if (vFace < 1.5) ink = max(ink, mix(section(p, uLayers.x, H), section(p, uLayers.y, H), uLayers.z));
  else {
    // the top: the tray's wall as a second line, the dish inside it in loose strokes
    float inner = min(min(p.x, W - p.x), min(p.y, H - p.y)) - 4.0 * uLineM;
    ink = max(ink, max(ln(inner, 0.5 * uLineM), 0.6 * step(0.0, inner - 2.0 * uLineM) * hatch(p, 2.0)));
  }
  float a = smoothstep(0.0, 0.06, uTrayUp);
  if (a < 0.01) discard;
  gl_FragColor = vec4(toSrgb(mix(paper, uInk, clamp(ink, 0.0, 1.0))), a);
}`;
/** The window's shade on the menu card (round 10: one light): a veil just over the card, in the table's own shadow
 *  tone, where the window's frame keeps the daylight off it. The same windowLight as the table under it, so a bar
 *  runs from the cloth across the card with no break. */
const CARD_SHADE_VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CARD_SHADE_FRAG = /* glsl */ `
uniform vec3 uDisc; uniform float uRoom; uniform float uGobo; uniform float uCardShade;
varying vec2 vP;
${WINDOW_GLSL}
void main() {
  float a = uGobo * uRoom * uCardShade * (1.0 - windowLight(vP - uDisc.xy));
  if (a < 0.004) discard;
  gl_FragColor = vec4(0.36, 0.31, 0.27, a);
}`;
/** A paper tag: its canvas as it is (already the display's colors), faded as a whole. */
const TAG_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TAG_FRAG = /* glsl */ `uniform sampler2D uMap; uniform float uAlpha; varying vec2 vUv; void main() { vec4 c = texture2D(uMap, vUv); gl_FragColor = vec4(c.rgb, c.a * uAlpha); }`;

/** The ground: the paper, with the block's own soft shadow (its box, toward the key light) and a contact shade at its foot. */
const GROUND_VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 1.0, 1.0); }`;
const GROUND_FRAG = /* glsl */ `
uniform vec3 uPaper; uniform vec4 uBox; uniform float uReach; uniform vec3 uDisc; uniform vec3 uTable; uniform vec3 uCeramic; uniform vec3 uInk; uniform float uLinePx;
uniform float uAces; uniform float uWallOn; uniform float uWinDisc; uniform vec4 uTray; uniform float uTrayUp;
uniform vec4 uPlate; uniform float uRoom; uniform vec3 uSun; uniform vec4 uTableDim; uniform vec3 uCam;
uniform float uOpen; uniform vec4 uWood; uniform vec4 uNapA; uniform vec4 uNapB; uniform vec3 uNapCol;
varying vec2 vP;
${SRGB_GLSL}
${LIGHT}
${REALISM_MAX_GLSL}
${ACES_GLSL}
${ENV_GLSL}
${WINDOW_GLSL}
${PLATE}
float sdBox(vec2 p) { vec2 q = abs(p - uBox.xy) - uBox.zw; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
void main() {
  if (uDisc.z > 0.0) { plate(); return; }
  // toward the light: the block shades this point if the way to the light passes over its footprint within its height
  vec2 dir = normalize(uKey.xy);
  float d = 1e9;
  for (int i = 0; i <= 8; i++) d = min(d, sdBox(vP + dir * uReach * float(i) / 8.0));
  float soft = 0.1 * uReach + 12.0;
  // (never a variable named "cast": a reserved word of GLSL ES, the whole shader is refused and the ground is not drawn)
  float shade = 1.0 - smoothstep(-soft, soft, d);
  float contact = 1.0 - smoothstep(0.0, 0.25 * uReach + 40.0, sdBox(vP));
  vec3 c = uPaper * (1.0 - uShadow * shade) * (1.0 - 0.5 * uAo * contact);
  gl_FragColor = vec4(toSrgb(c), 1.0);
}`;

const GRAIN_VERT = /* glsl */ `
attribute vec2 aL;
varying vec3 vN; varying vec2 vL;
void main() {
  vN = mat3(instanceMatrix) * normal; vL = aL;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const GRAIN_FRAG = /* glsl */ `
uniform vec3 uInk; uniform float uGloss; uniform float uBaked;
varying vec3 vN; varying vec2 vL;
${SRGB_GLSL}
${LIGHT}
void main() {
  vec3 n = normalize(vN);
  vec2 l = mix(vec2(1.0), vL, uBaked);
  // a grain is round: its own lower half is in its own shade
  vec3 c = uInk * studio(n, l.x, mix(0.55, 1.0, 0.5 + 0.5 * n.z) * l.y) * 1.25;
  // the glossy glint of the key light (the studio's softbox), white: it carries no data
  vec3 h = normalize(uKey + uView);
  c += uGloss * pow(max(dot(n, h), 0.0), 32.0) * l.x;
  // a bead's edge catches the room: a faint, colorless sheen (it carries no data)
  c += 0.1 * uGloss * pow(1.0 - max(dot(n, uView), 0.0), 3.0);
  gl_FragColor = vec4(toSrgb(shoulder(c)), 1.0);
}`;

/** The menu card as the layer needs it (three/menu-card.ts buildMenuCard). */
export interface MenuCardLike { update(t: number): void; dispose(): void; root: THREE.Group }
export type MenuMaker = (group: THREE.Group, opts: { width: number; lang: 'en' | 'ro'; timing?: Record<string, number>; onLoad?: () => void }) => MenuCardLike;

export class TasteReliefLayer implements CustomLayerInterface {
  readonly id: string;
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private origin = new THREE.Matrix4();
  private mesh?: THREE.Mesh;
  private walls?: THREE.Mesh;
  private ground?: THREE.Mesh;
  private grains?: THREE.InstancedMesh;
  /** Each grain's place on the surface (local metres) and its height at full rise. */
  private spots: { x: number; y: number; z: number; ground: number; d: number; turn: number; spot: CabbageSpot | null }[] = [];
  private sheet: THREE.Texture | null = null;
  private light: Record<'uKey' | 'uView' | 'uKeyTint' | 'uFillTint', { value: THREE.Vector3 }> & Record<'uShadow' | 'uAo' | 'uFill' | 'uRim', { value: number }> = {
    uKey: { value: new THREE.Vector3(0, 0, 1) }, uView: { value: new THREE.Vector3(0, 0, 1) }, uKeyTint: { value: new THREE.Vector3(...KEY_TINT) }, uFillTint: { value: new THREE.Vector3(...FILL_TINT) },
    uShadow: { value: 0.55 }, uAo: { value: 0.55 }, uFill: { value: 0.18 }, uRim: { value: 0.06 },
  };
  /** The plate: the map disc's center (local m) and its radius now (0 = no plate). */
  private disc = { value: new THREE.Vector3(0, 0, 0) };
  /** The room (core/taste-scene.ts): the HDRI's two levels, the window, the tray. Shared by the table, the wall and the tray. */
  private room = {
    uEnvGloss: { value: null as THREE.Texture | null }, uEnvRough: { value: null as THREE.Texture | null }, uEnvOn: { value: 0 }, uEnvTurn: { value: 0 }, uEnvGain: { value: 1 }, uAces: { value: 1 },
    uWallOn: { value: 0 }, uWinA: { value: new THREE.Vector4(0, 1, 1, 0) }, uWinB: { value: new THREE.Vector4(1, 0, 1, 1) }, uWinC: { value: new THREE.Vector4(0, 1, 2, 1) }, uWinD: { value: new THREE.Vector4(-1, 1, 0, 0) }, uWinDisc: { value: 0 },
    uTray: { value: new THREE.Vector4(0, 0, 1, 1) }, uTrayH: { value: 1 }, uTrayUp: { value: 0 },
    /** The plate (the map disc's radius in m, the rim's outer radius and its lip in radii), how much of the room shows (0..1),
     *  the camera's place (local m), the sun's tint on the room, the table (half width, front, thickness, floor drop; radii). */
    uPlate: { value: new THREE.Vector4(1, 1.17, 0.07, 0) }, uRoom: { value: 0 }, uCam: { value: new THREE.Vector3(0, 0, 1e5) }, uSun: { value: new THREE.Vector3(...KEY_TINT) }, uTableDim: { value: new THREE.Vector4(5, 3, 0.2, 5) },
    /** The landscape behind the window (core/window-view.ts): the baked panorama, its span, low, high and tilt (radians), the wall's f. */
    /** The table with no edge (the window not seen); the wood (a plank's width, the oil's gloss, the dusk's distance; radii);
     *  the napkin (center and half size in radii; cos and sin of its turn, on); north on the rim (on, its radius, its size). */
    uOpen: { value: 1 }, uWood: { value: new THREE.Vector4(0.82, 0.55, 7, 0) }, uNapA: { value: new THREE.Vector4(0, 0, 1, 1) }, uNapB: { value: new THREE.Vector4(1, 0, 0, 0) }, uNapCol: { value: new THREE.Color('#E7E0D0') },
    uNorth: { value: new THREE.Vector4(0, 1.17, 0.075, 0) }, uNorthInk: { value: new THREE.Color('#2B3A42') },
    /** One light: the window's frame on everything that stands in the scene (the leaves, the beads, the flag, the menu), and what a bead keeps in a bar's shade. */
    uGobo: { value: 0 }, uBarDim: { value: 0.93 },
    uPano: { value: null as THREE.Texture | null }, uPanoOn: { value: 0 }, uPanoA: { value: new THREE.Vector4(1, -0.4, 0.4, 0) }, uPanoB: { value: new THREE.Vector3(0, 1, 0) },
  };
  private shared = { uRise: { value: 1 }, uPlinth: { value: 0 }, uInk: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() } };
  private uniforms = {
    ...this.light, ...this.shared, ...this.room,
    uEdges: { value: new THREE.Vector3(25, 50, 100) }, uMask: { value: 10 }, uRamp: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uRest: { value: new THREE.Color() }, uTop: { value: 0 }, uTopLevel: { value: 1e9 }, uTopLift: { value: 0 }, uMute: { value: 0 }, uLinePx: { value: 2 }, uSurface: { value: 1 },
    uSheet: { value: null as THREE.Texture | null }, uHasSheet: { value: 0 },
    uLeafMode: { value: 0 }, uLeafWave: { value: 0 }, uEdgeGlow: { value: 0.06 }, uGoboLeaf: { value: 0.5 }, uForm: { value: 1 }, uLeaves: { value: new THREE.Vector4(1, 1, 1, 1) }, uBreaks: { value: new THREE.Vector4(10, 25, 50, 100) }, uMax: { value: 1 }, uHeight: { value: 0 }, uEdge: { value: TERRACE_EDGE },
    uOnMap: { value: 0 }, uPeak: { value: new THREE.Vector2() }, uRipple: { value: 0 }, uVeins: { value: 0 }, uRibs: { value: 0 }, uDisc: this.disc,
  };
  private mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide, transparent: true });
  private wallMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, uniforms: { ...this.light, ...this.shared, uWall: { value: new THREE.Color(TASTE_KRAFT) }, uInkM: { value: 14 } }, side: THREE.DoubleSide });
  private groundMat = new THREE.ShaderMaterial({ vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG, uniforms: { ...this.light, uPaper: this.shared.uPaper, uInk: this.shared.uInk, uBox: { value: new THREE.Vector4() }, uReach: { value: 300 }, uDisc: this.disc, uTable: { value: new THREE.Color('#B98A5A') }, uCeramic: { value: new THREE.Color(TASTE_CARD) }, uLinePx: this.uniforms.uLinePx, ...this.room }, side: THREE.DoubleSide, transparent: true });
  private roomMat = new THREE.ShaderMaterial({ vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, uniforms: { ...this.light, ...this.room, uDisc: this.disc, uPlaster: { value: new THREE.Color('#EDE4D3') }, uFrame: { value: new THREE.Color('#4A3728') }, uTable: { value: new THREE.Color('#B98A5A') } }, side: THREE.DoubleSide, transparent: true });
  private rimMat = new THREE.ShaderMaterial({ vertexShader: RIM_VERT, fragmentShader: RIM_FRAG, uniforms: { ...this.light, ...this.room, uDisc: this.disc, uCeramic: { value: new THREE.Color(TASTE_CARD) }, uTable: { value: new THREE.Color('#B98A5A') } }, side: THREE.DoubleSide, transparent: true });
  private underMat = new THREE.ShaderMaterial({ vertexShader: UNDER_VERT, fragmentShader: UNDER_FRAG, uniforms: { ...this.room, uDisc: this.disc, uTable: { value: new THREE.Color('#B98A5A') }, uFloor: { value: new THREE.Color('#3B2A20') } }, side: THREE.DoubleSide });
  private trayMat = new THREE.ShaderMaterial({ vertexShader: TRAY_VERT, fragmentShader: TRAY_FRAG, uniforms: { ...this.room, uCard: { value: new THREE.Color(TASTE_CARD) }, uInk: this.shared.uInk, uLayers: { value: new THREE.Vector3(1, 1, 1) }, uLineM: { value: 12 }, uSpace: { value: 110 } }, transparent: true, side: THREE.DoubleSide });
  private wall?: THREE.Mesh;
  /** The plate's scale, inscribed along the rim (core/taste-scene.ts plateScaleText): one canvas on an arc of the rim's own surface. */
  private scaleInk?: THREE.Mesh;
  private scaleFontAsked = false;
  /** The window's shade on the menu card: a quad on the card's four corners, placed with it every frame. */
  private cardShade = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)).setIndex([0, 1, 2, 0, 2, 3]),
    new THREE.ShaderMaterial({ vertexShader: CARD_SHADE_VERT, fragmentShader: CARD_SHADE_FRAG, uniforms: { uDisc: this.disc, uRoom: this.room.uRoom, uGobo: this.room.uGobo, uCardShade: { value: 0.22 }, uWinA: this.room.uWinA, uWinB: this.room.uWinB, uWinC: this.room.uWinC, uWinD: this.room.uWinD }, transparent: true, depthWrite: false }));
  private tray?: THREE.Mesh;
  private rim?: THREE.Mesh;
  private under?: THREE.Mesh;
  /** The room's own look (`fx.tasteRelief.scene`) and the view behind its window. */
  private roomLook: RoomLook = roomLook(undefined);
  private view: WindowViewLook = windowViewLook(undefined);
  private pano: THREE.DataTexture | null = null;
  private panoOf: WindowPanorama | null = null;
  /** Whatever else stands on the table: the table's frame (x along the wall to the right, y toward the wall, z up; one
   *  unit = the map disc's radius; the origin the plate's center on the table's top). Shown with the room. */
  private onTable = new THREE.Group();
  /** The cabbage's own shape (core/taste-relief.ts cabbageField) and what stands in the plate and on the table from the
   *  day's other modules: the places as spices, the toothpick flag at the density's peak, the side dishes. `props` is
   *  in the layer's own meters; `tableM` in meters around the plate's center (x east, y north), on the table's top. */
  private field?: ReturnType<typeof cabbageField>;
  private toLocal?: (lng: number, lat: number) => [number, number];
  private props = new THREE.Group();
  private tableM = new THREE.Group();
  private sp?: SpiceGrains;
  /** The places beyond the plate, as beads on the table (core/spices.ts beyondBeads). */
  private tb?: TableBeads;
  private fl?: ToothpickFlag;
  private sd?: SideDishes;
  private spiceSpots: (CabbageSpot | null)[] = [];
  /** Where the beads gather (core/spice-gather.ts), and each bead's coordinate and resting place in the layer's meters (x, y, x, y). */
  private gather?: GatherPlan;
  private gatherXY = new Float32Array(0);
  private peakSpot: CabbageSpot | null = null;
  private peak: [number, number] | null = null;
  private dishes: { timing: SideDishTiming; look: SideDishLook } | null = null;
  private propsKey = '';
  private dishStanding = false;
  /** The menu card beside the plate (three/menu-card.ts, given by the mount): its maker, the card, what it was built from. */
  private menuMake: MenuMaker | null = null;
  private menu: MenuCardLike | null = null;
  private menuKey = '';
  /** Meters one device pixel covers at the plate, this frame. */
  private mpp = 0;
  private env: EnvLevels | null = null;
  private envTex: THREE.Texture[] = [];
  /** The paper tags: the old set (0) and the step's own (1), each tag's canvas size in px at 1080p. */
  private tags: { mesh: THREE.Mesh; set: 0 | 1; i: number; n: number; w: number; h: number }[] = [];
  private tagKey = '';
  /** The leaders that name the classes on the rim (core/taste-relief.ts leaderPlan): the lines (one geometry) and one
   *  label a class (its canvas size in px at 1080p, its anchor on the leaf in grid units and local meters, its place on the rim). */
  private leaderLines?: THREE.LineSegments;
  private leaderTags: { mesh: THREE.Mesh; w: number; h: number; grid: [number, number]; at: [number, number]; rim: [number, number] }[] = [];
  private leaderKey = '';
  private lang: 'en' | 'ro' = 'en';
  /** The grains' radius now (m): the look's, or what the least size on screen asks at this frame's scale. */
  private grainR = 0;
  private v3 = new THREE.Vector3();
  private grainMat = new THREE.ShaderMaterial({ vertexShader: GRAIN_VERT, fragmentShader: GRAIN_FRAG, uniforms: { ...this.light, uInk: this.shared.uInk, uGloss: { value: 0.55 }, uBaked: { value: 1 } } });
  private grid: TasteGrid;
  private places: (ReliefPoint & Partial<SpicePlace>)[];
  private look: TasteReliefLook;
  private state: TasteReliefState = { rise: 1, grains: 1, top: 0 };
  private m4 = new THREE.Matrix4();
  private plateAt = new THREE.Vector2();

  constructor(id: string, grid: TasteGrid, places: (ReliefPoint & Partial<SpicePlace>)[], look: TasteReliefLook, lang: 'en' | 'ro' = 'en') {
    this.id = id; this.grid = grid; this.places = places; this.look = look; this.lang = lang;
    this.applyLook();
  }

  /** The room's HDRI as its two prefiltered levels (core/taste-scene.ts envLevels), or none: the even studio. */
  setEnv(env: EnvLevels | null) {
    if (env === this.env) return;
    this.env = env;
    for (const t of this.envTex) t.dispose();
    this.envTex = [];
    const tex = (m: EnvLevels['gloss']) => {
      const half = new Uint16Array(m.data.length);
      for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(65000, m.data[i]));
      const t = new THREE.DataTexture(half, m.w, m.h, THREE.RGBAFormat, THREE.HalfFloatType);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      this.envTex.push(t);
      return t;
    };
    this.room.uEnvGloss.value = env ? tex(env.gloss) : null; this.room.uEnvRough.value = env ? tex(env.rough) : null;
    this.applyLook();
    this.map?.triggerRepaint();
  }

  /** The room of the step (`fx.tasteRelief.scene`) and the view behind its window. */
  setRoom(room: RoomLook, view: WindowViewLook) {
    const same = JSON.stringify([room, view]) === JSON.stringify([this.roomLook, this.view]);
    this.roomLook = room; this.view = view;
    if (same) return;
    this.applyLook();
    if (this.renderer) { this.buildRoom(); this.buildMenu(); }
    this.map?.triggerRepaint();
  }

  /** The menu card's maker (three/menu-card.ts buildMenuCard), or none. The card lies on the table at the room's
   *  `menu` place; it brings its own shade and its own paper (no scene light reaches it). */
  setMenu(make: MenuMaker | null) {
    if (make === this.menuMake) return;
    this.menuMake = make;
    this.buildMenu();
  }
  private buildMenu() {
    const m = this.roomLook.menu, want = this.menuMake && this.renderer && this.look.content === 'cabbage' && this.look.plate && m.enabled && typeof document !== 'undefined';
    const key = want ? JSON.stringify([m.width, m.timing, this.lang]) : '';
    if (key === this.menuKey && !!this.menu === !!want) { this.set(this.state); return; }
    this.menu?.dispose(); this.menu = null; this.menuKey = key;
    if (!want || !this.menuMake) return;
    try {
      this.menu = this.menuMake(this.onTable, { width: m.width, lang: this.lang, timing: m.standing ? undefined : m.timing, onLoad: () => this.map?.triggerRepaint() });
      // over the table and the plate's shade, under the flag; its own three parts keep their order
      this.menu.root.userData.ownFade = true;
      this.menu.root.traverse((o) => { o.frustumCulled = false; if (o !== this.menu!.root) o.renderOrder = 5 + 0.1 * (o.renderOrder || 0); });
    } catch (e) { console.info('taste relief: the menu card was not made', e); this.menu = null; }
    this.set(this.state);
  }

  /** The density's peak as the place's manifest states it (the flag stands there); null: the grid's own. */
  setPeak(at: [number, number] | null) {
    if (String(at) === String(this.peak)) return;
    this.peak = at;
    if (this.renderer) this.buildProps(true);
  }
  /** The side dishes of the step (`fx.sideDishes`, core/side-dishes.ts sideDishesFx), or none. */
  setDishes(d: { timing: SideDishTiming; look: SideDishLook } | null, standing = false) {
    // `standing`: the saucers are on the table from the step's first frame (a later step of the same scene)
    if (standing !== this.dishStanding) { this.dishStanding = standing; this.set(this.state); }
    if (JSON.stringify(d) === JSON.stringify(this.dishes)) return;
    this.dishes = d;
    if (this.renderer) this.buildProps();
  }

  /** The baked landscape behind the window (core/window-view.ts bakeWindowView), or none: plain daylight. */
  setWindowView(p: WindowPanorama | null) {
    if (p === this.panoOf) return;
    this.panoOf = p;
    this.pano?.dispose(); this.pano = null;
    if (p) {
      const t = new THREE.DataTexture(p.data, p.w, p.h, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      this.pano = t;
    }
    this.room.uPano.value = this.pano;
    this.applyLook();
    this.map?.triggerRepaint();
  }

  /** The group everything else on the table is mounted on. Its frame (core/taste-scene.ts TableFrame): x to the right
   *  along the wall, y toward the wall, z up, ONE UNIT = THE MAP DISC'S RADIUS, the origin at the plate's center on the
   *  table's top. The scene has no Three.js lights: a mounted object brings its own light (MeshBasicMaterial with a
   *  baked or photographed texture, or its own shader). It is shown with the room and hidden with it; a material that
   *  is `transparent` (or has a `uAlpha` uniform) is faded in with the room. */
  sceneGroup(): THREE.Group { return this.onTable; }
  /** The table's frame now: where the table's free area is (core/taste-scene.ts tableFree). */
  tableFrame(): TableFrame { return tableFrame(this.look, this.roomLook); }
  /** Mounts an object on the table (in the frame of `sceneGroup()`); gives back what takes it off again. */
  addOnTable(obj: THREE.Object3D): () => void {
    obj.traverse((o) => { o.frustumCulled = false; if (!o.renderOrder) o.renderOrder = 5; });
    this.onTable.add(obj); this.set(this.state);
    return () => { this.onTable.remove(obj); this.map?.triggerRepaint(); };
  }

  setLang(lang: 'en' | 'ro') { if (lang !== this.lang) { this.lang = lang; this.buildTags(); if (this.renderer) { this.buildLeaders(); this.buildRoom(); } this.buildMenu(); this.map?.triggerRepaint(); } }

  /** A new look on the same grid (the same cell, sigma and block: map/taste-relief.ts builds a new layer otherwise). */
  setLook(look: TasteReliefLook) {
    const rebuild = look.height !== this.look.height || look.gamma !== this.look.gamma || look.terrace !== this.look.terrace || look.keyAzimuth !== this.look.keyAzimuth || look.keyElevation !== this.look.keyElevation
      || look.keySoft !== this.look.keySoft || look.breaks.join() !== this.look.breaks.join() || look.moundEdge !== this.look.moundEdge || look.moundTerrace !== this.look.moundTerrace;
    const room = look.wallAt !== this.look.wallAt || look.wallBearing !== this.look.wallBearing || look.plateR !== this.look.plateR || look.keyAzimuth !== this.look.keyAzimuth || look.keyElevation !== this.look.keyElevation;
    this.look = look;
    this.applyLook();
    if (rebuild && this.renderer) this.build(); else { if (room && this.renderer) this.buildRoom(); this.placeGrains(); }
    if (this.renderer) { this.buildTags(); this.buildLeaders(); if (!rebuild) this.buildProps(); }
    this.map?.triggerRepaint();
  }

  /** The painted sheet under the data (a canvas the mount draws), or none: the bare paper. */
  setSheet(canvas: HTMLCanvasElement | null) {
    this.sheet?.dispose(); this.sheet = null;
    if (canvas) { this.sheet = new THREE.CanvasTexture(canvas); this.sheet.anisotropy = 8; this.sheet.colorSpace = THREE.NoColorSpace; }
    this.uniforms.uSheet.value = this.sheet; this.uniforms.uHasSheet.value = this.sheet ? 1 : 0;
    this.map?.triggerRepaint();
  }

  set(s: TasteReliefState) {
    this.state = s;
    this.shared.uRise.value = s.rise; this.uniforms.uTop.value = s.top;
    // the plate: the table closes in around the map's disc (a wide circle at first, the disc's own at the end)
    const pk = this.look.content === 'cabbage' && this.look.plate ? s.plate ?? 1 : -1;
    this.disc.value.set(this.plateAt.x, this.plateAt.y, pk < 0 ? 0 : irisRadius(this.look.plateR, pk));
    const lv = s.leaves ?? [1, 1, 1, 1];
    this.uniforms.uLeaves.value.set(lv[0] ?? 0, lv[1] ?? 0, lv[2] ?? 0, lv[3] ?? 0);
    // the room (the wall and its window, the rim, the table's edges and what is under them, whatever is mounted on the
    // table) shows once the table has closed in past the wall's foot: nothing of it ever stands on the open map
    const k = pk < 0 ? 0 : roomShows(this.roomLook, pk), on = k > 0.003;
    this.room.uRoom.value = k;
    // the wall, the table's sides and the floor only in a room whose window is seen (else the table is the whole frame)
    const seen = this.roomLook.windowSeen;
    if (this.wall) this.wall.visible = this.look.wall && on && seen;
    if (this.rim) this.rim.visible = on;
    if (this.scaleInk) { this.scaleInk.visible = on; (this.scaleInk.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 0.82 * k; }
    if (this.under) this.under.visible = on && seen;
    this.onTable.visible = on;
    if (on && this.onTable.children.length) this.onTable.traverse((o) => {
      // (the menu card fades itself)
      for (let p: THREE.Object3D | null = o; p && p !== this.onTable; p = p.parent) if (p.userData.ownFade) return;
      const mats = (o as THREE.Mesh).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        const u = (m as THREE.ShaderMaterial).uniforms?.uAlpha;
        if (u) u.value = k; else if (m.transparent) { m.userData.fullOpacity ??= m.opacity; m.opacity = k * (m.userData.fullOpacity as number); }
      }
    });
    const tr = s.tray;
    this.room.uTrayUp.value = tr?.up ?? 0; this.trayMat.uniforms.uLayers.value.z = tr?.mix ?? 1;
    if (this.tray) this.tray.visible = (tr?.up ?? 0) > 0.001 && this.disc.value.z > 0;
    for (const t of this.tags) {
      // one after another, the top tag first
      const a = t.set ? tr?.tags ?? 0 : tr?.old ?? 0, k = Math.min(1, Math.max(0, a * 1.6 - (0.6 * t.i) / Math.max(1, t.n - 1)));
      (t.mesh.material as THREE.ShaderMaterial).uniforms.uAlpha.value = k * k * (3 - 2 * k); t.mesh.visible = k > 0.003 && this.disc.value.z > 0;
    }
    // the spices ride their leaves, the flag stands in the heart, the side dishes come on the step's own seconds
    // (the form: 0 the mounds, 1 the inverted cabbage; the beads and the flag stand on the surface as it is at this frame)
    const leaves = s.leaves ?? [], H = this.look.height, form = s.form ?? 1;
    this.uniforms.uForm.value = form;
    this.sp?.set(s.spices ?? 0, { heightAt: (i) => spotHeight(this.spiceSpots[i] ?? null, leaves, H, form), at: this.gatherAt(s, leaves, form) });
    this.fl?.set(s.flag ?? { up: 0, unfurl: 0, t: 0 }, { baseZ: spotHeight(this.peakSpot, leaves, H, form) });
    this.tableM.visible = on;
    // the leaders: each line from its leaf (the surface as it stands now) to just short of its label on the rim
    const la = on ? (s.leaders ?? 0) * k : 0, lines = this.leaderLines;
    if (lines) {
      lines.visible = la > 0.003; (lines.material as THREE.LineBasicMaterial).opacity = 0.9 * la;
      const pos = lines.geometry.getAttribute('position') as THREE.BufferAttribute, zr = 2 + this.look.plateR * this.roomLook.rimLip * 0.8;
      this.leaderTags.forEach((t, i) => {
        const z = (this.field ? fieldHeight(this.field, t.grid[0], t.grid[1], leaves, H, form) : 0) + 14, dx = t.rim[0] - t.at[0], dy = t.rim[1] - t.at[1], len = Math.hypot(dx, dy) || 1, cut = Math.max(0, 1 - (0.1 * this.look.plateR) / len);
        pos.setXYZ(i * 2, t.at[0], t.at[1], z); pos.setXYZ(i * 2 + 1, t.at[0] + dx * cut, t.at[1] + dy * cut, zr);
        (t.mesh.material as THREE.ShaderMaterial).uniforms.uAlpha.value = la; t.mesh.visible = la > 0.003;
      });
      pos.needsUpdate = true;
    }
    // (the table's beads come in with the first third of the spices' fall, and only where the table is)
    this.tb?.set(on ? Math.min(1, 3 * (s.spices ?? 0)) * k : 0);
    if (on) this.sd?.update(this.dishStanding ? 1e3 : s.u ?? 0);
    // the menu card: printed whole (`standing`), or revealed on the step's own seconds
    if (this.menu) { if (on) this.menu.update(this.roomLook.menu.standing ? 1e3 : s.u ?? 0); else this.menu.root.visible = false; }
    this.placeGrains();
    this.map?.triggerRepaint();
  }

  /** The gathered beads at this state (core/spice-gather.ts gatherBead): each bead's place in the layer's meters, or
   *  none when no bead is away from its coordinate (the step does not gather, or all are home again). */
  private gatherAt(s: TasteReliefState, leaves: readonly number[], form: number): ((i: number) => { x: number; y: number; z: number } | null) | undefined {
    const plan = this.gather, field = this.field, l = this.look, k = s.gather ?? 0, back = s.gatherBack === true;
    if (!plan || !field || !l.gather || (back ? k >= 1 : k <= 0)) return undefined;
    const xy = this.gatherXY, t0 = gatherStart(l);
    const env = { form, surface: (x: number, y: number, f: number) => fieldHeight(field, x, y, leaves, l.height, f), formAt: (q: number) => formState(l, t0 + q * l.gatherFall) };
    return (i) => {
      const b = gatherBead(plan, i, k, back, env);
      return b ? { x: xy[i * 4] + (xy[i * 4 + 2] - xy[i * 4]) * b.w, y: xy[i * 4 + 1] + (xy[i * 4 + 3] - xy[i * 4 + 1]) * b.w, z: b.z } : null;
    };
  }

  /** What the day's other modules put in the plate and on the table: the spices (three/spice-grains.ts), the toothpick
   *  flag (three/toothpick-flag.ts), the side dishes (three/side-dishes.ts). Built again only when what they are built
   *  from changes; a step that only moves their timing sets their look. */
  private buildProps(force = false) {
    const l = this.look, toLocal = this.toLocal, cabbage = l.content === 'cabbage' && !!toLocal && !!this.field;
    const key = cabbage ? JSON.stringify([l.center, l.plateR, l.spices.byKind, l.spices.beyondRing, l.flag.lngLat, this.peak, l.wallBearing, this.dishes, l.plate]) : '';
    if (key === this.propsKey && !force) { if (cabbage) { this.sp?.setLook(l.spices); this.tb?.setLook(l.spices); this.fl?.setLook(l.flag); this.set(this.state); } return; }
    this.propsKey = key;
    this.sp?.dispose(); this.tb?.dispose(); this.fl?.dispose(); this.sd?.dispose(); this.sp = this.fl = this.sd = undefined; this.tb = undefined; this.spiceSpots = []; this.peakSpot = null; this.gather = undefined;
    this.scene.remove(this.props, this.tableM);
    if (!cabbage || !toLocal || !this.field) return;
    const g = this.grid, field = this.field, frame = { toLocal, plate: { x: this.plateAt.x, y: this.plateAt.y, r: l.plateR } };
    const plan = spicePlan(this.places as SpicePlace[], l.center ?? g.peak, l.plateR, l.spices);
    const light = { uGobo: this.room.uGobo, uBarDim: this.room.uBarDim, uDisc: this.disc, uWinA: this.room.uWinA, uWinB: this.room.uWinB, uWinC: this.room.uWinC, uWinD: this.room.uWinD };
    this.sp = buildSpiceGrains(this.props, frame, plan, l.spices, light);
    // the places that do not fit on the plate lie on the table around it, in their true directions (never a decorative bead)
    if (l.plate) this.tb = buildTableBeads(this.props, frame, beyondBeads(this.places as SpicePlace[], l.center ?? g.peak, l.plateR, l.spices.beyondRing), l.spices, 3, light);
    this.spiceSpots = plan.beads.map((b) => cabbageSpot(field, ...gridXY(g, b.lng, b.lat)));
    // where each bead rests once the dish is drawn (the open cabbage's folds, the plate's floor), computed once
    const starts = new Float32Array(plan.beads.length * 2);
    plan.beads.forEach((b, i) => starts.set(gridXY(g, b.lng, b.lat), i * 2));
    const gp = gatherPlan(field, starts, { height: l.height, center: gridXY(g, ...(l.center ?? g.peak)), plateR: l.plateR });
    this.gather = gp; this.gatherXY = new Float32Array(gp.n * 4);
    for (let i = 0; i < gp.n; i++) {
      this.gatherXY.set(toLocal(plan.beads[i].lng, plan.beads[i].lat), i * 4);
      this.gatherXY.set(toLocal(g.origin[0] + (gp.rest[i * 2] * g.cell) / g.kx, g.origin[1] + (gp.rest[i * 2 + 1] * g.cell) / g.ky), i * 4 + 2);
    }
    const peak = l.flag.lngLat ?? this.peak ?? g.peak;
    this.fl = buildToothpickFlag(this.props, frame, peak, l.flag, light);
    this.peakSpot = cabbageSpot(field, ...gridXY(g, peak[0], peak[1]));
    // the side dishes: meters around the plate's center, 2 m over the table's plane
    this.tableM.position.set(this.plateAt.x, this.plateAt.y, 2);
    if (this.dishes && l.plate) this.sd = buildSideDishes(this.tableM, { tableZ: 0, onLoad: () => this.map?.triggerRepaint(), look: { ...this.dishes.look, plateR: l.plateR, wallBearing: l.wallBearing }, timing: this.dishes.timing });
    for (const grp of [this.props, this.tableM]) { grp.traverse((o) => { o.frustumCulled = false; }); this.scene.add(grp); }
    this.set(this.state);
  }

  private applyLook() {
    const l = this.look, u = this.uniforms, g = this.grid, walk = !!g.mask;
    // a field with its own mask (the walk) has one threshold fewer than colors; the density's first threshold is its mask
    const edges = walk ? l.breaks : l.breaks.slice(1);
    u.uEdges.value.set(edges[0] ?? 1e9, edges[1] ?? 1e9, edges[2] ?? 1e9);
    u.uMask.value = g.maskLevel ?? l.breaks[0] ?? 1e9;
    u.uRamp.value.forEach((c, i) => c.set(l.ramp[Math.min(i, l.ramp.length - 1)]));
    this.shared.uInk.value.set(l.ink); this.shared.uPaper.value.set(l.paper); u.uRest.value.set(l.rest);
    u.uMute.value = l.mute ? 1 : 0; u.uTopLift.value = l.topLift;
    u.uSurface.value = l.content === 'districts' || l.content === 'grains' ? 0 : 1;
    // the cabbage: on the map itself, leaf by leaf, its edges rippled and its veins drawn
    const cabbage = l.content === 'cabbage';
    u.uLeafMode.value = cabbage ? 1 : 0; u.uOnMap.value = cabbage ? 1 : 0; u.uRipple.value = cabbage ? l.ripple : 0; u.uVeins.value = cabbage ? l.veins : 0; u.uRibs.value = cabbage ? l.ribs : 0;
    u.uBreaks.value.set(l.breaks[0] ?? 1e9, l.breaks[1] ?? 1e9, l.breaks[2] ?? 1e9, l.breaks[3] ?? 1e9); u.uMax.value = g.max; u.uHeight.value = l.height;
    u.uTopLevel.value = walk ? 1e9 : Math.min(1e9, topLevel(g, l.breaks, l.topShare));
    this.shared.uPlinth.value = l.board ? l.plinth : 0;
    u.uKey.value.set(...keyDirection(l.keyAzimuth, l.keyElevation));
    u.uShadow.value = l.shadow; u.uAo.value = l.ao; u.uFill.value = l.fill; u.uRim.value = l.rim;
    this.groundMat.uniforms.uReach.value = (Math.max(1, l.plinth) * Math.hypot(u.uKey.value.x, u.uKey.value.y)) / Math.max(0.05, u.uKey.value.z);
    this.grainMat.uniforms.uBaked.value = l.board ? 1 : 0;
    // the room: only around the plate; the HDRI only when it is in and asked for
    const rm = this.roomLook, plate = cabbage && l.plate, r = this.room, win = windowGeom(l, rm);
    r.uEnvOn.value = plate && l.env && this.env ? 1 : 0; r.uEnvGain.value = l.envGain; r.uEnvTurn.value = envTurn(this.env?.peakU ?? 0, l.keyAzimuth); r.uAces.value = plate && l.aces ? (l.neutral ? 2 : 1) : 0;
    r.uGobo.value = plate && l.wall && l.gobo ? 1 : 0; r.uBarDim.value = l.barDim; u.uLeafWave.value = cabbage ? l.leafWave : 0; u.uEdgeGlow.value = l.edgeGlow; u.uGoboLeaf.value = l.goboLeaf;
    r.uWallOn.value = plate && l.wall ? 1 : 0; r.uWinDisc.value = l.windowOnDisc;
    const v = this.view, rad = Math.PI / 180, open = !rm.windowSeen;
    r.uOpen.value = open ? 1 : 0; r.uWood.value.set(rm.wood.plank, rm.wood.gloss, rm.wood.dusk, rm.cloth.enabled ? 0.001 + rm.cloth.folds : 0); r.uNapCol.value.set(rm.napkin.color);
    // the broad rim's middle: between the well's wall (a quarter of the way out) and the edge
    r.uNorth.value.set(rm.north.enabled ? 1 : 0, 1 + 0.6 * (rm.rimOut - 1), rm.north.size, 0); r.uNorthInk.value.set(rm.north.ink);
    for (const m of [this.groundMat, this.rimMat, this.underMat, this.roomMat]) (m.uniforms.uTable.value as THREE.Color).set(rm.cloth.enabled ? rm.cloth.color : open ? rm.wood.color : '#B98A5A');
    r.uPlate.value.set(l.plateR, rm.rimOut, rm.rimLip, 0); r.uTableDim.value.set(rm.tableHalf, rm.tableFront, rm.tableThick, rm.floorDrop); r.uSun.value.set(...sunTint(KEY_TINT, rm.sunset));
    r.uPanoOn.value = this.pano && v.enabled ? 1 : 0; r.uPanoA.value.set(v.span * rad, v.low * rad, v.high * rad, v.tilt * rad); r.uPanoB.value.set(win.f[0], win.f[1], 0);
    r.uWinA.value.set(win.f[0], win.f[1], win.wallAt, win.shift); r.uWinB.value.set(win.slope, win.center, win.pane, win.bar); r.uWinC.value.set(win.sill, win.transom, win.top, win.soft); r.uWinD.value.set(win.left, win.right, win.rows, 0);
    const from = trayTexts(l.tray.from, this.lang).length, own = trayTexts(l.tray.labels, this.lang).length;
    this.trayMat.uniforms.uLayers.value.set(from || own || 1, own || 1, this.trayMat.uniforms.uLayers.value.z); this.trayMat.uniforms.uSpace.value = 0.03 * l.plateR;
    if (this.walls) this.walls.visible = l.board;
    if (this.ground) this.ground.visible = l.board || (cabbage && l.plate);
    if (this.mesh) this.mesh.visible = l.board || l.content === 'cabbage';
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    this.build();
    this.buildMenu();
  }

  onRemove() {
    this.clear();
    this.sheet?.dispose(); this.sheet = null;
    this.mat.dispose(); this.wallMat.dispose(); this.groundMat.dispose(); this.grainMat.dispose(); this.roomMat.dispose(); this.trayMat.dispose(); this.rimMat.dispose(); this.underMat.dispose();
    this.pano?.dispose(); this.pano = null; this.panoOf = null; this.room.uPano.value = null;
    for (const t of this.envTex) t.dispose();
    this.envTex = []; this.clearTags(); this.clearLeaders();
    this.sp?.dispose(); this.tb?.dispose(); this.fl?.dispose(); this.sd?.dispose(); this.sp = this.fl = this.sd = undefined; this.tb = undefined; this.propsKey = '';
    this.menu?.dispose(); this.menu = null; this.menuKey = '';
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  private clear() {
    for (const m of [this.mesh, this.walls, this.ground, this.grains, this.wall, this.tray, this.rim, this.under]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    this.mesh = this.walls = this.ground = this.wall = this.tray = this.rim = this.under = undefined; this.grains = undefined;
    this.scene.remove(this.onTable);
    this.spots = [];
  }

  /** The block as meshes in metres around its middle, with the light baked from its own heights; then the grains. */
  private build() {
    this.clear();
    const g = this.grid, l = this.look, { cols, rows } = g;
    const mid: [number, number] = [g.origin[0] + ((cols - 1) * g.cell) / (2 * g.kx), g.origin[1] + ((rows - 1) * g.cell) / (2 * g.ky)];
    const toLocal = localFrame({ lng: mid[0], lat: mid[1] }, this.origin);
    this.toLocal = toLocal;
    // the cabbage's own shape: per vertex four shares, the surface linear in every leaf (core/taste-relief.ts cabbageField)
    const field = l.content === 'cabbage' ? cabbageField(g, l) : undefined;
    this.field = field;
    // the data's heights on the real ground (when the block has it): the light is baked from both together
    // (the cabbage's own profile, all leaves open: the light is baked for the open cabbage)
    const z = field ? cabbageHeights(field, [1, 1, 1, 1], l.height) : reliefHeights(g, l), base = g.base ?? new Float32Array(cols * rows), whole = new Float32Array(cols * rows);
    for (let i = 0; i < whole.length; i++) whole[i] = base[i] + Math.max(0, z[i]);
    const bake = bakeLight(whole, cols, rows, g.cell, l), ground = slopes(base, cols, rows, g.cell);
    const n = cols * rows, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), aG = new Float32Array(n * 2), aL = new Float32Array(n * 2), aBase = new Float32Array(n * 3);
    // the cabbage's other form, the mounds, on the same vertices: its own slope and its own baked light (the same grid)
    let aG2 = aG, aL2 = aL;
    if (field) {
      const zm = moundHeights(field, [1, 1, 1, 1], l.height);
      for (let i = 0; i < n; i++) zm[i] += base[i];
      const mb = bakeLight(zm, cols, rows, g.cell, l);
      aG2 = new Float32Array(n * 2); aL2 = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { aG2[i * 2] = mb.gx[i]; aG2[i * 2 + 1] = mb.gy[i]; aL2[i * 2] = mb.lit[i]; aL2[i * 2 + 1] = mb.open[i]; }
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, [lx, ly] = toLocal(g.origin[0] + (x * g.cell) / g.kx, g.origin[1] + (y * g.cell) / g.ky);
      pos[i * 3] = lx; pos[i * 3 + 1] = ly; pos[i * 3 + 2] = Math.max(0, z[i]);
      uv[i * 2] = x / (cols - 1); uv[i * 2 + 1] = y / (rows - 1);
      aG[i * 2] = bake.gx[i]; aG[i * 2 + 1] = bake.gy[i];
      aL[i * 2] = bake.lit[i]; aL[i * 2 + 1] = bake.open[i];
      aBase[i * 3] = ground.gx[i]; aBase[i * 3 + 1] = ground.gy[i]; aBase[i * 3 + 2] = base[i];
    }
    const idx: number[] = [];
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) { const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1; idx.push(a, b, d, a, d, c); }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geom.setAttribute('aD', new THREE.BufferAttribute(g.v, 1));
    geom.setAttribute('aM', new THREE.BufferAttribute(g.mask ?? g.v, 1));
    geom.setAttribute('aG', new THREE.BufferAttribute(aG, 2));
    geom.setAttribute('aL', new THREE.BufferAttribute(aL, 2));
    geom.setAttribute('aBase', new THREE.BufferAttribute(aBase, 3));
    geom.setAttribute('aS', new THREE.BufferAttribute(field ? field.share : new Float32Array(n * 4), 4));
    geom.setAttribute('aT', new THREE.BufferAttribute(field ? field.mound : new Float32Array(n * 4), 4));
    geom.setAttribute('aG2', new THREE.BufferAttribute(aG2, 2));
    geom.setAttribute('aL2', new THREE.BufferAttribute(aL2, 2));
    geom.setIndex(idx);
    this.mesh = new THREE.Mesh(geom, this.mat);
    // the sides: the top's own outline, down to the ground
    const ring: number[] = [];
    for (let x = 0; x < cols; x++) ring.push(x);
    for (let y = 1; y < rows; y++) ring.push(y * cols + cols - 1);
    for (let x = cols - 2; x >= 0; x--) ring.push((rows - 1) * cols + x);
    for (let y = rows - 2; y >= 1; y--) ring.push(y * cols);
    const wp: number[] = [], wt: number[] = [], wz: number[] = [], wn: number[] = [], wb: number[] = [];
    const x0 = pos[0], y0 = pos[1], x1 = pos[(n - 1) * 3], y1 = pos[(n - 1) * 3 + 1];
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], bx = pos[b * 3], by = pos[b * 3 + 1];
      // outward: the side this piece lies on (south, east, north, west)
      const nx = Math.abs(ax - bx) < 1e-6 ? (Math.abs(ax - x1) < Math.abs(ax - x0) ? 1 : -1) : 0, ny = nx ? 0 : Math.abs(ay - y1) < Math.abs(ay - y0) ? 1 : -1;
      for (const [vx, vy, vz, top, vb] of [[ax, ay, pos[a * 3 + 2], 1, base[a]], [bx, by, pos[b * 3 + 2], 1, base[b]], [bx, by, pos[b * 3 + 2], 0, base[b]], [ax, ay, pos[a * 3 + 2], 1, base[a]], [bx, by, pos[b * 3 + 2], 0, base[b]], [ax, ay, pos[a * 3 + 2], 0, base[a]]]) { wp.push(vx, vy, 0); wt.push(top); wz.push(vz); wn.push(nx, ny, 0); wb.push(vb); }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('aTop', new THREE.Float32BufferAttribute(wt, 1));
    wg.setAttribute('aZ', new THREE.Float32BufferAttribute(wz, 1));
    wg.setAttribute('aBaseZ', new THREE.Float32BufferAttribute(wb, 1));
    wg.setAttribute('aN', new THREE.Float32BufferAttribute(wn, 3));
    this.walls = new THREE.Mesh(wg, this.wallMat);
    // (wide enough that no camera of the table scene sees past it: nothing of the base map is left around the disc)
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(900000, 900000), this.groundMat);
    this.groundMat.uniforms.uBox.value.set((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2);
    this.ground.renderOrder = 0; this.walls.renderOrder = 1; this.mesh.renderOrder = 2;
    for (const m of [this.ground, this.walls, this.mesh]) { m.frustumCulled = false; m.visible = l.board || (l.content === 'cabbage' && (m === this.mesh || (m === this.ground && l.plate))); this.scene.add(m); }
    // the plate's center: the block's own middle
    this.plateAt.set((x0 + x1) / 2, (y0 + y1) / 2);
    this.buildRoom();
    this.buildTags();
    this.buildLeaders(true);
    this.buildProps(true);
    // the densest point in the block's own frame: the cabbage's core, where its drawn veins start
    this.uniforms.uPeak.value.set(...toLocal(g.peak[0], g.peak[1]));
    // the grains are always built (a step without them only hides them: no new bake between two steps of a clip)
    if (this.places.length) {
      const inside = this.places.filter((p) => { const [gx, gy] = gridXY(g, p.lng, p.lat); return !l.board || (gx >= 0 && gy >= 0 && gx <= cols - 1 && gy <= rows - 1); });
      const off = (gx: number, gy: number) => !(gx >= 0 && gy >= 0 && gx <= cols - 1 && gy <= rows - 1);
      const ball = new THREE.IcosahedronGeometry(1, 2), count = inside.length, light = new Float32Array(count * 2);
      this.spots = inside.map((p, i) => {
        const [gx, gy] = gridXY(g, p.lng, p.lat), [x, y] = toLocal(p.lng, p.lat);
        // a place off the block (the cabbage keeps every place) lies on the open map
        light[i * 2] = off(gx, gy) ? 1 : sampleField(bake.lit, cols, rows, gx, gy); light[i * 2 + 1] = off(gx, gy) ? 1 : sampleField(bake.open, cols, rows, gx, gy);
        return { x, y, z: Math.max(0, sampleField(z, cols, rows, gx, gy)), ground: sampleField(base, cols, rows, gx, gy), d: sampleField(g.v, cols, rows, gx, gy), turn: grainTurn(i, count), spot: field ? cabbageSpot(field, gx, gy) : null };
      });
      ball.setAttribute('aL', new THREE.InstancedBufferAttribute(light, 2));
      this.grains = new THREE.InstancedMesh(ball, this.grainMat, Math.max(1, count));
      this.grains.count = count;
      this.grains.frustumCulled = false; this.grains.renderOrder = 3;
      this.scene.add(this.grains);
    }
    this.placeGrains();
  }


  /** The room in the plate's frame: the wall with its window (core/taste-scene.ts wallBoxes, wallExtras), the plate's
   *  rim, the table's sides and legs with the floor under them, the group for what else stands on the table, and the
   *  tray's box. */
  private buildRoom() {
    for (const m of [this.wall, this.tray, this.rim, this.under]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    this.wall = this.tray = this.rim = this.under = undefined;
    this.scene.remove(this.onTable, this.cardShade);
    if (this.scaleInk) { this.scene.remove(this.scaleInk); this.scaleInk.geometry.dispose(); const sm = this.scaleInk.material as THREE.ShaderMaterial; (sm.uniforms.uMap.value as THREE.Texture | null)?.dispose(); sm.dispose(); this.scaleInk = undefined; }
    const l = this.look, rm = this.roomLook, R = l.plateR;
    if (l.content !== 'cabbage') return;
    const g = windowGeom(l, rm), cx = this.plateAt.x, cy = this.plateAt.y, pos: number[] = [], nor: number[] = [], kind: number[] = [];
    // a point of the wall's frame (along the wall, into the wall, up) in the layer's metres
    const at = (a: number, d: number, z: number) => [cx + g.u[0] * a + g.f[0] * (g.wallAt + d), cy + g.u[1] * a + g.f[1] * (g.wallAt + d), z];
    const quad = (p: number[][], n: number[], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); kind.push(k); } };
    for (const b of [...wallBoxes(g), ...wallExtras(g, R, rm)]) {
      const c = (i: number, j: number, k: number) => at(i ? b.a1 : b.a0, j ? b.d1 : b.d0, k ? b.z1 : b.z0), nu = [g.u[0], g.u[1], 0], nf = [g.f[0], g.f[1], 0];
      quad([c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], nf.map((v) => -v), b.kind);                      // the room's side
      if (b.kind === 2) continue;
      quad([c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1)], nu.map((v) => -v), b.kind); quad([c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)], nu, b.kind);
      quad([c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], [0, 0, 1], b.kind); quad([c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0)], [0, 0, -1], b.kind);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); wg.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    this.wall = new THREE.Mesh(wg, this.roomMat);
    // the plate: its profile turned around the disc (core/taste-scene.ts rimShape: the well's wall, the broad rim, the
    // thick edge, the underside down to the foot ring), 2 m over the table's plane (never in one plane with it); its
    // occlusion baked per vertex: open on the broad rim, shaded in the well by the disc and under the edge
    const shape = rimShape(rm), prof = shape.pts, SEG = 160, rp: number[] = [], rn: number[] = [], ro: number[] = [], ri: number[] = [];
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      prof.forEach((p, i) => {
        const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(prof.length - 1, i + 1)], tr = p1[0] - p0[0], tz = p1[1] - p0[1], tl = Math.hypot(tr, tz) || 1;
        // the profile's normal: its tangent turned a quarter to the left of the way (up on the rim, outward on the edge, down under it)
        const nr = -tz / tl, nz = tr / tl, h = p[1] / Math.max(1e-6, rm.rimLip);
        rp.push(cx + R * p[0] * ca, cy + R * p[0] * sa, 2 + R * p[1]); rn.push(nr * ca, nr * sa, nz);
        ro.push(i < shape.top ? Math.min(1, 0.62 + 0.7 * h) : 0.12 + 0.5 * h);
      });
    }
    for (let s = 0; s < SEG; s++) for (let i = 0; i < prof.length - 1; i++) { const a = s * prof.length + i, b = a + prof.length; ri.push(a, b, a + 1, a + 1, b, b + 1); }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); rg.setAttribute('aO', new THREE.Float32BufferAttribute(ro, 1)); rg.setIndex(ri);
    this.rim = new THREE.Mesh(rg, this.rimMat);
    // under the table's level: its front and its two sides, two legs, the floor. A point: along the wall, toward the wall
    // (plate radii), up (radii). The light is baked per vertex: the faces turned to the room, away from the window
    const up: number[] = [], uk: number[] = [], ul: number[] = [];
    const pt = (a: number, d: number, z: number) => [cx + R * (g.u[0] * a + g.f[0] * d), cy + R * (g.u[1] * a + g.f[1] * d), R * z];
    const under = (p: number[][], k: number, lit: number[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { up.push(...p[i]); uk.push(k); ul.push(lit[i]); } };
    const hw = rm.tableHalf, fr = rm.tableFront, th = rm.tableThick, drop = rm.floorDrop, back = l.wallAt;
    under([pt(-hw, -fr, -th), pt(hw, -fr, -th), pt(hw, -fr, 0), pt(-hw, -fr, 0)], 0, [0.34, 0.34, 0.5, 0.5]);
    for (const sgn of [-1, 1]) under([pt(sgn * hw, -fr, -th), pt(sgn * hw, back, -th), pt(sgn * hw, back, 0), pt(sgn * hw, -fr, 0)], 0, [0.36, 0.5, 0.62, 0.46]);
    for (const sgn of [-1, 1]) {
      // a leg: a square post set in from the front corner, darker toward the floor
      const a0 = sgn * (hw - 0.55), a1 = sgn * (hw - 0.2), d0 = -fr + 0.2, d1 = -fr + 0.55;
      for (const [p, q] of [[[a0, d0], [a1, d0]], [[a1, d0], [a1, d1]], [[a1, d1], [a0, d1]], [[a0, d1], [a0, d0]]]) under([pt(p[0], p[1], -drop), pt(q[0], q[1], -drop), pt(q[0], q[1], -th), pt(p[0], p[1], -th)], 0, [0.14, 0.14, 0.32, 0.32]);
    }
    const F = 250;
    under([pt(-F, -F, -drop), pt(F, -F, -drop), pt(F, back, -drop), pt(-F, back, -drop)], 1, [1, 1, 1, 1]);
    const ug = new THREE.BufferGeometry();
    ug.setAttribute('position', new THREE.Float32BufferAttribute(up, 3)); ug.setAttribute('aKind', new THREE.Float32BufferAttribute(uk, 1)); ug.setAttribute('aLit', new THREE.Float32BufferAttribute(ul, 1));
    this.under = new THREE.Mesh(ug, this.underMat);
    // the table's frame for what else stands on it: 2 m over the table's plane (a flat thing is never in one plane with it)
    this.onTable.position.set(cx, cy, 2); this.onTable.rotation.set(0, 0, (-l.wallBearing * Math.PI) / 180); this.onTable.scale.setScalar(R);
    this.onTable.traverse((o) => { o.frustumCulled = false; if (o !== this.onTable && !o.renderOrder) o.renderOrder = 5; });
    this.scene.add(this.onTable);
    // the tray: a unit box (along the wall -1..1, toward the wall -1..1, up 0..1), placed by its uniforms; no bottom
    const tp: number[] = [], tu: number[] = [], tf: number[] = [];
    const face = (p: number[][], f: number) => { const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { tp.push(...p[i]); tu.push(...uvs[i]); tf.push(f); } };
    face([[-1, -1, 0], [1, -1, 0], [1, -1, 1], [-1, -1, 1]], 0); face([[1, 1, 0], [-1, 1, 0], [-1, 1, 1], [1, 1, 1]], 0);
    face([[1, -1, 0], [1, 1, 0], [1, 1, 1], [1, -1, 1]], 1); face([[-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [-1, 1, 1]], 1);
    face([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 2);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); tg.setAttribute('aFace', new THREE.Float32BufferAttribute(tf, 1));
    this.tray = new THREE.Mesh(tg, this.trayMat);
    this.cardShade.frustumCulled = false; this.cardShade.renderOrder = 5.8; this.scene.add(this.cardShade);
    // the scale, inscribed in the glaze like north: its line follows the rim, the letters' feet toward the plate's edge
    if (rm.scale.enabled && l.plate && typeof document !== 'undefined') {
      const c = document.createElement('canvas'), x = c.getContext('2d'), words = plateScaleText(l.plateR, this.lang), type = 72, font = `500 ${type}px Fraunces, 'Iowan Old Style', Georgia, serif`;
      if (x) {
        x.font = font;
        const W = Math.ceil(x.measureText(words).width) + 24, Hc = Math.round(1.5 * type);
        c.width = W; c.height = Hc;
        x.font = font; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = rm.scale.ink; x.fillText(words, W / 2, Hc / 2 + 0.04 * type);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8;
        const band = 1.5 * rm.scale.size, mid = rimInkRadius(rm), span = ((W / Hc) * band) / mid, N = 64, sp: number[] = [], su: number[] = [], si: number[] = [];
        for (let k = 0; k <= N; k++) for (const [rr, v] of [[mid + 0.5 * band, 0], [mid - 0.5 * band, 1]]) {
          const th = (rm.scale.at * Math.PI) / 180 + span * (k / N - 0.5), p = pt(rr * Math.cos(th), rr * Math.sin(th), rimHeightAt(rm, rr));
          sp.push(p[0], p[1], p[2] + 4); su.push(k / N, v);
        }
        for (let k = 0; k < N; k++) { const a = 2 * k; si.push(a, a + 2, a + 3, a, a + 3, a + 1); }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si);
        this.scaleInk = new THREE.Mesh(sg, new THREE.ShaderMaterial({ vertexShader: TAG_VERT, fragmentShader: TAG_FRAG, uniforms: { uMap: { value: tex }, uAlpha: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
        this.scaleInk.frustumCulled = false; this.scaleInk.renderOrder = 1.6; this.scaleInk.visible = false; this.scene.add(this.scaleInk);
        const fonts = (document as Document & { fonts?: { check(f: string): boolean; load(f: string): Promise<unknown> } }).fonts;
        if (fonts && !fonts.check(font) && !this.scaleFontAsked) { this.scaleFontAsked = true; void fonts.load(font).then(() => { if (this.renderer) this.buildRoom(); }).catch(() => undefined); }
      }
    }
    this.under.renderOrder = -1; this.wall.renderOrder = 1; this.rim.renderOrder = 1.5; this.tray.renderOrder = 4;
    for (const m of [this.under, this.wall, this.rim, this.tray]) { m.frustumCulled = false; m.visible = false; this.scene.add(m); }
    this.set(this.state);
  }

  private clearLeaders() {
    if (this.leaderLines) { this.scene.remove(this.leaderLines); this.leaderLines.geometry.dispose(); (this.leaderLines.material as THREE.Material).dispose(); this.leaderLines = undefined; }
    for (const t of this.leaderTags) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); const m = t.mesh.material as THREE.ShaderMaterial; (m.uniforms.uMap.value as THREE.Texture | null)?.dispose(); m.dispose(); }
    this.leaderTags = []; this.leaderKey = '';
  }

  /** The leaders (round 9, D7): a fine gray line from each class's leaf to the plate's rim and the class's name there,
   *  in the key's own words; plain lettering on the ceramic, no box. Built once per look; the state fades them. */
  private buildLeaders(force = false) {
    const l = this.look, ld = l.leaders, toLocal = this.toLocal, want = l.content === 'cabbage' && l.plate && ld.enabled && !!toLocal && typeof document !== 'undefined';
    const words = this.lang === 'ro' ? ld.labels.ro : ld.labels.en, key = want ? JSON.stringify([ld.angles, ld.rim, words, ld.type, ld.color, ld.font, l.breaks, l.center, l.plateR, l.wallBearing]) : '';
    if (key === this.leaderKey && !force) return;
    this.clearLeaders(); this.leaderKey = key;
    if (!want || !toLocal) return;
    const g = this.grid, plan = leaderPlan(g, l), S = 2, type = ld.type * S, H = Math.round(type * 1.5), font = `600 ${type}px ${ld.font}`;
    for (const p of plan) {
      const c = document.createElement('canvas'), x = c.getContext('2d'), word = words[p.k] ?? '';
      if (!x || !word) continue;
      x.font = font;
      const W = Math.ceil(x.measureText(word).width) + 4 * S;
      c.width = W; c.height = H;
      x.font = font; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = ld.color; x.fillText(word, W / 2, H / 2 + 0.04 * type);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: TAG_VERT, fragmentShader: TAG_FRAG, uniforms: { uMap: { value: tex }, uAlpha: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false }));
      mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
      this.scene.add(mesh);
      this.leaderTags.push({ mesh, w: W / S, h: H / S, grid: p.at, at: toLocal(g.origin[0] + (p.at[0] * g.cell) / g.kx, g.origin[1] + (p.at[1] * g.cell) / g.ky), rim: [this.plateAt.x + p.rim[0], this.plateAt.y + p.rim[1]] });
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.leaderTags.length * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.leaderLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(ld.color), transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.leaderLines.frustumCulled = false; this.leaderLines.renderOrder = 5.5; this.leaderLines.visible = false;
    this.scene.add(this.leaderLines);
    const fonts = (document as Document & { fonts?: { check(f: string): boolean; load(f: string): Promise<unknown> } }).fonts;
    if (!force && this.leaderTags.length && fonts && !fonts.check(font)) void fonts.load(font).then(() => { if (this.leaderKey === key) { this.buildLeaders(true); this.set(this.state); } }).catch(() => undefined);
    this.set(this.state);
  }

  private clearTags() {
    for (const t of this.tags) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); const m = t.mesh.material as THREE.ShaderMaterial; (m.uniforms.uMap.value as THREE.Texture | null)?.dispose(); m.dispose(); }
    this.tags = []; this.tagKey = '';
  }

  /** The paper tags of the tray's two sets, each drawn once on its own canvas (a short ink leader, the paper, the word). */
  private buildTags(force = false) {
    const t = this.look.tray, sets = [trayTexts(t.from, this.lang), t.enabled ? trayTexts(t.labels, this.lang) : []], key = JSON.stringify([sets, t.type, t.font]);
    if ((key === this.tagKey && !force) || typeof document === 'undefined') return;
    this.clearTags(); this.tagKey = key;
    const S = 2, type = t.type * S, H = Math.round(type * 1.5), lead = Math.round(type * 0.8), pad = Math.round(type * 0.45), font = `600 ${type}px ${t.font}`;
    const ink = `#${this.shared.uInk.value.getHexString()}`;
    sets.forEach((words, set) => words.forEach((word, i) => {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      if (!x) return;
      x.font = font;
      const W = Math.ceil(lead + 2 * pad + x.measureText(word).width) + 2;
      c.width = W; c.height = H;
      x.font = font; x.textBaseline = 'middle'; x.lineWidth = 1.2 * S; x.strokeStyle = ink; x.fillStyle = ink;
      x.beginPath(); x.moveTo(3 * S, H / 2); x.lineTo(lead, H / 2); x.stroke();
      x.beginPath(); x.arc(3 * S, H / 2, 2.2 * S, 0, 2 * Math.PI); x.fill();
      x.fillStyle = TASTE_CARD; x.fillRect(lead, 1.5 * S, W - lead - S, H - 3 * S); x.strokeRect(lead, 1.5 * S, W - lead - S, H - 3 * S);
      x.fillStyle = ink; x.fillText(word, lead + pad, H / 2 + 0.04 * type);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: TAG_VERT, fragmentShader: TAG_FRAG, uniforms: { uMap: { value: tex }, uAlpha: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false }));
      mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
      this.scene.add(mesh);
      this.tags.push({ mesh, set: set as 0 | 1, i, n: words.length, w: W / S, h: H / S });
    }));
    // the face may arrive after the first draw: once it is in, the tags are drawn again with it
    const fonts = (document as Document & { fonts?: { check(f: string): boolean; load(f: string): Promise<unknown> } }).fonts;
    if (!force && this.tags.length && fonts && !fonts.check(font)) void fonts.load(font).then(() => { if (this.tagKey === key) { this.buildTags(true); this.set(this.state); } }).catch(() => undefined);
    this.set(this.state);
  }

  /** The tray's place for this frame's shape and its tags as billboards of a fixed size on screen, beside their layers. */
  private placeTray(w: number, h: number, bearing: number, pitch: number) {
    const l = this.look, r = this.room, tp = trayPlace(l.tray, l.plateR, l.wallBearing, w / h), cx = this.plateAt.x + tp.x, cy = this.plateAt.y + tp.y;
    r.uTray.value.set(cx, cy, tp.hw, tp.hd); r.uTrayH.value = tp.h;
    // the napkin and the menu card take their place for this frame's shape (a wide frame, a tall one)
    const rm = this.roomLook, nk = rm.napkin, na = w / h > 1.2 ? nk.wide : nk.tall, nt = (nk.turn * Math.PI) / 180;
    r.uNapA.value.set(na[0], na[1], 0.5 * nk.size[0], 0.5 * nk.size[1]); r.uNapB.value.set(Math.cos(nt), Math.sin(nt), nk.enabled && (!rm.cloth.enabled || nk.onCloth) && l.content === 'cabbage' && l.plate ? 1 : 0, nk.cutlery ? 1 : 0);
    if (this.menu) { const mp = menuPlace(rm, w / h); this.menu.root.position.set(mp.at[0], mp.at[1], 0.004); this.menu.root.rotation.set(0, 0, (mp.turn * Math.PI) / 180); }
    // the window's shade lies on the card as on the cloth around it: its veil on the card's own corners, just over the paper
    this.cardShade.visible = !!this.menu && this.menu.root.visible && this.onTable.visible && r.uGobo.value > 0.5;
    if (this.cardShade.visible) {
      const mp = menuPlace(rm, w / h), wb = (l.wallBearing * Math.PI) / 180, pos = this.cardShade.geometry.getAttribute('position') as THREE.BufferAttribute;
      cardCorners(mp.at, mp.w, mp.h, mp.turn).forEach(([a, d], k) => pos.setXYZ(k, this.plateAt.x + l.plateR * (a * Math.cos(wb) + d * Math.sin(wb)), this.plateAt.y + l.plateR * (-a * Math.sin(wb) + d * Math.cos(wb)), 2 + 0.004 * l.plateR + 5));
      pos.needsUpdate = true;
    }
    // metres per pixel at the plate, along the screen's right and up (the frame's own projection)
    const right = [Math.cos(bearing), -Math.sin(bearing), 0], up = [Math.sin(bearing) * Math.cos(pitch), Math.cos(bearing) * Math.cos(pitch), Math.sin(pitch)];
    const px = (x: number, y: number, z: number) => { const v = this.v3.set(x, y, z).applyMatrix4(this.camera.projectionMatrix); return [0.5 * v.x * w, 0.5 * v.y * h]; };
    const o = px(this.plateAt.x, this.plateAt.y, 0), a = px(this.plateAt.x + 1000 * right[0], this.plateAt.y + 1000 * right[1], 0), b = px(this.plateAt.x + 1000 * up[0], this.plateAt.y + 1000 * up[1], 1000 * up[2]);
    const mr = 1000 / Math.max(1e-6, Math.hypot(a[0] - o[0], a[1] - o[1])), mu = 1000 / Math.max(1e-6, Math.hypot(b[0] - o[0], b[1] - o[1])), scale = Math.min(w, h) / 1080;
    this.trayMat.uniforms.uLineM.value = 1.3 * scale * mr; this.mpp = mr;
    // the grains' least size on screen (the cabbage only)
    const gr = l.content === 'cabbage' ? grainRadius(l.grainSize, l.grainPx, mr, scale) : l.grainSize;
    if (Math.abs(gr - this.grainR) > 0.02 * Math.max(1, this.grainR)) { this.grainR = gr; this.placeGrains(); }
    // the leaders' labels: billboards of a fixed size on screen, centered on their place on the rim
    for (const t of this.leaderTags) {
      if (!t.mesh.visible) continue;
      // smaller where the plate is small in the frame (the tall formats, eased back), and never past the frame's sides:
      // a label that would be cut slides inward along the screen
      const fit = Math.min(1, Math.max(0.62, l.plateR / mr / 420)), z = 2 + l.plateR * rm.rimLip * 0.8;
      const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, ww = 0.5 * t.w * scale * fit * mr, hh = 0.5 * t.h * scale * fit * mu;
      const at = px(t.rim[0], t.rim[1], z), halfPx = 0.5 * t.w * scale * fit + 12, slide = (Math.min(0.5 * w - halfPx, Math.max(-0.5 * w + halfPx, at[0])) - at[0]) * mr;
      [[-ww, -hh], [ww, -hh], [ww, hh], [-ww, hh]].forEach(([dx, dy], k) => pos.setXYZ(k, t.rim[0] + right[0] * (dx + slide) + up[0] * dy, t.rim[1] + right[1] * (dx + slide) + up[1] * dy, z + up[2] * dy));
      pos.needsUpdate = true;
    }
    const upNow = r.uTrayUp.value;
    for (const t of this.tags) {
      if (!t.mesh.visible) continue;
      // the tag's anchor: the middle of its layer on the tray's front right edge
      const z = 3 + (1 - (t.i + 0.5) / t.n) * tp.h * upNow, ax = cx + tp.u[0] * tp.hw - tp.f[0] * tp.hd, ay = cy + tp.u[1] * tp.hw - tp.f[1] * tp.hd;
      const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, ww = t.w * scale * mr, hh = 0.5 * t.h * scale * mu;
      [[0, -hh], [ww, -hh], [ww, hh], [0, hh]].forEach(([dx, dy], k) => pos.setXYZ(k, ax + right[0] * dx + up[0] * dy, ay + right[1] * dx + up[1] * dy, z + up[2] * dy));
      pos.needsUpdate = true;
    }
  }

  /** The grains at the state's fall: each waits its turn, then drops from the air onto the surface as it stands now. */
  private placeGrains() {
    const gr = this.grains;
    if (!gr) return;
    const s = this.state, l = this.look, r = this.grainR || l.grainSize, drop = Math.max(120, l.height * 0.9), base = l.board ? l.plinth : 0, up = l.board ? 1 : 0;
    const leaves = l.content === 'cabbage' ? s.leaves ?? [] : null;
    gr.visible = l.grains && s.grains > 0;
    if (!gr.visible) return;
    this.spots.forEach((p, i) => {
      // off the plate (the rest of the map is gone) a place is not drawn
      const on = this.disc.value.z <= 0 || Math.hypot(p.x - this.disc.value.x, p.y - this.disc.value.y) <= this.disc.value.z - r;
      const k = grainK(s.grains, p.turn), size = on ? r * Math.min(1, k * 3) : 0;
      // on the cabbage a grain rides its leaf as the leaf grows (the same height the surface has under it)
      const lift = leaves ? spotHeight(p.spot, leaves, l.height, s.form ?? 1) : up * (p.ground + p.z * s.rise);
      this.m4.makeScale(size, size, size).setPosition(p.x, p.y, base + lift + r * 0.8 + (1 - k) * (1 - k) * drop);
      gr.setMatrixAt(i, this.m4);
    });
    gr.instanceMatrix.needsUpdate = true;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const r = this.renderer, m = this.map;
    if (!r || !m || !this.mesh) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;   // on the globe the frame is no longer the city
    const c = m.getCanvas(), w = c.width, h = c.height;
    if (!w || !h) return;
    // toward the camera, from the map's bearing and tilt (a far camera: one direction for the whole frame)
    const b = (m.getBearing() * Math.PI) / 180, p = (m.getPitch() * Math.PI) / 180;
    this.light.uView.value.set(-Math.sin(b) * Math.sin(p), -Math.cos(b) * Math.sin(p), Math.cos(p)).normalize();
    this.uniforms.uLinePx.value = (this.look.line * Math.min(w, h)) / 1080;
    setLayerCamera(this.camera, args, this.origin);
    // the camera's own place (local m): the window's landscape and the floor are looked up along its rays
    const cam = cameraOf(this.camera.projectionMatrix.elements);
    if (cam) this.room.uCam.value.set(cam[0], cam[1], cam[2]);
    this.placeTray(w, h, b, p);
    this.sp?.setViewport(w, h, this.mpp); this.tb?.setViewport(w, h, this.mpp);
    this.fl?.face(m.getBearing());
    r.resetState();
    r.render(this.scene, this.camera);
  }
}
