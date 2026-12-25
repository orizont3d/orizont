// The map's state at a clip second, set before the map draws that frame: the lens, the interior's floors, the followed
// car, the traffic's time, the ride's bike, the trail and the zone being drawn, and every track of the story's effects
// (morph, rise, focus, ribbon, tree order, hectares, density, sound, energy, quakes, the quiz...). `drive`: a drive
// clip (no story tracks; the map shows the vehicle only).
import { setSound, soundAt } from '../core/sound-clip';
import { energyAt, setEnergy } from '../core/energy-clip';
import { riverClockAt, setRiverClock } from '../core/river-pulses';
import { stepClockAt } from '../core/hazard-fx-clock';
import { setHistoryClock, setQuakeClock } from '../core/quake-pulses';
import { setWaveClock } from '../core/wave-fronts';
import { setFeltClock } from '../core/felt-sparks';
import { quizAt, setQuizMap } from '../core/quiz-clip';
import { walkMapFrame } from '../core/walk-clip';
import { FPS, followedAt, rideAt, growAtTime, densityAt, soundReliefAt, viewshedRevealAt, hectareRiseAt, morphAt, ribbonAt, riseAt, treeOrderAt } from '../core/video-timeline';
import { fovAt } from '../core/step-fov';
import { floorsInClip, setFloorsClip } from '../core/floor-explode';
import { setFollowedCar } from '../core/follow';
import { setTrafficClock, trafficTauAt } from '../core/traffic-source';
import { pushRideBike } from '../map/ride-bike';
import { pushTrailProgress } from '../map/trail-progress';
import { pushZoneDraw } from '../map/zone-draw';
import { zoneDrawAt } from '../core/video-timeline/zone-draw-at';
import { trailProgressAt } from '../core/video-timeline/trail-progress-at';
import { setMorph } from '@orizont3d/core/schematic-morph';
import { setRise } from '../core/contour-rise';
import { buildingRiseAt, setBuildingRise } from '../core/building-rise';
import { fieldOnMapAt, setMotionField } from '../core/motion-kit/at';
import { portalAt, setPortalClip } from '../core/portal';
import { setSheetFade, sheetFadeAt } from '../core/sheet-fade';
import { setUnireClock, unireAt } from '../core/unire';
import { seasonAt, setSeasonPaint } from '../core/season-paint';
import { setTreeSeason, treeSeasonAt } from '../core/tree-season-dance';
import { crownShare, setSnowRamp, snowRampAt } from '../core/snow-ramp';
import { ringAt, setRing } from '../core/ring-reveal';
import { parkGrowAt, setParkGrow } from '../core/park-grow';
import { effectClock } from '../fx/clock';
import { satelliteAt, setSatellite } from '../core/satellite-epochs';
import { florestiAt, setFloresti } from '../core/floresti-look';
import { censusWipeAt, setCensusWipe } from '../core/census-wipe';
import { askAt, setAsk } from '../core/ask-clip';
import { flyingCarsAt, setFlyingCars } from '../core/flying-cars';
import { setTerrainLift, terrainLiftAt } from '../core/terrain-lift';
import { setUatFocus, uatFocusAt } from '../core/uat-focus';
import { setBaseLabels, baseLabelsAt, setBaseHide, baseHideAt } from '../core/base-labels';
import { setOutline, outlineAt } from '../core/outline-in';
import { setCircleFill, circleFillAt, setCircleOthers, circleOthersAt, setCircleScale, circleScaleAt, setCircleWarm, circleWarmAt, setOwnLabelsHidden, ownLabelsHiddenAt } from '../core/circle-empty';
import { landedAt, setLanded } from '../core/green-dots';
import { focusAt, setFocus } from '../core/line-focus';
import { setRibbon } from '../core/ribbon-draw';
import { setTreeOrder } from '../core/tree-order';
import { setHectareRise } from '../core/hectare-rise';
import { setDensity } from '../core/density-relief';
import { setHexBoardClock } from '../core/hex-board';
import { setTasteRise, tasteRiseAt } from '../core/taste-rise';
import { setTasteReliefClock } from '../core/taste-relief';
import { tasteReliefAt } from '../core/video-timeline/taste-relief-at';
import { setDishClock } from '../core/dish-morph';
import { dishMorphAt } from '../core/video-timeline/dish-morph-at';
import { hexBoardAt } from '../core/video-timeline/hex-board-at';
import { setSoundRelief } from '../core/sound-relief';
import { setSolarPanels, solarPanelsAt } from '../core/solar-panels';
import { setViewshedReveal } from '../core/viewshed-reveal';
import { officialFloodAt, setOfficialFloodClock } from '../core/official-flood';
import { setSightScan, sightScanAt } from '../core/sight-scan';
import { setGrow } from '../core/view-mode';

import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';

