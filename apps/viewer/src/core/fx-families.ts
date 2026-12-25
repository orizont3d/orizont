// The tuning panel's families: every look parameter with its theme path, label and range, one folder each.
// Only the panel (lazy) and the tests read this list; the effects read the values through fx.ts.

// One file per family in ./fx/families/; this registry only imports them, in the panel's order.

import { LOOK_FAMILIES } from '../fx/registry';
import { family as street } from './fx/families/street';
import { family as lights } from './fx/families/lights';
import { family as chaseCar } from './fx/families/chase-car';
import { family as chasePlane } from './fx/families/chase-plane';
import { family as cameraGround } from './fx/families/cameraGround';
import { family as glow } from './fx/families/glow';
import { family as light } from './fx/families/light';
import { family as ink } from './fx/families/ink';
import { family as bloom } from './fx/families/bloom';
import { family as clouds } from './fx/families/clouds';
import { family as fogHeight } from './fx/families/fogHeight';
import { family as viewshed } from './fx/families/viewshed';
import { family as gi } from './fx/families/gi';
import { family as routeRibbon } from './fx/families/routeRibbon';
import { family as treeSeason } from './fx/families/treeSeason';
import { family as reflections } from './fx/families/reflections';
import { family as ascii } from './fx/families/ascii';
import { family as phoneFrame } from './fx/families/phoneFrame';
import { family as cars } from './fx/families/cars';
import { family as realWeather } from './fx/families/realWeather';
import { family as detail } from './fx/families/detail';
import { family as groundGlow } from './fx/families/groundGlow';
import { family as labelHalo } from './fx/families/labelHalo';
import { family as shoreHalo } from './fx/families/shoreHalo';
import { family as valleyFog } from './fx/families/valleyFog';
import { family as firefly } from './fx/families/firefly';
import { family as chromaticHillshade } from './fx/families/chromaticHillshade';
import { family as stadiums } from './fx/families/stadiums';
import { family as satelliteNight } from './fx/families/satelliteNight';
import { family as reliefRuler } from './fx/families/reliefRuler';
import { family as innerGlow } from './fx/families/innerGlow';
import { family as noiseVolume } from './fx/families/noiseVolume';
import { family as noiseWaves } from './fx/families/noiseWaves';
import { family as sensorSpheres } from './fx/families/sensorSpheres';
import { family as shopFronts } from './fx/families/shopFronts';
import { family as shopSigns } from './fx/families/shopSigns';
import { family as techOverlay } from './fx/families/techOverlay';
import { family as petals } from './fx/families/petals';
import { family as leaves } from './fx/families/leaves';
import { family as treeBalls } from './fx/families/treeBalls';
import { family as scaleFigure } from './fx/families/scaleFigure';
import { family as osmTrees } from './fx/families/osmTrees';
import { family as floodSceneHit } from './fx/families/floodSceneHit';
import { family as furniture } from './fx/families/furniture';
import { family as trafficGain } from './fx/families/trafficGain';
import { family as streetLamps } from './fx/families/streetLamps';
import { family as twilightSky } from './fx/families/twilightSky';
import { family as blueHour } from './fx/families/blueHour';
import { family as burst } from './fx/families/burst';
import { family as kerbs } from './fx/families/kerbs';
import { family as helipads } from './fx/families/helipads';
import { family as bridges } from './fx/families/bridges';
import { family as stars } from './fx/families/stars';
import { family as skyLabels } from './fx/families/skyLabels';
import { family as treeHero } from './fx/families/treeHero';
import { family as crows } from './fx/families/crows';
import { family as gloss } from './fx/families/gloss';
import { family as floodlit } from './fx/families/floodlit';
import { family as pitches } from './fx/families/pitches';
import { family as chosen } from './fx/families/chosen';
import { family as sceneTitle } from './fx/families/sceneTitle';
import { family as contourLines } from './fx/families/contourLines';
import { family as hectareRise } from './fx/families/hectareRise';
import { family as nationalGrid } from './fx/families/nationalGrid';
import { family as mapGraticule } from './fx/families/mapGraticule';
import { family as worldRelief } from './fx/families/worldRelief';
import { family as topoLabels } from './fx/families/topoLabels';
import { family as flatBuildings } from './fx/families/flatBuildings';
import { family as stereo70Precision } from './fx/families/stereo70Precision';
import { family as tissot } from './fx/families/tissot';
import { family as projectionMorph } from './fx/families/projectionMorph';
import { family as modelStreams } from './fx/families/modelStreams';
import { family as viewshedReveal } from './fx/families/viewshedReveal';
import { family as seen } from './fx/families/seen';
import { family as outline } from './fx/families/outline';
import { family as poiLabels } from './fx/families/poiLabels';
import { family as sightLine } from './fx/families/sightLine';
import { family as densityRelief } from './fx/families/densityRelief';
import { family as soundRelief } from './fx/families/soundRelief';
import { family as solarPanels } from './fx/families/solarPanels';
import { family as tasteLandscape } from './fx/families/tasteLandscape';
import { family as fieldPhotoCards } from './fx/families/fieldPhotoCards';
import { family as unknownStripes } from './fx/families/unknownStripes';
import { family as unire } from './fx/families/unire';
import { family as dishMorph } from './fx/families/dishMorph';
import { family as tasteRelief } from './fx/families/tasteRelief';
import { family as fieldMosaic } from './fx/families/fieldMosaic';
import { family as xray } from './fx/families/xray';
import { family as fireflies } from './fx/families/fireflies';
import { family as windParticles } from './fx/families/windParticles';
import { family as mobility } from './fx/families/mobility';
import { family as uvLamp } from './fx/families/uvLamp';
import { family as floodWater } from './fx/families/floodWater';
import { family as sectionBlock } from './fx/families/sectionBlock';
import { family as leaderLabels } from './fx/families/leaderLabels';
import { family as riverPulses } from './fx/families/riverPulses';
import { family as cyberCity } from './fx/families/cyberCity';
import { family as treeFireflies } from './fx/families/treeFireflies';
import { family as artGlobe } from './fx/families/artGlobe';
import { family as quakePulses } from './fx/families/quakePulses';
import { family as quakeHistory } from './fx/families/quakeHistory';
import { family as waveFronts } from './fx/families/waveFronts';
import { family as feltSparks } from './fx/families/feltSparks';
import { family as hazardMarks } from './fx/families/hazardMarks';
import { family as lensDrops } from './fx/families/lensDrops';
import { family as styleWipe } from './fx/families/styleWipe';
import { family as gridFloor } from './fx/families/gridFloor';
import { family as beacon } from './fx/families/beacon';
import { family as fog } from './fx/families/fog';
import { family as windows } from './fx/families/windows';
import { family as lamps } from './fx/families/lamps';
import { family as edges } from './fx/families/edges';
import { family as relief } from './fx/families/relief';
import { family as hypso } from './fx/families/hypso';
import { family as terrain } from './fx/families/terrain';
import { family as pulse } from './fx/families/pulse';
import { family as story } from './fx/families/story';
import { family as split } from './fx/families/split';
import { family as hud } from './fx/families/hud';
import { family as joy } from './fx/families/joy';
import { family as precip } from './fx/families/precip';
import { family as heat } from './fx/families/heat';
import { family as motion } from './fx/families/motion';
import { family as pins } from './fx/families/pins';
import { family as reveal } from './fx/families/reveal';
import { family as trails } from './fx/families/trails';
import { family as diorama } from './fx/families/diorama';
import { family as arcs } from './fx/families/arcs';
import { family as atmosphere } from './fx/families/atmosphere';
import { family as spikes } from './fx/families/spikes';
import { family as ghost } from './fx/families/ghost';
import { family as buildingStyle } from './fx/families/buildingStyle';
import { family as balloons } from './fx/families/balloons';
import { family as groundImagery } from './fx/families/groundImagery';
import { family as roofs } from './fx/families/roofs';
import { family as duotone } from './fx/families/duotone';
import { family as tear } from './fx/families/tear';
import { family as pulses } from './fx/families/pulses';
import { family as cones } from './fx/families/cones';
import { family as lifts } from './fx/families/lifts';
import { family as chapter } from './fx/families/chapter';
import { family as flags } from './fx/families/flags';
import { family as chimneys } from './fx/families/chimneys';
import { family as exploded } from './fx/families/exploded';
import { family as vision } from './fx/families/vision';
import { family as debug } from './fx/families/debug';
import { family as drawn } from './fx/families/drawn';
import { family as island } from './fx/families/island';
import { family as navMarks } from './fx/families/navMarks';
import { family as driveSigns } from './fx/families/driveSigns';
import { family as maquettes } from './fx/families/maquettes';
import { family as snow } from './fx/families/snow';
import { family as facades } from './fx/families/facades';
import { family as route } from './fx/families/route';
import { family as drawnLeave } from './fx/families/drawnLeave';
import { family as sheetLife } from './fx/families/sheetLife';
import { family as terrainLift } from './fx/families/terrainLift';
import { family as sheetFade } from './fx/families/sheetFade';
import { family as sheetWindow } from './fx/families/sheetWindow';
import { family as portal } from './fx/families/portal';
import { family as extrusionRise } from './fx/families/extrusionRise';
import { family as nightVeil } from './fx/families/nightVeil';
import { family as grade } from './fx/families/grade';
import { family as wetStreets } from './fx/families/wetStreets';
import { family as trafficScenario } from './fx/families/trafficScenario';
import { family as streetSurface } from './fx/families/streetSurface';
import { family as riverBanks } from './fx/families/riverBanks';
import { family as rainGardens } from './fx/families/rainGardens';
import { family as tiltShift } from './fx/families/tiltShift';
import { family as cards } from './fx/families/cards';
import { family as clip } from './fx/families/clip';
import { family as water } from './fx/families/water';
import { family as paint } from './fx/families/paint';
import { family as quality } from './fx/families/quality';
import { family as sunArc } from './fx/families/sunArc';
import { family as sunDisc } from './fx/families/sunDisc';
import { family as waterlines } from './fx/families/waterlines';
import { family as weather } from './fx/families/weather';
import { family as scan } from './fx/families/scan';
import { family as reliefLight } from './fx/families/reliefLight';
import { family as relief2 } from './fx/families/relief-2';
import { family as uncertainty } from './fx/families/uncertainty';
import { family as figure } from './fx/families/figure';
import { family as waterLabels } from './fx/families/waterLabels';
import { family as imagery } from './fx/families/imagery';
import { family as labels } from './fx/families/labels';
import { family as aerial } from './fx/families/aerial';
import { family as realFacade } from './fx/families/realFacade';
import { family as facadeShader } from './fx/families/facadeShader';
import { family as simulator } from './fx/families/simulator';
import { family as realismMax } from './fx/families/realismMax';
import { family as buildingDetail } from './fx/families/buildingDetail';
import { family as extrusion } from './fx/families/extrusion';
import { family as vehicle } from './fx/families/vehicle';
import { family as sunriseFront } from './fx/families/sunriseFront';
import { family as sunWarmth } from './fx/families/sunWarmth';
import { family as frameNote } from './fx/families/frameNote';
import { family as scaleCounter } from './fx/families/scaleCounter';
import { family as paving } from './fx/families/paving';
import { family as cycleLanes } from './fx/families/cycleLanes';

