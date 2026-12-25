// The buildings' volumes drawn by our shader (slop-newyork item 11, core/volumes.ts): while fx.extrusion.shader is on,
// the module's fill-extrusion layers are hidden and this layer draws the same buildings from the same tiles, with the
// same filter, colours, heights and light (read live from the style, evaluated with MapLibre's own expression code),
// lit by MapLibre's fill-extrusion formula, so nothing changes until an effect needs the shader. The first such
// effect: aerial perspective (fx.aerial), the far city taking the sky's haze colour by distance and height, in closed
// form per fragment. Rebuilt when the map settles or the style changes; clicks still land on an invisible footprint
// layer the module keeps (building-pick.ts). Plants on the storeys (fx.facadePlants) and the roof gardens
// (fx.roofGarden, exactly the pipeline's green_roof_ha selection) ride on it, and the rooftop solar (fx.roofSolar: PV
// rows facing south on a share of the same roofs, the garden keeping the rest; illustrative, no energy figure); the
// real sun's shadows of the other buildings fall on the walls and roofs from W2's height field
// (fx.sunShadows.heightField, map/sun-shadows.ts). No tone mapping of its own: linear, plausible values, the AgX grade
// is applied once on the composed frame (fx.grade.tone). The facade's details are illustrative: the footprints and
// heights are the data's, the openings and materials are a model.
import { buildingInDisc, discKey, discOf, withoutDistance } from '../core/disc-clip';
import * as THREE from 'three';
import { gpuTime } from './gpu-timer';
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap, type MapGeoJSONFeature, type ExpressionSpecification } from 'maplibre-gl';
import { finestFeatures, polygonsOf, type TileTagged } from '../core/tiles';
import { overrideOf } from '../core/building-overrides';
import { clipRingToTile, mergePieces, type CutRing, type Pt } from '../core/tile-merge';
import { lightVector, ringArea, type AerialLook, type Ring } from '../core/volumes';
import { AERIAL_GLSL, AERIAL_UNIFORMS_GLSL, aerialUniforms, applyAerial, applyAerialSun, setEye } from './aerial';
import type { SunwardUniformValues } from '../core/aerial-sun';
import { drawLayer, localFrame, setLayerCamera } from './layer-camera';
import { mapRenderer, releaseMapRenderer } from './renderers';
import { PULSE_GLSL } from './pattern-glsl';
import { WINDOW_GLSL, WINDOW_UNIFORMS_GLSL } from './city-shaders';
import { FACADE_HOOKS_GLSL } from './facade-hooks';
import { REALISM_MAX_GLSL } from './realism-max-glsl';
import { REALISM_MAX, RMAX, realismMaxValues } from '../core/realism-max';
import { revealClock } from '../core/reveal';
import { partyWalls, seedOf } from './walls';
import { drawnRoof, historicBuilding, litWindowsHeight, materialIndex } from '../core/building-look';
import { FACADE_PLANTS, FACADE_REAL, ROOF_GARDEN, ROOF_SOLAR, buildingFrame, roofBlocks, roofUv, sunTint, type FacadePlantsLook, type FacadeRealLook, type RoofGardenLook, type RoofSolarLook } from '../core/facade-real';
import { sunlitAbove, type BlueHourLook } from '../core/blue-hour';
import { greenRoof } from '../core/green-roof';
import { facadeMix } from '../core/facade-mix';
import { pastelOf, pastelWins, storeyOf } from '../core/building-pastel';
import { BUILDING_DETAIL, ROOF_BOX_COLOURS, boxTriangles, corniceProfile, detailColour, insideRings, parapetOn, parapetProfile, roofClutter, sweepRing, type BuildingDetailLook } from '../core/building-detail';
import { roofPlantBuild, roofPlantShown, roofTrees, roofTreeGreen, roofUnderstorey, UNDERSTOREY } from '../core/roof-trees';
import { foliageClock, foliageLeafMap, instanceJitter, roofShrubGeometry, roofTreeGeometry, tuftGeometry, roofTreeVariant, ROOF_TREE_FRAG, ROOF_TREE_KINDS, ROOF_TREE_VERT } from './foliage-cards';
import { prefersReducedMotion } from '../core/motion';
import { animSeconds } from '../core/anim-clock';
import { nextFrame } from '../map/frame-cap';
import { eyeInPrism, polysInBox } from '../core/volume-view';
import { windowRect, type FxValues } from '../core/fx';
import { BLOOM_LAYER, BLOOM_MASK, bloomSources } from './bloom-layer';
import { windowsGain } from '../fx/lights-on';
import { bounceNow } from '../fx/bounce';
import { streetLight } from '../core/cyber-city';
import { LOAD_GLSL, loadFieldOf, type LoadField } from './traffic-load-field';
import { hueLight } from '../core/height-hue';
import { roomsNow } from '../fx/rooms';
import { SUN_SHADOW_GLSL } from '../core/sun-shadows';
import { emitFacadeWalls, facadeWallsHooks, type FacadeWall } from './facade-walls';
import { crownFor, crownParts } from '../core/landmark-crowns';
import { SIMULATOR, SIM_PALETTES, glassByHeight, aviationOn, aviationThreshold, mastHeight, railingOn, railingPosts, railingProfiles, simPalette, type SimulatorLook } from '../core/simulator-look';
import { FACADE_NUMBERS, FACADE_SHADER, FACADE_STYLES, STYLE_STEP, encodeStyle, glslColour, facadeStyle, facadeTone, type FacadeShaderLook } from '../core/facade-shader';
import { familyOfUse as buildingFamily } from '../core/building-use';
import { sunShadowField } from '../map/sun-shadows';
import { RL_GLSL, RL_UNIFORMS_GLSL, adoptRl, rlUniforms } from './realism-light-glsl';
import { registerRlCaster, setRlCsm } from './realism-light-layer';
import { FOG_HEIGHT_M, sunGate, linearOf, type RealismLight, type RealismLightLook } from '../core/realism-light';
import { groundRange, outlineSamples, seatOnSlope } from '../core/drape';
import { SLOPE_BUILDINGS_FLAG } from '../core/slope-buildings-flag';

