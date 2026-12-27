// The tuning layer: every look parameter has a path in the theme (street.*, lights.*, fx.*), a default (today's
// value, so nothing changes until tuned), and a range for the `?tune=1` panel. A preset (`themes/<id>/presets/<name>.json`)
// and the panel's edits are partial themes merged over the resolved theme; "Copy JSON" gives back only what changed,
// ready to paste into theme.json.

import { PIXEL_CLOUD } from './pixel-cloud';
import { RING } from './ring-reveal';
import { TRAFFIC } from './traffic-source';
import { WATER } from './water';
import { PARK_GROW } from './park-grow';
import { SATELLITE } from './satellite-epochs';
import { DORLING, MAIN_ROAD } from './floresti-look';
import { CENSUS_WIPE } from './census-wipe';
import { FLYING_CARS } from './flying-cars';
import { BLOOM } from './bloom';
import { DENSITY_RELIEF } from './density-relief';
import { SOUND_RELIEF } from './sound-relief';
import { SOLAR_PANELS } from './solar-panels';
import { VIEWSHED_REVEAL } from './viewshed-reveal';
import { POI_LABELS } from './poi-labels';
import { SIGHT_LINE } from './sight-line-look';
import { OUTLINE } from './outline-look';
import { CLOUDS } from './clouds';
import { LOOK_FX } from '../fx/registry';
import { FIGURE } from './figure';
import { UNCERTAINTY } from './uncertainty';
import { RELIEF } from './relief-classes';
import { RELIEF_LIGHT } from './relief-light';
import { AERIAL } from './volumes';
import { NOISE_WAVES } from './noise-waves';
import { NOISE_VOLUME } from './noise-volume';
import { readSoundAnim } from './sound-particles';
import { SCAN } from './scan';
import { INK } from './ink';
import { HEIGHT_FOG } from './height-fog';
import { VIEWSHED } from './viewshed-look';
import { CAMERA_GROUND } from './camera-ground-look';

import { SUN_ARC } from './sun-arc';
import { SUN_DISC } from './sun-disc';
import { QUALITY } from './quality';
import { PAINT } from './paint-look';

import { REVEAL } from './reveal';
import { TRAILS } from './trails-look';
import { HYPSO } from './hypso';
import { TILT_SHIFT } from './tilt-shift';
import { ROUTE } from './route';
import { SPIKES } from './pop-spikes';
import { ARCS } from './arcs';
import { DIORAMA, VITRINE } from './diorama-view';
import { ISLAND } from './island';
import { DUOTONE } from './duotone';
import { TEAR } from './torn-paper';
import { DRAWN } from './drawn-reveal';
import { EXPLODED } from './exploded';
import { FLAGS } from './flags';
import { CHIMNEYS } from './chimneys';
import { CONES } from './cones';
import { BEACON } from './beacon';
import { STYLE_WIPE } from './style-wipe';
import { LENS_DROPS } from './lens-drops';
import { UV_LAMP } from './uv-lamp';
import { OFFICIAL_FLOOD } from './official-flood';
import { FLOOD_WATER } from './flood-water';
import { SECTION_BLOCK } from './section-block';
import { LEADER_LABELS } from './leader-labels';
import { RIVER_PULSES } from './river-pulses';
import { cyberDefaults } from './cyber-city';
import { TREE_FIREFLIES } from './tree-fireflies';
import { FLIGHT_FIREFLIES } from './flight-fireflies';
import { FLAME_WAVES, QUAKE_HISTORY, QUAKE_PULSES } from './quake-pulses';
import { WAVE_FRONTS } from './wave-fronts';
import { FELT_SPARKS } from './felt-sparks';
import { ART_GLOBE } from './art-globe';
import { FIREFLIES } from './fireflies';
import { MOBILITY } from './mobility';
import { GRID_FLOOR } from './grid-floor';
import { withDetail } from './detail-level';
import { SCENE_TITLE } from './scene-title';
import { GRASS } from './grass';
import { GLOSS } from './gloss-spheres';
import { BRIDGES } from './bridges';
import { CROWS } from './crows';
import { STARS } from './night-stars';
import { SKY_LABELS } from './sky-labels';
import { TREE_HERO } from './tree-hero';
import { BLUE_HOUR } from './blue-hour';
import { FACADE_PLANTS, FACADE_REAL, ROOF_GARDEN, ROOF_SOLAR } from './facade-real';
import { BUILDING_DETAIL } from './building-detail';
import { FACADE_SHADER } from './facade-shader';
import { SIMULATOR } from './simulator-look';
import { REALISM_MAX } from './realism-max';
import { STREET_LAMPS } from './street-lamps';
import { TECH_OVERLAY } from './tech-overlay';
import { SENSOR_SPHERES } from './sensor-spheres';
import { CARS } from './cars';
import { TRANSIT } from './transit';
import { PHONE_FRAME } from './phone-frame';
import { ASCII } from './ascii';
import { LIFTS } from './lifts';
import { PULSES } from './pulses';
import { GRADE } from './grade';
import { FRAME_NOTE, SUN_WARMTH, SUNRISE_FRONT } from './sunrise-front';
import { SCALE_COUNTER } from './scale';
import { CLOSEUP } from './closeup';

import { REALISM_LIGHT } from './realism-light';
import { WET_STREETS } from './wet-streets';
import { STREET_SURFACE } from './street-surface';

import { NIGHT_VEIL } from './night-veil';
import { EXTRUSION_RISE } from './building-rise';
import { PORTAL } from './portal';
import { SHEET_WINDOW } from './sheet-window';
import { SHEET_FADE } from './sheet-fade';
import { TERRAIN_LIFT } from './terrain-lift';
import { SHEET_LIFE } from './sheet-life';
import { HEAT } from './heat';
import { PRECIP } from './precip';
import { JOY } from './joy';
import { HUD } from './hud';

