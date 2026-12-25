// What every effect does on the flat 2D map. One entry per fx key (the theme's `fx`, a preset's, a story step's):
// 'keep' = it is already a MapLibre layer, a DOM element or a value others read, drawn as it is; 'skip' = 3D only or
// too heavy for a phone (Three.js layers, particles, post effects), left out as if the theme never asked for it;
// 'flat' = it has a 2D equivalent, named in `as`. The map's side (map/lite-map.ts) flattens what is left: the
// extrusions to their footprints, no terrain, Mercator, pitch 0, and no custom (Three.js) layer drawn. A key nobody
// declared is KEPT (changed from the first version, which left it out and so hid 2D things such as a legend or a note
// in the story): the net in map/lite-map.ts already keeps any 3D it brings off the flat map, so the story's texts and
// numbers stay the same. Declaring a heavy effect `skip` saves the phone its cost. The tests list the undeclared keys
// (core/lite-fx.test.ts) and fail on an entry that names no real key.
import { deepMerge } from './fx';
import type { Theme } from './types';

export type LiteBehavior =
  | 'keep'
  | 'skip'
  | { flat: string; set?: Record<string, unknown>; fix?: (own: Record<string, unknown>) => Record<string, unknown> }
  | { skip: true; off: Record<string, unknown> };

const K = 'keep' as const, S = 'skip' as const;
const many = (keys: string, b: LiteBehavior): Record<string, LiteBehavior> => Object.fromEntries(keys.trim().split(/\s+/).map((k) => [k, b]));

export const LITE_FX: Record<string, LiteBehavior> = {
  // 2D already: style layers, labels, legends, cards, values other effects read.
  ...many(`glow light fog hillshade imagery hex story pins motion heat joy hud labels waterLabels water weather figure
    quality uncertainty reliefLight scan debug vision timecode keys stats hypso route duotone tear drawn ring parkGrow
    satellite mainRoad dorling censusWipe viewshedReveal poiLabels sightLine outline seen treeOrder treeHero clipMap
    nationalGrid leaderLabels modelStreams fieldMosaic chosen pitches helipads kerbs burst twilightSky crossings
    techOverlay shopFronts paramCard overcast phoneFrame ascii treeSeason lightColor traffic trafficGain roadLamps
    windowLights routeRibbon serviceZones serviceRings detail innerGlow labelHalo groundGlow shoreHalo valleyFog
    chapter vitrine diorama grade wetStreets nightVeil portal sheetFade sheetLife sheetWindow pulse atmosphere ghost
    cards viewshed cameraGround ink sunWarmth frameNote scaleCounter cycleLanes closeup gridFloor contourLines
    tasteLandscape floodlit beacon driveSigns chase vehicle
    agreeReveal askMap askMarker baseLabels camFor chart2 chartOnly circleScaleFor cityLabels cityTrees emptyCircles
    energyRoofs enterMarker greenWaterfall groundTones infoAfter lensFlare miniGlobe noiseAgreement officialNoise
    outlineIn powerPulses quizMap revealCities roofColors scaleBar soundEmph soundLegend soundSplit soundSweep
    stepInside stepLegend stepLegendAfter treeLod walkTour palettePerBuilding kumiko focusRadius`, K),
  // 3D only, or too heavy: Three.js layers, particles, post effects, the sky and the relief as volumes.
  ...many(`windows lamps aerial precip sunArc paint navMarks trails spikes arcs island tiltShift exploded flags chimneys
    cones flyingCars xray uvLamp sectionBlock riverPulses lensDrops styleWipe sceneTitle gloss bridges crows stars
    skyLabels streetLamps furniture shopSigns cars transit reflections waterMirror sensorSpheres fireflies noiseWaves
    noiseVolume soundRelief solarPanels reliefRuler treeBalls grass leaves petals lifts pulses streetSurface riverBanks
    rainGardens snow maquettes facades realFacade buildingDetail facadeShader simulator realismMax facadePlants
    roofGarden roofSolar fogHeight gi bloom clouds sunriseFront paving realismLight roofs terrainLift extrusionRise
    blueHour lightsOn lightMap pressedZone contactShadow bokeh filmLens neonStreets bounce farFocus titlePass lampSky
    shapeReveal rooms
    carLift godRays greenWave hexTrees markArea parkBirds parkPeople parkRamp parkTrees soundCity streetTrees
    sunShadows supertrees tractorBeam gridCage paperEdge planOblique`, S),
  // On by default, so taken off by name.
  edges: { skip: true, off: { enabled: false } },
  // With a 2D equivalent.
  extrusion: { flat: 'the footprints flat on the map, in the same colors (a choropleth by height where the 3D colored by height)', set: { shader: false } },
  terrain: { flat: 'no 3D relief: the shaded relief (hillshade) and the contour lines stay' },
  hectareRise: { flat: 'the flat cells, cut at the epoch rising, on the same clock (the columns left out)' },
  densityRelief: { flat: "the module's flat density layer under it (the risen relief left out)", set: { enabled: false } },
  relief: { flat: 'the relief techniques drawn as tiles stay; the wireframe terrain is left out', fix: (own) => (own.mode === 'wireframe' ? { mode: 'off' } : {}) },
  reveal: { flat: 'the layers cut at the year shown (the growing volumes left out)' },
};