// The small functions of the facade look after slop-newyork (MIT; js/tsl-materials.js lineAA, gridLine,
// noise2D) and his styles' trim, window glass and reflectivity (core/facade-shader.ts FACADE_STYLES). Needs hh.
const styleSwitch = (pick: (i: number) => string) => FACADE_STYLES.slice(0, -1).map((_, i) => `s < ${(i + 1.5).toFixed(1)} ? ${pick(i)} : `).join('') + pick(FACADE_STYLES.length - 1);
const FACADE_GLSL = /* glsl */ `
// A band of half width hw round 0 at c, aa the pixel's footprint: never thinner than a pixel, dimmed by as much.
float mdLine(float c, float hw, float aa) {
  aa = max(aa, 1e-4);
  float e = max(hw, aa * 0.5);
  return (1.0 - smoothstep(e - aa, e + aa, abs(c))) * min(1.0, hw / e);
}
// The same band every period (the brickwork's joints); aa the footprint of coord / period (taken by the caller,
// outside any per-building branch).
float mdGrid(float coord, float period, float hw, float aa) {
  float q = coord / period;
  return mdLine(0.5 - abs(fract(q) - 0.5), hw / period, aa);
}
float mdNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), u.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec3 mdTrim(float s) { return ${styleSwitch((i) => glslColour(FACADE_STYLES[i].trim))}; }
vec3 mdPane(float s) { return ${styleSwitch((i) => glslColour(FACADE_STYLES[i].pane))}; }
float mdReflect(float s) { return ${styleSwitch((i) => FACADE_STYLES[i].reflectivity.toFixed(2))}; }
`;
// fx.simulator (core/simulator-look.ts; decorative): a tint of its own on every window. r is the window's
// 0..1 lot: warm under uSimTint.y, cool (towards the sky) in the next uSimTint.z, dark otherwise; k the strength
// here (the look's, faded out once a window is under a few pixels). The twin of windowTint.
const SIM_GLSL = /* glsl */ `
uniform vec4 uSimTint;  // strength (0 = off), the warm share, the cool share, the fins (0..1)
uniform vec4 uSimLight; // the obstacle lights: colour x brightness (rgb), the share kept by day (a)
vec3 simPane(vec3 pane, float r, vec3 sky, float k) {
  float tone = 0.8 + 0.4 * fract(r * 17.31);
  vec3 warm = vec3(0.86, 0.62, 0.32) * tone;
  vec3 cool = mix(pane, sky, 0.55) * tone;
  vec3 dark = pane * 0.45;
  vec3 t = r < uSimTint.y ? warm : (r < uSimTint.y + uSimTint.z ? cool : dark);
  return mix(pane, t, clamp(k, 0.0, 1.0));
}
`;
const VERT = /* glsl */ `
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec3 aExtrusion;  // top (1 at the top of a wall, 0 at its foot), base, height (m)
attribute vec4 aEdge;       // facade: along the wall from its corner, the wall's length, its index, the corner pier (m; -1 party wall / roof);
                            // a roof: its panel blocks' size along and across its axis (m), that axis (radians from east), -1
attribute vec2 aRoofUv;     // facade, a roof: the point's metres in the roof's own frame (core/facade-real.ts roofFrame)
attribute vec4 aFacade;     // facade: the building's seed, the height its windows reach (m), the material (building-look.ts), the storey (m, 0 unknown)
attribute float aGreen;     // facade: 1 = a roof the pipeline counts as a possible garden
attribute float aBuilt;     // The building's year (0 none), for the reveal's clock (core/reveal.ts revealClock)
uniform float uYearNow;
uniform float uYearGate;
uniform float uOnlyDated;   // 1 = only the buildings with a year are drawn (a uniform: the geometry is built once for the story)
attribute float aMatte;     // 1 = matte, the closest detail (fx.realismMax) off on this building (fx.realFacade.onlySources); 0, also when the attribute is absent, = as before
attribute float aLitDay;    // facade: the height the DAY's openings and planters reach (m); its own attribute, aGreen stays a float (the roof solar reads it so)
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform float uLightIntensity;
uniform float uVerticalGradient;
uniform float uFacade;
varying vec3 vColor;
varying vec3 vWorld;
varying vec3 vAlbedo;
varying vec3 vNormal;
varying vec2 vUv;
varying vec4 vEdge;
varying vec4 vFacade;
varying float vGreen;
varying float vLitDay;
varying float vMatte;
varying float vH;
varying float vHeight;
void main() {
  // MapLibre's fill_extrusion.vertex.glsl, step for step.
  float colorvalue = aColor.r * 0.2126 + aColor.g * 0.7152 + aColor.b * 0.0722;
  vec3 color = aColor + vec3(0.03);
  float directional = clamp(dot(aNormal, uLightPos), 0.0, 1.0);
  directional = mix((1.0 - uLightIntensity), max((1.0 - colorvalue + uLightIntensity), 1.0), directional);
  if (aNormal.z == 0.0) {
    directional *= ((1.0 - uVerticalGradient) + (uVerticalGradient * clamp((aExtrusion.x + max(0.0, aExtrusion.y)) * pow(max(0.0, aExtrusion.z) / 150.0, 0.5), mix(0.7, 0.98, 1.0 - uLightIntensity), 1.0)));
  }
  vColor = clamp(color * directional * uLightColor, mix(vec3(0.0), vec3(0.3), 1.0 - uLightColor), vec3(1.0));
  vWorld = position;
  vAlbedo = aColor; vNormal = aNormal; vEdge = aEdge; vFacade = aFacade; vGreen = aGreen; vLitDay = aLitDay; vMatte = aMatte;
  // the height above the ground (a basement's foot below 0); uv: metres along the wall from its corner and that height
  // (the roof: the point in the roof's own frame, along its walls, for its panel rows and beds)
  vH = mix(aExtrusion.y, aExtrusion.z, aExtrusion.x);
  vHeight = aExtrusion.z;
  vUv = aNormal.z == 0.0 ? vec2(aEdge.x, vH) : aRoofUv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  if ((aBuilt > 0.0 && uYearNow < aBuilt + uYearGate) || (uOnlyDated > 0.5 && aBuilt <= 0.0)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // not built yet on the reveal's clock
}`;
const FRAG = /* glsl */ `
uniform float uOpacity;
uniform float uFacade;       // 0 = MapLibre's own look; 1 = the realistic facade
uniform vec3 uSun;           // unit, local frame (x east, y north, z up); z < 0 once set
uniform vec3 uSunColor;      // the sun's colour times its strength (0 at night)
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uGroundColor;   // the street's bounce (fx.light.hemiGround)
uniform vec3 uNightFloor;    // the city's own glow on the walls at night
uniform float uCandle; uniform float uCandleT;
uniform vec4 uHueLight;      // Rgb = the unknown height's color (raw), a = the own light
uniform float uHueBloom;     // ... and the share sent to the bloom; a building in the unknown color gets neither
uniform vec4 uStreetSpill;   // The street's light on the walls, rgb = colour x strength, a = fall-off (m)
uniform vec4 uStreetRim;     // That light as a rim on corners and top edges, rgb = colour x strength, a = width (m)
uniform float uWallsByLoad;  // The street's light takes the color of the load of the nearest simulated street
${LOAD_GLSL}
uniform float uCanyonBounce;
uniform float uAO;
uniform float uAOHeight;     // ... gone by this height (m)
uniform float uRecess;
uniform float uMaterialMix;
uniform float uRoofTone;
uniform float uDayWindows;
uniform float uContact;
uniform float uGroundFloor;  // The ground floor's height (m), 0 = the grid as before
uniform float uPlinth;       // The socle band's strength, its height (m) and colour
uniform float uPlinthH;
uniform vec3 uPlinthColor;
uniform float uWinVary;      // fx.windows.vary: the window grid per building (0 = one grid)
uniform float uCornice;      // The cornice bands' strength
uniform float uBlueAbove;    // Above this height the facade still sees the set sun; -1 = none
uniform vec3 uBlueColor;
uniform float uPlants;       // fx.facadePlants: the share of windows with a planter, 0 = none
uniform float uPlantTrail;   // its trail (m)
uniform float uPlantDensity;
uniform float uGarden;       // fx.roofGarden: the lawn's cover on the flagged roofs, 0 = none
uniform float uSolar;        // fx.roofSolar: the mean share of a flagged roof's blocks under PV rows, 0 = none
uniform float uSolarPitch;   // the rows' pitch north-south (m)
uniform float uGlassFromH;   // the tall buildings' glass from this height (m; fx.extrusion.glass.fromH), 0 = only OSM's glass
uniform float uGlassNight;   // the night's reflections in the glass (the city's glow), 0..1
uniform vec3 uNeonA;         // its two colours (magenta, cyan)
uniform vec3 uNeonB;
uniform float uBloomPass;    // 1 while the bloom pass draws: the windows' light alone, the wall black (it hides what is behind)
uniform vec2 uSunFieldLocal; // W2's shadow height field: its centre in this layer's local metres (the lookup is done in metres, not mercator, for precision)
uniform float uShadowDark;   // how much of the sun's direct light a neighbour's shadow takes
// fx.facadeShader (core/facade-shader.ts): the facade look after slop-newyork (MIT), 0 = off
uniform float uMd;
uniform float uMdBrick;
uniform float uMdSoot;
uniform float uMdBelt;       // a band course every this many storeys, 0 = none
uniform float uMdSash;
uniform float uMdAC;         // the share of the upper windows with a unit
uniform float uMdGrime;
uniform float uMdParty;
uniform float uMdRoof;
uniform float uMdMech;       // curtain walls: a louvred plant storey every this many, 0 = none
uniform float uMdTowers;     // curtain walls: dark silhouettes in the reflection, 0 = the sky alone
// fx.realismMax (core/realism-max.ts): the closest level of detail, every strength 0 = off
uniform float uRmRelief;     // the walls' relief as a perturbed normal (heights in metres times this)
uniform float uRmPlaster;    // the plaster's grain
uniform float uRmSplash;     // the splash-back band at the foot of a wall
uniform float uRmStreaks;    // the rain streaks under the sills and the eaves
${SUN_SHADOW_GLSL}
${WINDOW_UNIFORMS_GLSL}
${AERIAL_UNIFORMS_GLSL}
${RL_UNIFORMS_GLSL}
varying vec3 vColor;
varying vec3 vWorld;
varying vec3 vAlbedo;
varying vec3 vNormal;
varying vec2 vUv;
varying vec4 vEdge;
varying vec4 vFacade;
varying float vGreen;
varying float vMatte;
varying float vLitDay;
varying float vH;
varying float vHeight;
${PULSE_GLSL}
${AERIAL_GLSL}
${RL_GLSL}
// The sky along a reflected ray is the one baked sky of the
// map (the same the ambient light and the haze read); without the realism light, the layer's own two-colour gradient.
vec3 skyRefl(vec3 own, vec3 r, float roughness) { return uRl > 0.5 ? rlEnv(r, roughness) : own; }
${WINDOW_GLSL}
// 1 on a joint line every period along c, antialiased, faded to its mean as the period nears a pixel (pattern-glsl.ts).
float jointLine(float c, float period, float w) {
  float px = fwidth(c);
  float d = abs(fract(c / period + 0.5) - 0.5) * period;
  float line = 1.0 - smoothstep(w * 0.5 - px, w * 0.5 + px, d);
  float fade = clamp(period / (px * 4.0) - 0.5, 0.0, 1.0);
  return mix(w / period, line, fade);
}
float cellShow(float size, vec2 uv) { return clamp(size / (max(fwidth(uv.x), fwidth(uv.y)) * 4.0) - 0.5, 0.0, 1.0); }
// The green of a plant, varied by a hash: from a dark ivy to a lighter, yellower leaf.
vec3 leafGreen(float k) { return mix(vec3(0.13, 0.33, 0.11), vec3(0.36, 0.56, 0.19), k); }
// The foliage of a storey's planter at: a dome per 0.8 m clump above the slab, a ragged trail thinning down below it;
// t is 0 at the lowest leaf and 1 at the top, for the volume's shade (lighter on top, darker inside).
float foliage(float xm, float s, float row, float seed, float size, float density, out float t) {
  float cx = floor(xm / 0.8);
  float hc = hh(vec2(cx * 1.3, row * 7.1) + seed * 29.0);
  float rx = fract(xm / 0.8) - 0.5;
  float rise = (0.45 + 0.75 * hc) * size * (1.0 - 1.4 * rx * rx);
  float drop = (0.15 + 0.55 * hh(vec2(cx * 0.7, row * 3.3) + seed * 11.0)) * size;
  float deep = clamp(-s / max(drop, 1e-3), 0.0, 1.0);
  float ragged = step(1.0 - density + 0.6 * density * deep, hh(floor(vec2(xm, s) / 0.12) + seed));
  float inside = step(-drop, s) * step(s, rise) * (s >= 0.0 ? 1.0 : ragged);
  t = clamp((s + drop) / max(rise + drop, 1e-3), 0.0, 1.0);
  return inside;
}
${FACADE_GLSL}
${SIM_GLSL}
${REALISM_MAX_GLSL}
${FACADE_HOOKS_GLSL}
void main() {
  if (uFacade < 0.001) {
    // A known height lights a little in its own color and blooms discreetly; the unknown
    // (painted in uHueLight.rgb) stays matte and, in the bloom pass, hides what is behind it
    bool hueOn = uHueLight.a + uHueBloom > 0.0;
    bool hueLit = hueOn && any(greaterThan(abs(vAlbedo - uHueLight.rgb), vec3(0.004)));
    if (uBloomPass > 0.5 && hueOn) { gl_FragColor = vec4(hueLit ? vAlbedo * uHueBloom : vec3(0.0), 1.0); return; }
    if (uBloomPass > 0.5) discard;
    vec3 c0 = aerial(vColor + (hueLit ? vAlbedo * uHueLight.a : vec3(0.0)), vWorld);
    gl_FragColor = vec4(c0 * uOpacity, uOpacity);
    return;
  }
  bool roof = vNormal.z > 0.5;
  vec3 n = vNormal;
  float seed = vFacade.x, lit = abs(vFacade.y);
  bool candle = vFacade.y < 0.0; // An unknown height's windows, candle-faint (core/building-look.ts litWindowsHeight)
  float litDay = vLitDay;
  // The material (0..7) and, with fx.facadeShader, the building's style (1..5) ride on one attribute (encodeStyle).
  float code = floor(vFacade.z + 0.5);
  float styleN = floor(code / ${STYLE_STEP.toFixed(1)});
  int k = int(code - styleN * ${STYLE_STEP.toFixed(1)} + 0.5);
  bool md = uMd > 0.5 && styleN > 0.5;
  float mdBlock = 0.0; // where his look leaves no window (the band course, a window unit, a plant storey): no night light either
  float rmH = 0.0;     // fx.realismMax: the wall's relief here (metres out of the wall), lit below through rmBump
  float st = vFacade.w > 2.2 ? vFacade.w : uCell.y;
  float sunUp = clamp(uSun.z * 6.0, 0.0, 1.0);
  vec2 uv = vUv;
  // The first storey stretched to
  // uGroundFloor metres, the grid above shifted down by the difference (core/facade-real.ts groundFloorY); 0 = as before.
  if (uGroundFloor > 0.0 && !roof) uv.y = uv.y < uGroundFloor ? uv.y * st / uGroundFloor : uv.y - (uGroundFloor - st);
  float fwY = fwidth(vUv.y); // for the cornice bands (outside every branch)
  // The material (illustrative): the theme's colour, a discreet tint per building (no two neighbours the same plaster),
  // the material's own where OSM has it (building:material), mixed in by uMaterialMix.
  float tint = hh(vec2(seed * 53.0, 1.7)) - 0.5;
  vec3 albedo = vAlbedo * (1.0 + 0.1 * tint) * vec3(1.0 + 0.03 * tint, 1.0, 1.0 - 0.03 * tint);
  vec3 c = albedo;
  vec3 reflAdd = vec3(0.0); // the glass' reflections, added after the diffuse light (a mirror is not Lambert-lit)
  vec2 g = vec2(0.0), f = vec2(0.0); float inWin = 0.0, inside = 0.0, whole = 0.0, bayW = 1.0;
  float rowShade = 0.0; vec3 solarSky = vec3(0.0), solarSun = vec3(0.0); // fx.roofSolar: a row's shadow, the panels' sky and glint
  // Glass: OSM's building:material, or every building from uGlassFromH up (the tall ones in glass, day and night).
  bool glassy = k == 3 || (uGlassFromH > 0.0 && vHeight >= uGlassFromH);
  float dayW = smoothstep(-0.12, 0.05, uSun.z);
  float stW = fwidth(uv.y / st); // the spandrel's filter width, taken outside the branches
  bool mdMasonry = md && !glassy && !roof;
  float sN = glassy ? max(styleN, 3.0) : min(styleN, 2.0); // the style of the family the facade already is
  if (!roof) {
    // (the derivatives of his grids are taken here, outside the per-building branches: the curtain wall's cells, the
    // brickwork's courses and columns)
    float mdBays = max(floor(vEdge.y / uCell.x + 0.5), 1.0);
    vec2 gq = vec2(vEdge.x * mdBays / max(vEdge.y, 0.01), uv.y / st);
    vec2 fq = fwidth(gq);
    float mdRowC = vUv.y / ${FACADE_NUMBERS.brickH.toFixed(2)};
    float mdColC = uv.x / ${FACADE_NUMBERS.brickL.toFixed(2)} + mod(floor(mdRowC), 2.0) * 0.5;
    float mdRowFw = fwidth(mdRowC), mdColFw = fwidth(mdColC), mdUFw = fwidth(uv.x);
    if (glassy && md) {
      // The curtain wall after slop-newyork (MIT, createCurtainWallMaterial): whole bays along the wall, a
      // mullion and a spandrel per cell, each pane bowed a little so the reflection breaks, grimy glazing, a darker
      // spandrel, a louvred plant storey, a brushed coping. The glass tint is the building's colour (its style's).
      vec2 cq = fract(gq);
      vec2 cid = floor(gq) + vec2(vEdge.z * 31.0, 0.0);
      float coping = 1.0 - step(${FACADE_NUMBERS.coping.toFixed(2)}, vHeight - vUv.y);
      float wholeQ = step((floor(gq.y) + 1.0) * st, vHeight + 0.05) * step(0.0, gq.y);
      float M = ${FACADE_NUMBERS.mullion.toFixed(3)} * (1.0 + 2.0 * uSimTint.w), SP = ${FACADE_NUMBERS.spandrel.toFixed(2)}; // fx.simulator.fins widens the mullions
      float paneQ = filteredPulse(gq.x, M * 0.5, 1.0 - M * 0.5, fq.x) * filteredPulse(gq.y, SP + 0.015, 1.0 - M * 0.5, fq.y) * wholeQ * (1.0 - coping);
      float mech = uMdMech > 0.5 ? (1.0 - step(1.0, mod(floor(gq.y) + floor(seed * 97.0), uMdMech))) * step(4.0, floor(gq.y)) : 0.0;
      float showQ = clamp(1.0 / (max(fq.x, fq.y) * 4.0) - 0.5, 0.0, 1.0);
      vec3 v = normalize(uEye - vWorld);
      float bowX = ((cq.x - 0.5) * 0.11 + (hash(cid + vec2(seed, 3.7)) - 0.5) * 0.09) * showQ;
      float bowY = ((cq.y - 0.55) * 0.11 + (hash(cid + vec2(11.3, seed)) - 0.5) * 0.09) * showQ;
      vec3 nP = normalize(n + vec3(bowX, -bowX, bowY));
      vec3 r = reflect(-v, nP);
      float fres = pow(clamp(1.0 - abs(dot(v, nP)), 0.0, 1.0), 2.1);
      float elev = clamp(r.z * 0.65 + 0.38, 0.0, 1.0);
      float az = uv.x * 0.045 + r.x * 3.8 + r.y * 3.8;
      float towerH = hash(vec2(floor(az * 2.4), seed)) * 0.46 + 0.16;
      float eAA = 0.012;
      float inTower = (1.0 - smoothstep(towerH - eAA, towerH + eAA, elev)) * uMdTowers;
      vec3 env = mix(skyRefl(mix(uSkyHorizon, uSkyZenith, clamp(elev * 1.4, 0.0, 1.0)), r, 0.06), ${glslColour('#0c1420')}, inTower * 0.62);
      float sunSpec = pow(max(dot(r, uSun), 0.0), 48.0) * 1.25;
      float pooledQ = (1.0 - smoothstep(SP, SP + 0.22, cq.y)) * ${FACADE_NUMBERS.curtainPool.toFixed(2)} * showQ;
      float grimeQ = clamp(${FACADE_NUMBERS.curtainGrime.toFixed(2)} + pooledQ, 0.0, ${FACADE_NUMBERS.curtainGrimeMax.toFixed(2)}) * uMdGrime;
      vec3 frameT = mdTrim(sN);
      vec3 glazed = mix(${glslColour('#9a8b73')} * 0.35 * ${glslColour('#b6c6bf')}, albedo, grimeQ);
      // fx.simulator: each pane its own tint (warm, cool, dark)
      glazed = simPane(glazed, hh(cid + vec2(seed * 71.0 + 3.3, 17.9)), uSkyZenith, uSimTint.x * showQ);
      float reflK = clamp(fres * mdReflect(sN) + 0.18, 0.0, 1.0);
      vec3 frameBase = mix(frameT, frameT * 0.52, filteredPulse(gq.y, 0.0, SP, fq.y));
      float louver = mix(0.5, sin(vUv.y * 22.0) * 0.5 + 0.5, cellShow(0.285, uv));
      float glassM = paneQ * (1.0 - mech);
      c = mix(frameBase, glazed * (1.0 - reflK), glassM);
      c = mix(c, mix(frameT * 0.36, frameT * 0.76, louver), mech);
      c = mix(c, mix(frameT, ${glslColour('#c9ced3')}, 0.45), coping);
      reflAdd = (env * reflK + uSunColor * sunSpec) * glassM;
      mdBlock = max(mech, coping);
    } else if (glassy) {            // a curtain wall: storeys with a spandrel, mullions every 1.5 m, the sky and the city in it
      float fy = fract(uv.y / st);
      float frame = max(jointLine(uv.x, 1.5, 0.08), jointLine(uv.y, st, 0.08));
      vec2 pane = vec2(floor(uv.x / 1.5), floor(uv.y / st));
      float show = cellShow(1.5, uv);
      // Each pane bows a little (after the pillowed panes of slop-newyork, MIT): its own tilt shifts what it
      // reflects, so a curtain wall is not one flat mirror; gone once the panes are under a few pixels.
      vec3 v = normalize(uEye - vWorld);
      float tiltK = (hash(pane + 7.3) - 0.5) * 0.08 * show;
      vec3 r = normalize(reflect(-v, n) + vec3(-n.y, n.x, 0.0) * tiltK + vec3(0.0, 0.0, tiltK));
      float fres = 0.06 + 0.94 * pow(1.0 - max(dot(v, n), 0.0), 4.0);
      // By day the sky along the reflected ray and the sun's glint in it; by night the city's glow at the horizon in
      // the night's colours, dark sky upward.
      vec3 daySky = skyRefl(mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.6, r.z)), r, 0.08) + uSunColor * pow(max(dot(r, uSun), 0.0), 80.0) * 2.0;
      vec3 glow = mix(uNeonA, uNeonB, 0.5 + 0.5 * sin(atan(r.y, r.x) * 3.0 + hash(pane) * 2.0 * show));
      vec3 nightSky = mix(glow * 0.5, uSkyZenith, smoothstep(0.0, 0.5, r.z)) * uGlassNight;
      float spandrel = filteredPulse(uv.y / st, 0.0, 0.22, stW) * show; // box-filtered, no beat at a distance
      float open = (1.0 - spandrel) * (1.0 - frame);
      reflAdd = mix(nightSky, daySky, dayW) * (0.3 + 0.7 * fres) * open;
      vec3 tinted = albedo * 0.28 + vec3(0.02, 0.025, 0.035);
      c = mix(mix(tinted, albedo * 0.9, spandrel), albedo * 0.45, frame);
    } else if (mdMasonry) {         // his masonry: drawn below, once the bay grid is known
    } else if (k == 1) {            // brick: courses of 7.5 cm, stretchers of 22.5 cm, every other course offset by half
      vec3 brick = mix(albedo, vec3(0.6, 0.36, 0.28), uMaterialMix);
      float row = floor(uv.y / 0.075);
      float u = uv.x + mod(row, 2.0) * 0.1125;
      float mortar = max(jointLine(uv.y, 0.075, 0.012), jointLine(u, 0.225, 0.012));
      float tone = (hash(vec2(floor(u / 0.225), row)) - 0.5) * 0.18 * cellShow(0.075, uv);
      c = mix(brick * (1.0 + tone), brick * 1.3 + 0.08, mortar);
      rmH = -${RMAX.joint.toFixed(4)} * mortar * cellShow(0.075, uv);
    } else if (k == 2 || k == 5) { // concrete (metal too): panels 3 m by a storey, dark joints, a tone per panel
      vec3 conc = mix(albedo, vec3(0.62, 0.6, 0.57), uMaterialMix);
      float joint = max(jointLine(uv.x, 3.0, 0.05), jointLine(uv.y, st, 0.05));
      float tone = (hash(floor(uv / vec2(3.0, st))) - 0.5) * 0.08 * cellShow(3.0, uv);
      c = mix(conc * (1.0 + tone), conc * 0.6, joint);
      rmH = -${RMAX.joint.toFixed(4)} * 2.0 * joint * cellShow(3.0, uv);
    } else if (k == 4) {     // stone: blocks of 60 by 30 cm, offset, thin joints, a tone per block
      vec3 stone = mix(albedo, vec3(0.72, 0.68, 0.6), uMaterialMix);
      float row = floor(uv.y / 0.3);
      float u = uv.x + mod(row, 2.0) * 0.3;
      float joint = max(jointLine(uv.y, 0.3, 0.01), jointLine(u, 0.6, 0.01));
      float tone = (hash(vec2(floor(u / 0.6), row)) - 0.5) * 0.12 * cellShow(0.3, uv);
      c = mix(stone * (1.0 + tone), stone * 0.75, joint);
      rmH = -${RMAX.joint.toFixed(4)} * joint * cellShow(0.3, uv);
    } else {                 // plaster, wood and the unknown: a cornice line at each storey
      c = mix(c, c * 0.86, jointLine(uv.y, st, 0.1) * cellShow(st, uv));
      // fx.realismMax: the plaster's grain, a height for rmBump
      // Third-party code: see THIRD_PARTY.md.
      if (uRmPlaster > 0.0 && vMatte < 0.5) rmH = rmPlaster(vec2(uv.x, vUv.y), seed, max(mdUFw, mdRowFw * ${FACADE_NUMBERS.brickH.toFixed(2)})) * uRmPlaster;
    }
    // The openings: the window grid of the night's lights, by day a dark pane with the sky in it, its frame, the
    // sill's lit edge and the recess' shadows by the real sun. A curtain wall is glass already. fx.windows.vary: each
    // building its own grid, its storey (vFacade.w, core/building-pastel.ts storeyOf) and its bay width (+-30 % by its
    // seed), by scaling the wall's metres into the shared grid; 0 = the one grid.
    float kyW = uWinVary > 0.0 ? uCell.y / st : 1.0;
    float kxW = 1.0 + uWinVary * 0.6 * (hh(vec2(seed * 29.0, 4.3)) - 0.5);
    vec2 cell = windowGrid(vec2(uv.x * kxW, uv.y * kyW), vec4(vEdge.x * kxW, vEdge.y * kxW, vEdge.z, vEdge.w < 0.0 ? vEdge.w : vEdge.w * kxW), litDay * kyW, g, f, inWin, inside, whole, bayW);
    bayW /= kxW;
    vec2 fw = fwidth(g); // (here, outside every branch: a derivative under a non-uniform condition is undefined)
    if (glassy) { inWin = 0.0; inside = 0.0; } // a curtain wall: no opening, sill or planter of its own
    if (mdMasonry) {
      // The masonry after slop-newyork (MIT, createPreWarBuildingMaterial), on the wall's own bay grid: running
      // bond brickwork with a tone per brick, soot streaks, a stone band course every uMdBelt storeys, the ground
      // floor's fascia, the coping, sills with their lit top and the shadow under them, the lintel's and the jamb's
      // shade in the opening, double-hung sashes, a unit on a share of the windows, grimy glazing; a party wall in
      // common brick with patches of parging. The numbers are his (core/facade-shader.ts FACADE_NUMBERS).
      float tone = hh(vec2(seed * 53.0, 1.7));
      float partyW = step(vEdge.w, -0.5), front = 1.0 - partyW;
      float coping = 1.0 - step(${FACADE_NUMBERS.coping.toFixed(2)}, vHeight - vUv.y);
      float ground = step(0.0, g.y) * (1.0 - step(1.0, g.y)) * front;
      float every = max(uMdBelt, 1.0), beltOn = step(0.5, uMdBelt) * front;
      float beltFloor = step(every - 1.0, mod(floor(g.y), every)) * beltOn;
      float phase = fract(g.y / every);
      float isCornice = max(filteredPulse(g.y / every, ${FACADE_NUMBERS.belt[0].toFixed(2)}, 1.0, fw.y / every) * beltOn, ground * filteredPulse(g.y, ${FACADE_NUMBERS.belt[0].toFixed(2)}, 1.0, fw.y));
      float BH = ${FACADE_NUMBERS.brickH.toFixed(2)}, BL = ${FACADE_NUMBERS.brickL.toFixed(2)};
      float row = floor(mdRowC), colC = mdColC, uFw = mdUFw;
      float patchN = smoothstep(0.6, 0.76, mdNoise(vec2(uv.x * 0.11, vUv.y * 0.07) + tone * 37.0));
      float parged = partyW * max(step(0.74, fract(tone * 3.7)), patchN * 0.85) * uMdParty;
      float mortar = max(mdGrid(colC * BL, BL, ${FACADE_NUMBERS.mortar.toFixed(3)}, mdColFw), mdGrid(vUv.y, BH, ${FACADE_NUMBERS.mortar.toFixed(3)}, mdRowFw)) * (1.0 - parged) * (1.0 - coping) * uMdBrick;
      float brickVar = (1.0 - smoothstep(0.5, 1.0, max(uFw / BL, mdRowFw))) * uMdBrick;
      vec2 bc = vec2(floor(colC), row);
      float brickRnd = (hh(bc + vec2(seed * 97.0, 5.3)) - 0.5) * brickVar;
      float warm = (hh(bc + vec2(17.1, seed * 97.0)) - 0.5) * ${FACADE_NUMBERS.brickWarm.toFixed(2)} * brickVar;
      float streak = mix(0.5, mdNoise(vec2(uv.x * 1.4 + seed * 61.0, vUv.y * 0.05)), 1.0 - smoothstep(0.5, 1.0, uFw * 1.4));
      float soot = smoothstep(0.25, 0.78, streak) * (1.0 - smoothstep(0.0, ${FACADE_NUMBERS.sootGone.toFixed(1)}, vUv.y)) * ${FACADE_NUMBERS.soot.toFixed(2)} * uMdSoot;
      vec3 backBrick = mix(mix(${glslColour('#6c3d30')}, ${glslColour('#8a503e')}, fract(tone * 7.31)), mix(${glslColour('#9a8669')}, ${glslColour('#b09a7a')}, fract(tone * 5.17)), step(0.58, tone));
      vec3 wallTint = mix(albedo, mix(backBrick, ${glslColour('#8f8b84')}, parged), partyW * uMdParty);
      float trimMix = max(isCornice * ${FACADE_NUMBERS.beltTrim.toFixed(2)} + ground * ${FACADE_NUMBERS.fasciaTrim.toFixed(2)}, coping * ${FACADE_NUMBERS.copingTrim.toFixed(2)});
      vec3 masonry = mix(wallTint, mdTrim(sN), trimMix) * (1.0 + brickRnd * ${FACADE_NUMBERS.brickTone.toFixed(2)}) * vec3(1.0 + warm, 1.0, 1.0 - warm);
      vec3 wall = mix(masonry, masonry * ${FACADE_NUMBERS.mortarDark.toFixed(2)}, mortar);
      float open = inside * whole * step(0.5, uDayWindows);
      float notGround = 1.0 - ground;
      float cx = 0.5 * (uWin.x + uWin.y), wy = uWin.w - uWin.z;
      float sillSpan = filteredPulse(g.x, uWin.x - ${FACADE_NUMBERS.sillOut.toFixed(3)}, uWin.y + ${FACADE_NUMBERS.sillOut.toFixed(3)}, fw.x) * open * (1.0 - beltFloor);
      float sillTop = filteredPulse(g.y, uWin.z - ${FACADE_NUMBERS.sillTop.toFixed(3)}, uWin.z, fw.y) * sillSpan;
      float sillUnder = filteredPulse(g.y, uWin.z - ${FACADE_NUMBERS.sillUnder.toFixed(3)}, uWin.z - ${FACADE_NUMBERS.sillTop.toFixed(3)}, fw.y) * sillSpan;
      float acRand = hh(cell + vec2(seed * 130.0 + 7.1, 91.7));
      float hasAC = step(1.0 - uMdAC, acRand) * step(0.001, uMdAC) * notGround * open * (1.0 - beltFloor);
      float AH = ${FACADE_NUMBERS.acHalf.toFixed(2)}, AT = ${FACADE_NUMBERS.acHeight.toFixed(2)};
      float inAC = filteredPulse(g.x, cx - AH, cx + AH, fw.x) * filteredPulse(g.y, uWin.z, uWin.z + AT, fw.y) * hasAC;
      vec2 acUV = clamp(vec2((f.x - (cx - AH)) / (2.0 * AH), (f.y - uWin.z) / AT), 0.0, 1.0);
      float grille = smoothstep(0.08, 0.16, acUV.x) * (1.0 - smoothstep(0.84, 0.92, acUV.x)) * smoothstep(0.14, 0.22, acUV.y) * (1.0 - smoothstep(0.84, 0.92, acUV.y));
      float slats = mix(0.5, fract(acUV.y * 6.0), clamp(AT / 6.0 / (fw.y * 4.0) - 0.5, 0.0, 1.0));
      vec3 acCol = mix(${glslColour('#f0eee8')}, ${glslColour('#cac6bc')}, fract(acRand * 7.3)) * mix(1.0, mix(0.38, 0.75, slats), grille);
      float acUnder = filteredPulse(g.x, cx - AH - 0.02, cx + AH + 0.02, fw.x) * filteredPulse(g.y, uWin.z - 0.09, uWin.z, fw.y) * hasAC * ${FACADE_NUMBERS.acShadow.toFixed(2)};
      float cornShadow = smoothstep(0.76, ${FACADE_NUMBERS.belt[0].toFixed(2)}, phase) * ${FACADE_NUMBERS.beltShadow.toFixed(2)} * beltOn;
      vec3 weathered = mix(wall, ${glslColour(FACADE_NUMBERS.sootColour)}, soot) * (1.0 - cornShadow) * (1.0 - sillUnder * ${FACADE_NUMBERS.sillShade.toFixed(2)}) * (1.0 - acUnder) + uSunColor * sillTop * ${FACADE_NUMBERS.sillLit.toFixed(2)};
      float winShow = clamp(1.0 / (max(fw.x, fw.y) * 4.0) - 0.5, 0.0, 1.0);
      float sashY = mdLine(f.y - (uWin.z + wy * ${((FACADE_NUMBERS.sashY - (1 - FACADE_NUMBERS.windowRatio[1]) / 2) / FACADE_NUMBERS.windowRatio[1]).toFixed(4)}), ${FACADE_NUMBERS.sashYHalf.toFixed(3)}, fw.y) * notGround;
      float sashX = mdLine(f.x - cx, ${FACADE_NUMBERS.sashXHalf.toFixed(3)}, fw.x) * notGround * ${FACADE_NUMBERS.sashXGain.toFixed(2)};
      float sash = max(sashY, sashX) * uMdSash;
      vec2 winUV = clamp((f - uWin.xz) / max(uWin.yw - uWin.xz, vec2(0.01)), 0.0, 1.0);
      float lintel = smoothstep(uWin.w - ${FACADE_NUMBERS.lintel.toFixed(2)}, uWin.w, f.y) * ${FACADE_NUMBERS.lintelShade.toFixed(2)};
      float jamb = (1.0 - smoothstep(uWin.x, uWin.x + ${FACADE_NUMBERS.jamb.toFixed(2)}, f.x)) * ${FACADE_NUMBERS.jambShade.toFixed(2)};
      float recessShade = 1.0 - mix(0.1, max(lintel, jamb), winShow); // its mean over the pane once a bay is a few pixels
      float pooled = (1.0 - smoothstep(0.0, 0.32, winUV.y)) * ${FACADE_NUMBERS.grimePool.toFixed(2)} * winShow;
      float grime = clamp(${FACADE_NUMBERS.grime.toFixed(2)} + soot * ${FACADE_NUMBERS.grimeSoot.toFixed(2)} + pooled, 0.0, ${FACADE_NUMBERS.grimeMax.toFixed(2)}) * uMdGrime;
      vec3 vw = normalize(uEye - vWorld);
      vec3 rw = reflect(-vw, n);
      float ndv = clamp(abs(dot(vw, n)), 0.0, 1.0);
      float fres = pow(1.0 - ndv, 2.0);
      vec3 glassBase = mix(${glslColour('#9a8b73')} * 0.35 * ${glslColour('#b6c6bf')}, mdPane(sN), grime);
      vec3 glassCol = mix(glassBase, uSkyHorizon, fres * 0.52 + 0.08) * recessShade;
      // fx.simulator: each window its own tint (warm, cool, dark)
      glassCol = simPane(glassCol, hh(cell + vec2(seed * 71.0 + 3.3, 17.9)), uSkyZenith, uSimTint.x * winShow);
      float winOpen = inWin * (1.0 - isCornice) * step(0.5, uDayWindows);
      float glassM = winOpen * (1.0 - sash) * (1.0 - inAC);
      c = mix(weathered, masonry * ${FACADE_NUMBERS.frame.toFixed(2)} * recessShade, winOpen * sash);
      c = mix(c, glassCol, glassM);
      c = mix(c, acCol, inAC);
      // the smooth pane's own mirror of the sky and the sun's glint, weaker the grimier (his roughness 0.14 + the pooled dirt)
      vec3 skyR = skyRefl(mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.6, rw.z)), rw, 0.08) + uSunColor * pow(max(dot(rw, uSun), 0.0), 60.0) * 1.5;
      reflAdd += skyR * (0.04 + 0.96 * pow(1.0 - ndv, 5.0)) * (1.0 - 0.6 * grime) * glassM * dayW * recessShade;
      mdBlock = max(isCornice, inAC);
      // fx.realismMax: his relief (after slop-newyork, MIT, the masonry's normalNode): domed bricks, the sill's
      // and the band course's ledges, the coping, the window unit's louvres; heights in metres, lit through rmBump.
      if (uRmRelief > 0.0 && vMatte < 0.5) {
        float footprint = max(uFw, mdRowFw * BH);
        float distU = (0.5 - abs(fract(colC) - 0.5)) * BL, distV = (0.5 - abs(fract(mdRowC) - 0.5)) * BH;
        float dome = smoothstep(0.0, ${RMAX.brickEdge.toFixed(3)}, distU) * smoothstep(0.0, ${RMAX.brickEdge.toFixed(3)}, distV) * ${RMAX.brickDome.toFixed(4)} * (1.0 - smoothstep(${RMAX.brickGone[0].toFixed(3)}, ${RMAX.brickGone[1].toFixed(3)}, footprint)) * uMdBrick * (1.0 - parged);
        float wallH = dome * (1.0 - coping) + sillTop * ${RMAX.sill.toFixed(3)} + isCornice * ${RMAX.belt.toFixed(3)} + coping * ${RMAX.coping.toFixed(3)};
        float louvre = fract(acUV.y * 6.0) * ${RMAX.louver.toFixed(3)} * (1.0 - smoothstep(${RMAX.louverGone[0].toFixed(3)}, ${RMAX.louverGone[1].toFixed(3)}, footprint));
        rmH = mix(wallH, louvre * inAC, winOpen);
      }
    }
    if (!mdMasonry && uDayWindows > 0.5 && inWin > 0.001) {
      // W1c (flat dark boxes against the sun): the pane is a dark glass whose sky is a
      // REFLECTION along the reflected ray, added after the diffuse light (reflAdd), so a shaded facade still shows its
      // windows catching the bright sky behind the camera, as a building does at golden hour.
      vec3 pane = albedo * 0.16 + vec3(0.01, 0.012, 0.016);
      vec3 vw = normalize(uEye - vWorld);
      vec3 rw = reflect(-vw, n);
      float fresW = 0.25 + 0.75 * pow(1.0 - max(dot(vw, n), 0.0), 4.0);
      vec3 skyW = skyRefl(mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.6, rw.z)), rw, 0.08) + uSunColor * pow(max(dot(rw, uSun), 0.0), 60.0) * 1.5;
      // the recess: the lintel's shadow down from the top of the opening by the sun's height, the jamb's across it
      // by the sun's side, only where the sun reaches the wall
      vec2 tg = vec2(-n.y, n.x);                    // along the wall, to the left seen from outside
      float facing = step(0.0, dot(n.xy, uSun.xy)) * sunUp;
      float down = uRecess * clamp(uSun.z, 0.0, 1.0) * 1.6 / uCell.y;
      float side = dot(uSun.xy, tg);
      float across = uRecess * abs(side) * 1.6 / bayW;
      float lintel = 1.0 - smoothstep(0.0, max(down, 0.02), uWin.w - f.y);
      float jamb = side > 0.0 ? 1.0 - smoothstep(0.0, max(across, 0.02), f.x - uWin.x) : 1.0 - smoothstep(0.0, max(across, 0.02), uWin.y - f.x);
      // Lintel and jamb read f (the place in the cell) unfiltered, so at a distance the sampling beat against the bays
      // drew wavy vertical stripes over a whole tall facade. Faded to their mean (the share of the pane they shade)
      // once a bay nears a few pixels: the recess' distance fade.
      float recessShow = clamp(1.0 / (max(fw.x, fw.y) * 4.0) - 0.5, 0.0, 1.0);
      float recessMean = clamp(max(down / max(uWin.w - uWin.z, 0.05), across / max(uWin.y - uWin.x, 0.05)), 0.0, 1.0);
      float recessK = mix(recessMean, max(lintel, jamb), recessShow);
      pane *= 1.0 - 0.6 * recessK * facing;
      // the frame: the pane inset by 6 cm in the opening
      float inner = filteredPulse(g.x, uWin.x + 0.06 / bayW, uWin.y - 0.06 / bayW, fw.x) * filteredPulse(g.y, uWin.z + 0.06 / uCell.y, uWin.w - 0.06 / uCell.y, fw.y);
      vec3 opening = mix(albedo * 0.92, pane, inner);
      c = mix(c, opening, inWin);
      reflAdd += skyW * fresW * inner * inWin * dayW * (1.0 - 0.5 * recessK * facing);
    }
    if (!mdMasonry && uDayWindows > 0.5) {
      // the sill: a 6 cm lit edge under the opening (the sun on its top face)
      float sill = filteredPulse(g.x, uWin.x - 0.03, uWin.y + 0.03, fw.x) * filteredPulse(g.y, uWin.z - 0.06 / uCell.y, uWin.z, fw.y) * whole * inside;
      c = mix(c, albedo * (1.0 + 0.25 * sunUp), sill);
    }
    // A socle band at the foot of the wall and light cornice bands at the top of the ground floor and
    // under the roof, neither on a curtain wall; both 0 by default (nothing changes until a look asks).
    if (!glassy && uPlinth > 0.0) {
      float pl = 1.0 - smoothstep(uPlinthH - 0.05, uPlinthH + 0.05, vUv.y);
      c = mix(c, uPlinthColor * (0.9 + 0.2 * hh(vec2(seed * 3.0, 9.0))), uPlinth * pl);
    }
    if (!glassy && uCornice > 0.0) {
      float gf = uGroundFloor > 0.0 ? uGroundFloor : st;
      float band = filteredPulse(vUv.y, gf - 0.3, gf, fwY) + filteredPulse(vUv.y, vHeight - 0.45, vHeight - 0.1, fwY);
      c = mix(c, albedo * 1.08, clamp(band, 0.0, 1.0) * uCornice);
    }
    // Plants on the storeys:
    // a planter along the slab of each storey on a share of the bays (from the first floor up), foliage rising above
    // it in clumps and trailing below, lighter on top and darker inside, its shadow on the wall under it; varied
    // greens. An albedo: lit by the same sun, sky and shadows as the wall, so it reads at night too.
    float fine = cellShow(0.12, uv);
    if (uPlants > 0.001) {
      float cellH = uCell.y;
      float s0 = f.y * cellH;                       // metres above this storey's slab
      float row0 = cell.y, row1 = cell.y + 1.0;
      float on0 = step(hh(vec2(cell.x, row0) * 2.3 + seed * 17.0 + 11.0), uPlants) * step(0.5, row0) * step((row0 + 0.25) * cellH, litDay);
      float on1 = step(hh(vec2(cell.x, row1) * 2.3 + seed * 17.0 + 11.0), uPlants) * step((row1 + 0.25) * cellH, litDay);
      float t0, t1;
      float m0 = on0 * foliage(uv.x, s0, row0, seed, uPlantTrail, uPlantDensity, t0);
      float m1 = on1 * foliage(uv.x, s0 - cellH, row1, seed, uPlantTrail, uPlantDensity, t1);
      float leaf = max(m0, m1) * inside * fine;
      float t = m0 > 0.5 ? t0 : t1;
      vec3 hue = leafGreen(hh(vec2(floor(uv.x / 0.8), cell.y + step(m0, 0.5)) + seed * 5.0));
      vec3 green = hue * (0.55 + 0.6 * t) * (0.85 + 0.3 * hh(floor(uv / 0.12) * 1.7 + seed));
      // the planter's shadow on the wall just under it, where no leaf covers the wall
      float underShade = on1 * inside * (1.0 - m1) * smoothstep(-1.6, -0.3, s0 - cellH) * step(s0 - cellH, 0.0);
      c = mix(c * (1.0 - 0.45 * underShade * (0.4 + 0.6 * sunUp)), green, leaf);
    }
    // fx.realismMax: the weather on a wall that is not glass. The splash-back at its foot and, on the plastered walls,
    // the rain streaks under the sills and down from the eaves; then the relief's fade with the distance.
    // Third-party code: see THIRD_PARTY.md.
    if (uRmSplash > 0.0 && vMatte < 0.5 && !glassy) c = rmSplashColour(c, rmSplash(uv.x, vUv.y, seed), uRmSplash);
    if (uRmStreaks > 0.0 && vMatte < 0.5 && !glassy && !mdMasonry) {
      float sShow = 1.0 - smoothstep(0.5, 1.0, mdUFw * 7.0);
      float stN = mix(0.5, rmNoise(vec2(uv.x * 7.0 + seed * 61.0, vUv.y * 0.12)), sShow);
      float fromTop = 1.0 - smoothstep(0.0, ${RMAX.streakTop.toFixed(1)}, vHeight - vUv.y);
      float underSill = filteredPulse(g.x, uWin.x, uWin.y, fw.x) * step(f.y, uWin.z) * (1.0 - smoothstep(0.0, ${RMAX.streakSill.toFixed(1)}, (uWin.z - f.y) * uCell.y)) * whole * inside;
      float streak = smoothstep(0.45, 0.85, stN) * max(fromTop, underSill);
      c *= 1.0 - streak * ${RMAX.streakDark.toFixed(2)} * uRmStreaks;
    }
    rmH *= rmReliefFade(length(uEye - vWorld), max(fw.x, fw.y));
  } else {
    // A flat roof: the wall's colour towards a membrane grey, a tone per building; the garden on the flagged roofs.
    c = mix(albedo, vec3(0.42, 0.4, 0.38), uRoofTone) * (0.92 + 0.16 * hh(vec2(seed * 7.0, 2.0)));
    // his roofs (after slop-newyork, MIT): the trim's dark tone under a slow noise; a glass tower's a dark grey
    if (md) { float rn = mdNoise(vWorld.xy * 0.35); vec3 tr = mdTrim(sN); c = mix(c, glassy ? mix(${glslColour('#202429')}, ${glslColour('#3b4149')}, rn) : mix(tr * 0.42, tr * 0.62, rn), uMdRoof); }
    float beds2 = cellShow(2.5, uv);
    // Rooftop solar: on the SAME flagged roofs, ~12 m blocks picked by a hash per
    // building (a 0.6 m walkway at their edges) carry rows of modules, the rest of the roof is the garden's: the two
    // never overlap. Each row: 1.55 m of glass seen from above (a ~1.7 m module tilted 25 degrees), silver frames every
    // 1.05 m, the gap behind it in the row's own shadow after the real sun. The derivatives (jointLine, cellShow) are
    // taken here, outside any per-fragment branch.
    // The grid is the ROOF's (the rows ran along the map's axes, across the walls): uv is the point
    // in the frame of the footprint's minimum-area rectangle, from its corner (aRoofUv); the rows run along its axis
    // (folded within 45 degrees of east, so they still face about south), the blocks fill it in whole numbers, so the
    // walkway follows the roof's edges and the rows are parallel and perpendicular to the walls.
    float solarBlock = 0.0;
    vec2 blk = max(vEdge.xy, vec2(1.0));
    vec2 roofAxis = vec2(cos(vEdge.z), sin(vEdge.z)), roofAcross = vec2(-roofAxis.y, roofAxis.x);
    vec2 sq = uv;
    float walk = max(jointLine(sq.x, blk.x, 1.2), jointLine(sq.y, blk.y, 1.2));
    float pitch = max(uSolarPitch, 1.8), depth = 1.55;
    float gapW = pitch - depth;
    vec2 rq = sq - vec2(0.6);  // the rows and module columns start past the walkway at the roof's edge
    float gap = jointLine(rq.y - (depth + 0.5 * gapW), pitch, gapW);
    float rimY = max(jointLine(rq.y, pitch, 0.05), jointLine(rq.y - depth, pitch, 0.05));
    float rimX = jointLine(rq.x, 1.05, 0.05);
    float cells = max(jointLine(rq.x, 1.05 / 6.0, 0.012), jointLine(rq.y, depth / 10.0, 0.012));
    float rowShow = cellShow(pitch, uv);
    if (uSolar > 0.001 && vGreen > 0.5) {
      float share = clamp(uSolar * (0.8 + 0.4 * hh(vec2(seed * 13.0, 5.9))), 0.0, 1.0);
      solarBlock = step(hh(floor(sq / blk) * 1.7 + seed * 5.3), share);
      float field = solarBlock * (1.0 - walk);
      float panel = field * (1.0 - gap);
      float rim = max(rimY, rimX);
      float mtone = (hh(vec2(floor(rq.x / 1.05), floor(rq.y / pitch)) + seed * 2.3) - 0.5) * 0.25;
      vec3 glassC = vec3(0.022, 0.032, 0.068) * (1.0 + mtone) + vec3(0.03, 0.035, 0.05) * cells;
      c = mix(c, mix(glassC, vec3(0.62, 0.64, 0.67), rim), panel);
      // the row's shadow on the membrane behind it: the top edge ~0.72 m up, its shadow's length across the rows
      float ry = fract(rq.y / pitch) * pitch - depth;
      float reach = 0.72 * max(-dot(uSun.xy, roofAcross), 0.0) / max(uSun.z, 0.05);
      rowShade = field * gap * step(0.0, ry) * step(ry, reach) * rowShow * sunUp;
      // The glass: the sky along the reflection off a module tilted 25 degrees to the roof's south side, the sun's
      // glint in it, a Fresnel weight; the glint is shaded by W2's field below.
      vec3 np = vec3(-roofAcross * 0.4226, 0.9063);
      vec3 v = normalize(uEye - vWorld);
      vec3 r = reflect(-v, np);
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(v, np), 0.0), 5.0);
      float glass = panel * (1.0 - rim);
      solarSky = mix(uSkyZenith * 0.12, skyRefl(mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.6, r.z)), r, 0.08), dayW) * (0.15 + 0.85 * fres) * glass;
      solarSun = uSunColor * (pow(max(dot(r, uSun), 0.0), 300.0) * 6.0 + pow(max(dot(r, uSun), 0.0), 24.0) * 0.25) * (0.3 + 0.7 * fres) * glass;
    }
    if (uGarden > 0.001 && vGreen > 0.5) {
      // the lawn and its beds: a 2.5 m hash for the beds, a 0.3 m one for the grass:
      // the whole roof off the solar blocks is green, no membrane left between the panels (core/roof-trees.ts gardenAt)
      float beds = hh(floor(uv / 2.5) + seed * 3.0);
      float grass = 0.92 + 0.16 * hh(floor(uv / 0.3) * 1.3 + seed);
      vec3 lawn = mix(vec3(0.50, 0.75, 0.36), vec3(0.68, 0.86, 0.42), beds) * grass; // A light fresh green (#5fa84a .. #9ccf5a and lighter: the carpet under the trees)
      float cover = beds2 * (1.0 - solarBlock); // the solar blocks are not the garden's
      c = mix(c, lawn, cover);
    }
  }
  // The light: the real sun (its colour and strength by its altitude), a sky and ground hemisphere, the canyon's
  // occlusion from the height and its warm bounce, the contact shadow at the foot, the city's own glow at night, the
  // blue hour on the tops. fx.realismMax: the relief's normal lights the wall (the geometry's own keeps the shadow
  // lookup and the glass)
  vec3 nL = n;
  if (uRmRelief > 0.0) nL = rmBump(n, vWorld, roof ? 0.0 : rmH * uRmRelief);
  float ndl = max(0.0, dot(nL, uSun));
  // The real sun's shadows of the neighbours (W2, map/sun-shadows.ts): the field holds the shadow ray's height over
  // the ground; a point below it is in shadow. Sampled 0.75 m outside the wall, so a building never shades itself.
  // The Sun's two shadow cascades where they cover the point (rlShadow, after
  // slop-newyork, MIT), the height field elsewhere and without them
  float shade = rlShadow(vWorld, n, sunShadow(vec2(vWorld.x - uSunFieldLocal.x, uSunFieldLocal.y - vWorld.y), vH, n));
  vec3 direct = uSunColor * ndl * 0.65 * mix(1.0 - uShadowDark, 1.0, shade) * (1.0 - uShadowDark * rowShade);
  reflAdd += solarSky + solarSun * shade;
  // The fill on a shaded face is the sky's (a wall sees the horizon's half of it, a roof the zenith), with a smaller
  // share of the ground's bounce, itself brighter while the sun lights the street; a facade against the sun at
  // golden hour read as a dark brown box before (the ground's brown at half weight, the whole scaled down).
  vec3 skyAmb = mix(uSkyHorizon, uSkyZenith, 0.3 + 0.7 * n.z);
  vec3 ground = uGroundColor * (0.5 + 0.6 * sunUp) * max(uSunColor, vec3(0.5));
  vec3 amb = mix(ground, skyAmb, 0.65 + 0.35 * n.z);
  if (uRmRelief > 0.0) amb = mix(ground, mix(uSkyHorizon, uSkyZenith, clamp(0.3 + 0.7 * nL.z, 0.0, 1.0)), clamp(0.65 + 0.35 * nL.z, 0.0, 1.0));
  float y = roof ? 1e3 : uv.y;
  float ao = mix(1.0 - uAO, 1.0, smoothstep(0.0, uAOHeight, y));
  float band = smoothstep(0.0, 14.0, y) * (1.0 - smoothstep(22.0, 75.0, y));
  vec3 bounceCanyon = uCanyonBounce * band * (1.0 - ndl) * sunUp * vec3(0.91, 0.61, 0.41) * max(uSunColor, vec3(0.0));
  vec3 night = uNightFloor * (1.0 - sunUp) * mix(1.0, 1.6, exp(-y / 12.0));
  vec3 lightSum = direct + amb * ao + bounceCanyon + night * ao;
  // His Sun, hemisphere (a sky tint over a warm ground
  // bounce, not the zenith's blue alone on a roof) and baked sky in place of the sum above; the canyon's bounce, the
  // night's own glow and the contact shadow stay
  if (uRl > 0.5) lightSum = rlLight(nL, ndl, mix(1.0 - uShadowDark, 1.0, shade) * (1.0 - uShadowDark * rowShade), ao) + bounceCanyon + night * ao;
  vec3 col = c * lightSum;
  col *= mix(1.0 - uContact, 1.0, smoothstep(0.0, 2.5, y));
  if (uBlueAbove >= 0.0 && !roof) {
    float face = max(0.0, dot(n.xy, normalize(uSun.xy + vec2(1e-5))));
    col += c * uBlueColor * face * step(uBlueAbove, uv.y) * 0.8;
  }
  col += reflAdd;
  if (roof) col = roofGarden(col, vWorld, seed, sunUp);
  else col = facadeGreen(col, uv, floor(g), f, seed, vWorld);
  // The lit windows at night (city-shaders.ts WINDOW_GLSL): over the wall, with the street's bounce at its foot.
  vec3 glow = vec3(0.0);
  if (!roof && uNight > 0.01) {
    float bounce;
    vec4 w = windowLight(uv, seed, lit, vEdge, vWorld, bounce) * (1.0 - mdBlock);
    // Candlelight on the buildings without a known height: warm (#ffb46a), ~18 % of the others' light,
    // no halo into the bloom, a slow +-5 % flicker per window (still under reduced motion)
    // the window's own rectangle (windowGrid's box-filtered mask), so a candle window is a clear rectangle, not a soft spot
    if (candle) { vec2 cg, cf; float cin, cins, cwh, cbw; windowGrid(uv, vEdge, lit, cg, cf, cin, cins, cwh, cbw); float fl = 1.0 + 0.05 * sin(uCandleT * 1.3 + hh(floor(uv / uCell) + seed * 11.0) * 6.2832); float a = min(1.0, w.a * 4.0) * cin * uCandle * fl; w = vec4(vec3(1.0, 0.706, 0.416) * a, a); }
    w.rgb *= uRlGlow; // fx.realismLight: his interiorGlow by the hour (1 without it)
    col = col * (1.0 - w.a) + w.rgb + uBounceColor * bounce * 0.5;
    glow = w.rgb;
  }
  // fx.simulator: an obstacle light (its box is flagged by aGreen = -1): its own red, whole at night, faint by day
  if (vGreen < -0.5) { col = uSimLight.rgb * mix(1.0, uSimLight.a, sunUp); glow = col * (1.0 - sunUp); }
  // The neon streets' light on the walls at night,
  // the cheap version: a tint by the height over the street (not by the distance to the nearest ribbon), and a rim
  // on the corners and the top edge, brighter at a grazing view and nearer the street. Faded out with the Sun.
  if (!roof && uStreetSpill.r + uStreetSpill.g + uStreetSpill.b + uStreetRim.r + uStreetRim.g + uStreetRim.b > 0.0) {
    float nightK = 1.0 - sunUp, low = exp(-max(uv.y, 0.0) / max(0.5, uStreetSpill.a));
    // By the load, the strengths times the ramp's color of the street nearest this wall (none where the scenario says
    // nothing)
    vec3 sLight = uStreetSpill.rgb, rLight = uStreetRim.rgb;
    if (uWallsByLoad > 0.5) { vec4 ll = loadLight(vWorld.xy); sLight *= ll.rgb * ll.a; rLight *= ll.rgb * ll.a; }
    col += c * sLight * low * nightK;
    float corner = min(vEdge.x, vEdge.y - vEdge.x);
    float edge = max(1.0 - smoothstep(0.0, uStreetRim.a, corner), 0.6 * (1.0 - smoothstep(0.0, uStreetRim.a, vHeight - uv.y)));
    float grazing = 1.0 - abs(dot(n, normalize(uEye - vWorld)));
    col += rLight * edge * (0.35 + 0.65 * grazing * grazing) * mix(0.4, 1.0, exp(-max(uv.y, 0.0) / max(0.5, uStreetSpill.a * 2.0))) * nightK;
  }
  float haze = aerialMix(vWorld);
  if (uBloomPass > 0.5) { gl_FragColor = vec4(glow * (1.0 - haze), 1.0); return; }
  col = mix(col, uRl > 0.5 ? aerialTint(rlHaze(normalize(vWorld - uEye)), vWorld) : aerialColor(vWorld), haze);
  col = mix(vColor, min(col, vec3(1.0)), uFacade);
  gl_FragColor = vec4(col * uOpacity, uOpacity);
}`;

