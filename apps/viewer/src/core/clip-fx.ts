// The map effects a clip sets on its clock (the trays, the relief, the base labels set aside, the rises, the reveals),
// as one resolved value per effect at a time of the clip, and one place that applies them. Play applies them every
// frame (ui/ClipPreview.tsx); Story applies the same values at the end of the step it shows (App.tsx), so a paused
// step stands on the frame Play settles on, not on the map without its effects. `clipFxAt` is pure (testable);
// `applyClipFx` and `clearClipFx` only call the effects' own setters.
import type { Lang } from './types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';
import { registerStepFx } from './step-fx';
export { settleTime } from './step-fx';
import { clipYear } from '../ui/clip-overlay/clip-year';
import { setClipReveal } from './clip-reveal';
import { setUatFocus, uatFocusAt } from './uat-focus';
import { setOutline, outlineAt } from './outline-in';
import { setBaseLabels, baseLabelsAt, setBaseHide, baseHideAt } from './base-labels';
import { setCircleFill, circleFillAt, setCircleOthers, circleOthersAt, setCircleScale, circleScaleAt, setCircleWarm, circleWarmAt, setOwnLabelsHidden, ownLabelsHiddenAt } from './circle-empty';
import { landedAt, setLanded } from './green-dots';
import { buildingRiseAt, setBuildingRise } from './building-rise';
import { densityAt, hectareRiseAt, ribbonAt, riseAt, soundReliefAt, treeOrderAt, viewshedRevealAt } from './video-timeline';
import { setTreeOrder } from './tree-order';
import { setRise } from './contour-rise';
import { setRibbon } from './ribbon-draw';
import { setHectareRise } from './hectare-rise';
import { setDensity } from './density-relief';
import { setHexBoardClock } from './hex-board';
import { hexBoardAt } from './video-timeline/hex-board-at';
import { setSoundRelief } from './sound-relief';
import { setSolarPanels, solarPanelsAt } from './solar-panels';
import { setViewshedReveal } from './viewshed-reveal';
import { setSightScan, sightScanAt } from './sight-scan';
import { fieldOnMapAt, setMotionField } from './motion-kit/at';
import { portalAt, setPortalClip } from './portal';
import { setSheetFade, sheetFadeAt } from './sheet-fade';
import { setUnireClock, unireAt } from './unire';
import { ringAt, setRing } from './ring-reveal';
import { parkGrowAt, setParkGrow } from './park-grow';
import { florestiAt, setFloresti } from './floresti-look';
import { censusWipeAt, setCensusWipe } from './census-wipe';
import { flyingCarsAt, setFlyingCars } from './flying-cars';
import { satelliteAt, setSatellite, type Epoch } from './satellite-epochs';
import { setTerrainLift, terrainLiftAt } from './terrain-lift';
import { focusAt, setFocus } from './line-focus';
import { askAt, setAsk } from './ask-clip';
import { setSound, soundAt } from './sound-clip';
import { energyAt, setEnergy } from './energy-clip';
import { riverClockAt, setRiverClock } from './river-pulses';
import { stepClockAt } from './hazard-fx-clock';
import { setHistoryClock, setQuakeClock } from './quake-pulses';
import { setWaveClock } from './wave-fronts';
import { setFeltClock } from './felt-sparks';
import { quizAt, setQuizMap } from './quiz-clip';
import { walkMapFrame } from './walk-clip';
import { setTreeSeason, treeSeasonAt } from './tree-season-dance';
import { crownShare, setSnowRamp, snowRampAt } from './snow-ramp';
import { seasonAt, setSeasonPaint } from './season-paint';
import { pixelCloudAt, setPixelCloud } from './pixel-cloud';

export interface ClipFxContext { lang: Lang; manifest: Manifest | null; reducedMotion: boolean }

