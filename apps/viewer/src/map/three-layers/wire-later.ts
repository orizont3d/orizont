import { discFromFx, setDisc } from '../../core/disc-clip';
import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { setClouds } from './clouds';
import { firstLabel } from '../streets';
import { setHeightFog } from './height-fog';
import { setBloom } from './bloom';
import { setVolumes } from './volumes';
import { setTrails } from './trails';
import { setArcs } from './arcs';
import { setIndoor } from './indoor';
import { setRoofs } from './roofs';
import { setFacades } from './facades';
import { setMaquettes } from './maquettes';
import { setNavMarks } from './nav-marks';
import { setExploded } from './exploded';
import { setFlags } from './flags';
import { setSmoke } from './smoke';
import { setCones } from './cones';
import { sunAt } from '../atmosphere';
import { latest } from './road-effects';
import { setLifts } from './lifts';
import { fxOf } from '../../core/fx';
import { privateModule } from '../../core/private-slots';
import { setUvLamp } from './uv-lamp';
import { setSectionBlock } from './section-block';
import { setRiverPulses } from './river-pulses';
import { setGloss } from './gloss';
import { setBridges } from './bridges';
import { setStreetLamps } from './street-lamps';
import { setFurniture } from './furniture';
import { setTreeBalls } from './tree-balls';
import { setScaleFigure } from './scale-figure';
import { setOsmTrees } from '../osm-trees';
import { setFloodSceneHit } from '../flood-scene-hit';
import { setLeaves } from './leaves';
import { setPetals } from './petals';
import { setSensorSpheres } from './sensor-spheres';
import { setFireflies } from './fireflies';
import { setNoiseWaves } from './noise-waves';
import { setNoiseVolume } from './noise-volume';
import { setSoundSurface } from './sound-surface';
import { setReliefRuler } from './relief-ruler';
import { setCars } from './cars';
import { setReflections } from './reflections';
import { setSceneTitle } from './scene-title';
import { setPulses } from './pulses';
import { attributeFx } from './attribute-fx';
import { setSunArc } from './sun-arc';
import { setSunDisc } from './sun-disc';
import { setPaint } from './paint';
import { precipLater } from './precip-later';
import { setPaperEdge } from '../paper-edge';
import { setGrass } from './relief-ruler';
import { setTransit } from './cars';
import { setTraffic } from './traffic';
import { tuckNodeSigns } from '../story-marks';
import { linkChain } from './chain-queue';

/** The Three layers of a step, one link after the other; with `live` false (a newer request on the map) the links left
 *  do nothing (map/three-layers/chain-queue.ts). */