export function setClipState(clip: Story, ts: number, drive: boolean, lang: Lang, manifest: Manifest | null) {
  const fov = drive ? null : fovAt(clip, ts);
  // The interior's floors apart on the clip's clock (null: no step asks, the live state stays).
  const floors = drive ? null : floorsInClip(clip, ts);
  setFloorsClip(floors);
  // The followed car at this frame's time, drawn by the cars layer where the camera rides.
  setFollowedCar(drive ? null : followedAt(clip, ts));
  // The traffic scenario's time at this frame.
  setTrafficClock(drive ? null : trafficTauAt(clip, ts));
  // The two-wheeler on a follow step that draws one.
  if (!drive) pushRideBike(rideAt(clip, ts), 1 / FPS);
  pushTrailProgress(trailProgressAt(clip, ts));
  pushZoneDraw(zoneDrawAt(clip, ts));
  // The schematic network's morph at this frame (the map's source follows).
  setMorph(drive ? null : morphAt(clip, ts));
  // The relief's rise at this frame (the contour layers follow).
  const rise = drive ? null : riseAt(clip, ts);
  setRise(rise);
  // The stops' pulse and the trolleybuses brought forward at this frame (map/line-focus.ts).
  const focus = drive ? null : focusAt(clip, ts, false, lang);
  setFocus(focus);
  // The route ribbon's head at this frame (the ribbon's filters follow).
  const ribbon = drive ? null : ribbonAt(clip, ts);
  setRibbon(ribbon);
  const order = drive ? null : treeOrderAt(clip, ts);
  setTreeOrder(order);
  // The hectares' rise at this frame (the column layer follows).
  const hectares = drive ? null : hectareRiseAt(clip, ts);
  setHectareRise(hectares);
  // The density relief at this frame.
  const density = drive ? null : densityAt(clip, ts);
  setDensity(density);
  setHexBoardClock(drive ? null : hexBoardAt(clip, ts));
  setTasteRise(drive ? null : tasteRiseAt(clip, ts));   // The prisms' rise at this frame
  // The surface of taste and the map-to-dish morph at this frame
  setTasteReliefClock(drive ? null : tasteReliefAt(clip, ts)); setDishClock(drive ? null : dishMorphAt(clip, ts));
  // The sea of sound's relief at this frame.
  setSoundRelief(drive ? null : soundReliefAt(clip, ts)); setSolarPanels(drive ? null : solarPanelsAt(clip, ts));
  // The visible area's reveal at this frame.
  setViewshedReveal(drive ? null : viewshedRevealAt(clip, ts));
  // The official flood scenarios in turn, on this frame's second.
  setOfficialFloodClock(drive ? null : officialFloodAt(clip, ts));
  setSightScan(drive ? null : sightScanAt(clip, ts));
  setBuildingRise(drive ? null : buildingRiseAt(clip, ts)); setMotionField(drive ? null : fieldOnMapAt(clip, ts));
  setPortalClip(drive ? null : portalAt(clip, ts));
  setUatFocus(drive ? null : uatFocusAt(clip, ts)); setBaseLabels(drive ? null : baseLabelsAt(clip, ts)); setBaseHide(drive ? [] : baseHideAt(clip, ts)); setOutline(drive ? null : outlineAt(clip, ts)); setCircleFill(drive ? null : circleFillAt(clip, ts)); setCircleOthers(drive ? null : circleOthersAt(clip, ts)); setCircleScale(drive ? null : circleScaleAt(clip, ts)); setCircleWarm(drive ? null : circleWarmAt(clip, ts)); setOwnLabelsHidden(!drive && ownLabelsHiddenAt(clip, ts)); setLanded(drive ? null : landedAt(clip, ts, manifest)); setSheetFade(drive ? null : sheetFadeAt(clip, ts)); setUnireClock(drive ? null : unireAt(clip, ts)); setRing(drive ? null : ringAt(clip, ts)); setParkGrow(drive ? null : parkGrowAt(clip, ts, lang, (manifest as unknown as Record<string, { stats?: Record<string, unknown> }> | null)?.utopia?.stats ?? {})); setTerrainLift(drive ? null : terrainLiftAt(clip, ts)); setFloresti(drive ? null : florestiAt(clip, ts, lang)); setCensusWipe(drive ? null : censusWipeAt(clip, ts)); setFlyingCars(drive ? null : flyingCarsAt(clip, ts)); setSatellite(drive ? null : satelliteAt(clip, ts, ((manifest as unknown as Record<string, { epochs?: import('../core/satellite-epochs').Epoch[] }> | null)?.landsat?.epochs ?? []))); setAsk(drive ? null : askAt(clip, ts, lang)); setSound(drive ? null : soundAt(clip, ts)); setEnergy(drive ? null : energyAt(clip, ts)); setRiverClock(drive ? null : riverClockAt(clip, ts)); setQuakeClock(drive ? null : stepClockAt(clip, 'quakePulses', ts)); setHistoryClock(drive ? null : stepClockAt(clip, 'quakeHistory', ts)); setWaveClock(drive ? null : stepClockAt(clip, 'waveFronts', ts)); setFeltClock(drive ? null : stepClockAt(clip, 'feltSparks', ts)); setTreeSeason(drive ? null : ((st, u) => (st && u !== null ? { ...st, snow: st.snow * crownShare(u) } : st))(treeSeasonAt(clip, ts), snowRampAt(clip, ts))); setSnowRamp(drive ? null : snowRampAt(clip, ts)); setSeasonPaint(drive ? null : seasonAt(clip, ts)); setQuizMap(drive ? null : quizAt(clip, ts, lang) ?? walkMapFrame(clip, ts, lang));
  effectClock(drive ? null : clip, ts, false, lang);
  setGrow(drive ? null : growAtTime(clip, ts));
  return { fov, floors, rise, focus, ribbon, order, hectares, density };
}