import { PULSE } from './pulse';
import { HECTARE_RISE } from './hectare-rise-look';
import type { Theme } from './types';
// Each family's defaults in ./fx/defaults/<name>.ts (a function: every call gets fresh objects); fxDefaults one line per family.
import { glow as glowDefaults } from './fx/defaults/glow';
import { light as lightDefaults } from './fx/defaults/light';
import { fog as fogDefaults } from './fx/defaults/fog';
import { windows as windowsDefaults } from './fx/defaults/windows';
import { lamps as lampsDefaults } from './fx/defaults/lamps';
import { edges as edgesDefaults } from './fx/defaults/edges';
import { hillshade as hillshadeDefaults } from './fx/defaults/hillshade';
import { extrusion as extrusionDefaults } from './fx/defaults/extrusion';
import { imagery as imageryDefaults } from './fx/defaults/imagery';
import { hex as hexDefaults } from './fx/defaults/hex';
import { terrain as terrainDefaults } from './fx/defaults/terrain';
import { story as storyDefaults } from './fx/defaults/story';
import { pins as pinsDefaults } from './fx/defaults/pins';
import { motion as motionDefaults } from './fx/defaults/motion';
import { labels as labelsDefaults, isPostedTheme } from './fx/defaults/labels';
import { waterLabels as waterLabelsDefaults } from './fx/defaults/waterLabels';
import { water as waterDefaults } from './fx/defaults/water';
import { weather as weatherDefaults } from './fx/defaults/weather';
import { debug as debugDefaults } from './fx/defaults/debug';
import { vision as visionDefaults } from './fx/defaults/vision';
import { timecode as timecodeDefaults } from './fx/defaults/timecode';
import { keys as keysDefaults } from './fx/defaults/keys';
import { driveSigns as driveSignsDefaults } from './fx/defaults/driveSigns';
import { navMarks as navMarksDefaults } from './fx/defaults/navMarks';
import { stats as statsDefaults } from './fx/defaults/stats';
import { contourLines as contourLinesDefaults } from './fx/defaults/contourLines';
import { seen as seenDefaults } from './fx/defaults/seen';
import { treeOrder as treeOrderDefaults } from './fx/defaults/treeOrder';
import { nationalGrid as nationalGridDefaults } from './fx/defaults/nationalGrid';
import { mapGraticule as mapGraticuleDefaults } from './fx/defaults/mapGraticule';
import { worldRelief as worldReliefDefaults } from './fx/defaults/worldRelief';
import { topoLabels as topoLabelsDefaults } from './fx/defaults/topoLabels';
import { flatBuildings as flatBuildingsDefaults } from './fx/defaults/flatBuildings';
import { stereo70Precision as stereo70PrecisionDefaults } from './fx/defaults/stereo70Precision';
import { tissot as tissotDefaults } from './fx/defaults/tissot';
import { projectionMorph as projectionMorphDefaults } from './fx/defaults/projectionMorph';
import { xray as xrayDefaults } from './fx/defaults/xray';
import { modelStreams as modelStreamsDefaults } from './fx/defaults/modelStreams';
import { tasteLandscape as tasteLandscapeDefaults } from './fx/defaults/tasteLandscape';
import { fieldPhotoCards as fieldPhotoCardsDefaults } from './fx/defaults/fieldPhotoCards';
import { unknownStripes as unknownStripesDefaults } from './fx/defaults/unknownStripes';
import { unire as unireDefaults } from './fx/defaults/unire';
import { dishMorph as dishMorphDefaults } from './fx/defaults/dishMorph';
import { tasteRelief as tasteReliefDefaults } from './fx/defaults/tasteRelief';
import { fieldMosaic as fieldMosaicDefaults } from './fx/defaults/fieldMosaic';
import { chosen as chosenDefaults } from './fx/defaults/chosen';
import { pitches as pitchesDefaults } from './fx/defaults/pitches';
import { floodlit as floodlitDefaults } from './fx/defaults/floodlit';
import { helipads as helipadsDefaults } from './fx/defaults/helipads';
import { kerbs as kerbsDefaults } from './fx/defaults/kerbs';
import { shopFronts as shopFrontsDefaults } from './fx/defaults/shopFronts';
import { shopSigns as shopSignsDefaults } from './fx/defaults/shopSigns';
import { reflections as reflectionsDefaults } from './fx/defaults/reflections';
import { routeRibbon as routeRibbonDefaults } from './fx/defaults/routeRibbon';
import { serviceZones as serviceZonesDefaults } from './fx/defaults/serviceZones';
import { serviceRings as serviceRingsDefaults } from './fx/defaults/serviceRings';
import { innerGlow as innerGlowDefaults } from './fx/defaults/innerGlow';
import { reliefRuler as reliefRulerDefaults } from './fx/defaults/reliefRuler';
import { labelHalo as labelHaloDefaults } from './fx/defaults/labelHalo';
import { groundGlow as groundGlowDefaults } from './fx/defaults/groundGlow';
import { shoreHalo as shoreHaloDefaults } from './fx/defaults/shoreHalo';
import { valleyFog as valleyFogDefaults } from './fx/defaults/valleyFog';
import { firefly as fireflyDefaults } from './fx/defaults/firefly';
import { chromaticHillshade as chromaticHillshadeDefaults } from './fx/defaults/chromaticHillshade';
import { stadiums as stadiumsDefaults } from './fx/defaults/stadiums';
import { satelliteNight as satelliteNightDefaults } from './fx/defaults/satelliteNight';
import { treeBalls as treeBallsDefaults } from './fx/defaults/treeBalls';
import { GENERALIZE } from './generalize';
import { leaves as leavesDefaults } from './fx/defaults/leaves';
import { petals as petalsDefaults } from './fx/defaults/petals';
import { windFlow as windFlowDefaults } from './fx/defaults/windFlow';
// The environment engine: fx.windParticles is an alias of fx.windFlow, one wind effect
// (core/environment/wind-alias.ts).
import { withWindAlias } from './environment/wind-alias';
import { hexBoard as hexBoardDefaults } from './fx/defaults/hexBoard';
import { chapter as chapterDefaults } from './fx/defaults/chapter';
import { riverBanks as riverBanksDefaults } from './fx/defaults/riverBanks';
import { rainGardens as rainGardensDefaults } from './fx/defaults/rainGardens';
import { atmosphere as atmosphereDefaults } from './fx/defaults/atmosphere';
import { ghost as ghostDefaults } from './fx/defaults/ghost';
import { roofs as roofsDefaults } from './fx/defaults/roofs';
import { snow as snowDefaults } from './fx/defaults/snow';
import { maquettes as maquettesDefaults } from './fx/defaults/maquettes';
import { facades as facadesDefaults } from './fx/defaults/facades';
import { cards as cardsDefaults } from './fx/defaults/cards';
import { gi as giDefaults } from './fx/defaults/gi';
import { buildingStyle as buildingStyleDefaults } from './fx/defaults/buildingStyle';
import { balloons as balloonsDefaults } from './fx/defaults/balloons';
import { groundImagery as groundImageryDefaults } from './fx/defaults/groundImagery';
import { SEASON_WIND } from './season-wind';
// The panel's list of parameters (one folder per family) lives in fx-families.ts and loads with the panel.
export type { FxParam, FxFamily } from './fx-families';

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Objects merged at every depth; arrays and values of `over` replace; undefined in `over` keeps the base. */
export function deepMerge<T>(base: T, over: unknown): T {
  if (!isObject(over)) return (over === undefined ? base : over) as T;
  if (!isObject(base)) return deepMerge({} as T, over);
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = v === undefined ? out[k] : isObject(v) && isObject(out[k]) ? deepMerge(out[k], v) : isObject(v) ? deepMerge({}, v) : v;
  return out as T;
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (isObject(o) ? o[k] : Array.isArray(o) ? o[Number(k)] : undefined), obj);
}