export function chainThreeLayers(m: MLMap, place: Place, theme: Theme, modules: OdModule[], live: () => boolean = () => true) {
  setDisc(m, discFromFx(fxOf(theme)));
  const upToSceneTrees = linkChain(live, () => setClouds(m, theme, firstLabel(m))).then(() => setHeightFog(m, theme, firstLabel(m))).then(() => ((theme.fx as { discRain?: { enabled?: boolean } } | undefined)?.discRain?.enabled || m.getLayer('three:disc-rain') ? import('./disc-rain').then((x) => x.setDiscRain(m, theme, firstLabel(m))) : undefined)).then(() => setBloom(m, theme, firstLabel(m)))
    .then(() => setVolumes(m, place, theme, modules, firstLabel(m))).then(() => import('../../three/facade-plants-layer').then((x) => x.setFacadePlants(m, theme, firstLabel(m)))).then(() => setTrails(m, place, theme, modules, firstLabel(m))).then(() => setArcs(m, place, theme, modules, firstLabel(m))).then(() => setIndoor(m, place, theme, modules, firstLabel(m))).then(() => setRoofs(m, place, theme, modules, firstLabel(m))).then(() => setFacades(m, place, theme, modules, firstLabel(m))).then(() => setMaquettes(m, place, theme, modules, firstLabel(m))).then(() => setNavMarks(m, place, theme, firstLabel(m))).then(() => setExploded(m, place, theme, firstLabel(m))).then(() => setFlags(m, place, theme, firstLabel(m))).then(() => setSmoke(m, place, theme, firstLabel(m))).then(() => setCones(m, theme, sunAt(place, latest(m).time), firstLabel(m))).then(() => setLifts(m, place, theme, firstLabel(m))).then(() => import('../beacon').then((x) => x.setBeacon(m, place, theme))).then(() => import('../sheet-life').then((x) => x.setSheetLife(m, place, theme, firstLabel(m)))).then(() => import('../drawn-scene').then((x) => x.setDrawnSources(m, place, fxOf(theme).drawn))).then(() => import('../drawn-sheet').then((x) => x.keepDrawnSheetUnder(m))).then(() => (fxOf(theme).sheetWindow.enabled || m.getLayer('fx:sheet-window-mask') ? import('../sheet-window').then((x) => x.setSheetWindow(m, theme)) : undefined)).then(() => import('../grid-floor').then((x) => x.setGridFloor(m, theme))).then(() => (fxOf(theme).contourLines.enabled || m.getLayer('fx:contour-lines') ? import('../contour-lines').then((x) => x.setContourLines(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).treeOrder.seconds > 0 || m.getLayer('od:copaci') ? import('../tree-order').then((x) => x.setTreeOrderLook(m, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).treeHero.enabled || m.getLayer('fx:tree-hero-forest') || m.getLayer('fx:tree-hero-trees') ? import('../tree-hero').then((x) => x.setTreeHeroLook(m, theme)) : undefined)).then(() => (fxOf(theme).hectareRise.enabled || m.getLayer('three:hectare-rise') ? import('../hectare-rise').then((x) => x.setHectareRise(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).densityRelief.enabled || m.getLayer('three:density-relief') ? import('../density-relief').then((x) => x.setDensityRelief(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).viewshedReveal.enabled || m.getLayer('fx:viewshed-reveal') ? import('../viewshed-reveal').then((x) => x.setViewshedReveal(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).sightLine.enabled || m.getLayer('fx:sight-line-seen') ? import('../sight-line').then((x) => x.setSightLine(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).portal.enabled || m.getLayer('fx:portal-ring') ? import('../portal').then((x) => x.setPortal(m, place, theme)) : undefined)).then(() => (fxOf(theme).poiLabels.enabled || m.getLayer('fx:poi-labels') ? import('../poi-labels').then((x) => x.setPoiLabels(m, place, theme)) : undefined)).then(() => (fxOf(theme).outline.enabled || m.getLayer('fx:outline') ? import('../outline').then((x) => x.setOutline(m, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).stereo70Precision.circle || fxOf(theme).stereo70Precision.errors || m.getLayer('fx:s70-k1-line') || m.getLayer('fx:s70-err-lines') ? import('../stereo70-precision').then((x) => x.setStereo70Precision(m, place, theme, firstLabel(m))) : undefined)).then(() => import('../flat-buildings').then((x) => x.setFlatBuildings(m, theme))).then(() => (fxOf(theme).topoLabels.enabled || m.getLayer('fx:topo-labels-places') ? import('../topo-labels').then((x) => x.setTopoLabels(m, place, theme)) : undefined)).then(() => (fxOf(theme).worldRelief.enabled || m.getLayer('fx:world-relief') ? import('../world-relief').then((x) => x.setWorldRelief(m, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).mapGraticule.enabled || m.getLayer('fx:graticule-lines') ? import('../graticule').then((x) => x.setGraticule(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).nationalGrid.enabled || m.getLayer('fx:stereo70-lines') ? import('../national-grid').then((x) => x.setNationalGrid(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).unire.enabled || m.getLayer('fx:unire-fill') ? privateModule('unire').then((x) => x?.setUnire(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).tissot.enabled || m.getLayer('fx:tissot-rings') ? import('../tissot').then((x) => x.setTissot(m, place, theme)) : undefined)).then(() => (fxOf(theme).modelStreams.enabled || m.getLayer('fx:streams-asked') ? privateModule('modelStreams').then((x) => x?.setModelStreams(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).tasteLandscape.enabled || m.getLayer('fx:taste-body') ? privateModule('tasteLandscape').then((x) => x?.setTasteLandscape(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).fieldMosaic.enabled || m.getLayer('fx:field-mosaic') ? import('../field-mosaic').then((x) => x.setFieldMosaic(m, theme)) : undefined)).then(() => (fxOf(theme).xray.enabled || m.getLayer('three:quake-nest') ? import('../xray-quakes').then((x) => x.setXray(m, place, theme)) : undefined)).then(() => setUvLamp(m, theme, firstLabel(m))).then(() => (fxOf(theme).sectionBlock.enabled || m.getLayer('three:section-block') ? setSectionBlock(m, place, theme, firstLabel(m)) : undefined)).then(() => (fxOf(theme).riverPulses.enabled || m.getLayer('three:river-pulses') ? setRiverPulses(m, place, theme, firstLabel(m)) : undefined)).then(() => (fxOf(theme).cyberCity.enabled || m.getLayer('three:cyber-city') ? import('../cyber-city').then((x) => x.setCyberCity(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).then(() => ((fxOf(theme) as unknown as { cyberCityLine?: { enabled?: boolean } }).cyberCityLine?.enabled || m.getLayer('three:cyber-city-line') ? import('../cyber-city').then((x) => x.setCyberCityLine(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).then(() => ((fxOf(theme) as unknown as { flightFireflies?: { enabled?: boolean } }).flightFireflies?.enabled || m.getLayer('three:flight-fireflies') ? import('../flight-fireflies').then((x) => x.setFlightFireflies(m, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).treeFireflies.enabled || m.getLayer('three:tree-fireflies') ? import('../tree-fireflies').then((x) => x.setTreeFireflies(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).quakePulses.enabled || m.getLayer('three:quake-pulses') ? privateModule('hazardFx').then((x) => x?.setQuakePulses(m, place, theme)) : undefined)).then(() => (fxOf(theme).quakeHistory.enabled || m.getLayer('three:quake-history') ? privateModule('hazardFx').then((x) => x?.setQuakeHistory(m, place, theme)) : undefined)).then(() => (fxOf(theme).waveFronts.enabled || m.getLayer('three:wave-fronts') ? privateModule('hazardFx').then((x) => x?.setWaveFronts(m, place, theme)) : undefined)).then(() => (fxOf(theme).feltSparks.enabled || m.getLayer('three:felt-sparks') || m.getLayer('fx:felt-circles') ? privateModule('hazardFx').then((x) => x?.setFeltSparks(m, place, theme)) : undefined)).then(() => (fxOf(theme).hazardMarks.enabled || m.getLayer('od:hazarde-celule') || m.getLayer('fx:hazard-agencies') ? privateModule('hazardFx').then((x) => x?.setHazardMarks(m, place, theme)) : undefined)).then(() => (fxOf(theme).styleWipe.enabled ? privateModule('styleWipe').then((x) => x?.setStyleWipe(m, theme)) : undefined)).then(() => import('../pitches').then((x) => x.setPitches(m, theme))).then(() => import('../floodlit').then((x) => x.setFloodlit(m, place, theme, firstLabel(m)))).then(() => setGloss(m, theme, firstLabel(m))).then(() => setBridges(m, place, theme, firstLabel(m))).then(() => import('../helipads').then((x) => x.setHelipads(m, place, theme))).then(() => (fxOf(theme).streetSurface.enabled || m.getLayer('three:street-surface') ? import('../street-surface').then((x) => x.setStreetSurface(m, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).streetSurface.enabled || m.getLayer('three:street-surface') ? import('../street-surface').then((x) => x.setStreetSurface(m, theme, firstLabel(m))) : undefined)).then(() => import('../renewal').then((x) => x.setRenewal(m, theme, firstLabel(m)))).then(() => setStreetLamps(m, place, theme, firstLabel(m))).then(() => (fxOf(theme).stadiums.enabled || m.getLayer('three:stadiums') ? import('./stadiums').then((x) => x.setStadiums(m, place, theme, firstLabel(m))) : undefined)).then(() => setFurniture(m, place, theme, firstLabel(m))).then(() => import('../crossings').then((x) => x.setCrossings(m, place, theme))).then(() => setTreeBalls(m, theme, firstLabel(m))).then(() => setScaleFigure(m, theme, firstLabel(m))).then(() => (fxOf(theme).pixelCloud.enabled || m.getLayer('tiles-gl-pixel-cloud') ? import('./pixel-cloud').then((x) => x.applyPixelCloud(m, theme)) : undefined)).then(() => (fxOf(theme).glassDome.enabled || m.getLayer('three:glass-dome') ? import('./glass-dome').then((x) => x.setGlassDome(m, theme)) : undefined)).then(() => setOsmTrees(m, place, theme, firstLabel(m))).then(() => setFloodSceneHit(m, place, theme, firstLabel(m))).then(() => setGrass(m, theme, firstLabel(m))).then(() => (fxOf(theme).seasonWind.enabled || m.getLayer('three:season-wind') ? import('./season-wind').then((x) => x.setSeasonWind(m, place, theme, firstLabel(m))) : undefined)).then(() => setLeaves(m, place, theme, firstLabel(m))).then(() => setPetals(m, place, theme, firstLabel(m))).then(() => (modules.some((md) => md.id === 'retea') ? import('../schematic').then((x) => x.setSchematic(m, place, true)) : undefined)).then(() => (modules.some((md) => md.id === 'miros' || md.id === 'miros-flori') || m.getSource('fx:smell-rings') ? import('../smell-rings').then((x) => x.setSmellRings(m, place, theme, modules.some((md) => md.id === 'miros' || md.id === 'miros-flori'), latest(m).time, modules.some((md) => md.id === 'miros-flori'))) : undefined)).then(() => setSensorSpheres(m, place, theme, firstLabel(m))).then(() => setFireflies(m, place, theme, firstLabel(m))).then(() => setNoiseWaves(m, place, theme, modules, firstLabel(m))).then(() => setNoiseVolume(m, place, theme, modules, firstLabel(m))).then(() => setSoundSurface(m, place, theme, modules, firstLabel(m))).then(() => setReliefRuler(m, theme, modules, firstLabel(m))).then(() => setCars(m, theme, firstLabel(m))).then(() => setTransit(m, theme, firstLabel(m))).then(() => setReflections(m, theme, firstLabel(m))).then(() => import('../transit-ribbon').then((x) => x.setTransitRibbon(m, place, theme, firstLabel(m)))).then(() => import('../shore-halo').then((x) => x.setShoreHalo(m, theme, firstLabel(m)))).then(() => import('../label-halo').then((x) => x.setLabelHalo(m, theme))).then(() => import('../ground-glow').then((x) => x.setGroundGlow(m, theme))).then(() => setSceneTitle(m, place, theme, firstLabel(m))).then(() => setPulses(m, place, theme, firstLabel(m))).then(() => import('../roof-colors').then((x) => x.setRoofColors(m, place, theme, firstLabel(m)))).then(() => import('../car-lift').then((x) => x.setCarLift(m, theme, firstLabel(m)))).then(() => import('../park-ramp').then((x) => x.setParkRamp(m, theme, firstLabel(m)))).then(() => import('../supertrees').then((x) => x.setSupertrees(m, theme, firstLabel(m)))).then(() => import('../park-trees').then((x) => x.setParkTrees(m, theme, firstLabel(m), place))).then(() => import('../street-trees').then((x) => x.setStreetTrees(m, place, theme, firstLabel(m)))).then(() => import('../../fx/apply').then((x) => x.setEffectLooks(m, place, theme, firstLabel(m)))).then(() => import('../park-fx').then((x) => x.setParkFx(m, place, theme, firstLabel(m)))).then(() => import('../mark-area').then((x) => x.setMarkArea(m, theme))).then(() => import('../realism').then((x) => x.setRealism(m, place, theme, () => latest(m).time, firstLabel(m), modules.some((md) => md.id === 'cladiri-3d'))).then(() => import('../paving').then((x) => x.setPaving(m, place, theme, firstLabel(m)))).then(() => import('../cycle-lanes').then((x) => x.setCycleLanes(m, place, theme)))).then(() => import('../sound-city').then((x) => x.setSoundCity(m, place, theme, () => latest(m).time, firstLabel(m)))).then(() => (fxOf(theme).soundRelief.enabled || m.getLayer('three:sound-relief') ? import('../sound-relief').then((x) => x.applySoundRelief(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).then(() => (fxOf(theme).solarPanels.enabled || m.getLayer('three:solar-panels') ? import('../solar-panels').then((x) => x.applySolarPanels(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).then(() => (fxOf(theme).crows.enabled || m.getLayer('three:crows') ? import('../crows').then((x) => x.setCrows(m, place, theme, firstLabel(m))) : undefined)).then(() => (fxOf(theme).stars.enabled || m.getLayer('three:night-stars') ? import('../night-stars').then((x) => x.setNightStars(m, place, theme, () => latest(m).time, firstLabel(m))) : undefined)).then(() => import('../lowcost-b').then((x) => x.setLowcostB(m, place, theme, firstLabel(m)))).then(() => attributeFx(m, place, theme)).then(() => setSunArc(m, place, theme, firstLabel(m))).then(() => setPaint(m, theme, firstLabel(m))).then(() => precipLater(m, theme)).then(() => wireLater(m, theme)).then(() => import('../line-focus').then((x) => x.wireFocus(m, place))).then(() => import('../valley').then((x) => x.reapplyValley(m)))
    // The trees on the hexagons of the observations (fx.hexTrees), its code loaded only for a step that asks for it or
    // to take it away
    .then(() => ((theme.fx as { hexTrees?: { enabled?: boolean } } | undefined)?.hexTrees?.enabled || m.getLayer('three:hex-trees') ? import('../hex-trees').then((x) => x.setHexTrees(m, place, theme, firstLabel(m))) : undefined))
    // Hot air balloons on click (fx.balloons), its code loaded only for a look that asks for it or to take it away
    .then(() => (fxOf(theme).balloons.enabled || m.getLayer('three:balloons') ? import('../balloons').then((x) => x.setBalloons(m, theme, firstLabel(m))) : undefined))
    .then(() => ((theme.fx as { mobility?: { enabled?: boolean } } | undefined)?.mobility?.enabled || m.getLayer('three:mobility') ? import('../mobility').then((x) => x.setMobility(m, place, theme, firstLabel(m))) : undefined))
    // The food places as one continuous surface (fx.tasteRelief), its code loaded only for a step that asks for it or
    // to take it away
    .then(() => (fxOf(theme).tasteRelief.enabled || m.getLayer('three:taste-relief') || m.getLayer('three:taste-relief-walk') || m.getLayer('three:taste-relief-districts') || m.getLayer('three:taste-relief-cabbage') ? import('../taste-relief').then((x) => x.setTasteRelief(m, place, theme, firstLabel(m))) : undefined))
    // The map of the food places becomes a dish and back (fx.dishMorph), its code loaded only for a step that asks for
    // it or to take it away
    .then(() => (fxOf(theme).dishMorph.enabled || m.getLayer('three:dish-morph') ? privateModule('dishMorph').then((x) => x?.setDishMorph(m, place, theme)) : undefined))
    // The stylized trees of a close-up scene (fx.sceneTrees), their code loaded only for a step that asks for them or
    // to take them away
    .then(() => ((theme.fx as { sceneTrees?: { enabled?: boolean } } | undefined)?.sceneTrees?.enabled || m.getLayer('three:scene-trees') ? import('../scene-trees').then((x) => x.setSceneTrees(m, place, theme, firstLabel(m))) : undefined));
  // The forest of the canopy model (fx.forest), its code loaded only for a step that asks for it or to take it away. A
  // private piece: none in the public build.
  return upToSceneTrees.then(() => (((theme.fx as { forest?: { enabled?: boolean } } | undefined)?.forest?.enabled || m.getLayer('three:forest')) ? privateModule('forest').then((x) => x?.setForest(m, place, theme, firstLabel(m))) : undefined))
    // The wind as flowing streaks (fx.windFlow), its code loaded only for a step that asks for it or to take it away
    .then(() => (fxOf(theme).windFlow.enabled || m.getLayer('three:wind-flow') ? import('../wind-flow').then((x) => x.setWindFlow(m, place, theme, firstLabel(m))) : undefined))
    // The hex board (fx.hexBoard, only with ?f=zi20-tabla), its code loaded only for a step that asks for it or to
    // take it away
    .then(() => (fxOf(theme).hexBoard.enabled || m.getLayer('three:hex-board') ? import('../hex-board').then((x) => x.setHexBoard(m, place, theme, firstLabel(m))) : undefined))
    // The voxel board (module voxeli, ?m=voxeli), its code loaded only while the module is on or to take it away
    .then(() => (modules.some((x) => x.id === 'voxeli') || m.getLayer('three:voxels') ? import('../voxels').then((x) => x.setVoxels(m, place, theme, modules, firstLabel(m))) : undefined))
    // The Sun's disc anchored on the camera (fx.sunDisc); nothing is called unless a step asks for it or to take it
    // away
    .then(() => (fxOf(theme).sunDisc.enabled || m.getLayer('three:sun-disc') ? setSunDisc(m, place, theme, firstLabel(m)) : undefined))
    // The traffic scenario (fx.trafficScenario.source), its files in before the chain is done (an export waits for
    // it).
    .then(() => setTraffic(m, place, theme, firstLabel(m)))
    // The footbridges over the Someș in the Grigorescu street view (fx.footbridges, simplified after photos).
    .then(() => import('../footbridges').then((x) => x.setFootbridges(m, theme, firstLabel(m), place)))
    // The nodes' OSM signs under the ribbons just mounted (map/story-marks.ts)
    .then(() => tuckNodeSigns(m))
    // The node in detail's Marey window (fx.nodeMarey), from the scenario just loaded; its code only for the step that
    // asks for it or to take it away
    .then(() => ((theme.fx as { nodeMarey?: { enabled?: boolean } } | undefined)?.nodeMarey?.enabled || m.getLayer('fx:node-marey') ? import('../node-marey').then((x) => x.setNodeMarey(m, place, theme)) : undefined))
    .then(() => setPaperEdge(m, theme, place.id));
}

/** The terrain as a wireframe: its layer loads only in that mode. */
const wireOf = new WeakMap<MLMap, import('../../three/wireframe-layer').WireframeLayer>();
export function wireLater(m: MLMap, theme: Theme) {
  const r = fxOf(theme).relief;
  const look = { color: theme.ui?.['accent-graphic'] ?? theme.palette.accent, spacing: r.wireSpacing, radius: r.wireRadius };
  const has = wireOf.get(m);
  if (r.mode !== 'wireframe') { if (has && m.getLayer('three:wireframe')) m.removeLayer('three:wireframe'); wireOf.delete(m); return; }
  if (has) { has.setLook(look); return; }
  void import('../../three/wireframe-layer').then(({ WireframeLayer }) => {
    if (wireOf.get(m) || !m.getStyle()) return;
    const layer = new WireframeLayer(look);
    m.addLayer(layer, firstLabel(m));
    wireOf.set(m, layer);
  });
}