/** Every map effect's value at `time` seconds into the clip `clip` (a story as core/video-timeline.ts clipStory gives it). */
export function clipFxAt(clip: Story, time: number, { lang, manifest, reducedMotion }: ClipFxContext) {
  const m = manifest as unknown as Record<string, { stats?: Record<string, unknown>; epochs?: Epoch[] }> | null;
  return {
    clipReveal: reducedMotion ? null : clipYear(clip, time, undefined, manifest).value ?? null,
    uatFocus: uatFocusAt(clip, time, reducedMotion), outline: outlineAt(clip, time, reducedMotion),
    baseHide: baseHideAt(clip, time), baseLabels: baseLabelsAt(clip, time),
    circleFill: circleFillAt(clip, time, reducedMotion), circleOthers: circleOthersAt(clip, time, reducedMotion), circleScale: circleScaleAt(clip, time), circleWarm: circleWarmAt(clip, time, reducedMotion), ownLabelsHidden: ownLabelsHiddenAt(clip, time),
    landed: landedAt(clip, time, manifest, reducedMotion), treeOrder: treeOrderAt(clip, time), rise: riseAt(clip, time), ribbon: ribbonAt(clip, time, reducedMotion),
    hectareRise: hectareRiseAt(clip, time), density: densityAt(clip, time), hexBoard: hexBoardAt(clip, time), soundRelief: soundReliefAt(clip, time),
    solarPanels: solarPanelsAt(clip, time), viewshedReveal: viewshedRevealAt(clip, time), sightScan: sightScanAt(clip, time), buildingRise: buildingRiseAt(clip, time),
    motionField: fieldOnMapAt(clip, time, reducedMotion), portal: portalAt(clip, time, reducedMotion), sheetFade: sheetFadeAt(clip, time), unire: reducedMotion ? null : unireAt(clip, time), ring: ringAt(clip, time),
    parkGrow: parkGrowAt(clip, time, lang, m?.utopia?.stats ?? {}), floresti: florestiAt(clip, time, lang, reducedMotion), censusWipe: censusWipeAt(clip, time, reducedMotion),
    flyingCars: flyingCarsAt(clip, time), satellite: satelliteAt(clip, time, m?.landsat?.epochs ?? []), terrainLift: terrainLiftAt(clip, time),
    focus: focusAt(clip, time, reducedMotion, lang), ask: askAt(clip, time, lang, reducedMotion), sound: soundAt(clip, time, reducedMotion), energy: energyAt(clip, time, reducedMotion),
    riverClock: riverClockAt(clip, time), quakeClock: stepClockAt(clip, 'quakePulses', time), historyClock: stepClockAt(clip, 'quakeHistory', time),
    waveClock: stepClockAt(clip, 'waveFronts', time), feltClock: stepClockAt(clip, 'feltSparks', time), treeSeason: withCrownSnow(treeSeasonAt(clip, time), snowRampAt(clip, time)), snowRamp: snowRampAt(clip, time),
    quizMap: quizAt(clip, time, lang, reducedMotion) ?? walkMapFrame(clip, time, lang, reducedMotion),
    seasonPaint: seasonAt(clip, time),
    pixelCloud: pixelCloudAt(clip, time),
  };
}
export type ClipFx = ReturnType<typeof clipFxAt>;

/** Each effect's setter, in the order of the frame loop it replaces. */
const SETTERS: { [K in keyof ClipFx]: (v: ClipFx[K]) => void } = {
  clipReveal: setClipReveal, uatFocus: setUatFocus, outline: setOutline, baseHide: setBaseHide, baseLabels: setBaseLabels,
  circleFill: setCircleFill, circleOthers: setCircleOthers, circleScale: setCircleScale, circleWarm: setCircleWarm, ownLabelsHidden: setOwnLabelsHidden,
  landed: setLanded, treeOrder: setTreeOrder, rise: setRise, ribbon: setRibbon, hectareRise: setHectareRise, density: setDensity, hexBoard: setHexBoardClock,
  soundRelief: setSoundRelief, solarPanels: setSolarPanels, viewshedReveal: setViewshedReveal, sightScan: setSightScan, buildingRise: setBuildingRise,
  motionField: setMotionField, portal: setPortalClip, sheetFade: setSheetFade, unire: setUnireClock, ring: setRing, parkGrow: setParkGrow, floresti: setFloresti, censusWipe: setCensusWipe,
  flyingCars: setFlyingCars, satellite: setSatellite, terrainLift: setTerrainLift, focus: setFocus, ask: setAsk, sound: setSound, energy: setEnergy,
  riverClock: setRiverClock, quakeClock: setQuakeClock, historyClock: setHistoryClock, waveClock: setWaveClock, feltClock: setFeltClock, treeSeason: setTreeSeason, snowRamp: setSnowRamp, quizMap: setQuizMap,
  seasonPaint: setSeasonPaint,
  pixelCloud: setPixelCloud,
};

/** The values given to the effects; `leave`: effects another part drives at that moment. */
export function applyClipFx(v: ClipFx, leave: (keyof ClipFx)[] = []) {
  for (const k of Object.keys(SETTERS) as (keyof ClipFx)[]) if (!leave.includes(k)) (SETTERS[k] as (x: unknown) => void)(v[k]);
}

/** The effects let go (Story left; Play's own clean-up does the same for its subset). */
export function clearClipFx() {
  setClipReveal(null); setBaseHide([]); setBaseLabels(null); setTreeOrder(null); setRise(null); setRibbon(null); setHectareRise(null); setMotionField(null); setDensity(null);
  setHexBoardClock(null); setSoundRelief(null); setSolarPanels(null); setViewshedReveal(null); setSightScan(null); setFocus(null); setPortalClip(undefined); setSheetFade(null); setUnireClock(null);
  setRing(null); setParkGrow(null); setSatellite(null); setFloresti(null); setCensusWipe(null); setFlyingCars(null); setTerrainLift(null); setAsk(null); setSound(null); setEnergy(null);
  setRiverClock(null); setQuakeClock(null); setHistoryClock(null); setWaveClock(null); setFeltClock(null); setTreeSeason(null); setSnowRamp(null); setQuizMap(null); setSeasonPaint(null);
  setPixelCloud(null);
}

// The step views (core/step-view.ts, public) settle on these effects once this file is loaded.
registerStepFx(clipFxAt);

/** The crowns' snow scaled by the gathered snow (core/snow-ramp.ts), when a step ramps it. Pure. */
function withCrownSnow<T>(st: T, u: number | null): T {
  if (u === null || !st || typeof st !== 'object' || typeof (st as { snow?: unknown }).snow !== 'number') return st;
  return { ...st, snow: (st as unknown as { snow: number }).snow * crownShare(u) };
}