/** A copy of `obj` with `value` at `path` (objects created on the way). */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [k, ...rest] = path.split('.');
  // An index into an array (fx.ink.thresholds.1) keeps the array an array.
  if (Array.isArray(obj) && /^\d+$/.test(k)) { const a = [...obj]; a[Number(k)] = rest.length ? setPath(a[Number(k)], rest.join('.'), value) : value; return a as T; }
  const o: Record<string, unknown> = isObject(obj) ? obj : {};
  return { ...o, [k]: rest.length ? setPath(o[k], rest.join('.'), value) : value } as T;
}

/** Only what `tuned` changes against `base`, nested as in the theme ({} when nothing). */
export function changed(base: unknown, tuned: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isObject(tuned)) return out;
  for (const [k, v] of Object.entries(tuned)) {
    const was = isObject(base) ? base[k] : undefined;
    if (isObject(v)) { const sub = changed(was, v); if (Object.keys(sub).length) out[k] = sub; }
    else if (JSON.stringify(v) !== JSON.stringify(was)) out[k] = v;
  }
  return out;
}

/** The effects' look values (fx.*): today's hard-coded values, some taken from the theme's own tokens. */
export function fxDefaults(theme?: Pick<Theme, 'ui'>) {
  return {
    glow: glowDefaults(),
    light: lightDefaults(theme),
    fog: fogDefaults(),
    windows: windowsDefaults(),
    lamps: lampsDefaults(),
    // The buildings' outlines, on in every theme (they were tied to the lit windows: a day theme had none).
    edges: edgesDefaults(theme),
    // `module` the modules' hillshade strength (the relief
    // module's), `night` its share at night, `altitude` the light's height in degrees (0 = MapLibre's own; low = grazing).
    // The hillshade's own colours ('' = the module's).
    hillshade: hillshadeDefaults(),
    extrusion: extrusionDefaults(),
    // Aerial perspective on the buildings' volumes (slop-newyork item 11); needs fx.extrusion.shader.
    aerial: { ...AERIAL },
    // The aerial imagery's grade: the ortho module's own values today. Far out (farZoom) the photo is drained to
    // farSaturation, by nearZoom it has its colour (saturation) back.
    imagery: imageryDefaults(),
    // From fadeFrom to fadeTo (zoom) the cells fade to fadeMin, the aggregate giving way to the things it counts.
    hex: hexDefaults(),
    // `maxzoom` > 0 builds the relief from a coarser DEM (fewer
    // terrain tiles to drape every layer into); 0 = the source's own.
    terrain: terrainDefaults(),
    story: storyDefaults(),
    // Lollipop pins: the story's callouts lifted on a stalk (px; 0 = on the point, as today), in a pill. F26 (Le
    // Cartographe): `paper` puts the label in a white box with a dark border, whatever the theme (the monuments).
    pins: pinsDefaults(),
    // Motion: the theme crossfade in seconds, 0 = the theme changes at once (today).
    motion: motionDefaults(),
    heat: { ...HEAT },
    precip: { ...PRECIP },
    joy: { ...JOY },
    hud: { ...HUD },
    labels: labelsDefaults(isPostedTheme(theme), (theme as { mode?: string } | undefined)?.mode === 'dark'),
    // EB Garamond Italic for the water names, self-hosted (OFL) and drawn by MapLibre's font-faces from the file
    // itself; Noto Sans Italic stays as the fallback for letters the file does not cover. F25 (Le Cartographe): seas
    // and lakes in spaced capitals of the upright face, rivers in the italic; the atlas blue on a light theme when
    // `color` is empty (a dark theme keeps its cool mix).
    waterLabels: waterLabelsDefaults(),
    // The water layer's colours by class: comma colours from shallow to deep; ditches and streams take the shallow
    // end, canals the middle, rivers the deep end. Empty = the theme's blue.
    water: waterDefaults(),
    // The real temperature at the clock's hour beside the clock.
    weather: weatherDefaults(),
    // People at human scale: a standing figure for scale, a walker on a ride's route.
    figure: { ...FIGURE },
    // The Sun's path over the map: the day's arc, the hours, the solstices, an eclipse's phases.
    sunArc: { ...SUN_ARC },
    // The Sun's disc at its true size and computed direction, anchored on the camera (core/sun-disc.ts); off by default.
    sunDisc: { ...SUN_DISC },
    // Automatic quality: the look stepped down while the frame rate stays low; exports stay at full.
    quality: { ...QUALITY },
    // The painterly look: a Kuwahara filter under the labels, an oil sketch of the map.
    paint: { ...PAINT },
    // Uncertainty as transparency: the source's level and estimates drawn less opaque, the legend says why.
    uncertainty: { ...UNCERTAINTY },
    // Relief as in QGIS: slope, aspect or a wireframe instead of only the hillshade.
    relief: { ...RELIEF },
    reliefLight: { ...RELIEF_LIGHT },
    // The scanner: a sweeping band or circle showing what the city is made of.
    scan: { ...SCAN },
    // How it's made: the Three.js layers as wireframe, normals or one colour per layer (three/layer-camera.ts).
    debug: debugDefaults(),
    // The page as seen with a colour vision deficiency (ui/VisionFilter.tsx), for the visual pass; never in a clip.
    vision: visionDefaults(),
    timecode: timecodeDefaults(),
    keys: keysDefaults(),
    // The driving signs: the street's limit and lane arrows over the road ahead, the driving header.
    driveSigns: driveSignsDefaults(),
    // The painted marks of the streets: lane lines, zebras and turn arrows from OSM, only where tagged.
    navMarks: navMarksDefaults(),
    stats: statsDefaults(),
    reveal: { ...REVEAL },
    trails: { ...TRAILS },
    hypso: { ...HYPSO },
    tiltShift: { ...TILT_SHIFT },
    route: { ...ROUTE },
    spikes: { ...SPIKES },
    arcs: { ...ARCS },
    diorama: { ...DIORAMA },
    island: { ...ISLAND },
    duotone: { ...DUOTONE },
    tear: { ...TEAR },
    drawn: { ...DRAWN },
    exploded: { ...EXPLODED },
    flags: { ...FLAGS },
    chimneys: { ...CHIMNEYS },
    cones: { ...CONES },
    beacon: { ...BEACON },
    gridFloor: { ...GRID_FLOOR },
    // Vector contours with their height on the line (map/contour-lines.ts); colour '' = the theme's ink.
    // `interval` 0 = by zoom (the raster contours' steps), else fixed metres (index contours at five times it);
    // `rise` seconds = the relief rising from `from` to `to` metres over the step (0 = all at once).
    // `delay` s before the contours start, `solo` s = the other lines fade out before and back after, `grow` s =
    // the 3D terrain grows from flat (core/contour-rise.ts valleyAt).: `radial` metres = the rise also grows as a disc from `centre` ([lng, lat]; empty = the place's centre).
    contourLines: contourLinesDefaults(),
    // The GHSL hectares rising epoch by epoch (core/hectare-rise.ts, map/hectare-rise.ts).
    hectareRise: { ...HECTARE_RISE },
    // The city, its neighbours one by one, its county (core/ring-reveal.ts).
    ring: { ...RING },
    // The hero car park, the city's car parks, their square (core/park-grow.ts).
    parkGrow: { ...PARK_GROW },
    satellite: { ...SATELLITE },
    mainRoad: { ...MAIN_ROAD },
    dorling: { ...DORLING },
    // The census per cell, the model wiping in on the same scale, then the gap (core/census-wipe.ts).
    censusWipe: { ...CENSUS_WIPE },
    flyingCars: { ...FLYING_CARS },
    // The places' density as a relief rising from the centre (map/density-relief.ts).
    densityRelief: { ...DENSITY_RELIEF },
    // The surveyed visible area revealed outward from the viewpoint (map/viewshed-reveal.ts).
    viewshedReveal: { ...VIEWSHED_REVEAL },
    // The place's points of interest labelled on the close steps (core/poi-labels.ts).
    poiLabels: { ...POI_LABELS },
    // The line of sight to a probe, computed on bare ground (map/sight-line.ts).
    sightLine: { ...SIGHT_LINE },
    // A thin outline from a file of the app's own (map/outline.ts).
    outline: { ...OUTLINE },
    // The buildings a viewpoint sees (a 0/1 flag the pipeline writes on each, e.g. seen_esb) in
    // the theme's accent, walls and roofs; the others as they are.
    seen: seenDefaults(),
    // The trees lit in the order they were mapped (core/tree-order.ts, map/tree-order.ts): over `seconds` by node id
    // along the quantiles `ids`, then the estimated crowns over `crowns` seconds (0 = off); `groups` false hides the
    // trees' group bubbles.: each tree leafs out (core/tree-bloom.ts, three/tree-bloom-layer.ts; `bloom` false: they
    // pop in as before) in the theme's own tree colour, `climax` times slower through the largest rise of
    // trees.mapped_by_year, `lead` seconds already run at the step's first frame. `pace` 'series' runs the years at an
    // even speed so the leafing is as fast as the trees were mapped each year (core/tree-bloom.ts seriesPace);
    // `crownsAt` the seconds into the step the crowns start fading in (-1: after the sweep; false: hidden all step);
    // `first` one tree lit `at` seconds into the step and its `near` nearest mapped neighbours coming in between
    // `from` and `to` seconds (the clip's first point), kept lit by the steps that name it again: `faint` the share of
    // their light the neighbours hold from the step's first frame (the alley faintly lit when the clip opens), the
    // first point lit within 0.3 s (core/tree-order.ts). `keep` the leaves stay open once out (hero.keep for "Your
    // turn"'s one tree); `firstLife` the radial order's first tree's own seconds to leaf out.
    treeOrder: treeOrderDefaults(),
    // The trees as a step's main image (core/tree-hero.ts), off by default.
    treeHero: { ...TREE_HERO, areas: [] as [number, number, number][] },
    /** What a clip's scene keeps of the map (core/clip-map.ts), read only while a clip plays or exports. */
    clipMap: null as null | import('./clip-map').ClipMap,
    // The Stereo70 national grid (map/national-grid.ts) where the place has it.
    nationalGrid: nationalGridDefaults(),
    // The graticule on the map, finer with the zoom (map/graticule.ts), off by default.
    mapGraticule: mapGraticuleDefaults(),
    // The world's shaded relief on the map's globe (map/world-relief.ts), off by default.
    worldRelief: worldReliefDefaults(),
    // The topographic sheet's names (map/topo-labels.ts), off by default.
    topoLabels: topoLabelsDefaults(),
    // The basemap's flat buildings in a step's own color (map/flat-buildings.ts), off by default.
    flatBuildings: flatBuildingsDefaults(),
    // Stereo 70's precision layers for the Story (map/stereo70-precision.ts), off by default.
    stereo70Precision: stereo70PrecisionDefaults(),
    // Tissot's indicatrices, Web Mercator against the equal-area projection (core/tissot.ts, map/tissot.ts).
    tissot: tissotDefaults(),
    // The morph between projections drawn over the clip's frame (ui/clip-overlay/projection-morph-draw.ts).
    projectionMorph: projectionMorphDefaults(),
    // The X-ray globe with the Vrancea nest (map/xray-quakes.ts): the veil's darkness, the depth's scale (1 = real),
    // the points' base size (px at M4); colours '' = the theme's sun (shallow) and secondary accent (deep).
    xray: xrayDefaults(),
    // The UV lamp that brings the hidden waters out (core/uv-lamp.ts, three/uv-lamp-layer.ts).
    uvLamp: { ...UV_LAMP },
    // The terrain block cut along a line, the canal's tube with pulses (core/section-block.ts,
    // three/section-block-layer.ts).
    sectionBlock: { ...SECTION_BLOCK, pulses: { ...SECTION_BLOCK.pulses }, dissolve: { ...SECTION_BLOCK.dissolve }, open: { ...SECTION_BLOCK.open }, schematic: { ...SECTION_BLOCK.schematic } },
    // Boxed labels with dotted leader lines at places on the map, in the clip's frame (core/leader-labels.ts), off.
    leaderLabels: { ...LEADER_LABELS, labels: [] },
    // The rivers round the place with pulses downstream, the basin outline (core/river-pulses.ts, three/river-pulses-layer.ts).
    riverPulses: { ...RIVER_PULSES },
    // The streets as light, neon cycles at night and the Sun's gleam by day (core/cyber-city.ts,
    // three/cyber-city-layer.ts), off.
    cyberCity: cyberDefaults(),
    // A second street layer over the first (the thin line with its pulses over the wide band), off.
    cyberCityLine: cyberDefaults(),
    treeFireflies: { ...TREE_FIREFLIES },
    // The recorded flights as fireflies (core/flight-fireflies.ts), off.
    flightFireflies: { ...FLIGHT_FIREFLIES, layer: 'od:zboruri' },
    // M1c: the world's earthquakes as pulses on the globe, the P and S fronts on the map, the felt
    // reports as spark points (core/quake-pulses.ts, core/wave-fronts.ts, core/felt-sparks.ts; map/hazard-fx.ts).
    quakePulses: { ...QUAKE_PULSES },
    quakeHistory: { ...QUAKE_HISTORY },
    waveFronts: { ...WAVE_FRONTS },
    feltSparks: { ...FELT_SPARKS },
    // Which of the module's marks a story step shows (map/hazard-fx.ts setHazardMarks); off = the module as it is.
    hazardMarks: { enabled: false, cells: false, cities: true, epicenters: true, ref1986: false, agencies: false, agencyKm: 46, preferred: false, today: false, ...FLAME_WAVES },
    artGlobe: { ...ART_GLOBE },
    // Drops on the lens, as wet as the real rain (core/lens-drops.ts, three/lens-drops-layer.ts).
    lensDrops: { ...LENS_DROPS },
    // The transition between two styles (core/style-wipe.ts, three/style-wipe-layer.ts).
    styleWipe: { ...STYLE_WIPE },
    // The small streams the relief asks for (map/model-streams.ts) where the place has them.
    modelStreams: modelStreamsDefaults(),
    // The landscape of taste (map/taste-landscape.ts): metres of height per cafe in a cell.
    tasteLandscape: tasteLandscapeDefaults(),
    fieldPhotoCards: fieldPhotoCardsDefaults(),
    unknownStripes: unknownStripesDefaults(),
    unire: unireDefaults(),
    // The map of the food places becomes a dish and back (map/dish-morph.ts); off, and only with ?f=zi23-fel.
    dishMorph: dishMorphDefaults(),
    // The food places as one continuous surface with baked studio light (map/taste-relief.ts); off unless a step asks.
    tasteRelief: tasteReliefDefaults(),
    // The fields as a mosaic of parcels (map/field-mosaic.ts); edge '' = the paper colour.
    fieldMosaic: fieldMosaicDefaults(),
    sceneTitle: { ...SCENE_TITLE },
    chosen: chosenDefaults(),
    pitches: pitchesDefaults(),
    floodlit: floodlitDefaults(),
    gloss: { ...GLOSS },
    bridges: { ...BRIDGES },
    // The crows over the city at dusk, off by default.
    crows: { ...CROWS },
    // The real stars at dusk and at night from the theme (core/night-stars.ts), off by default.
    stars: { ...STARS },
    // Names of a few stars and constellations on the sky from the ground (core/sky-labels.ts), off by default.
    skyLabels: { ...SKY_LABELS },
    helipads: helipadsDefaults(),
    // Kerbs (0.3 m bands on the blocks' edges) and tagged sidewalks, 15 cm high, from the blocks source.
    kerbs: kerbsDefaults(),
    burst: false,
    blueHour: { ...BLUE_HOUR },
    // 'full' = the twilight sky and also the day / golden-hour sky from the real Sun (core/twilight-sky.ts daySky).
    twilightSky: false as boolean | 'full',
    streetLamps: { ...STREET_LAMPS },
    furniture: false,
    crossings: false,
    techOverlay: { ...TECH_OVERLAY },
    shopFronts: shopFrontsDefaults(),
    // F21: the shops' OSM names on their walls (street detail); '' = the theme's background and ink.
    shopSigns: shopSignsDefaults(),
    paramCard: false,
    overcast: false,
    cars: { ...CARS },
    // Where the traffic comes from: the hourly model (the default), or a window of the SUMO scenario with its own
    // vehicles and per-edge ribbons (core/traffic-source.ts). A scenario, not a measurement.
    trafficScenario: { ...TRAFFIC },
    // Trams on the OSM tram tracks, electric buses, cyclists (illustrative vehicles on real lines), and `carShare`, a
    // scale on the hour's car traffic of the road shader (stripes by day, light streams by night).
    transit: { ...TRANSIT },
    phoneFrame: { ...PHONE_FRAME },
    ascii: { ...ASCII },
    treeSeason: false,
    // `ripples` puts the LEAN wave surface over the water polygons (a light distortion of the Somes), in the water's colour.
    // The basemap's moving traffic, as the theme says or switched by a story ('on' / 'off').
    // One neutral colour for every light (the traffic's streams, the lamps, the lit
    // windows), so the only colours on the map are the noise ramp's; '' = the theme's warm and cool lights.
    lightColor: '',
    traffic: 'theme' as 'theme' | 'on' | 'off',
    // The traffic's streams of light, their intensity.
    trafficGain: 1,
    // The basemap's street lamps (the theme's 'lamps' effect), as the theme says or switched by a story.
    roadLamps: 'theme' as 'theme' | 'on' | 'off',
    // The buildings' lit windows (the theme's 'windows' effect), as the theme says or switched by a story.
    windowLights: 'theme' as 'theme' | 'on' | 'off',
    reflections: reflectionsDefaults(),
    // The water as a bright mirror, the sky and the city bent by the waves (core/water.ts).
    waterMirror: { ...WATER },
    // Which official flood scenario a step shows (module inundatii-oficiale), one or the three in turn on the clip's
    // clock (core/official-flood.ts).
    officialFlood: { ...OFFICIAL_FLOOD },
    // The water inside the official extent with visible depth (color and opacity by official depth class, the sky
    // added as a low reflection, calm waves, a wet bank); only with ?f=apa-z26 (core/flood-water.ts).
    floodWater: { ...FLOOD_WATER },
    // `draw` on a step whose camera travels the line (`along`): the ribbon draws itself on the clip's clock, the
    // part not yet drawn at `ahead` of its light, a soft head `head` metres long; the other lines at `dim`.
    routeRibbon: routeRibbonDefaults(),
    serviceZones: serviceZonesDefaults(),
    serviceRings: serviceRingsDefaults(),
    detail: 'schematic' as import('./detail-level').Detail,
    sensorSpheres: { ...SENSOR_SPHERES },
    // The sensors as fireflies in the real wind (core/fireflies.ts, three/fireflies-layer.ts).
    fireflies: { ...FIREFLIES },
    // Wind particles over the interpolated field (core/wind-field.ts); off, and no renderer reads it yet.
    windParticles: { enabled: false, count: 6000, speedUp: 40, fade: 0.97, size: 1.5, color: '' },
    // A day of modeled movement, light at night and ink by day (core/mobility.ts, three/mobility-layer.ts).
    mobility: { ...MOBILITY },
    noiseWaves: { ...NOISE_WAVES },
    noiseVolume: { ...NOISE_VOLUME },
    // The sea of sound as a relief of the estimate (core/sound-relief.ts); while on, the cloud stands down.
    soundRelief: { ...SOUND_RELIEF },
    // Real solar modules on the place's hero roof, an illustrative layout (core/solar-panels.ts).
    solarPanels: { ...SOLAR_PANELS },
    // Finish F2: a glow along the inside of the place's border (width in px at zoom 14; empty colour = the accent).
    innerGlow: innerGlowDefaults(),
    // Finish F5: the relief ruler in the scene with 3D terrain (500 real metres in steps of 100 m). Off unless a story
    // about the relief asks for it (step fx.reliefRuler: terrain on for the hills alone no longer shows it).
    reliefRuler: reliefRulerDefaults(),
    // Finish F6: valley fog on the flat map (a look: floor and depth in metres, tunable per place or step).
    // Finish F7: a halo along the water's edge (empty colour = deep blue on light maps, pale blue on dark ones).
    // Finish F8: every label at least this wide a halo in the ground colour (px).
    labelHalo: labelHaloDefaults(),
    // Finish F9: the lines that light the ground under them (transit, flights, air routes).
    groundGlow: groundGlowDefaults(),
    shoreHalo: shoreHaloDefaults(),
    valleyFog: valleyFogDefaults(),
    // Data as light on a nearly black map (core/firefly.ts, map/firefly.ts); not fx.fireflies (the insects).
    firefly: fireflyDefaults(),
    // The relief lit from three directions in three colours (core/chromatic-hillshade.ts, map/terrain-look.ts).
    chromaticHillshade: chromaticHillshadeDefaults(),
    // One stadium model set on each mapped footprint (core/stadium.ts, three/stadiums-layer.ts).
    stadiums: stadiumsDefaults(),
    // The night lights from orbit at regional zooms (core/satellite-night.ts).
    satelliteNight: satelliteNightDefaults(),
    treeBalls: treeBallsDefaults(),
    // A 1.7 m human figure for scale at one point (three/scale-figure-layer.ts); off by default. A few realistic trees
    // at the OSM positions nearest the frame (map/osm-trees.ts); off by default.
    osmTrees: { enabled: false, max: 10, radius: 160 },
    seasonTrees: { enabled: false, season: 'summer' as 'winter' | 'spring' | 'summer' | 'autumn', blend: 2 }, // The ez-trees' season on the clip's clock (core/tree-season-dance.ts)
    // The buildings the estimated water reaches, cyan (map/flood-scene-hit.ts); off by default.
    floodSceneHit: { enabled: false, color: '#00e5ff' },
    scaleFigure: { enabled: false, at: [0, 0] as [number, number], height: 1.7, color: '#2b2f36' },
    glassDome: { enabled: false, centre: [0, 0] as [number, number], radius: 900, variant: 'milk' as 'milk' | 'a' | 'b', opacity: 1, snow: { count: 0, size: 3, fall: 40 }, onlyGlobe: false, support: 'none' as 'none' | 'gradient' | 'wood' },
    // The season's wind as glowing trails inside the disc (core/season-wind.ts); off by default.
    seasonWind: { ...SEASON_WIND },
    // The orthophoto's pixels as a 3D Tiles point cloud (core/pixel-cloud.ts, three/pixel-cloud-layer.ts); off
    // by default.
    pixelCloud: { ...PIXEL_CLOUD },
    // The zoom below which no detail is requested (core/generalize.ts), a token of the theme.
    generalize: { ...GENERALIZE },
    // Wind in the grass of a park's polygons (core/grass.ts, three/grass-layer.ts).
    grass: { ...GRASS },
    // Autumn leaves and bare branches around the trees, by the clock's season (core/leaves.ts).
    leaves: leavesDefaults(),
    // Petals falling from the flowering trees of the smell module, in their months.
    petals: petalsDefaults(),
    // The hourly wind as flowing streaks (core/wind-flow.ts), off by default.
    windFlow: windFlowDefaults(),
    // The hex board (core/hex-board.ts, map/hex-board.ts); off, and only with ?f=zi20-tabla.
    hexBoard: hexBoardDefaults(),
    lifts: { ...LIFTS },
    // A chapter title bottom-left: big, ending in a full stop, as a book's chapter; empty text = the place.
    chapter: chapterDefaults(),
    pulses: { ...PULSES },
    vitrine: { ...VITRINE },
    grade: { ...GRADE },
    // The streets drawn wet, illustrative (core/wet-streets.ts, ROAD_FRAG).
    wetStreets: { ...WET_STREETS },
    // The street as a material at street level: asphalt, kerb, slabs, the Sun's sheen (core/street-surface.ts).
    streetSurface: { ...STREET_SURFACE },
    // The Somes renatured (stepped banks, reeds) and rain gardens on the kerbs, illustrative (core/renewal.ts).
    riverBanks: riverBanksDefaults(),
    rainGardens: rainGardensDefaults(),
    // A veil over the clip's frame that follows the Sun at the clip's clock (core/night-veil.ts).
    nightVeil: { ...NIGHT_VEIL },
    // The 3D buildings rising from the ground over the step (core/building-rise.ts).
    extrusionRise: { ...EXTRUSION_RISE },
    // The portal, a circle of today's buildings over the old sheet (core/portal.ts).
    portal: { ...PORTAL },
    // The historic sheet fading in or out over the step (core/sheet-fade.ts).
    sheetFade: { ...SHEET_FADE },
    // The relief lifted on a step with the old sheet in perspective (core/terrain-lift.ts).
    terrainLift: { ...TERRAIN_LIFT },
    // The 1955 sheet's elements as layers (core/sheet-life.ts).
    sheetLife: { ...SHEET_LIFE },
    // The circle as a window on the old sheet (core/sheet-window.ts).
    sheetWindow: { ...SHEET_WINDOW },
    pulse: { ...PULSE },
    // The globe's atmosphere: rimA at the planet's edge, rimB at the halo's (empty = the theme's accent-secondary, one
    // colour, today's look), the limb's falloff power, its intensity and the halo's outer radius in planet radii. The
    // halo hugs the planet (brightest at its edge); clouds: NASA's composite cloud map turning slowly. The comparison:
    // a crescent (nightRim), the terminator's warm band (mie), the lights' aura (lightsGlow). The final globe
    // (candidate A): a quieter halo, fainter clouds (day side only), a warmer aura on the lights. A fine cyan rim all
    // round (pow 4, faint, narrow), no warm band at the limb; the sky picture on. The start globe exactly as the
    // original globe; the rim, the clouds and the sky are its (the shell's colour, power and width live in HALO_FRAG),
    // the clouds at 0.4 turning once in 35 minutes.
    atmosphere: atmosphereDefaults(),
    // Ghost buildings: unknown heights as transparent volumes with a dashed footprint, off by default.
    ghost: ghostDefaults(),
    // The building style kit (core/building-style.ts: toy-brick, rainbow by height, neon night, ink), off.
    buildingStyle: buildingStyleDefaults(),
    // Hot air balloons released by a click (core/balloons.ts), off.
    balloons: balloonsDefaults(),
    // The orthophoto on the ground of a realistic look (core/ground-imagery.ts), off.
    groundImagery: groundImageryDefaults(),
    // Roofs, parts and colours from the OSM Simple 3D Buildings tags, off by default: the walls stop at the eave and
    // the roof's shape is drawn above; a building mapped in parts is drawn by them; tagColours paints the facades and
    // roofs in their tagged colours (the rest keep the theme's). color = roofs with no colour of their own. textures:
    // the roof:material's pattern on the slopes (tile rows along the eave) and on flat roofs that have one.
    roofs: roofsDefaults(),
    // Facade textures from OSM building:material, off by default: the walls only, at real sizes x scale (bricks,
    // stone, planks, ribs; panels and curtain walls stay real); generic = a storey line where none is known. Snow on
    // the roofs: 'real' = as deep as the place's snapshot says at the clock's hour (5 cm = white), 'on' = a snowed-in
    // look for a clip (a look, not the weather), 'off'. Pitched roofs with the roofs on, every flat roof of a known
    // height as a slab; the ground stays as it is.
    snow: snowDefaults(),
    // Landmark maquettes: simplified volumes from places/<id>/maquettes.json in place of the plain extrusion.
    maquettes: maquettesDefaults(),
    facades: facadesDefaults(),
    // The realistic facade on the buildings' volumes (needs
    // fx.extrusion.shader), the plants on the storeys and the gardens on the roofs the pipeline counts (green_roof_ha).
    realFacade: { ...FACADE_REAL },
    // Real geometry on the nearest volumes (parapets on flat roofs, a
    // cornice ledge, decorative rooftop objects) and a plaster colour per building; needs fx.realFacade. Off = unchanged.
    buildingDetail: { ...BUILDING_DETAIL },
    // The facade look after slop-newyork (MIT) on the volumes: his
    // five styles, brickwork, soot, band courses, sashes, sills, window units, grimy glazing; needs fx.realFacade. Off = unchanged.
    facadeShader: { ...FACADE_SHADER },
    // The aerial simulator look over the two above: a decorative wall
    // palette per building (stable by id), a tint per window, a railing over the parapets, a red obstacle light on the
    // tallest roofs of the view. Off = unchanged.
    simulator: { ...SIMULATOR },
    // The closest level of detail, for the last close-up of a descent
    // (fx.detail 'max' turns it on): the walls' relief, the plaster's grain, the weather at the foot of the walls, the
    // sealed cracks, oil drips and gum of the street, the wet ground. A look, illustrative. Off = unchanged.
    realismMax: { ...REALISM_MAX },
    facadePlants: { ...FACADE_PLANTS },
    roofGarden: { ...ROOF_GARDEN },
    // PV rows facing south on a share of the same roofs (the garden keeps the rest); illustrative, no energy figure.
    roofSolar: { ...ROOF_SOLAR },
    cards: cardsDefaults(),
    fogHeight: { ...HEIGHT_FOG },
    gi: giDefaults(),
    viewshed: { ...VIEWSHED },
    cameraGround: { ...CAMERA_GROUND },
    bloom: { ...BLOOM },
    ink: { ...INK },
    clouds: { ...CLOUDS },
    // The sunrise front and the dawn on the same theme, the warm veil that follows the
    // Sun on the clip's frame, a step's small note in the frame (core/sunrise-front.ts); each off.
    sunriseFront: { ...SUNRISE_FRONT },
    sunWarmth: { ...SUN_WARMTH },
    frameNote: { ...FRAME_NOTE },
    // The map's scale 1:N at the frame's centre in the clip (core/scale.ts), off.
    scaleCounter: { ...SCALE_COUNTER },
    // The mapped paving at street zoom (three/paving-layer.ts), off. The cycle lanes OSM maps on the
    // carriageway, painted green (map/cycle-lanes.ts), off.
    cycleLanes: { enabled: false, color: '#4f9a5a' },
    paving: { enabled: false, fromZoom: 17, color: '#a19d96', joint: '#6c6964' },
    // The close-up under the map's last zoom, down to 1:1 (core/closeup.ts), off.
    closeup: { ...CLOSEUP },

    // One light after slop-newyork (MIT), his four presets
    // mixed by the real Sun's elevation, for the sky, the Sun, the hemisphere, the reflections, the haze and the shadows.
    // Off = every layer's own light, as before.
    realismLight: { ...REALISM_LIGHT, anchors: [...REALISM_LIGHT.anchors] as [number, number, number, number] },
    // The city, light, sky and camera looks, each off (fx/registry.ts).
    ...LOOK_FX,
  };
}
export type FxValues = ReturnType<typeof fxDefaults>;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
export type FxTokens = DeepPartial<FxValues>;