import { family as closeup } from './fx/families/closeup';

import { family as realismLight } from './fx/families/realismLight';
import { family as windFlow } from './fx/families/windFlow';
import { family as hexBoard } from './fx/families/hexBoard';

export type { FxParam, FxFamily } from './fx/params';
import type { FxFamily } from './fx/params';

/** The families the panel shows, one folder each. Paths are theme paths; the effects read them from the theme. */
export const FX_FAMILIES: FxFamily[] = [
  street,
  lights,
  chaseCar,
  chasePlane,
  cameraGround,
  glow,
  light,
  ink,
  bloom,
  clouds,
  fogHeight,
  viewshed,
  gi,
  routeRibbon,
  treeSeason,
  reflections,
  ascii,
  phoneFrame,
  cars,
  realWeather,
  detail,
  groundGlow,
  labelHalo,
  shoreHalo,
  valleyFog,
  firefly,
  chromaticHillshade,
  stadiums,
  satelliteNight,
  reliefRuler,
  innerGlow,
  noiseVolume,
  noiseWaves,
  sensorSpheres,
  shopFronts,
  shopSigns,
  techOverlay,
  petals,
  leaves,
  treeBalls,
  scaleFigure,
  osmTrees,
  floodSceneHit,
  furniture,
  trafficGain,
  streetLamps,
  twilightSky,
  blueHour,
  burst,
  kerbs,
  helipads,
  bridges,
  stars,
  skyLabels,
  treeHero,
  crows,
  gloss,
  floodlit,
  pitches,
  chosen,
  sceneTitle,
  contourLines,
  hectareRise,
  nationalGrid,
  mapGraticule,
  worldRelief,
  topoLabels,
  flatBuildings,
  stereo70Precision,
  tissot,
  projectionMorph,
  modelStreams,
  viewshedReveal,
  seen,
  outline,
  poiLabels,
  sightLine,
  densityRelief,
  soundRelief,
  solarPanels,
  tasteLandscape,
  fieldPhotoCards,
  unknownStripes,
  unire,
  dishMorph,
  tasteRelief,
  fieldMosaic,
  xray,
  fireflies,
  windParticles,
  mobility,
  uvLamp,
  floodWater,
  sectionBlock,
  leaderLabels,
  riverPulses,
  cyberCity,
  treeFireflies,
  artGlobe,
  quakePulses,
  quakeHistory,
  waveFronts,
  feltSparks,
  hazardMarks,
  lensDrops,
  styleWipe,
  gridFloor,
  beacon,
  fog,
  windows,
  lamps,
  edges,
  relief,
  hypso,
  terrain,
  pulse,
  story,
  split,
  hud,
  joy,
  precip,
  heat,
  motion,
  pins,
  reveal,
  trails,
  diorama,
  arcs,
  atmosphere,
  spikes,
  ghost,
  buildingStyle,
  balloons,
  groundImagery,
  roofs,
  duotone,
  tear,
  pulses,
  cones,
  lifts,
  chapter,
  flags,
  chimneys,
  exploded,
  vision,
  debug,
  drawn,
  island,
  navMarks,
  driveSigns,
  maquettes,
  snow,
  facades,
  route,
  drawnLeave,
  sheetLife,
  terrainLift,
  sheetFade,
  sheetWindow,
  portal,
  extrusionRise,
  nightVeil,
  grade,
  wetStreets,
  trafficScenario,
  streetSurface,
  riverBanks,
  rainGardens,
  tiltShift,
  cards,
  clip,
  water,
  paint,
  quality,
  sunArc,
  sunDisc,
  waterlines,
  weather,
  scan,
  reliefLight,
  relief2,
  uncertainty,
  figure,
  waterLabels,
  imagery,
  labels,
  aerial,
  realFacade,
  facadeShader,
  simulator,
  realismMax,
  buildingDetail,
  extrusion,
  vehicle,
  sunriseFront,
  sunWarmth,
  frameNote,
  scaleCounter,
  paving,
  cycleLanes,

  closeup,

  realismLight,
  windFlow,
  hexBoard,
  ...LOOK_FAMILIES,
];