type Spec = typeof import('@maplibre/maplibre-gl-style-spec');
// The roof trees: foliage-cards.ts, a short trunk under crossed ez-tree leaf cards, three variants by
// the tree's seed, a near and a far level of detail, the sway on the clip's clock; shaders ROOF_TREE_VERT / FRAG.
const ROOF_TREE_FAR_ZOOM = 1; // the far cards under treesFromZoom + 1, the near ones above

type Evaluated = { color: { r: number; g: number; b: number }; height: number; base: number };
// fx.simulator: the railings' and the masts' dark metal (raw sRGB values, as the walls' colours)
const RAIL_COLOUR = { r: 0.23, g: 0.25, b: 0.27 };

export class VolumesLayer implements CustomLayerInterface {
  readonly id = 'three:volumes';
  readonly type = 'custom' as const;
  readonly renderingMode = '3d' as const;
  private map?: MLMap;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private mesh?: THREE.Mesh;
  private origin = new THREE.Matrix4();
  private uniforms = {
    uLightPos: { value: new THREE.Vector3(0, 0, 1) }, uLightColor: { value: new THREE.Color('#ffffff') }, uLightIntensity: { value: 0.5 }, uVerticalGradient: { value: 1 },
    uOpacity: { value: 1 }, ...aerialUniforms(), ...rlUniforms(),
    // The realistic facade (core/facade-real.ts).
    uFacade: { value: 0 }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uSunColor: { value: new THREE.Color(1, 0.97, 0.92) },
    uSkyHorizon: { value: new THREE.Color(0.56, 0.64, 0.78) }, uSkyZenith: { value: new THREE.Color(0.24, 0.35, 0.47) }, uGroundColor: { value: new THREE.Color('#6b5a44') },
    uNightFloor: { value: new THREE.Color(0, 0, 0) }, uStreetSpill: { value: new THREE.Vector4(0, 0, 0, 6) }, uHueLight: { value: new THREE.Vector4(0, 0, 0, 0) }, uHueBloom: { value: 0 }, uStreetRim: { value: new THREE.Vector4(0, 0, 0, 0.6) }, uWallsByLoad: { value: 0 }, uLoadMap: { value: null as THREE.Texture | null }, uLoadTex: { value: null as THREE.Texture | null }, uLoadBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLoadDim: { value: new THREE.Vector2(1, 1) }, uLoadCols: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uLoadOn: { value: 0 }, uCanyonBounce: { value: 0.2 }, uAO: { value: 0.45 }, uAOHeight: { value: 35 }, uRecess: { value: 0.18 },
    uMaterialMix: { value: 0.6 }, uRoofTone: { value: 0.3 }, uDayWindows: { value: 1 }, uContact: { value: 0.3 }, uGroundFloor: { value: 0 }, uPlinth: { value: 0 }, uPlinthH: { value: 0.9 }, uPlinthColor: { value: new THREE.Color('#6e665c') }, uCornice: { value: 0 }, uBlueAbove: { value: -1 }, uBlueColor: { value: new THREE.Color('#e8a865') },
    uPlants: { value: 0 }, uPlantTrail: { value: 1.1 }, uPlantDensity: { value: 0.9 }, uGarden: { value: 0 }, uSolar: { value: 0 }, uSolarPitch: { value: 2.4 }, uBloomPass: { value: 0 },
    // W2's shadow height field (core/sun-shadows.ts SUN_SHADOW_GLSL); the centre and the scale are folded into uSunFieldLocal.
    uSunField: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture }, uSunFieldCentre: { value: new THREE.Vector2(0, 0) }, uSunFieldMpu: { value: 1 }, uSunFieldRadius: { value: 1500 }, uSunFieldMaxH: { value: 120 }, uSunFieldOn: { value: 0 },
    uSunFieldLocal: { value: new THREE.Vector2(0, 0) }, uShadowDark: { value: 0.9 },
    uMd: { value: 0 }, uMdBrick: { value: 1 }, uMdSoot: { value: 1 }, uMdBelt: { value: 6 }, uMdSash: { value: 1 }, uMdAC: { value: 0.12 }, uMdGrime: { value: 1 }, uMdParty: { value: 1 }, uMdRoof: { value: 1 }, uMdMech: { value: 16 }, uMdTowers: { value: 0 },
    uYearNow: { value: 1e9 }, uYearGate: { value: 0 }, uOnlyDated: { value: 0 }, uRmRelief: { value: 0 }, uRmPlaster: { value: 0 }, uRmSplash: { value: 0 }, uRmStreaks: { value: 0 },
    uSimTint: { value: new THREE.Vector4(0, 0.22, 0.28, 0) }, uSimLight: { value: new THREE.Vector4(1, 0.16, 0.1, 0.35) },
    uGlassFromH: { value: 0 }, uGlassNight: { value: 0.8 }, uNeonA: { value: new THREE.Color('#ff4fb0') }, uNeonB: { value: new THREE.Color('#3fd8ff') },
    // The windows (city-layer.ts has the same set; the clock and the look set both).
    uShare: { value: 0.4 }, uNight: { value: 0 }, uCandle: { value: 0.18 }, uCandleT: { value: 0 }, uWarm: { value: new THREE.Color('#ffd166') }, uCool: { value: new THREE.Color('#b4c3f3') },
    uCell: { value: new THREE.Vector2(3, 3.2) }, uWinVary: { value: 0 }, uWin: { value: new THREE.Vector4(0.27, 0.73, 0.28, 0.75) }, uCoolShare: { value: 0.18 },
    uGlow: { value: 0.55 }, uGlowFalloff: { value: 9 }, uFlicker: { value: 0.15 }, uFarGain: { value: 1.25 },
    uBounce: { value: 0 }, uBounceBand: { value: 9 }, uBounceColor: { value: new THREE.Color('#ffd166') }, uRoom: { value: 0 }, uRoomMix: { value: 0.85 },
  };
  // Premultiplied over the frame with depth, as MapLibre draws its extrusions; back faces culled (the rings are
  // wound). No tone mapping of its own.
  private material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: true, depthTest: true, side: THREE.FrontSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  private lastKey = '';
  /** The buildings drawn by another layer. */
  private hidden = new Set<string>();
  /** Build again (the place's checked buildings changed). */
  refresh() { this.lastKey = ''; this.rebuild(); this.map?.triggerRepaint(); }
  setHidden(ids: string[]) {
    const next = new Set(ids);
    if (next.size === this.hidden.size && ids.every((id) => this.hidden.has(id))) return;
    this.hidden = next; this.lastKey = ''; this.map?.triggerRepaint();
  }
  // The roof gardens' small trees: one instanced mesh per variant and level of
  // detail, built with the volumes (one draw per variant on screen).
  private trees?: THREE.Group;
  private treeStill = prefersReducedMotion();
  // The prisms the eye stands in, drawn from inside (back faces) by a second mesh on the same uniforms.
  private nearOnes: { rings: Ring[]; z0: number; z1: number; from: number; to: number }[] = [];
  private inside?: THREE.Mesh;
  private insideMaterial?: THREE.ShaderMaterial;
  private insideKey = '';
  private lastEye: THREE.Vector3 | null = null;
  private treeKey = '';
  private treeMaterial = new THREE.ShaderMaterial({
    vertexShader: ROOF_TREE_VERT, fragmentShader: ROOF_TREE_FRAG, side: THREE.DoubleSide, alphaTest: 0.5,
    uniforms: { uSun: this.uniforms.uSun, uSunColor: this.uniforms.uSunColor, uSkyZenith: this.uniforms.uSkyZenith, uSkyHorizon: this.uniforms.uSkyHorizon, uNightFloor: this.uniforms.uNightFloor,
      uLeaf: { value: foliageLeafMap() }, uAlphaTest: { value: 0.5 }, uTime: { value: 0 }, uWind: { value: 1 } },
  });
  private tiles = 0;
  private spec?: Spec;
  private lightKey = '';
  private rebuild = () => void this.build(true);
  private onTile = (e: { sourceId?: string; tile?: unknown; isSourceLoaded?: boolean }) => {
    if (e.tile && (e.sourceId === this.buildings || e.sourceId === this.parts)) this.tiles++;
    // The buildings' tiles for this view all in, and the volumes not yet standing in for the extrusions: build now,
    // not at the idle that comes later (the first frame of an exported step waits on no more than this).
    if (e.sourceId === this.buildings && e.isSourceLoaded && !this.ready) void this.build();
  };
  // The module's extrusions stay visible until the volumes for the view are built from loaded tiles, then they are
  // hidden; at a cut (the camera jumps by over half a view or by over 0.75 of zoom in one move) the stale mesh is
  // hidden and the extrusions come back at once, so the city is never flat and never drawn twice.
  private ready = false;
  private lastView?: { lng: number; lat: number; zoom: number };
  /** The view the mesh was last built for, and when a drift last asked for a build. */
  private stepBox?: [number, number, number, number];
  private builtView?: { lng: number; lat: number; zoom: number; bearing?: number; box?: [number, number, number, number] };
  private drifting = false;
  private driftMoves = 90;
  private onMove = () => {
    const m = this.map; if (!m) return;
    const c = m.getCenter(), z = m.getZoom(), last = this.lastView;
    this.lastView = { lng: c.lng, lat: c.lat, zoom: z };
    if (!last) return;
    const b = m.getBounds();
    const cut = Math.abs(c.lng - last.lng) > 0.5 * (b.getEast() - b.getWest()) || Math.abs(c.lat - last.lat) > 0.5 * (b.getNorth() - b.getSouth()) || Math.abs(z - last.zoom) > 0.75;
    if (!cut) { this.drift(c.lng, c.lat, z, b, last); return; }
    if (this.mesh) this.mesh.visible = false;
    this.ready = false;
    this.showExtrusions(true);
    this.lastKey = '';
    void this.build();
  };
  /** A clip keeps the map moving, so its idle never comes;
   *  a view that drifted a third of a frame (or half a zoom) from the one the volumes were built for rebuilds them, one
   *  build at a time (no wall clock: N7), or the old place's mesh stays up and the extrusions stay hidden. */
  private drift(lng: number, lat: number, z: number, b: { getEast(): number; getWest(): number; getNorth(): number; getSouth(): number }, last: { lng: number; lat: number; zoom: number }) {
    // only once the camera has (nearly) stopped: a flight rebuilding at every third of a frame cost 300 ms frames
    if (!(Math.abs(lng - last.lng) < 0.02 * (b.getEast() - b.getWest()) && Math.abs(lat - last.lat) < 0.02 * (b.getNorth() - b.getSouth()) && Math.abs(z - last.zoom) < 0.02)) return;
    const at = this.builtView;
    // A turned view (20 degrees off the built one) or one whose bounds leave the built box rebuilds too, not only a
    // moved centre.
    const turned = at?.bearing !== undefined && this.map ? Math.abs(((this.map.getBearing() - at.bearing + 540) % 360) - 180) > 20 : false;
    const out = !!at?.box && (b.getWest() < at.box[0] || b.getSouth() < at.box[1] || b.getEast() > at.box[2] || b.getNorth() > at.box[3]);
    if (!at || !(turned || out || Math.abs(lng - at.lng) > 0.33 * (b.getEast() - b.getWest()) || Math.abs(lat - at.lat) > 0.33 * (b.getNorth() - b.getSouth()) || Math.abs(z - at.zoom) > 0.5)) return;
    // at most once every 90 moves: a slow clip move (the evening's rise) reads as "nearly stopped" on every frame
    if (this.drifting || ++this.driftMoves < 30) return;
    this.driftMoves = 0;
    this.drifting = true;
    void this.build().finally(() => { this.drifting = false; });
  }
  /** The module's fill-extrusion layers shown (the volumes not ready) or hidden (the volumes stand in for them). */
  private showExtrusions(on: boolean) {
    const m = this.map; if (!m) return;
    const want = on ? 'visible' : 'none';
    for (const id of ['od:cladiri-3d', 'od:cladiri-3d-parts']) {
      if (!m.getLayer(id)) continue;
      if ((m.getLayoutProperty(id, 'visibility') ?? 'visible') !== want) m.setLayoutProperty(id, 'visibility', want);
    }
  }
  private buildings: string;
  private parts: string;
  private aerial: AerialLook;
  private facade: FacadeRealLook = { ...FACADE_REAL };
  /** Lit windows only on the buildings with a known height (fx.windows.knownOnly). */
  private knownOnly = false;
  /** With knownOnly, the unknown heights' windows candle-faint (fx.windows.candle). */
  private candle = false;
  private facadeShader: FacadeShaderLook = { ...FACADE_SHADER };
  private facadeShaderKey = '';
  private sim: SimulatorLook = { ...SIMULATOR };
  /** A pastel per building, stable by its seed (fx.palettePerBuilding), illustrative. */
  private perBuilding: { enabled: boolean; colors: string[] } = { enabled: false, colors: [] };
  /** fx.windows.vary (0..1): the window grid per building (its storey and bay width); 0 = one grid on all. */
  private winVary = 0;
  private winStorey = 3.2;
  private simKey = '';
  private glassFrom = 25;
  private plants: FacadePlantsLook = { ...FACADE_PLANTS };
  private garden: RoofGardenLook = { ...ROOF_GARDEN };
  private detail: BuildingDetailLook = { ...BUILDING_DETAIL };
  private detailKey = '';
  /** What the last build added for fx.buildingDetail (for the tests and the tuning panel): buildings with a parapet
   *  from a tagged flat roof, with a decorative one, with a courtyard, with a tagged or a decorative colour, the
   *  rooftop objects and the triangles all of it costs. */
  detailStats = { parapetData: 0, parapetDecorative: 0, courtyards: 0, colourData: 0, colourDecorative: 0, objects: 0, triangles: 0, railings: 0, lights: 0, crowns: 0 };
  private solar: RoofSolarLook = { ...ROOF_SOLAR };
  private bloomSource?: { scene: THREE.Scene; origin: THREE.Matrix4 };
  private toLocal?: (lng: number, lat: number) => [number, number];
  // The walls' street light by the load field of the traffic layer
  private wallsByLoad = false;
  private loadColors?: string[];
  /** The load field into the uniforms, its box in this layer's own frame (rebuilt with the view, so read every frame). */
  private applyLoadField(m: MLMap) {
    const u = this.uniforms, f: LoadField | undefined = this.wallsByLoad ? loadFieldOf(m) : undefined;
    u.uWallsByLoad.value = this.wallsByLoad ? 1 : 0; u.uLoadOn.value = f?.live ? 1 : 0;
    if (!f || !this.toLocal) return;
    const a = this.toLocal(f.box[0], f.box[1]), b = this.toLocal(f.box[2], f.box[3]);
    u.uLoadBox.value.set(a[0], a[1], b[0], b[1]); u.uLoadMap.value = f.map; u.uLoadTex.value = f.classes; u.uLoadDim.value.set(f.dim[0], f.dim[1]);
    if (f.colors !== this.loadColors) { this.loadColors = f.colors; f.colors.forEach((c, i) => u.uLoadCols.value[i]?.set(c)); }
  }
  private fieldTex?: THREE.CanvasTexture;
  private fieldVersion = -1;

  /** `buildings` / `parts`: the sources; the layers read are od:cladiri-3d and od:cladiri-3d-parts. */
  constructor(buildings: string, parts: string, aerial: AerialLook) { this.buildings = buildings; this.parts = parts; this.aerial = aerial; this.applyAerial(); }

  /** True while the realistic facade is on: the volumes draw the lit windows, the city layer hides its own mesh, and
   *  the blue hour's extrusion layer is not needed. */
  get drawsWindows() { return this.facade.enabled; }

  setAerial(look: AerialLook) { this.aerial = look; this.applyAerial(); this.map?.triggerRepaint(); }
  /** The haze's colour: the sky palette's fog colour of the moment; the horizon and zenith for the facade's hemisphere and its glass. */
  /** The haze toward the sun (core/aerial-sun.ts); null = off. */
  setAerialSun(v: SunwardUniformValues | null) { applyAerialSun(this.uniforms, v); this.map?.triggerRepaint(); }
  setSky(fog: string, horizon?: string, zenith?: string) {
    this.uniforms.uFogColor.value.set(fog);
    if (horizon) this.uniforms.uSkyHorizon.value.set(horizon);
    if (zenith) this.uniforms.uSkyZenith.value.set(zenith);
    this.map?.triggerRepaint();
  }
  /** The style changed under the layer (a theme, a step's variant, the tuning panel): the module's layers were added
   *  again, visible, with the new paint; the mesh carries the old one, so it steps aside and is built again at once
   *  (synchronous once the expression module is loaded), the extrusions showing in between (no two surfaces at once). */
  restyle() {
    if (this.mesh) this.mesh.visible = false;
    this.ready = false;
    this.showExtrusions(true);
    this.lastKey = '';
    void this.build();
  }

  /** The look tokens: the realistic facade, the plants, the gardens, the windows' cell and the aerial haze; the
   *  night's glow from the theme's night light. */
  private keepMesh = false;
  setLook(fx: FxValues) {
    this.keepMesh = fx.extrusion.fallback === 'mesh';
    const was = this.facade.enabled;
    this.facade = { ...FACADE_REAL, ...fx.realFacade };
    // A step's own box of buildings (fx.volumesBox, w s e n), joined to the view's, so a step whose camera rides then
    // lands somewhere else has its buildings built from its start for all its views.
    { const vb = (fx as { volumesBox?: number[] }).volumesBox; const k = vb ? vb.join(',') : ''; if (k !== (this.stepBox?.join(',') ?? '')) { this.stepBox = vb && vb.length === 4 ? (vb as [number, number, number, number]) : undefined; this.lastKey = ''; } }
    { const wv = Math.max(0, Math.min(1, Number((fx.windows as { vary?: number }).vary) || 0)), ws = fx.windows.storey; if (wv !== this.winVary || ws !== this.winStorey) { this.winVary = wv; this.winStorey = ws; this.lastKey = ''; } this.uniforms.uWinVary.value = wv; }
    { const ko = !!(fx.windows as { knownOnly?: boolean }).knownOnly, cd = !!(fx.windows as { candle?: boolean }).candle; if (ko !== this.knownOnly || cd !== this.candle) { this.knownOnly = ko; this.candle = cd; this.lastKey = ''; } }
    this.plants = { ...FACADE_PLANTS, ...fx.facadePlants };
    this.garden = { ...ROOF_GARDEN, ...fx.roofGarden };
    this.detail = { ...BUILDING_DETAIL, ...fx.buildingDetail };
    const detailKey = JSON.stringify(this.detail);
    if (detailKey !== this.detailKey) { this.detailKey = detailKey; this.lastKey = ''; } // its geometry and colours are built in
    this.solar = { ...ROOF_SOLAR, ...fx.roofSolar };
    this.facadeShader = { ...FACADE_SHADER, ...fx.facadeShader };
    { const hl = hueLight(fx.extrusion.mode, fx.extrusion.hue, fx.ink.enabled ? fx.ink.paper : fx.extrusion.unknownColor || '#4a5162'); const uc = new THREE.Color().setStyle(hl.unknown, THREE.LinearSRGBColorSpace); this.uniforms.uHueLight.value.set(uc.r, uc.g, uc.b, hl.emissive); this.uniforms.uHueBloom.value = hl.bloom; }
    { const sl = streetLight(fx.cyberCity); this.uniforms.uStreetSpill.value.set(sl.spill[0], sl.spill[1], sl.spill[2], sl.fall); this.uniforms.uStreetRim.value.set(sl.rim[0], sl.rim[1], sl.rim[2], sl.width); this.wallsByLoad = !!sl.byLoad; }
    const mdKey = JSON.stringify([this.facadeShader.enabled, this.facadeShader.colour]);
    if (mdKey !== this.facadeShaderKey) { this.facadeShaderKey = mdKey; this.lastKey = ''; } // the styles and their colours are built in
    // fx.simulator (core/simulator-look.ts): its palette, railings and lights are built in; the tints are uniforms
    this.sim = { ...SIMULATOR, ...fx.simulator };
    const pbWas = JSON.stringify(this.perBuilding);
    this.perBuilding = { enabled: false, colors: [], ...((fx as { palettePerBuilding?: { enabled: boolean; colors: string[] } }).palettePerBuilding ?? {}) };
    if (JSON.stringify(this.perBuilding) !== pbWas) this.lastKey = '';
    const sm = this.sim, simKey = JSON.stringify([sm.enabled, sm.palette, sm.lowH, sm.tallH, sm.railing, sm.railingHeight, sm.railingFromH, sm.railingPosts, sm.aviation > 0, sm.aviationShare, sm.aviationMinH, sm.glassByHeight, sm.glassShare, sm.landmarks]);
    if (simKey !== this.simKey) { this.simKey = simKey; this.lastKey = ''; }
    const u = this.uniforms, r = this.facade, md = this.facadeShader;
    u.uOnlyDated.value = r.onlyDated ? 1 : 0;
    u.uSimTint.value.set(sm.enabled ? sm.windowTint : 0, sm.warmShare, sm.coolShare, sm.enabled ? Math.min(1, Math.max(0, sm.fins)) : 0);
    { const lc = new THREE.Color().setStyle(sm.aviationColor, THREE.LinearSRGBColorSpace), k = Math.min(1, Math.max(0, sm.aviation)); u.uSimLight.value.set(lc.r * k, lc.g * k, lc.b * k, sm.aviationDay); }
    u.uMd.value = md.enabled ? 1 : 0; u.uMdBrick.value = md.brick; u.uMdSoot.value = md.soot; u.uMdBelt.value = Math.max(0, Math.round(md.beltEvery)); u.uMdSash.value = md.sash; u.uMdAC.value = md.ac;
    u.uMdGrime.value = md.grime; u.uMdParty.value = md.party; u.uMdRoof.value = md.roof; u.uMdMech.value = Math.max(0, Math.round(md.mechEvery)); u.uMdTowers.value = md.towers;
    // fx.realismMax (core/realism-max.ts): the walls' share of the closest level of detail; every strength 0 while it is off
    const rm = realismMaxValues({ ...REALISM_MAX, ...fx.realismMax });
    u.uRmRelief.value = rm.relief; u.uRmPlaster.value = rm.plaster; u.uRmSplash.value = rm.splash; u.uRmStreaks.value = rm.streaks;
    u.uFacade.value = r.enabled ? r.strength : 0;
    u.uCanyonBounce.value = r.bounce * (this.rl ? this.rl.light.canyonBounce / 0.52 : 1); u.uAO.value = r.ao; u.uAOHeight.value = r.aoHeight; u.uRecess.value = r.recess;
    u.uMaterialMix.value = r.materialMix; u.uRoofTone.value = r.roofTone; u.uDayWindows.value = r.dayWindows ? 1 : 0; u.uContact.value = r.contact;
    u.uGroundFloor.value = r.groundFloor; u.uPlinth.value = r.plinth; u.uPlinthH.value = r.plinthHeight; u.uPlinthColor.value.set(r.plinthColor); u.uCornice.value = r.cornice;
    u.uPlants.value = this.plants.enabled ? this.plants.share : 0; u.uPlantTrail.value = this.plants.trail; u.uPlantDensity.value = this.plants.density;
    u.uGarden.value = this.garden.enabled ? this.garden.cover : 0;
    u.uSolar.value = this.solar.enabled ? this.solar.share : 0; u.uSolarPitch.value = this.solar.pitch;
    u.uGlassFromH.value = r.typeMix ? 0 : r.glassFromH > 0 ? r.glassFromH : fx.extrusion.glass.fromH; // typeMix: the glass is per building (facadeMix)
    this.glassFrom = r.glassFromH > 0 ? r.glassFromH : fx.extrusion.glass.fromH > 0 ? fx.extrusion.glass.fromH : 25;
    u.uGlassNight.value = r.glassNight; u.uNeonA.value.set(r.neonA); u.uNeonB.value.set(r.neonB);
    u.uGroundColor.value.set(fx.light.hemiGround);
    u.uNightFloor.value.set(fx.light.nightColor).multiplyScalar(fx.light.nightIntensity * r.nightFloor);
    const w = fx.windows;
    u.uCell.value.set(w.spacing, w.storey);
    u.uWin.value.set(...windowRect(w));
    u.uCoolShare.value = w.coolShare; u.uGlow.value = w.glow; u.uGlowFalloff.value = w.glowFalloff; u.uFlicker.value = w.flicker; u.uFarGain.value = w.farGain;
    this.aerial = fx.aerial; this.applyAerial();
    if (was !== r.enabled) this.lastKey = ''; // the facade's attributes are built only when it is on
    const treeKey = JSON.stringify([this.garden, this.solar]);
    if (treeKey !== this.treeKey) { this.treeKey = treeKey; this.lastKey = ''; } // the roof trees follow the beds and blocks
    this.map?.triggerRepaint();
  }

  /** The windows' warm and cool colours (the theme's, or a kelvin range). */
  setWindowColors(warm: string, cool: string) { this.uniforms.uWarm.value.set(warm); this.uniforms.uCool.value.set(cool); this.map?.triggerRepaint(); }

  /** The hour's share of lit windows and how dark it is (0 by day). */
  setTime(share: number, night: number) { this.baseShare = share; this.uniforms.uShare.value = share; this.uniforms.uNight.value = night; this.map?.triggerRepaint(); }
  private baseShare = 0.4;

  /** The real sun: its direction in the local frame, its altitude (degrees, the colour and strength by it), and the
   *  blue hour's look (the height above which the facades still see it). */
  setSun(dir: [number, number, number], altitudeDeg: number, blue?: BlueHourLook) {
    this.uniforms.uSun.value.set(dir[0], dir[1], dir[2]).normalize();
    this.sunAltitude = altitudeDeg;
    const t = sunTint(altitudeDeg);
    this.uniforms.uSunColor.value.setRGB(t.color[0] * t.strength, t.color[1] * t.strength, t.color[2] * t.strength);
    this.applyRealismSun(altitudeDeg);
    const above = blue?.enabled ? sunlitAbove(altitudeDeg, blue.maxDepth) : null;
    this.uniforms.uBlueAbove.value = above === null || above === 0 ? -1 : above;
    if (blue) this.uniforms.uBlueColor.value.set(blue.color);
    this.map?.triggerRepaint();
  }

  private applyAerial() {
    // fx.realismLight.haze: his aerial haze (the density of the moment's presets, a 900 m scale height) in place of
    // the look's own numbers; its colour is the baked sky's at the horizon (the shader's rlHaze)
    const rl = this.rl;
    applyAerial(this.uniforms, rl && rl.look.haze ? { enabled: true, strength: 1, density: rl.light.fogDensity * 1000, height: FOG_HEIGHT_M } : this.aerial);
  }

  /** The moment's light for the numbers this layer keeps of its own:
   *  the Sun's colour for the glints and the canyon's bounce (his sunColor, none once the Sun is down), the bounce's
   *  strength by his canyonBounce (the look's own at golden hour) and the haze. null = the layer's own again. */
  private rl: { light: RealismLight; look: RealismLightLook } | null = null;
  private casterVersion = 0;
  private sunAltitude = 45;
  setRealismLight(light: RealismLight | null, look: RealismLightLook) {
    this.rl = light ? { light, look } : null;
    if (light) this.applyRealismSun(light.altitude);
    else { const t = sunTint(this.sunAltitude); this.uniforms.uSunColor.value.setRGB(t.color[0] * t.strength, t.color[1] * t.strength, t.color[2] * t.strength); }
    this.uniforms.uCanyonBounce.value = this.facade.bounce * (light ? light.canyonBounce / 0.52 : 1);
    this.applyAerial();
    this.map?.triggerRepaint();
  }
  private applyRealismSun(altitudeDeg: number) {
    if (!this.rl) return;
    // linear, as the sky's colours in this shader are (THREE.Color.set); the glints add to the frame as light
    const c = linearOf(this.rl.light.sunColor), k = sunGate(altitudeDeg);
    this.uniforms.uSunColor.value.setRGB(c[0] * k, c[1] * k, c[2] * k);
  }

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = mapRenderer(map, gl);
    map.on('idle', this.rebuild);
    map.on('sourcedata', this.onTile);
    map.on('move', this.onMove);
    { const c = map.getCenter(); this.lastView = { lng: c.lng, lat: c.lat, zoom: map.getZoom() }; }
    void this.build();
    this.bloomSource = { scene: this.scene, origin: this.origin };
    bloomSources.add(this.bloomSource);
    // The map's one light, and these volumes as the casters of the Sun's shadow cascades
    adoptRl(this.uniforms as unknown as Record<string, { value: unknown }>, map);
    registerRlCaster(map, this.id, () => (this.ready && this.mesh?.visible && this.mesh.geometry.getAttribute('position')?.count ? { geometry: this.mesh.geometry, origin: this.origin, version: this.casterVersion } : null));
  }

  onRemove() {
    if (this.bloomSource) bloomSources.delete(this.bloomSource);
    if (this.map) registerRlCaster(this.map, this.id, null);
    this.map?.off('idle', this.rebuild);
    this.map?.off('sourcedata', this.onTile);
    this.map?.off('move', this.onMove);
    this.ready = false;
    this.showExtrusions(true); // the module's extrusions draw the city again
    this.mesh?.geometry.dispose();
    this.material.dispose();
    this.dropTrees();
    this.treeMaterial.dispose();
    if (this.inside) { this.scene.remove(this.inside); this.inside.geometry.dispose(); this.inside = undefined; }
    this.insideMaterial?.dispose(); this.insideMaterial = undefined; this.nearOnes = [];
    this.fieldTex?.dispose(); this.fieldTex = undefined; this.fieldVersion = -1;
    releaseMapRenderer(this.renderer); this.renderer = undefined;
  }

  /** W2's shadow height field, when it is drawn (fx.sunShadows.heightField) and the sun is up: the canvas as a texture
   *  (uploaded again only when its version changes), its centre in this layer's local metres. */
  private applyShadowField(m: MLMap) {
    const u = this.uniforms;
    const f = this.facade.enabled ? sunShadowField(m) : null;
    if (!f || !f.on || !this.toLocal) { u.uSunFieldOn.value = 0; return; }
    if (!this.fieldTex || this.fieldTex.image !== f.canvas) {
      this.fieldTex?.dispose();
      this.fieldTex = new THREE.CanvasTexture(f.canvas);
      this.fieldTex.minFilter = THREE.LinearFilter; this.fieldTex.magFilter = THREE.LinearFilter; this.fieldTex.generateMipmaps = false;
      this.fieldTex.wrapS = this.fieldTex.wrapT = THREE.ClampToEdgeWrapping;
      u.uSunField.value = this.fieldTex; this.fieldVersion = -1;
    }
    if (f.version !== this.fieldVersion) { this.fieldTex.needsUpdate = true; this.fieldVersion = f.version; }
    const ll = new MercatorCoordinate(f.centreMerc[0], f.centreMerc[1], 0).toLngLat();
    const [x, y] = this.toLocal(ll.lng, ll.lat);
    u.uSunFieldLocal.value.set(x, y);
    u.uSunFieldRadius.value = f.radius; u.uSunFieldMaxH.value = f.maxHeight; u.uSunFieldOn.value = 1;
  }

  /** MapLibre's light, as the shader wants it; read every frame (a string key keeps the parsing rare). */
  private applyLight(m: MLMap) {
    const light = m.getLight();
    const key = JSON.stringify(light);
    if (key === this.lightKey) return;
    this.lightKey = key;
    const pos = (light.position ?? [1.15, 210, 30]) as [number, number, number];
    this.uniforms.uLightPos.value.set(...lightVector(pos));
    this.uniforms.uLightIntensity.value = typeof light.intensity === 'number' ? light.intensity : 0.5;
    this.uniforms.uLightColor.value.set(typeof light.color === 'string' ? light.color : '#ffffff');
  }

  /** One of the module's layers, read live from the style: its filter, colour, height, base, opacity, gradient. */
  private reader(m: MLMap, id: string, source: string, sourceLayer: string) {
    const spec = this.spec!;
    const P = (spec.latest as unknown as Record<string, Record<string, never>>)['paint_fill-extrusion'];
    const prop = <T>(name: string, fallback: unknown) => {
      const v = m.getPaintProperty(id, name as never) ?? fallback;
      return spec.expression.normalizePropertyExpression(v as never, `layers[0].paint.${name}`, P[name]) as unknown as { evaluate: (g: { zoom: number }, f?: unknown) => T };
    };
    // The disc's `distance` clause out (NaN without the tile's geometry: every building would fail); the disc is applied in build.
    const filter = spec.featureFilter(withoutDistance(m.getFilter(id)) as ExpressionSpecification | undefined, 'layers[0].filter');
    const color = prop<{ r: number; g: number; b: number }>('fill-extrusion-color', '#000000');
    const height = prop<number>('fill-extrusion-height', 0), base = prop<number>('fill-extrusion-base', 0);
    const zoom = m.getZoom();
    const minzoom = m.getLayer(id)?.minzoom ?? 0;
    return {
      source, sourceLayer, minzoom,
      opacity: prop<number>('fill-extrusion-opacity', 1).evaluate({ zoom }),
      gradient: (m.getPaintProperty(id, 'fill-extrusion-vertical-gradient' as never) ?? true) !== false,
      evaluate: (f: MapGeoJSONFeature): Evaluated | null => {
        const feature = { type: 'Polygon' as const, id: f.id, properties: f.properties ?? {} };
        if (!filter.filter({ zoom }, feature as never)) return null;
        return { color: color.evaluate({ zoom }, feature), height: height.evaluate({ zoom }, feature), base: base.evaluate({ zoom }, feature) };
      },
    };
  }

  /** `settled`: called from the map's idle, when every tile in view is in (the export waits for that idle too). */
  private async build(settled = false) {
    const m = this.map;
    if (!m || !m.getSource(this.buildings)) { if (this.mesh) this.mesh.visible = false; this.ready = false; this.showExtrusions(true); return; }
    const main = m.getLayer('od:cladiri-3d');
    if (!main || m.getZoom() < (main.minzoom ?? 0)) { if (this.mesh) this.mesh.visible = false; this.ready = false; this.showExtrusions(true); return; }
    const c = m.getCenter();
    const styleKey = JSON.stringify([m.getFilter('od:cladiri-3d'), m.getPaintProperty('od:cladiri-3d', 'fill-extrusion-color' as never), m.getPaintProperty('od:cladiri-3d', 'fill-extrusion-height' as never), m.getPaintProperty('od:cladiri-3d', 'fill-extrusion-opacity' as never), m.getPaintProperty('od:cladiri-3d', 'fill-extrusion-vertical-gradient' as never), !!m.getLayer('od:cladiri-3d-parts'), !!m.getTerrain(), this.facade.enabled, discKey(discOf(m))]);
    const detailOn = this.detail.enabled && this.facade.enabled, detailGeom = detailOn && m.getZoom() >= this.detail.minZoom;
    const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(m.getZoom())},${this.tiles},${styleKey},${detailGeom}`;
    if (key === this.lastKey && this.mesh && this.ready) { this.mesh.visible = true; this.showExtrusions(false); return; }
    this.lastKey = key;
    this.spec ??= await import('@maplibre/maplibre-gl-style-spec');
    if (!this.map || this.lastKey !== key) return; // closed or moved on while the module loaded
    const readers = [this.reader(m, 'od:cladiri-3d', this.buildings, 'buildings'), ...(m.getLayer('od:cladiri-3d-parts') && m.getSource(this.parts) ? [this.reader(m, 'od:cladiri-3d-parts', this.parts, 'parts')] : [])];
    this.uniforms.uOpacity.value = readers[0].opacity;
    this.uniforms.uVerticalGradient.value = readers[0].gradient ? 1 : 0;
    const toLocal = localFrame(c, this.origin);
    this.toLocal = toLocal;
    const b = m.getBounds();
    const padX = (b.getEast() - b.getWest()) * 0.15, padY = (b.getNorth() - b.getSouth()) * 0.15;
    const vb0: [number, number, number, number] = [b.getWest() - padX, b.getSouth() - padY, b.getEast() + padX, b.getNorth() + padY];
    const sb = this.stepBox;
    const viewBox: [number, number, number, number] = sb ? [Math.min(vb0[0], sb[0]), Math.min(vb0[1], sb[1]), Math.max(vb0[2], sb[2]), Math.max(vb0[3], sb[3])] : vb0;
    this.builtView = { lng: c.lng, lat: c.lat, zoom: m.getZoom(), bearing: m.getBearing(), box: viewBox };
    const terrain = !!m.getTerrain();
    const facade = this.facade.enabled;
    const seen = new Set<string>();
    // Per building piece, for the facade: its seed, the height its windows reach (a historic building none: we do not
    // know where they are ), its material, its storey from building:levels, its corner pier (none
    // on a curtain wall), whether its roof counts as a possible garden (core/green-roof.ts, the pipeline's green_roof_ha rule).
    type Look = { rmOn?: number; built?: number; seed: number; lit: number; litDay: number; kind: number; style?: number | null; storey: number; pier: number; green: number; color?: { r: number; g: number; b: number }; parapet?: 'data' | 'decorative' | null; colourSrc?: 'data' | 'decorative'; crown?: import('../core/landmark-crowns').CrownKind | null };
    const stats = { parapetData: 0, parapetDecorative: 0, courtyards: 0, colourData: 0, colourDecorative: 0, objects: 0, triangles: 0, railings: 0, lights: 0, crowns: 0 };
    const found: { rings: Ring[]; cuts?: boolean[][]; frame?: { rings: Ring[]; cuts: boolean[][] }; e: Evaluated; range: { lo: number; hi: number } | null; d: number; look: Look }[] = [];
    type GroundRange = { lo: number; hi: number } | null;
    type Group = { pieces: CutRing[][]; e: Evaluated; range: GroundRange; look: Look };
    const groups = new Map<string, Group>();
    const plain: Look = { seed: 0, lit: 0, litDay: 0, kind: 0, storey: 0, pier: 0, green: 0 };
    const disc = discOf(m), outside = new Set<string>();
    for (const r of readers) {
      for (const f of finestFeatures(m, r.source, r.sourceLayer)) {
        const polys = polygonsOf(f.geometry);
        const first = (polys[0]?.[0]?.[0] ?? null) as [number, number] | null;
        // The piece's box against the view, not its first vertex.
        if (!first || !polysInBox(polys as number[][][][], viewBox)) continue;
        if (disc && !buildingInDisc(disc, polys as [number, number][][][])) { const gid0 = f.properties?.id ?? f.id; if (gid0 !== undefined) outside.add(`${r.sourceLayer}:${gid0}`); continue; }
        const piece = `${r.sourceLayer}:${f.properties?.id}@${first[0].toFixed(6)},${first[1].toFixed(6)}`;
        if (seen.has(piece)) continue;
        seen.add(piece);
        // A building a maquette stands in for is not drawn twice (the two
        // walls in one plane fought in the depth buffer, a stipple over the maquette).
        if (this.hidden.has(String(f.properties?.id))) continue;
        const e = r.evaluate(f);
        // A checked canopy floats on its posts (core/building-overrides.ts base).
        { const ov = e ? overrideOf(f.properties?.id) : undefined; if (e && ov?.base !== undefined) e.base = ov.base; }
        if (!e || !(e.height > e.base)) continue;
        let range: GroundRange = null;
        if (terrain) {
          if (SLOPE_BUILDINGS_FLAG.enabled) {
            range = groundRange(outlineSamples((polys[0]?.[0] ?? []) as [number, number][]).map((q) => m.queryTerrainElevation(q)));
            if (!range) { const z = m.queryTerrainElevation(first) ?? 0; range = { lo: z, hi: z }; }
          } else {
            // core/slope-buildings-flag.ts off: as before, the ground at the highest of the corners (up to 12 sampled)
            const ring = (polys[0]?.[0] ?? []) as [number, number][], step = Math.max(1, Math.ceil(ring.length / 12));
            let ground = -Infinity;
            for (let k = 0; k < ring.length; k += step) { const z = m.queryTerrainElevation(ring[k]); if (z != null && z > ground) ground = z; }
            if (!Number.isFinite(ground)) ground = m.queryTerrainElevation(first) ?? 0;
            range = { lo: ground, hi: ground };
          }
        }
        let look = plain;
        if (facade) {
          const p = f.properties ?? {};
          const id = String(p.id ?? f.id ?? piece);
          // The closest detail only on the buildings whose height the map knows
          // (fx.realFacade.onlySources, e.g. ['m', 'l']); the others matte: no openings, no relief, the theme's colour.
          const only = this.facade.onlySources;
          if (only && only.length && !only.includes(String(p.h_src ?? ''))) { look = { ...plain, seed: seedOf(id), rmOn: 0 }; }
          else {
          const known = typeof p.h === 'number';
          const levels = typeof p.levels === 'number' && p.levels > 0 ? (p.levels as number) : 0;
          const lit = litWindowsHeight(p, e.height, this.knownOnly, this.candle);
          // The day's openings and planters up the drawn prism of an unknown height (fx.realFacade.unknownFull).
          const litDay = lit === 0 || known || levels || !this.facade.unknownFull ? Math.abs(lit) : e.height; // abs: a candle building's sign is the night's alone
          const seed = seedOf(id);
          const mix = this.facade.typeMix && !historicBuilding(p) ? facadeMix(p, e.height, seed, { glassFromH: this.glassFrom, glassShare: this.facade.glassShare, panelShare: this.facade.panelShare }) : null;
          // fx.simulator.glassByHeight (the simulator themes only; decorative): a tall building with no tagged
          // material may be drawn as curtain glass; off = the data's rule alone (core/facade-mix.ts).
          const worship = buildingFamily(typeof p.kind === 'string' ? p.kind : null) === 'worship';
          const kind0 = mix ? mix.kind : materialIndex(p.material);
          const kind = kind0 !== 3 && glassByHeight({ height: e.height - Math.max(0, e.base), seed, tagged: materialIndex(p.material) > 0, historic: historicBuilding(p), worship, drawnRoof: drawnRoof(p.roof) }, this.sim) ? 3 : kind0;
          // fx.buildingDetail: the tagged building:colour, else a decorative plaster by era and use (never on glass).
          const own = detailOn && kind !== 3 ? detailColour(p, seed, this.detail.palette) : null;
          const tc = own ? new THREE.Color().setStyle(own.color, THREE.LinearSRGBColorSpace) : mix?.color ? new THREE.Color().setStyle(mix.color, THREE.LinearSRGBColorSpace) : null; // raw sRGB values, as MapLibre's evaluated colour
          // fx.facadeShader: his style for this building, by what its facade already is; the style's colour
          // unless building:colour is tagged (the data's colour always wins); a place of worship keeps its own look.
          const mdOn = this.facadeShader.enabled && !worship;
          // fx.simulator: a decorative palette per building, stable by its id (its seed), inside the family the
          // facade already is (glass or masonry stays the data's rule); it brings its wall colour and the style whose trim it takes.
          const simP = mdOn && this.sim.enabled && this.sim.palette > 0 ? SIM_PALETTES[simPalette({ glass: kind === 3, brick: kind === 1, height: e.height - Math.max(0, e.base), seed }, this.sim)] : null;
          const style = simP ? simP.style : mdOn ? facadeStyle({ glass: kind === 3, brick: kind === 1, year: typeof p.year === 'number' ? p.year : null, tone: facadeTone(seed) }) : null;
          const tagged = detailColour(p, seed, 'real');
          const styled = style !== null && !tagged && (simP || this.facadeShader.colour > 0) ? (() => { const base = tc ?? e.color, w = new THREE.Color().setStyle(simP ? simP.wall : FACADE_STYLES[style].wall, THREE.LinearSRGBColorSpace), q = Math.min(1, simP ? this.sim.palette : this.facadeShader.colour); return { r: base.r + (w.r - base.r) * q, g: base.g + (w.g - base.g) * q, b: base.b + (w.b - base.b) * q }; })() : null;
          // The Cluj pastels per building (fx.palettePerBuilding), never over a tagged colour, glass or a church
          const pbHex = !styled && pastelWins({ enabled: this.perBuilding.enabled, colors: this.perBuilding.colors.length, tagged: !!tagged, dataColour: own?.src === 'data', glass: kind === 3, worship }) ? pastelOf(seed, this.perBuilding.colors) : null;
          const pb = pbHex ? new THREE.Color().setStyle(pbHex, THREE.LinearSRGBColorSpace) : null;
          // fx.windows.vary: the storey the windows follow, per building (the recorded one, else varied by the seed)
          const storey = storeyOf({ recorded: levels ? (e.height - Math.max(0, e.base)) / levels : 0, base: this.winStorey, seed, historic: historicBuilding(p), vary: this.winVary });
          look = { seed, lit, litDay, kind, style, storey, pier: kind === 3 ? 0 : 0.6, green: greenRoof(p) ? 1 : 0, color: styled ?? (pb ? { r: pb.r, g: pb.g, b: pb.b } : tc ? { r: tc.r, g: tc.g, b: tc.b } : undefined), parapet: detailGeom ? parapetOn(p, this.detail.parapet) : null, colourSrc: own?.src, crown: this.sim.enabled && this.sim.landmarks ? crownFor(p, first)?.crown ?? null : null };
          }
          look = { ...look, built: typeof p.year === 'number' ? (p.year as number) : 0 };
        }
        const tt = f as MapGeoJSONFeature & TileTagged, gid = f.properties?.id ?? f.id;
        const g = groups.get(gid === undefined ? piece : `${r.sourceLayer}:${gid}`) ?? { pieces: [], e, range, look };
        if (!g.pieces.length) groups.set(gid === undefined ? piece : `${r.sourceLayer}:${gid}`, g);
        // The building's lowest and highest ground over all its pieces (one foot, one roof).
        else if (range && SLOPE_BUILDINGS_FLAG.enabled) g.range = g.range ? { lo: Math.min(g.range.lo, range.lo), hi: Math.max(g.range.hi, range.hi) } : range;
        else if (range && (!g.range || range.hi > g.range.hi)) g.range = range; // flag off: the highest corner over all its pieces, as before
        for (const poly of polys) {
          // Each ring cut to its own tile exactly (the buffer's overlap gone, the cut edges flagged), then local metres.
          const cutRings = poly.map((ring) => tt._z === undefined ? { ring: ring as Pt[], cut: new Array(Math.max(0, ring.length - 1)).fill(false) } : clipRingToTile(ring as Pt[], tt._z, tt._x!, tt._y!));
          if (!cutRings[0] || cutRings[0].ring.length < 4) continue;
          const kept = cutRings.filter((c) => c.ring.length >= 4).map((c) => ({ ring: c.ring.map(([x, y]) => toLocal(x, y) as Pt), cut: c.cut }));
          // orientRings: the outer counter-clockwise, the holes clockwise (a reversed ring's flags reversed with it).
          g.pieces.push(kept.map((c, i) => (i === 0) === (ringArea(c.ring) > 0) ? c : { ring: c.ring.slice().reverse(), cut: c.cut.slice().reverse() }));
        }
      }
    }
    for (const id of outside) groups.delete(id);
    for (const g of groups.values()) {
      const merged = mergePieces(g.pieces);
      // One roof frame from all its pieces (the panels slanted on the hypermarket and the blocks).
      const frame = { rings: merged.map((p) => p[0].ring), cuts: merged.map((p) => p[0].cut) };
      for (const p of merged) {
        const rings = p.map((c) => c.ring);
        const cuts = p.some((c) => c.cut.some(Boolean)) ? p.map((c) => c.cut) : undefined;
        found.push({ rings, cuts, frame: merged.length > 1 ? frame : undefined, e: g.e, range: g.range, d: Math.hypot(rings[0][0][0], rings[0][0][1]), look: g.look });
      }
    }
    const buildings = found.sort((p, q) => p.d - q.d).slice(0, 40000);
    // fx.simulator: the height from which a building of this view carries an obstacle light (its tallest share)
    const aviFrom = this.sim.enabled && this.sim.aviation > 0 ? aviationThreshold(buildings.map((x) => x.e.height - Math.max(0, x.e.base)), this.sim.aviationShare, this.sim.aviationMinH) : Infinity;
    // The party walls (walls.ts, after slop-newyork's lot-line walls): no windows on a wall shared with the neighbour;
    // looked for on the nearest pieces only (the far ones show no window anyway).
    const PARTY = 6000;
    const party = facade ? partyWalls(buildings.slice(0, PARTY).map((p) => p.rings[0])) : [];
    const pos: number[] = [], nrm: number[] = [], col: number[] = [], ext: number[] = [];
    const edge: number[] = [], fac: number[] = [], green: number[] = [], litDays: number[] = [], mattes: number[] = [], builts: number[] = [], roofUvs: number[] = [];
    const push = (x: number, y: number, z: number, n: [number, number, number], e: Evaluated, top: number, look: Look, ed: [number, number, number, number], ru: [number, number] = NO_UV) => {
      pos.push(x, y, z); nrm.push(n[0], n[1], n[2]); const cc = look.color ?? e.color; col.push(cc.r, cc.g, cc.b); ext.push(top, e.base, e.height);
      if (facade) { edge.push(ed[0], ed[1], ed[2], ed[3]); fac.push(look.seed, look.lit, encodeStyle(look.kind, look.style ?? null), look.storey); green.push(look.green); litDays.push(look.litDay); mattes.push(look.rmOn === 0 ? 1 : 0); builts.push(look.built ?? 0); roofUvs.push(ru[0], ru[1]); }
    };
    const NO_UV: [number, number] = [0, 0];
    // The roof trees: on the flagged roofs, nearest buildings first, at most MAX_TREES (x, y, z, height, crown, tone,
    // kind: 0 a tree, 1 a low shrub, 2 a tuft of the carpet); the shrubs and tufts within UNDERSTOREY.radius only.
    const MAX_TREES = 20000;
    // The trees near the view's centre only under zoom 17, no understorey on a far view (roofPlantBuild)
    const gate = roofPlantBuild(m.getZoom(), this.garden.treesFromZoom);
    const under = gate.understorey ? { shrubs: UNDERSTOREY.shrubs, tufts: UNDERSTOREY.tufts } : { shrubs: 0, tufts: 0 };
    const treeData: number[] = [];
    let treeCount = 0;
    const treesOn = facade && this.garden.enabled && this.garden.trees > 0;
    const treeLook = { cover: this.garden.cover, solar: this.solar.enabled ? this.solar.share : 0, density: this.garden.trees, edge: 1 };
    const hooked = facade && facadeWallsHooks.size > 0, walls: FacadeWall[] = []; // the walls for the 3D plants (facade-walls.ts)
    // The nearest prisms and their vertex ranges: the ones the eye may stand in (drawn from inside, see render).
    const NEAR = 400;
    const nearOnes: { rings: Ring[]; z0: number; z1: number; from: number; to: number }[] = [];
    buildings.forEach(({ rings, cuts, frame: whole, e, range, look }, bi) => {
      // On the terrain (core/drape.ts seatOnSlope): the foot under the lowest ground of the footprint (on flat ground
      // MapLibre's 10 m basement, as before), the roof the height over the lowest ground and never less than a storey
      // over the highest; the facade's heights count from the lowest ground. Without terrain: 0 + base / height.
      // Flag off (core/slope-buildings-flag.ts): as before, the roof the height over the highest corner's ground, a
      // ground-level foot with MapLibre's 10 m basement.
      const old = range?.hi ?? 0;
      const { foot: z0, roof: z1, ground } = SLOPE_BUILDINGS_FLAG.enabled ? seatOnSlope(range, e.height, e.base)
        : { roof: old + Math.max(0, e.height), foot: old + Math.max(0, e.base) - (terrain && e.base <= 0 ? 10 : 0), ground: old };
      if (bi > 0 && bi <= NEAR) nearOnes[bi - 1].to = pos.length / 3; // the one before ends where this one starts
      if (bi < NEAR) nearOnes.push({ rings, z0, z1, from: pos.length / 3, to: 0 });
      // aExtrusion carries (top, base, height); the facade's height above the ground is mixed from the foot's and the
      // top's, so the foot of a basement reads below 0 (no window there).
      const foot = { ...e, base: z0 - ground }, head = { ...e, height: z1 - ground };
      const shared = party[bi];
      rings.forEach((r, ri) => {
        for (let i = 0; i < r.length - 1; i++) {
          const [x0, y0] = r[i], [x1, y1] = r[i + 1];
          const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
          if (len < 0.05 || cuts?.[ri]?.[i]) continue; // no wall along a tile's cut
          const n: [number, number, number] = [dy / len, -dx / len, 0]; // outward: the right of the direction of travel
          const pier = ri === 0 && shared?.has(i) ? -1 : look.pier;
          if (hooked) walls.push({ x0, y0, x1, y1, ground, foot: z0 - ground, top: z1 - ground, seed: look.seed, litDay: look.litDay, kind: look.kind, pier, index: i + ri * 97 });
          const a: [number, number, number, number] = [0, len, i + ri * 97, pier], bb: [number, number, number, number] = [len, len, i + ri * 97, pier];
          push(x0, y0, z0, n, foot, 0, look, a); push(x1, y1, z0, n, foot, 0, look, bb); push(x1, y1, z1, n, head, 1, look, bb);
          push(x0, y0, z0, n, foot, 0, look, a); push(x1, y1, z1, n, head, 1, look, bb); push(x0, y0, z1, n, head, 1, look, a);
        }
      });
      // The roof: the outer ring with its holes, each triangle wound counter-clockwise seen from above.
      const outer = rings[0].slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y));
      const holes = rings.slice(1).map((h) => h.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y)));
      let tris: number[][] = [];
      try { tris = THREE.ShapeUtils.triangulateShape(outer, holes); } catch { tris = []; }
      const all = [...outer, ...holes.flat()];
      // Its panel grid in its own frame: the minimum-area rectangle's axis, its blocks, each
      // vertex's metres from its corner (core/facade-real.ts roofFrame); aEdge carries the blocks and the axis on a roof.
      const frame = facade ? (whole ? buildingFrame(whole.rings, whole.cuts) : buildingFrame([rings[0]])) : null;
      const blocks = frame ? roofBlocks(frame.size) : [12, 12];
      const roofEd: [number, number, number, number] = [blocks[0], blocks[1], frame?.angle ?? 0, -1];
      if (treesOn && frame && look.green > 0.5) {
        if (treeCount < MAX_TREES) for (const t of roofTrees(rings, frame, look.seed, treeLook, cuts, MAX_TREES - treeCount, gate.treeRadius)) { treeData.push(t.x, t.y, z1, t.h, t.r, t.tone, 0); treeCount++; }
        if (under.shrubs + under.tufts > 0) for (const p of roofUnderstorey(rings, frame, look.seed, treeLook, cuts, under)) { treeData.push(p.x, p.y, z1, p.h, p.r, p.tone, p.kind); if (p.kind === 1) under.shrubs--; else under.tufts--; }
      }
      for (const t of tris) {
        const a = all[t[0]], bb = all[t[1]], cc = all[t[2]];
        if (!a || !bb || !cc) continue;
        const ccw = (bb.x - a.x) * (cc.y - a.y) - (cc.x - a.x) * (bb.y - a.y) > 0;
        for (const v of ccw ? [a, bb, cc] : [a, cc, bb]) push(v.x, v.y, z1, [0, 0, 1], e, 1, look, roofEd, frame ? roofUv(frame, v.x, v.y) : NO_UV);
      }
      // fx.buildingDetail (core/building-detail.ts): real geometry on the nearest buildings: the cornice ledge
      // under the roof line and the parapet on a flat roof, swept along every ring (the courtyards' too), then the
      // decorative rooftop objects. Plain walls (no window: the party wall's flag), lit by the same sun as the facade.
      if (look.colourSrc === 'data') stats.colourData++; else if (look.colourSrc === 'decorative') stats.colourDecorative++;
      if (rings.length > 1) stats.courtyards++;
      const bare: Look = { ...look, green: 0 };
      const add = (t: { pos: number[]; nrm: number[]; along?: number[] }, lk0: Look, zBase: number) => {
        const lk = lk0.style == null ? lk0 : { ...lk0, style: null }; // the swept and boxed parts keep their plain look (their wall flag is not a party wall's)
        for (let v = 0; v < t.pos.length; v += 3) {
          const z = zBase + t.pos[v + 2], nz = t.nrm[v + 2];
          push(t.pos[v], t.pos[v + 1], z, [t.nrm[v], t.nrm[v + 1], nz], { ...e, base: 0, height: z - ground }, 1, lk, nz > 0.5 ? roofEd : [t.along?.[v / 3] ?? 0, 1, 0, -1], nz > 0.5 && frame ? roofUv(frame, t.pos[v], t.pos[v + 1]) : NO_UV);
        }
      };
      // fx.simulator.landmarks: the crown or spire of a landmark of core/landmark-crowns.ts whose
      // shape the data lacks, over its own roof, at every zoom the volumes are drawn at.
      if (look.crown && frame) {
        for (const part of crownParts(look.crown, frame)) {
          const tc = part.colour ? new THREE.Color().setStyle(part.colour, THREE.LinearSRGBColorSpace) : null;
          add(part.tris, tc ? { ...bare, color: { r: tc.r, g: tc.g, b: tc.b } } : bare, z1);
        }
        stats.crowns++;
      }
      if (detailGeom && bi < this.detail.near) {
        const before = pos.length;
        if (look.kind !== 3) {
        const profiles = [
          ...(this.detail.cornice > 0 && z1 - z0 > 2 * this.detail.corniceHeight ? [corniceProfile(this.detail.cornice, this.detail.corniceHeight)] : []),
          ...(look.parapet ? [parapetProfile(this.detail.parapetHeight, this.detail.parapetWidth)] : []),
        ];
        for (const profile of profiles) rings.forEach((r, ri) => add(sweepRing(r as [number, number][], profile, cuts?.[ri]), bare, z1));
        if (look.parapet === 'data') stats.parapetData++; else if (look.parapet === 'decorative') stats.parapetDecorative++;
        if (look.parapet && this.detail.clutter > 0 && frame) {
          for (const box of roofClutter(rings as [number, number][][], frame, look.seed, this.detail.clutter)) {
            const tint = ROOF_BOX_COLOURS[box.kind];
            const tc = tint ? new THREE.Color().setStyle(tint, THREE.LinearSRGBColorSpace) : null;
            add(boxTriangles(box), tc ? { ...bare, color: { r: tc.r, g: tc.g, b: tc.b } } : bare, z1);
            stats.objects++;
          }
        }
        // fx.simulator: a thin metal railing over the parapet, two rails swept along every ring
        // and a post at each corner and every railingPosts metres.
        if (frame && railingOn(look.parapet, e.height - Math.max(0, e.base), frame.size, this.sim)) {
          const metal: Look = { ...bare, color: RAIL_COLOUR };
          const ph = this.detail.parapetHeight, pw = this.detail.parapetWidth;
          for (const profile of railingProfiles(ph, pw, this.sim.railingHeight)) rings.forEach((r, ri) => add(sweepRing(r as [number, number][], profile, cuts?.[ri]), metal, z1));
          rings.forEach((r, ri) => { for (const q of railingPosts(r as [number, number][], this.sim.railingPosts, pw / 2, cuts?.[ri])) add(boxTriangles({ x: q.x, y: q.y, w: 0.05, d: 0.05, h: this.sim.railingHeight, angle: q.angle, kind: 'vent' }), metal, z1 + ph); });
          stats.railings++;
        }
        }
        // fx.simulator: a red obstacle light on a mast at the middle of the tallest flat roofs of
        // the view (a glass tower's too); the light's box is flagged by aGreen = -1 and drawn in its own colour.
        if (frame && !look.crown && aviationOn(e.height - Math.max(0, e.base), aviFrom, look.kind === 3 || !!look.parapet, this.sim)) {
          const ca = Math.cos(frame.angle), sa = Math.sin(frame.angle), hu = frame.size[0] / 2, hv = frame.size[1] / 2;
          const cx = frame.origin[0] + hu * ca - hv * sa, cy = frame.origin[1] + hu * sa + hv * ca;
          const at = insideRings(rings as [number, number][][], cx, cy);
          if (at.inside && at.edge >= 1) {
            const mh = mastHeight(look.seed);
            add(boxTriangles({ x: cx, y: cy, w: 0.3, d: 0.3, h: mh, angle: frame.angle, kind: 'vent' }), { ...bare, color: RAIL_COLOUR }, z1);
            add(boxTriangles({ x: cx, y: cy, w: 1.4, d: 1.4, h: 1.4, angle: frame.angle, kind: 'vent' }), { ...bare, green: -1 }, z1 + mh);
            stats.lights++;
          }
        }
        stats.triangles += (pos.length - before) / 9;
      }
    });
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geom.setAttribute('aNormal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(col), 3));
    geom.setAttribute('aExtrusion', new THREE.BufferAttribute(new Float32Array(ext), 3));
    if (facade) {
      geom.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(edge), 4));
      geom.setAttribute('aFacade', new THREE.BufferAttribute(new Float32Array(fac), 4));
      geom.setAttribute('aGreen', new THREE.BufferAttribute(new Float32Array(green), 1));
      geom.setAttribute('aLitDay', new THREE.BufferAttribute(new Float32Array(litDays), 1));
      geom.setAttribute('aMatte', new THREE.BufferAttribute(new Float32Array(mattes), 1));
      geom.setAttribute('aBuilt', new THREE.BufferAttribute(new Float32Array(builts), 1));
      geom.setAttribute('aRoofUv', new THREE.BufferAttribute(new Float32Array(roofUvs), 2));
    }
    this.casterVersion++;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = geom; this.mesh.visible = true; }
    else {
      this.mesh = new THREE.Mesh(geom, this.material); this.mesh.frustumCulled = false;
      this.mesh.layers.enable(BLOOM_LAYER);
      this.mesh.onBeforeRender = (_r, _s, cam) => { this.uniforms.uBloomPass.value = cam.layers.mask === BLOOM_MASK ? 1 : 0; };
      this.scene.add(this.mesh);
    }
    this.buildTrees(treeData);
    this.detailStats = stats;
    if (buildings.length <= NEAR && nearOnes.length) nearOnes[nearOnes.length - 1].to = pos.length / 3;
    this.nearOnes = nearOnes; this.insideKey = '#'; this.lastEye = null;
    // The mesh stands in for the extrusions only once the buildings' tiles for this view are all in (a build at a cut
    // or on a tile's arrival may hold half the city); until then the extrusions stay and the next tile builds again.
    let loaded = true;
    try { loaded = settled || m.isSourceLoaded(this.buildings); } catch { loaded = true; }
    this.ready = loaded;
    // With fallback 'mesh' the
    // volumes built so far stay, in the day's look, and the next tile builds them again; no plain extrusions between.
    this.mesh.visible = loaded || this.keepMesh;
    this.showExtrusions(!loaded && !this.keepMesh);
    if (!loaded) this.lastKey = '';
    if (hooked) emitFacadeWalls({ map: m, origin: this.origin, walls, uniforms: this.uniforms });
    m.triggerRepaint();
  }

  private dropTrees() {
    if (!this.trees) return;
    this.scene.remove(this.trees);
    for (const m of this.trees.children as THREE.InstancedMesh[]) { m.geometry.dispose(); m.dispose(); }
    this.trees = undefined;
  }

  /** The roof's plants: per tree variant (by the tree's seed) and level of detail one instanced mesh, one for the
   *  low shrubs and one for the carpet's tufts; each turned, scaled +/-25 % and tinted by its seed. */
  private buildTrees(data: number[]) {
    this.dropTrees();
    const n = data.length / 7;
    if (!n) return;
    // slots: the tree variants, then 'shrub', then 'tuft'
    const slots: { ids: number[]; geoms: [THREE.BufferGeometry, string][] }[] = ROOF_TREE_KINDS.map((kind) => ({ ids: [], geoms: [[roofTreeGeometry(kind, 'near'), 'near'], [roofTreeGeometry(kind, 'far'), 'far']] }));
    slots.push({ ids: [], geoms: [[roofShrubGeometry(), 'shrub']] }, { ids: [], geoms: [[tuftGeometry(), 'tuft']] });
    for (let i = 0; i < n; i++) {
      const kind = data[i * 7 + 6];
      slots[kind === 0 ? ROOF_TREE_KINDS.indexOf(roofTreeVariant(data[i * 7 + 5] * 7.31)) : ROOF_TREE_KINDS.length + kind - 1].ids.push(i);
    }
    const group = new THREE.Group();
    this.trees = group;
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
    slots.forEach(({ ids, geoms }, k) => {
      for (const [geom, lod] of geoms) {
        if (!ids.length) { geom.dispose(); continue; }
        const mesh = new THREE.InstancedMesh(geom, this.treeMaterial, ids.length);
        mesh.frustumCulled = false; mesh.userData.lod = lod;
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3), 3);
        ids.forEach((i, j) => {
          const [x, y, z, h, r, tone, kind] = data.slice(i * 7, i * 7 + 7);
          const jt = instanceJitter(Math.round(x * 10), Math.round(y * 10), k);
          q.setFromAxisAngle(up, jt.turn);
          // a tree's crown is 0.3 m wide in its unit geometry, a shrub's and a tuft's 1 m
          const w = kind === 0 ? r / 0.3 : 2 * r;
          p.set(x, y, z); sc.set(w * jt.scale, w * jt.scale, h * jt.scale);
          mesh.setMatrixAt(j, mtx.compose(p, q, sc));
          // A light fresh green per plant (core/roof-trees.ts roofTreeGreen; raw values, the shader does no
          // conversion), a slight tint by the seed; the carpet a touch yellower (sedum)
          const [tr, tg, tb] = roofTreeGreen(Math.min(1, tone * 0.7 + jt.tint * 0.3)); c.setRGB(kind === 2 ? Math.min(1, tr * 1.12) : tr, kind === 2 ? Math.min(1, tg * 1.06) : tg, kind === 2 ? tb * 0.9 : tb);
          mesh.setColorAt(j, c);
        });
        group.add(mesh);
      }
    });
    this.scene.add(group);
  }

  /** The prisms holding the eye (core/volume-view.ts eyeInPrism) as a back-face copy, so a building the camera
   *  stands in shows its inner walls (as MapLibre's extrusions do) instead of vanishing. Checked when the eye moves. */
  private updateInside() {
    const eye = this.uniforms.uEye.value as THREE.Vector3;
    if (this.lastEye && this.lastEye.distanceToSquared(eye) < 0.25) return;
    this.lastEye = (this.lastEye ?? new THREE.Vector3()).copy(eye);
    const hit = this.nearOnes.filter((n) => eyeInPrism(n.rings as [number, number][][], n.z0, n.z1, [eye.x, eye.y, eye.z]));
    const key = hit.map((n) => n.from).join(',');
    if (key === this.insideKey) return;
    this.insideKey = key;
    if (this.inside) { this.scene.remove(this.inside); this.inside.geometry.dispose(); this.inside = undefined; }
    const src = this.mesh?.geometry;
    if (!hit.length || !src) return;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) {
      const a = attr as THREE.BufferAttribute, k = a.itemSize, parts: number[] = [];
      for (const n of hit) for (let i = n.from * k; i < n.to * k; i++) parts.push(a.array[i] as number);
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts), k));
    }
    if (!this.insideMaterial) { this.insideMaterial = this.material.clone(); this.insideMaterial.uniforms = this.uniforms; this.insideMaterial.side = THREE.BackSide; }
    this.inside = new THREE.Mesh(g, this.insideMaterial);
    this.inside.frustumCulled = false;
    this.scene.add(this.inside);
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    this.uniforms.uYearNow.value = revealClock.year; this.uniforms.uYearGate.value = revealClock.gate;
    this.uniforms.uOnlyDated.value = revealClock.onlyDated || this.facade.onlyDated ? 1 : 0;
    if (!this.renderer || !this.map || !this.mesh?.visible || !this.mesh.geometry.getAttribute('position')?.count) return;
    if (args.defaultProjectionData.projectionTransition > 0.01) return;
    this.applyLight(this.map);
    this.applyShadowField(this.map);
    this.applyLoadField(this.map);
    if (this.facade.enabled) {
      // The clip's windows-coming-on gain, the rooms and the street's bounce, as the city layer reads them.
      this.uniforms.uShare.value = this.baseShare * windowsGain();
      this.uniforms.uCandleT.value = this.treeStill ? 0 : animSeconds();
      { const r = roomsNow(); this.uniforms.uRoom.value = r.depth; this.uniforms.uRoomMix.value = r.mix; }
      { const b = bounceNow(); this.uniforms.uBounce.value = b.strength; this.uniforms.uBounceBand.value = b.band; if (b.color) this.uniforms.uBounceColor.value.set(b.color); else this.uniforms.uBounceColor.value.copy(this.uniforms.uWarm.value); }
    }
    // LOD: under fx.roofGarden.treesFromZoom only the lawn's texture.
    // LOD by distance: the far cards just above it, the near ones from treesFromZoom + 1.
    if (this.trees) {
      const z = this.map.getZoom(), on = this.garden.enabled && z >= this.garden.treesFromZoom;
      this.trees.visible = on;
      // the understorey closer still: the shrubs from treesFromZoom + 2, the carpet's tufts from + 3
      const tf = this.garden.treesFromZoom;
      for (const m of this.trees.children) m.visible = roofPlantShown(m.userData.lod, z, tf, ROOF_TREE_FAR_ZOOM);
      this.treeMaterial.uniforms.uTime.value = foliageClock(this.treeStill);
      this.treeMaterial.uniforms.uWind.value = this.treeStill ? 0 : 1;
    }
    setLayerCamera(this.camera, args, this.origin);
    setEye(this.uniforms, this.camera);
    setRlCsm(this.map, this.origin, this.uniforms);
    this.updateInside();
    gpuTime(this.renderer.getContext(), this.id, () => drawLayer(this.renderer!, this.scene, this.camera, args, this.origin)); // &perf=1 (three/gpu-timer.ts)
    if (this.trees?.visible && !this.treeStill) nextFrame(this.map);
  }
}