/** A step's `fx.soundCity: { from: 23, to: 8, seconds: 10 }` is the sea of sound's night to day animation
 *  (core/sound-particles.ts), handed to the cloud as `noiseVolume.anim`. The cloud keeps its form; `look:
 *  'particles'` asks for the particle cloud ('fog') unless the same fx names a form itself. Without `from` / `to`
 *  nothing changes. */
function withSoundAnim(v: FxValues, over: unknown): FxValues {
  const anim = readSoundAnim(isObject(over) ? over.soundCity : undefined);
  if (!anim) return v;
  const named = isObject(over) && isObject(over.noiseVolume) && 'form' in over.noiseVolume;
  return { ...v, noiseVolume: { ...v.noiseVolume, anim, form: named || anim.look !== 'particles' ? v.noiseVolume.form : 'fog' } };
}

/** The style kit's 'ink' IS the ink look (fx.ink), turned on from the one switch; any other style leaves
 *  fx.ink as the theme set it. */
export function withStyleInk(v: FxValues): FxValues {
  return v.buildingStyle.style === 'ink' && !v.ink.enabled ? { ...v, ink: { ...v.ink, enabled: true } } : v;
}

/** The theme's fx over the defaults: what every effect reads. */
// A theme object is never changed in place (a tuned look or a preset is a new object), so its values are merged once:
// fxOf is called on every render and every layer update (~60 places). Callers only read what it returns.
const fxCache = new WeakMap<object, FxValues>();