/** The theme's effects (the `effects` list) that are Three.js layers: left out on the flat map. */
export const LITE_EFFECTS_OFF = ['traffic', 'windows', 'lamps'] as const;

/** The modules whose effects in the chain of Three.js layers are plain MapLibre layers: these keep theirs; every
 *  other module's Three.js layer (volumes, roofs, facades, trails, arcs, the sound surfaces) is left out. */
export const LITE_CHAIN_MODULES = ['retea', 'miros'] as const;

export const liteBehavior = (key: string): LiteBehavior => LITE_FX[key] ?? K;
export const liteKind = (key: string): 'keep' | 'skip' | 'flat' => { const b = liteBehavior(key); return b === K ? 'keep' : b === S || 'skip' in b ? 'skip' : 'flat'; };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A theme's `fx` (with a step's merged in) as the flat map takes it. Never changes what it is given. */
export function liteFx(fx: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, own] of Object.entries(fx ?? {})) {
    const b = liteBehavior(key);
    if (b === K) out[key] = own;
    else if (b !== S && 'flat' in b) out[key] = isObject(own) ? deepMerge(own, { ...(b.set ?? {}), ...(b.fix?.(own) ?? {}) }) : own;
  }
  // What is on by default, or has its own switch, is set by name whether the theme mentions it or not.
  for (const [key, b] of Object.entries(LITE_FX)) {
    if (b === K || b === S) continue;
    const patch = 'skip' in b ? b.off : b.set;
    if (patch) out[key] = deepMerge(isObject(out[key]) ? out[key] as Record<string, unknown> : {}, patch);
  }
  return out;
}

const cache = new WeakMap<object, Theme>();
/** The theme for the flat map: its fx through liteFx, its Three.js effects off. The same theme gives the same object. */
export function liteTheme(theme: Theme): Theme {
  let t = cache.get(theme);
  if (!t) {
    const off = new Set<string>(LITE_EFFECTS_OFF);
    t = { ...theme, fx: liteFx(theme.fx as Record<string, unknown> | undefined) as Theme['fx'], ...(theme.effects ? { effects: theme.effects.filter((e) => !off.has(e as string)) } : {}) };
    cache.set(theme, t);
  }
  return t;
}

/** The tools that only make sense on the 3D map (the sky from the ground, the diorama, the 3D model, then / now in
 *  perspective, the path's profile in 3D, the plan view (already flat), the ride, the drive, the splats, the flight
 *  chase, the photo spheres): left out of the tool list on the flat map, so no button leads to a 3D that is not there. */
export const LITE_TOOLS_OFF = ['onSky', 'onDiorama', 'onModel', 'onThen', 'onPath', 'onPlan', 'onRide', 'onDrive', 'onSplat', 'onChase', 'onSpheres'] as const;

/** The tool handlers as the flat map offers them (a new object; the others unchanged). */
export function liteTools<T extends object>(tools: T): T {
  const out = { ...tools } as Record<string, unknown>;
  for (const k of LITE_TOOLS_OFF) if (k in out) out[k] = undefined;
  return out as T;
}