export function fxOf(theme?: Pick<Theme, 'ui' | 'fx'>): FxValues {
  if (!theme) return deepMerge(fxDefaults(theme), {});
  let v = fxCache.get(theme);
  if (!v) { v = withUrlOff(withStyleInk(withWindAlias(withSoundAnim(withDetail(deepMerge(fxDefaults(theme), theme.fx ?? {})), theme.fx), theme.fx))); fxCache.set(theme, v); }
  return v;
}

/** `?off=fogHeight,cyberCity,trafficScenario.cars` switches those effects off on every step: a family with `enabled`
 *  gets enabled false; a dotted key (family.param) a boolean param false; `windowLights` 'off'. For looking, never in
 *  a clip: an export page has no such parameter. */
const URL_OFF: string[] = typeof location !== 'undefined' ? (new URLSearchParams(location.search).get('off') ?? '').split(',').map((x) => x.trim()).filter(Boolean) : [];
function withUrlOff(v: FxValues): FxValues {
  if (!URL_OFF.length) return v;
  const o = v as unknown as Record<string, unknown>;
  for (const k of URL_OFF) {
    const [fam, param] = k.split('.');
    // A name from the address bar: never a key that reaches Object.prototype, and only the values' own families.
    if (fam === '__proto__' || fam === 'constructor' || fam === 'prototype' || param === '__proto__' || param === 'constructor' || param === 'prototype') continue;
    const f = Object.hasOwn(o, fam) ? o[fam] : undefined;
    if (param && f && typeof f === 'object') { const r = f as Record<string, unknown>; r[param] = typeof r[param] === 'number' ? 0 : typeof r[param] === 'string' ? '' : false; }
    else if (fam === 'windowLights') o[fam] = 'off';
    else if (f && typeof f === 'object' && 'enabled' in (f as object)) (f as Record<string, unknown>).enabled = false;
  }
  return v;
}

/** Where a window sits in its cell (0..1 across a bay, 0..1 up a storey), from the window tokens. */
export function windowRect(w: FxValues['windows']): [number, number, number, number] {
  const x0 = Math.max(0, (w.spacing - w.width) / 2 / w.spacing);
  return [x0, 1 - x0, Math.min(1, w.sill / w.storey), Math.min(1, (w.sill + w.height) / w.storey)];
}
