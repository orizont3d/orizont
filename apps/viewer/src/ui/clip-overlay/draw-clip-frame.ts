import { frameRules } from '../../core/frame-rules';
import { filmAt } from '../clip-images';
import { zoneMapRect, drawStepRide, drawCircuitMarks, drawPointTo, drawPhotoBubbles, drawCanvasLabels, drawZoneShadow, zoneRing, drawCountryMap, drawMiniMap, drawSpecLegend, drawTourLegend, drawTrailList, drawZoneMap, type LegendSpec, type MiniMap, type RideFx, type TrailList, type ZoneMap } from '../clip-minimap';
import { CASLON, project } from './frame-geo';
import { drawHarta1918Frame } from './harta1918-frame.public';
import { along, legendOn, unireAt, type UnireSpec } from '../../core/unire';
import { drawCompassRose, drawMapFurniture, drawZoneCard, furnitureLayout, zoneCardBox } from './map-furniture';
import { drawProfile, type StepProfile } from '../clip-profile';
import { type StoryStep } from '../../core/stories';
import { drawCursor } from '../draw-walk';
import { walkMapFrame } from '../../core/walk-clip';
import { askNextOffset } from '../../map/ask-pop';
import { setSafeBottom, safeInsets, type Cards, type Format } from '../../core/series-cards';
import { SIGHT_GROW, sightCard, stepAtTime, type Ctx } from './step-at-time';
import { apparentAltitude, discShows, LENS_FLARE, flareOf, sunOnScreen, type LensFlareLook } from '../../core/lens-flare';
import { places } from '../../core/config';
import { getPosition } from 'suncalc';
import { placeTime } from '../../core/time';
import { recordCards, type ClipFrame } from './record-cards';
import { VEIL_ALPHA, drawPeople, drawVeil, windowAlpha } from '../clip-people';
import { IMAGE_FADE, imageFrame } from '../../core/image-step';
import { miniGlobeAlpha, miniGlobeBox } from '../../core/hud';
import { NOT_SHORT, drawClipLine, drawnLineScale, speaksShort } from './draw-clip-line';
import { isShort } from '../../core/short-lines';
import { clipYear } from './clip-year';
import { growShare } from '../../core/stock';
import { drawStepLegend, stepLegendRects, stepLegendRectsOverStep, cueTopOfStep, cueRectOfStep, setCitiesAvoid } from './step-legend-draw';
import { uatFocusAt, UATS } from '../../core/uat-focus';
import { epochCursor, laneOf, showsOf, stockAt, titleEndsAt, yearCursor } from './prepare-clip-end';
import { clearCueRect, drawFeatureCard, featureLines, legendFoot, lineFont, setBrandClear, setLineScale, lineScaleOf, setLineTop, shortLineLayout, shortRoom } from '../clip-short';
import { clockAt, cardsAt, landsAt, numberStartsAt, ribbonAt, showsBigWords, slotAlpha, timecode, treeOrderAt, type DataKind } from '../../core/video-timeline';
import { legendAt } from '../../core/clip-map';
import { bigTextOf } from './big-text-of';
import { compactFor, sourceAt } from '../clip-source';
import { drawBigWords, drawCards, drawSubtitle, drawTimecode, drawWeatherCard } from '../draw-cards';
import { drawStyleLabel } from '../style-transition';
import { setSourcePlural, bigWordsFit, setSourceScale, sourceRow, weatherAfterTitle } from '../clip-layout';
import { TALL_FORMS } from '../tall-chart';
import { setCardTopMin, setCardBottomMax, drawStepCard, resetChartRect, chartRectNow, type CardChartNow, type ChartRect } from '../clip-card';
import { bloomTiming, type BloomLook } from '../../core/tree-bloom';
import { clipScale, hectareRun } from './hectare-run';
import { northArrowShown } from '../../core/north-arrow';
import { bloomSeriesOf } from '../../core/tree-order';
import { chartCursor } from '../../core/hectare-rise';
import { profileStep } from '../../core/height-profile';
import { chronologyCursor } from '../../core/chronology';
import { morphAt, morphKey } from '../../core/race-morph';
import { cueAt } from '../../core/subtitles';
import { drawEpochBar, epochBarAt } from './epoch-bar-at';
import { drawTimewalkLabel, drawTimewalkPanels, timewalkRunning } from './timewalk-panels';
import { drawBistroShortBlock, drawStepKey, stepKeyRect, drawWalkClock, isSpicesKey, keyAlpha, walkClockText } from '../clip-key';
import { followsClock, halfHour, hourOf } from '../../core/hour-cursor';
import { NO_DATA, weatherCard, weatherLines } from '../../core/weather-card';
import { drawBrand } from './brand';
import { resolveTheme } from '../../core/config';
import { modules } from '../../core/modules';
import { drawGapLegend, drawPeopleLegend, drawSwatchLegend, setLegendScale, setLegendTop } from '../gap-legend';
import { censusWipeAt, RAMP } from '../../core/census-wipe';
import { ILLUSTRATIVE_SHORT_OF } from '../../core/cirrus';
import { drawSplitDivider } from '../state-split-draw';
import { clipClockMs, frameNoteOf, setSunriseClip, sunriseClipAt, sunWarmthAt } from '../../core/sunrise-front';
import { secondsOfMs, setMobilityClip } from '../../core/mobility';
import { modelNoteOf } from '../../core/uncertainty';
import { clipScaleBarShown, LEVEL_NOTE, objectsLineOf, railNotes, railOf, scaleBarAt, scaleCounterOf, tilesLineOf, walkPaceOf, walkScaleAt } from '../../core/scale';

import { setSentenceCase } from '../draw-cards';
import { brandBox, brandsDay, clipSettingsOf, compassBox, setSourceBottom, setSourceCenter, setSourceLeft, type Rect } from '../clip-layout';
import { setThousands, fillNumbers } from '@orizont3d/data/manifest';
import { chart2Of, chart2Share } from '../../core/chart-swap';
import { rankPanelOf } from './cities-draw';
import { plainMarks } from '../../core/marks';
import { series2Of } from './prepare-charts';
import { setRingCard } from '../../core/ring-reveal';
import { drawHeroFigure, heroFigureAt } from '../hero-figure';
import { drawKitCard, kitCardAt } from '../kit-cards';
import { KICKER_FADE, chapterSettings, kickerAt } from '../../core/chapter-kicker';
import { belowChapter, chapterTitleLayout, drawChapterTitle, drawInfo, infoLayout, roleInk } from './chapter-kicker';
import { KIT_GREEN_DARK, KIT_GREEN_LIGHT } from '../../core/kit-colors';
import { drawHeartCard, heartCardAt, setHeartAvoid, type HeartCard } from '../heart-card';
import { drawRegister, registerAt, registerCompactRect, registerFullStep, registerHiddenOn, registerRect } from './source-register';
import { drawMapNote, mapNotesAt } from './map-notes';
import { drawPhotoCard, photoCardAt } from './photo-card';
import { kitChartCard } from '../../core/bistro-style';
import { isGlobeCard } from './snowglobe-card';
import { spicesLook, spicesState } from '../../core/spices';
import { bistroColors, chapterColors, drawHistoryCard, historyCardAt, isBistro } from './bistro';
import { drawMotionKit } from './motion-kit-draw';
import { motionKitAt } from '../../core/motion-kit/at';
import { motionKitOf } from '../../core/motion-kit/options';
import { setTextMotion } from '../motion-text-draw';
import { drawDecisionNotes } from './decision-notes-draw';
import { decisionNotesAt, decisionNotesOf } from '../../core/decision-notes';
import { drawGreenDots } from './green-dots-draw';
import { drawGreenDistricts } from './green-districts-draw';
import { drawPetitionPack, setPackAvoid, setPackBottomMax, setPackHeader, setPackLegendAvoid, setPackTopMin } from './petition-pack-draw';
import { drawGreenWaterfall, greenWaterfallAt, waterfallBox } from '../data-story/green-waterfall';
import { drawPitches, pitchesAt, pitchesBox } from '../data-story/pitches';
import { soundLegendAt } from '../../core/sound-legend';
import { soundAt, splitShown } from '../../core/sound-clip';
import { drawSoundLegend, drawSplitLine, legendUnit, soundLegendBox } from '../sound-legend-draw';
import { satelliteAt, type Epoch } from '../../core/satellite-epochs';
import { frontYear } from '../../core/census-chart';
import { askAt } from '../../core/ask-clip';
import { drawAskBars, drawAskCounter, drawAskField, drawAskToggle } from '../data-story/ask-field';
import { cycleCard } from './draw-frame-source';
import { rowsShown } from './draw-frame-source';
import { epochsOf } from './step-at-time';
import { drawIllustrativeLabel } from './draw-frame-source';
import { drawCanalProfile, drawCornerTag, drawLeaderLabels, drawScaleBar, drawWalkScale, drawZoomRail, scaleBarBox, walkScaleBox } from './draw-frame-source';
import { leaderLabelsOf } from '../../core/leader-labels';
import { drawHazardFx } from './hazard-fx-draw';
import { drawArtGlobe } from './art-globe-draw';
import { stepClockAt } from '../../core/hazard-fx-clock';
import { WAVE_FRONTS, chartCursorAt, type WaveFrontsLook } from '../../core/wave-fronts';
import { QUAKE_HISTORY, cardIn, historyDataNow, historyFit, sweepAt, type QuakeHistoryLook } from '../../core/quake-pulses';
import { sectionOverlayOf } from '../../core/section-block';
import { canalOf } from '../../core/canal';
import { legendItems } from './legend-items';
import { quizAt } from '../../core/quiz-clip';
import { drawQuiz } from '../draw-quiz';
import { insideAt } from '../../core/step-inside';
import { walkAt } from '../../core/walk-clip';
import { drawWalk } from '../draw-walk';
import { drawInside } from '../draw-inside';
import { drawProjectionMorph, morphLayout, projectionMorphAt, projectionMorphHeld, PROJECTION_MORPH, type ProjectionMorphFx } from './projection-morph-draw';
import { drawAreaSquares, drawNorthDiagram, type AreaSquaresFx, type NorthDiagramFx } from './projection-figures';
import { drawConvergenceField, convergenceData, type ConvergenceFieldFx } from './convergence-field';
import { drawClujSlide, clujOutline, type ClujSlideFx } from './cluj-slide';
import { drawStereoPlane, type StereoPlaneFx } from './stereo-plane';
import { drawExplorerStep, type ProjectionExplorerFx } from './projection-explorer-draw';
import { drawEndTitles, wantsEndTitles } from './end-title-draw';
import { type ElementId } from '../../core/step-elements';

/** A feature's attributes once read (the same for the rest of the clip, whatever tiles come and go). */
const featureMemo = new Map<string, Record<string, unknown>>();

/** A step's source line, made once per step. */
const sourceLines = new WeakMap<StoryStep, string | null>();
function sourceLineOf(cards: Cards, step: StoryStep): string | null {
  if (!sourceLines.has(step)) sourceLines.set(step, cards.sourceFor?.(step) ?? null);
  return sourceLines.get(step) ?? cards.source;
}

/** The overlays of one frame, in the export's order: the cards, the step's label, its chart, the step card (or the
 *  old subtitle), the timecode, the weather card. */
/** The flare's glow and ghosts, added light ('lighter'), at the Sun of the clip's clock for this camera. */
function drawLensFlare(g: Ctx, w: number, h: number, cam: readonly number[], clock: string, placeId: string, look: LensFlareLook) {
  const place = places[placeId];
  if (!place) return;
  const pos = getPosition(placeTime(clock, place.timezone), place.center[1], place.center[0]);
  const az = ((pos.azimuth % 360) + 360) % 360;
  // The refraction near the horizon (core/lens-flare.ts apparentAltitude); the disc until its upper edge sets
  const seen = look.disc > 0 ? apparentAltitude(pos.altitude) : pos.altitude;
  const at = sunOnScreen(cam[3], cam[4], w, h, seen, az);
  const fl = flareOf(at, seen, w, h, look);
  const blob = (x: number, y: number, r: number, a: number, rgb: string) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  // The Sun's own disc, small and soft, under the cards and the text; on its own (the flare stops at the horizon,
  // the disc only when its upper edge sets: the test frame of 15:15 had none at the sunset)
  if (look.disc > 0 && at && discShows(pos.altitude)) { g.save(); g.globalCompositeOperation = 'lighter'; const r = Math.max(3, h * 0.009); blob(at.x, at.y, r * 3.2, 0.35 * look.disc, '255,240,215'); blob(at.x, at.y, r, 0.95 * look.disc, '255,250,235'); g.restore(); }
  if (!fl) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  blob(fl.x, fl.y, fl.glow, fl.glowAlpha, '255,236,200');
  fl.ghosts.forEach((gh, i) => blob(gh.x, gh.y, gh.r, gh.a, i % 2 ? '170,200,255' : '255,210,160'));
  g.restore();
}

/** The year the region step's sweep stands at, for the circle chart (the same clock as the map's flames): the year
 *  before the span until the first event, -1 (the whole chart, with last night's event) from the second that event is
 *  on the map, and without the look, its data or motion. */
function radialYearOf(fx: unknown, clock: number | null, still: boolean, span?: [number, number]): number {
  const own = (fx as { quakeHistory?: Partial<QuakeHistoryLook> } | undefined)?.quakeHistory, tl = historyDataNow()?.timeline;
  if (!own?.enabled || !tl || !span || still || clock === null) return -1;
  const look = { ...QUAKE_HISTORY, ...own };
  if (look.present || (tl.todayAt !== null ? clock >= tl.todayAt : clock >= tl.sweepEnd)) return -1;
  if (clock < look.lead) return Math.floor(span[0]) - 1;
  return new Date(sweepAt(tl, clock, look)).getUTCFullYear();
}

/** M1d: the cursor of the seismograms (or of the travel-time chart) of a step (whole real seconds), -1 (the plain chart) without the fronts or with its `chartCursor` off. */
function waveCursorOf(fx: unknown, clock: number | null, still: boolean): number {
  const own = (fx as { waveFronts?: Partial<WaveFrontsLook> } | undefined)?.waveFronts;
  if (!own?.enabled) return -1;
  const look = { ...WAVE_FRONTS, ...own };
  return look.chartCursor ? chartCursorAt(clock, look, still) : -1;
}

/** The room each step's line keeps on its left (the step's card and legends), remembered per clip, frame size and language. */
const lineClears = new WeakMap<object, Map<string, number>>();
export function drawClipFrame(g0: Ctx, w: number, h: number, format: Format, f: ClipFrame) {
  (globalThis as { __clipChart?: unknown }).__clipChart = null;   // Set below when this frame draws a chart
  const g = f.boxes ? recordCards(g0, f.colors.panel, f.boxes) : g0;
  const { clip, time, total, lang, cards } = f;
  // Every element goes through here, by its name: on the Video's frame it is drawn as it comes; Story's surface gives
  // it its own place (core/step-elements.ts)
  const el = <T,>(id: ElementId, on: Ctx, draw: (g: Ctx) => T): T | undefined => (f.surface ? f.surface.draw(id, on, draw) : draw(on));
  // The drawn end titles are the whole frame (the sheet, the drawings, their boxes); nothing else of the clip's
  // furniture is drawn over them (ui/clip-overlay/end-title-draw.ts)
  if (wantsEndTitles(clip)) { const draw = (g: Ctx) => drawEndTitles(g, w, h, format, clip.steps, time, lang === 'ro' ? 'ro' : 'en', f.fade === false, clip.day); if (f.surface) f.surface.draw('endTitles', g0, draw); else draw(g0); return; }
  const sheetClip = (clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918';
  const colors = sheetClip ? { ...bistroColors(f.colors, clip), ui: CASLON, mono: CASLON, panel: 'rgba(244,239,228,0.96)', text: '#2b2420', secondary: '#4a3d31', border: '#2b2420', sheet: true } : bistroColors(f.colors, clip);
  setThousands(clip.thousands);
  setSentenceCase(!!clip.sentenceCase);
  const { i: stepNow, start: startNow } = stepAtTime(clip, time);
  const tourist9 = (clip.clip as { furniture?: string } | undefined)?.furniture === 'tourist';
  const step = clip.steps[stepNow];
  const rules = frameRules(clip);
  { const cc = clipSettingsOf(clip.clip as { legendScale?: number; creditScale?: number; lineScale?: number; lineScaleTall?: number; sourceBottom?: Record<string, number> } | undefined); setLegendScale(cc?.legendScale); setSourceScale(cc?.creditScale); { const lsf = cc as { lineScale?: number; lineScaleFor?: Partial<Record<Format, number>> } | undefined; if (lsf?.lineScaleFor) setLineScale(lineScaleOf(lsf, format)); else setLineScale(cc?.lineScale, cc?.lineScaleTall); } setSourceBottom(cc?.sourceBottom); setSourceLeft((cc as { sourceLeft?: Record<string, number> } | undefined)?.sourceLeft); { const map1918 = (clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918' && format !== '16x9'; setSourceCenter((cc as { sourceCenter?: boolean } | undefined)?.sourceCenter || map1918, rules.sourceClear || map1918, map1918 ? 0.9 : 0.52); } setSourcePlural(rules.sourcePlural); setBrandClear(rules.lineClear); setSafeBottom((clip.clip as { safeBottomFor?: Partial<Record<Format, number>> } | undefined)?.safeBottomFor); }
  const chapterSet = chapterSettings(clip);
  const chapterRaw = f.ending || chapterSet.kicker ? null : kickerAt(clip, time, f.fade !== false, chapterSet.first);
  const chapterNow = chapterRaw ? { ...chapterRaw, text: { ro: plainMarks(fillNumbers(chapterRaw.text.ro, f.manifest, 'ro')), en: plainMarks(fillNumbers(chapterRaw.text.en, f.manifest, 'en')) } } : null;
  const chapterCue = lineFont(w, h, format).size;
  const chapterFace = chapterColors(colors, clip, 'ui');
  const chapterLay = chapterNow ? chapterTitleLayout(w, h, format, chapterNow.text[lang], chapterFace.ui, (t, fnt) => { g0.font = fnt; return g0.measureText(t).width; }, chapterCue) : null;
  const infoAfter = (step?.fx as { infoAfter?: { at: number; info?: Record<string, string>; role?: { kind: string } & Record<string, string> } } | undefined)?.infoAfter;
  const afterNow = !!infoAfter && time - startNow >= infoAfter.at;
  const infoText = !f.ending && stepNow > 0 ? (afterNow ? infoAfter!.info?.[lang] : (step as { info?: Record<string, string> } | undefined)?.info?.[lang]) : undefined;
  const infoAlpha = infoText ? Math.max(0, Math.min(1, (time - startNow - (afterNow ? infoAfter!.at : 0)) / 0.3, (startNow + (afterNow || !infoAfter ? (step?.duration ?? 0) : infoAfter.at) - time) / 0.3, f.fade === false ? 1 : Infinity)) : 0;
  const infoTop = chapterLay ? chapterLay.y + chapterLay.h + 0.006 * h : safeInsets(format).top * h;
  const roleNow = infoText ? (afterNow ? infoAfter!.role : (step as { role?: { kind: string } & Record<string, string> } | undefined)?.role) : undefined;
  const roleText = roleNow?.[lang];
  const infoFull = infoText && roleText ? `${infoText} · ${roleText}` : infoText;
  const infoLay = infoFull ? infoLayout(w, h, format, infoFull, colors.ui, (t, fnt) => { g0.font = fnt; return g0.measureText(t).width; }, chapterCue, infoTop) : null;
  setLegendTop(infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : 0);
  const regLay = !f.ending && !registerHiddenOn(step, format) && registerAt(clip, time, f.fade !== false) ? registerRect(w, h, format, clip, lang, colors.ui, (t, fnt) => { g0.font = fnt; return g0.measureText(t).width; }, f.manifest) : null;
  // 19:18: the full table only as a new source enters (and on the closing card), then the compact marks: what stands
  // beside it keeps clear of the full rect on a step that shows it, of the small corner mark elsewhere (one place for
  // the whole step, no jump)
  const regAvoid = regLay ? (registerFullStep(clip, stepNow) ? regLay : registerCompactRect(regLay)) : null;
  const regClear = regAvoid && format !== '16x9' ? regAvoid.y + regAvoid.h + 16 * (h / 1080) : 0;
  setPackAvoid(regAvoid); setHeartAvoid(regAvoid);
  // The step's veil first, under every card and line, so its question stands alone over a muted map.
  if (step?.veil && !f.ending) el('veil', g0, (g) => drawVeil(g, w, h, colors.bg ?? '#000', (step.veil!.alpha ?? VEIL_ALPHA) * windowAlpha(time - startNow, step.veil!.at, step.veil!.to, f.fade !== false)));
  if (f.night && f.night.alpha > 0.002 && !f.ending) { const n = f.night; el('nightVeil', g0, (g) => drawVeil(g, w, h, n.color, n.alpha)); }
  // The sunrise front's sweep to the frame (core/sunrise-front.ts; the map draws it), and the warm veil that
  // follows the Sun at the clip's clock (fx.sunWarmth), under every card.
  setSunriseClip(f.ending ? null : sunriseClipAt(clip, time, f.fade === false));
  // The clip's clock to the frame for the modeled movement (core/mobility.ts; the map's is to the minute).
  { const ms = f.ending ? undefined : clipClockMs(clip, time); setMobilityClip(ms === undefined ? null : secondsOfMs(ms)); }
  { const warm = f.ending ? undefined : sunWarmthAt(step?.fx, places[clip.place], f.clock); if (warm && warm.alpha > 0.002) el('sunWarmth', g0, (g0) => drawVeil(g0, w, h, warm.color, warm.alpha)); }
  if (!f.ending) el('artGlobe', g0, (g0) => drawArtGlobe(g0, w, h, { clip, time, still: f.fade === false, cam: f.cam, project: f.project, ink: colors.text, mapSize: f.mapSize }));
  // A step's picture over the whole frame, faded in at its start and out over the next step's first IMAGE_FADE
  // seconds (core/image-step.ts: the dissolve between the views), under the cards and the lines.
  if (f.images && !f.ending) {
    const prev = stepNow > 0 ? clip.steps[stepNow - 1] : undefined, u = time - startNow;
    const own = step?.image ? f.images.get(step.image.src) : undefined, before = prev?.image && u < IMAGE_FADE ? f.images.get(prev.image.src) : undefined;
    // A step may keep the picture shrunk into a corner over the map (`inset`); the full picture stands on the
    // theme's paper, so no frame edge or scan margin shows dark.
    const pic = own ?? before, fr = pic ? (own && step ? imageFrame(pic.width, pic.height, w, h, step.duration, u, null, step.image?.inset && f.imageHold !== undefined && (step.image.inset.seconds ?? 1) > 0.1 ? { ...step.image.inset, hold: Math.max(step.image.inset.hold ?? 0, f.imageHold) } : step.image?.inset && format !== '16x9' && tourist9 ? { ...step.image.inset, side: 'top-center', width: format === '9x16' ? 0.66 : 0.6 } as never : step.image?.inset, f.fade !== false, (step.image as { fadeIn?: number } | undefined)?.fadeIn) : prev ? imageFrame(pic.width, pic.height, w, h, prev.duration, 0, u, prev.image?.inset, f.fade !== false) : null) : null;
    if (pic && fr && fr.alpha > 0.002) el('picture', g0, (g0) => {
      // A film follows its step's time (ui/clip-images.ts); the step before's holds its last frame.
      if (typeof HTMLVideoElement !== "undefined" && pic instanceof HTMLVideoElement) filmAt(pic, own ? u : pic.duration);
      const b = { ...fr.box }; g0.save(); g0.globalAlpha = fr.alpha;
      if (b.w >= w - 1 && b.h >= h - 1) { g0.fillStyle = colors.bg ?? '#000'; g0.fillRect(0, 0, w, h); g0.drawImage(pic, b.x - 1, b.y - 1, b.w + 2, b.h + 2); }
      else if (typeof HTMLVideoElement !== "undefined" && pic instanceof HTMLVideoElement) {
        // The film framed as the map's furniture: a cream passe-partout, an ink rule outside and a faint one inside,
        // square corners, a small caption under it in Inter; its foot above the line at the bottom.
        const u = Math.min(w, h) / 1080, pad = 8 * u, cap = 22 * u;
        const foot = shortRoom(w, h, format).bottom - 10 * (h / 1080);
        if (b.y + b.h + pad + cap > foot) b.y = foot - b.h - pad - cap;
        const ox = b.x - pad, oy = b.y - pad, ow = b.w + 2 * pad, oh = b.h + 2 * pad + cap;
        g0.fillStyle = 'rgba(74,63,53,0.25)'; g0.fillRect(ox + 1 * u, oy + 1 * u, ow, oh);
        g0.fillStyle = '#fbf6ea'; g0.fillRect(ox, oy, ow, oh);
        g0.strokeStyle = '#4a3f35'; g0.lineWidth = Math.max(1, u); g0.strokeRect(ox, oy, ow, oh);
        g0.drawImage(pic, b.x, b.y, b.w, b.h);
        g0.strokeStyle = 'rgba(74,63,53,0.4)'; g0.lineWidth = Math.max(0.6, 0.7 * u); g0.strokeRect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1);
        const capText = (step?.image as { caption?: Record<string, string> } | undefined)?.caption?.[lang];
        if (capText) { g0.fillStyle = '#4a3f35'; g0.font = `400 ${Math.round(13 * u)}px Inter, "Noto Sans", sans-serif`; g0.textAlign = 'left'; g0.textBaseline = 'middle'; g0.fillText(capText, b.x, b.y + b.h + cap / 2 + 2 * u); }
      } else g0.drawImage(pic, b.x - 1, b.y - 1, b.w + 2, b.h + 2);
      g0.restore();
    });
  }
  // The step's small orientation map, faded in with the step, opposite its film.
  { const mm = (step as { miniMap?: MiniMap } | undefined)?.miniMap;
    if (mm && step && !f.ending) el('miniMap', g0, (g0) => drawMiniMap(g0 as CanvasRenderingContext2D, w, h, format, mm, step.follow, time - startNow, f.fade !== false ? Math.min(1, Math.max(0, (time - startNow) / 0.5)) : 1, step.image?.inset)); }
  const tourist = (clip.clip as { furniture?: string } | undefined)?.furniture === 'tourist';
  // 20:30: the first second of the clip is the map alone (the cover frame at 0.7 s): no cartouche, legend, scale,
  // north or overview map; they come in after it
  const coverQuiet = tourist && stepNow === 0 && !f.ending && time - startNow < 1.0;
  // 16:06: the zone's edge lifted by a soft outward shadow, and the step's essential names over the mask.
  if (tourist && step && !f.ending && f.project) {
    const zmx = (clip.clip as { zoneMap?: ZoneMap & { labels?: string; photos?: string } } | undefined)?.zoneMap, zid = (step.fx as { trailZone?: string } | undefined)?.trailZone;
    const ring = zmx && zid ? zoneRing(zmx, zid) : undefined;
    if (ring && !step.image && Number.isNaN(0)) drawZoneShadow(g0 as CanvasRenderingContext2D, w, h, ring, f.project as never, f.fade !== false ? Math.min(1, Math.max(0, (time - startNow - 0.5) / 0.5)) : 1);
    const names = (step.fx as { labels?: string[] } | undefined)?.labels ?? [];
    const ex = ((step.fx as { isoLabels?: { name: string; min: number; at: [number, number] }[] } | undefined)?.isoLabels ?? []).slice(0, format === '9x16' ? 2 : 99).map((l) => ({
      lines: [l.name, lang === 'ro' ? `≈ ${l.min} min de la drum` : `≈ ${l.min} min from the road`], at: l.at,
      alpha: f.fade !== false ? Math.min(1, Math.max(0, (time - startNow - 2.4) / 0.4)) : 1 }));
    // 17:27: the furniture the labels keep clear of (the compass under the overview map)
    const um = !step.image && zmx && (format === '16x9' || stepNow === 0 || stepNow === clip.steps.length - 1) ? zoneMapRect(w, h, format, zmx, !(step.fx as { trailZone?: string } | undefined)?.trailZone && !!(zmx as { country?: string }).country) : null, uu1 = Math.min(w, h) / 1080, cr = 30 * uu1;
    // and the bottom band (the line and the sources): no map label there
    const blk = [...(um ? [{ x: w * (1 - safeInsets(format).right) - cr * 2.4, y: um.y + um.h + 6 * uu1, w: cr * 2.4, h: cr * 2.8 }, { x: um.x, y: um.y, w: um.w, h: um.h }] : []), { x: 0, y: h * (format === '16x9' ? 0.8 : 0.78), w, h: h * 0.22 }];
    // the tall format keeps the names the clip lists for it (clip.minorLabelsTall), all of them when it lists none
    const minorAll = (step.fx as { minorLabels?: { name: string; at: [number, number]; kind: 'peak' | 'water' | 'place' }[] } | undefined)?.minorLabels ?? [];
    const tallNames = (clip.clip as { minorLabelsTall?: string[] } | undefined)?.minorLabelsTall;
    const minor = format === '9x16' && tallNames ? minorAll.filter((m) => tallNames.includes(m.name)) : minorAll;
    if (zmx?.labels) el('mapLabels', g0, (g0) => drawCanvasLabels(g0 as CanvasRenderingContext2D, w, h, zmx.labels!, names, f.project as never, ex, blk, minor));
    const pids = (step.fx as { photoIds?: string[] } | undefined)?.photoIds ?? [], psrc = (zmx as { photos?: string } | undefined)?.photos;
    // the step's ride, as much as the film has ridden (the reading draws it with the same function, story-overlay.ts)
    el('ride', g0, (g0) => drawStepRide(g0 as CanvasRenderingContext2D, w, h, step.fx as RideFx | undefined, time - startNow, f.project as never));
    const circ = (step.fx as { circuit?: { line: [number, number][]; name: string; km: number } } | undefined)?.circuit;
    if (circ) el('circuit', g0, (g0) => drawCircuitMarks(g0 as CanvasRenderingContext2D, w, h, circ, f.project as never, f.fade !== false ? Math.min(1, Math.max(0, (time - startNow - 0.5) / 0.4)) : 1));
    const pto = (step.fx as { pointTo?: { name: string; at: [number, number]; kind: string; km: number } } | undefined)?.pointTo;
    if (pto) el('pointTo', g0, (g0) => drawPointTo(g0 as CanvasRenderingContext2D, w, h, pto, f.project as never, f.fade !== false ? Math.min(1, Math.max(0, (time - startNow - 0.8) / 0.4)) : 1));
    if (psrc && pids.length) el('photoBubbles', g0, (g0) => drawPhotoBubbles(g0 as CanvasRenderingContext2D, w, h, psrc, format === '16x9' ? pids : format === '9x16' ? pids.filter((x) => ((step.fx as { photoIdsTall?: string[] } | undefined)?.photoIdsTall ?? pids).includes(x)) : pids.slice(0, 4), f.project as never, (_nature, k) => { /* 17:03: all the prints at the step's end, in order */ const t0 = ((step.fx as { photosAt?: number } | undefined)?.photosAt ?? step.duration - 4) + k * 0.3; return f.fade !== false ? Math.min(1, Math.max(0, (time - startNow - t0) / 0.4)) : (time - startNow >= t0 ? 1 : 0); }, lang as 'en' | 'ro', (step.fx as { castel?: boolean } | undefined)?.castel ? [[23.58125, 46.3765]] : []));
  }
  // On the overview and the zone shots, only what the step shows.
  const talked = !!((step?.fx as { highlightTrails?: string[]; highlightRoad?: string } | undefined)?.highlightTrails?.length || (step?.fx as { highlightRoad?: string } | undefined)?.highlightRoad);
  // On a step with a chart (or a film) the legend shrinks to the one row of the cyan subject, over the chart.
  const spec = (step?.fx as { legend?: LegendSpec[] } | undefined)?.legend;
  let legendBox: { x: number; y: number; w: number; h: number } | null = null;
  // 18:22: the cartouche's real box (its wrapped lines), measured as drawZoneCard draws it
  const periodSheet = (clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918';   // One legend only, the LEGEND box of the sheet (16:9); the tall formats carry the lands in the map's own labels, no modern key
  const cardMeasured = tourist9 && step?.key && !periodSheet ? drawZoneCard(g0 as CanvasRenderingContext2D, w, h, format, { title: fillNumbers(step.key.title[lang], f.manifest, lang), items: (step.key.items ?? []).slice(0, format === '16x9' ? 99 : format === '9x16' ? 0 : 1).map((i) => ({ label: fillNumbers(i.label[lang], f.manifest, lang), color: i.color, shape: i.shape === 'dot' ? 'dot' : 'line' })) } as never, 0) : null;
  const card4 = step?.key && format === '4x5' ? zoneCardBox(w, h, format, Math.min(2, 1 + (step.key.items?.length ?? 0))) : null;
  if (tourist && step && !f.ending && spec && !coverQuiet && !periodSheet) {
    const u = Math.min(w, h) / 1080, card = step.key ? zoneCardBox(w, h, format, format === '9x16' ? 1 : format === '4x5' ? Math.min(2, 1 + (step.key.items?.length ?? 0)) : Math.min(4, 1 + (step.key.items?.length ?? 0))) : null;
    // 17:45 (9:16): on the film step the legend goes under the large film at the top 18:10: on 4:5 and
    // 9:16 the legend in the top left corner, level with the cartouche's top
    const cm = cardMeasured ?? card;
    const top = format !== '16x9' ? (cm ? cm.y : safeInsets(format).top * h) : cm ? cm.y + cm.h + 16 * u : safeInsets(format).top * h;
    const leftX = format !== '16x9' ? safeInsets(format).left * w : undefined;
    // 15:58 (the cartography check, max 3 text zones): on a step with a trail list, the legend the first half
    // only. 17:25: every step, the same place
    const uu = time - startNow, la = f.fade !== false ? Math.min(1, Math.max(0, (uu - (stepNow === 0 ? 1.0 : 0)) / 0.4)) : 1;
    // 18:30: the legend anchored over the scale bar
    const legendFoot16 = format === '16x9' ? sourceRow(w, h, format, f.captions, 1).B - 4 * u - 52 * u : undefined;
    legendBox = format !== '16x9' && step.image ? null : el('specLegend', g0, (g0) => drawSpecLegend(g0 as CanvasRenderingContext2D, w, h, format, format === '4x5' ? spec.slice(0, spec[0]?.t === 'title' ? 5 : 4) : spec, top, lang as 'en' | 'ro', la, format === '16x9' ? undefined : w * 0.23, leftX, legendFoot16)) ?? null; /* 17:36: max 4 rows */
  }
  else if (tourist && step && !f.ending && !spec && (step.image || step.elevation)) {
    const u = Math.min(w, h) / 1080, chartH = 170 * u;
    const ride = !!(step.fx as { rideReveal?: boolean } | undefined)?.rideReveal;
    el('tourLegend', g0, (g0) => drawTourLegend(g0 as CanvasRenderingContext2D, w, h, format, ride ? ['ride', 'marked'] : talked ? ['talked'] : ['marked'], step.elevation ? shortRoom(w, h, format).bottom - 8 * u - chartH - 8 * u : shortRoom(w, h, format).bottom, lang as 'en' | 'ro', 1, !step.elevation));
  }
  if (tourist && step && !f.ending && !spec && !step.image && !step.elevation) {
    const mods = step.modules ?? [], zone = (step.fx as { trailZone?: string } | undefined)?.trailZone;
    const rows: ('trails' | 'roads' | 'ski' | 'pilgrim' | 'talked' | 'main')[] = [];
    // 15:21: from afar one row, the main trails in red; the marks' colors and the rest only in a zone.
    if (mods.includes('trasee-tur')) rows.push(zone ? 'trails' : 'main');
    if (mods.includes('drumuri-moto')) rows.push('roads');
    if (mods.includes('partii') && (step.fx as { skiLegend?: boolean } | undefined)?.skiLegend) rows.push('ski');
    if (talked) rows.push('talked');
    if (!mods.includes('izocrone-mers')) el('tourLegend', g0, (g0) => drawTourLegend(g0 as CanvasRenderingContext2D, w, h, format, rows, shortRoom(w, h, format).bottom, lang as 'en' | 'ro', f.fade !== false ? Math.min(1, Math.max(0, (time - startNow) / 0.5)) : 1));
  }
  // The map's furniture (cartouche with the zone's card, rose, scale, vignette, grain).
  const zmU = (clip.clip as { zoneMap?: ZoneMap } | undefined)?.zoneMap, underMap = tourist && zmU && step && !step.image && (format === '16x9' || stepNow === 0 || stepNow === clip.steps.length - 1) ? zoneMapRect(w, h, format, zmU, !(step.fx as { trailZone?: string } | undefined)?.trailZone && !!(zmU as { country?: string }).country) : null;
  if (tourist && step && !f.ending && !step.image && !coverQuiet && !periodSheet) {
    const c = f.cam as unknown as number[] | undefined;
    el('key', g0, (g0) => drawMapFurniture(g0 as CanvasRenderingContext2D, w, h, format, {
      card: step.key ? { title: fillNumbers(step.key.title[lang], f.manifest, lang), items: (step.key.items ?? []).slice(0, format === '16x9' ? 99 : format === '9x16' ? 0 : 1).map((i) => ({ label: fillNumbers(i.label[lang], f.manifest, lang), color: i.color, shape: i.shape === 'dot' ? 'dot' : 'line' })) } : null,
      cardAlpha: keyAlpha(clip.steps, stepNow, time - startNow, f.fade !== false),
      bearing: c?.[3], pitch: c?.[4], lat: c?.[1], zoom: c?.[2], bottom: shortRoom(w, h, format).bottom, scaleFoot: format === '16x9' ? sourceRow(w, h, format, f.captions, 1).B : undefined,
      // On a tilted frame (pitch over 20) no scale (wrong in perspective) and, instead of the rose, a small north
      // arrow turning with the camera; from above, both.
      scale: format === '16x9', compass: false, under: underMap, // 18:20: one north symbol everywhere, the arrow in its disc
    } as never));
    if (!isBistro(clip)) el('north', g0, (g0) => {
      const L = furnitureLayout(w, h, format, shortRoom(w, h, format).bottom, underMap), r = L.compass.r * 0.5, b = (-(c?.[3] ?? 0) * Math.PI) / 180;
      g0.save(); g0.translate(L.compass.cx, L.compass.cy); g0.rotate(b);
      g0.fillStyle = '#fbf6ea'; g0.strokeStyle = '#4a3f35'; g0.lineWidth = Math.max(1, L.u1);
      g0.beginPath(); g0.arc(0, 0, r * 1.15, 0, Math.PI * 2); g0.fill(); g0.stroke();
      g0.fillStyle = '#4a3f35'; g0.beginPath(); g0.moveTo(0, -r * 0.9); g0.lineTo(r * 0.4, r * 0.5); g0.lineTo(0, r * 0.25); g0.lineTo(-r * 0.4, r * 0.5); g0.closePath(); g0.fill();
      g0.font = `600 ${Math.round(r * 0.7)}px "Cormorant SC", serif`; g0.textAlign = 'center'; g0.textBaseline = 'bottom'; g0.fillText('N', 0, -r * 0.95);
      g0.restore();
    });
  }
  // The old sheet's border, title block, scale and north, written by a pen in the first seconds.
  if ((clip.clip as { furniture?: string } | undefined)?.furniture === 'harta1918' && step && !f.ending && !step.image) {
    const c = f.cam as unknown as number[] | undefined;
    const pf = (clip.clip as { penFinale?: { step: number; at: number; dur: number; en: string[]; ro: string[]; brush?: boolean; flag?: { at: number; dur: number } } } | undefined)?.penFinale;
    const pfStart = pf ? clip.steps.slice(0, pf.step).reduce((a, st) => a + st.duration, 0) : 0;
    const us = unireAt(clip, time), rh = us && us.route > 0 && us.route < 1 && c && (c[4] ?? 0) < 1 ? project(...along(us.route), { lng: c[0], lat: c[1], zoom: c[2], mapScale: (f as unknown as { mapScale?: number }).mapScale }, w, h) : null;
    el('sheet', g0, (g0) => drawHarta1918Frame(g0, w, h, format, { finale: pf && stepNow >= pf.step ? { local: time - pfStart - pf.at, dur: pf.dur, lines: lang === 'ro' ? pf.ro : pf.en, brush: pf.brush } : null, routeHead: rh, t: time, lng: c?.[0], pitch: c?.[4], bearing: c?.[3], lat: c?.[1], zoom: c?.[2], mapScale: (f as unknown as { mapScale?: number }).mapScale, bottom: shortRoom(w, h, format).bottom, lang, last: stepNow === clip.steps.length - 1, state: us, proj: f.project as never, step: stepNow, flag: pf?.flag && stepNow >= pf.step ? { local: time - pfStart - pf.flag.at, dur: pf.flag.dur } : null, notes: ((clip.clip as { annotations?: { step: number }[] } | undefined)?.annotations ?? []).filter((a) => a.step === stepNow) as never, local: time - startNow, legend: (step?.fx as { unire?: Partial<UnireSpec> } | undefined)?.unire ? legendOn((step!.fx as { unire: Partial<UnireSpec> }).unire, step!.duration) : undefined }));
  }
  { const zm = (clip.clip as { zoneMap?: ZoneMap } | undefined)?.zoneMap, zone = (step?.fx as { trailZone?: string } | undefined)?.trailZone;
    const mapOn = !coverQuiet && (format === '16x9' || stepNow === 0 || stepNow === clip.steps.length - 1); // 18:00: the end too (where are we) // 17:33: on 4:5 / 9:16 the overview map on the first step only
    if (mapOn && zm && step && !f.ending && !step.image && !zone && (zm as { country?: string }).country) el('overviewMap', g0, (g0) => drawCountryMap(g0 as CanvasRenderingContext2D, w, h, format, zm, f.cam as unknown as number[]));
    const tl = (step?.fx as { trailList?: TrailList } | undefined)?.trailList;
    if (format === '16x9' && zm && tl && step && !f.ending && !step.image) el('trailList', g0, (g0) => drawTrailList(g0 as CanvasRenderingContext2D, w, h, format, zm, tl, lang as 'en' | 'ro', time - startNow >= step.duration / 2 ? 1 : 0, legendBox ? (format === '16x9' ? { x: legendBox.x, y: (cardMeasured ? cardMeasured.y + cardMeasured.h : safeInsets(format).top * h) + 16 * (Math.min(w, h) / 1080), w: Math.max(legendBox.w, w * 0.25), maxY: legendBox.y - 16 * (Math.min(w, h) / 1080) } : { x: legendBox.x, y: legendBox.y + legendBox.h + 8 * (Math.min(w, h) / 1080), w: legendBox.w }) : undefined)); /* 17:15: whole or nothing */
    if (zm && step && !f.ending && !step.image && !zone && (zm as { country?: string }).country) { /* drawn above */ }
    else if (mapOn && zm && step && !f.ending && !step.image) el('overviewMap', g0, (g0) => drawZoneMap(g0 as CanvasRenderingContext2D, w, h, format, zm, zone ?? '', 1, tourist ? '#5c4a3a' : colors.accent, f.cam as unknown as number[])); }
  { const pr = (step as { elevation?: StepProfile } | undefined)?.elevation;
    if (pr && step && !f.ending && format !== '9x16' && (format === '16x9' || !step.image)) { const u = time - startNow, km = pr.sweep ? Math.min(1, Math.max(0, (u - 0.6) / Math.max(0.1, step.duration - 1.6))) : Math.max(0, u) * (step.follow?.speed ?? 0) / 1000;
      // 17:20: the chart belongs to the step's first line; it leaves (0.3 s) when the prints come (fx.photosAt)
      const pa = (step.fx as { photosAt?: number } | undefined)?.photosAt, out = pa === undefined ? 1 : Math.min(1, Math.max(0, (pa - u) / 0.3));
      el('elevation', g0, (g0) => drawProfile(g0 as CanvasRenderingContext2D, w, h, format, pr, km, (f.fade !== false ? Math.min(1, Math.max(0, u / 0.5)) : 1) * out, lang, legendBox ? (format === '4x5' ? { y: ((cardMeasured ?? card4)?.y ?? legendBox.y) + ((cardMeasured ?? card4)?.h ?? 0) + 16 * (Math.min(w, h) / 1080), w: w * 0.44, x: w * (1 - safeInsets(format).right) - w * 0.44 } : { y: (cardMeasured ? cardMeasured.y + cardMeasured.h : safeInsets(format).top * h) + 16 * (Math.min(w, h) / 1080), w: Math.max(legendBox.w, w * 0.2) }) : undefined)); } }
  // The lens flare on the map's Sun, under the cards.
  const flareLook = (step?.fx as { lensFlare?: Partial<LensFlareLook> } | undefined)?.lensFlare;
  if (flareLook?.enabled && !f.ending && f.clock && f.cam) { const { cam, clock } = f; el('lensFlare', g0, (g) => drawLensFlare(g, w, h, cam, clock, clip.steps[stepNow]?.place ?? clip.place, { ...LENS_FLARE, ...flareLook })); }
  // The mini-globe on the step that asks for it, faded within it (core/hud.ts), in the safe top-left.
  const globeAlpha = f.globe && !f.ending ? miniGlobeAlpha(clip.steps, stepNow, time - startNow, f.fade !== false) : 0;
  if (globeAlpha > 0 && f.globe) { const globe = f.globe; el('miniGlobe', g0, (g0) => {
    const s = safeInsets(format), b = miniGlobeBox(w, h, s);
    g0.save();
    g0.globalAlpha = globeAlpha;
    g0.drawImage(globe, b.x, b.y, b.d, b.d);
    g0.beginPath(); g0.arc(b.x + b.d / 2, b.y + b.d / 2, b.d / 2, 0, Math.PI * 2);
    g0.strokeStyle = colors.accent; g0.lineWidth = Math.max(1, b.d * 0.012); g0.stroke();
    g0.restore();
  }); }
  // The split view's line and labels drawn first, under every card, line, legend and the source row.
  {
    const slEarly = soundLegendAt(clip, time, f.fade === false);
    const spl = slEarly?.kind === 'split' ? splitShown(soundAt(clip, time, f.fade === false)) : null;
    if (spl != null && !f.ending) el('splitLine', g0, (g0) => drawSplitLine(g0, w, h, format, lang, colors, spl, slEarly!.alpha));
  }
  // A story may drop the big year counter (`clip.yearCounter: false`): the year shows on its chart's axis instead
  const year = (clip.clip as { yearCounter?: boolean } | undefined)?.yearCounter === false ? undefined : clipYear(clip, time, f.revealLook, f.manifest).of(lang);
  const short = speaksShort(f);
  // A story in short lines says its numbers in its lines, and the clean variant carries those lines as subtitles, so
  // it leaves the same cards out. `short` alone missed it: the clean variant has no step cards unless a step has a
  // chart.
  const quietCards = short || (isShort(f.story) && f.captions === true);
  const shown = f.asked.filter((k) => (k !== 'conclusion' || !!cards.conclusion) && (k !== 'stamp' || !!cards.stamp) && !(quietCards && NOT_SHORT.includes(k)));
  // The rows the clip keeps for its source line (the same for the whole clip, the step cards laid out above them).
  const rows = f.stepCards?.rows ?? 1;
  // The room the other cards keep to: the step card's, or above the short line.
  const room = short ? shortRoom(w, h, format, rows) : f.stepCards && !f.stepCards.bare ? f.stepCards.room : undefined;
  // The globe from the map's own canvas height (f.mapSize; the frame's when not given), not from 1080. A morph that
  // asks (`holdInto`) keeps its globe over the map into the next step, on the map's camera, and dissolves there.
  setLineTop(null);
  { const mfx = step && !f.ending ? (step.fx as { projectionMorph?: ProjectionMorphFx; cueTop?: string[] } | undefined) : undefined, u = time - startNow;
    const mapH = f.mapSize && f.mapSize[1] > 0 ? f.mapSize[1] : undefined;
    const top = infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined, cam = f.cam as unknown as number[] | undefined;
    const pm = step ? projectionMorphAt(mfx?.projectionMorph, u, step.duration, f.fade === false) : null;
    const cueTop = !!step && short && !!mfx?.cueTop?.includes(format);
    // the cue's tallest box on this step, so the maps under it do not move from one line to the next
    const cueRoom = cueTop ? Math.max(0, ...(step!.short ?? []).map((l) => shortLineLayout(w, h, format, l.text[lang] ?? '', colors.ui, (t, fnt) => { g0.font = fnt; return g0.measureText(t).width; }, rows).r.h)) : 0;
    const foot = cueTop ? sourceRow(w, h, format, f.captions, rows).above - 16 * (Math.min(w, h) / 1080) : room?.bottom;
    if (cueTop) setLineTop(mfx?.projectionMorph?.enabled ? morphLayout(w, h, format, { ...PROJECTION_MORPH, ...mfx.projectionMorph }, top, foot, cam, mapH, cueRoom).cueTop : top ?? safeInsets(format).top * h);
    if (pm) el('projectionMorph', g0, (g0) => drawProjectionMorph(g0, w, h, format, pm, colors, lang, { top, bottom: foot, cam, mapH, cueRoom }));
    else if (step && stepNow > 0 && !f.ending) { const held = projectionMorphHeld((clip.steps[stepNow - 1].fx as { projectionMorph?: ProjectionMorphFx } | undefined)?.projectionMorph, u, f.fade === false); if (held) el('projectionMorph', g0, (g0) => drawProjectionMorph(g0, w, h, format, held, colors, lang, { top, cam, mapH })); } }
  { const fxs = step && !f.ending ? (step.fx as { areaSquares?: AreaSquaresFx; northDiagram?: NorthDiagramFx } | undefined) : undefined, u = time - startNow;
    const topRoom = infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined;
    if (fxs?.areaSquares?.enabled !== false && fxs?.areaSquares && step) { const v = fxs.areaSquares; el('areaSquares', g0, (g) => drawAreaSquares(g, w, h, format, v, u, step.duration, f.manifest, lang, colors, topRoom, clujOutline(v.outline))); }
    if (fxs?.northDiagram?.enabled !== false && fxs?.northDiagram && step) { const v = fxs.northDiagram; el('northDiagram', g0, (g) => drawNorthDiagram(g, w, h, format, v, u, step.duration, f.manifest, lang, colors, topRoom)); } }
  { const sfx = step && !f.ending ? step.fx as { convergenceField?: ConvergenceFieldFx & { enabled?: boolean }; clujSlide?: ClujSlideFx & { enabled?: boolean } } | undefined : undefined, top = infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined;
    if (sfx?.convergenceField && sfx.convergenceField.enabled !== false) { const v = sfx.convergenceField; el('convergenceField', g0, (g) => drawConvergenceField(g, w, h, format, v, time - startNow, step!.duration, f.project, convergenceData(v.src), f.manifest, lang, colors, top, short && step ? drawnCueTop(g0, w, h, format, clip, cueStepOf(clip.steps, stepNow), lang, colors.ui, rows) - 12 * (Math.min(w, h) / 1080) : undefined, step!.cam[3])); }
    if (sfx?.clujSlide && sfx.clujSlide.enabled !== false && sfx.clujSlide.inClip !== false) { const v = sfx.clujSlide; el('clujSlide', g0, (g) => drawClujSlide(g, w, h, format, v, time - startNow, step!.duration, clujOutline(v.src), f.manifest, lang, colors, top, f.fade === false)); } }
  { const ex = step && !f.ending ? (step.fx as { projectionExplorer?: ProjectionExplorerFx } | undefined)?.projectionExplorer : undefined;
    if (ex?.inClip) el('projectionExplorer', g0, (g0) => drawExplorerStep(g0, w, h, format, ex, time - startNow, step!.duration, lang, colors, infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined, room?.bottom)); }
  { const sp = step && !f.ending ? (step.fx as { stereoPlane?: StereoPlaneFx } | undefined)?.stereoPlane : undefined;
    if (sp?.enabled) el('stereoPlane', g0, (g0) => drawStereoPlane(g0, w, h, format, sp, time - startNow, step!.duration, f.cam as unknown as number[], f.manifest, lang, colors, infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined, f.fade === false, f.mapSize?.[1])); }
  const vis = cardsAt(time, total, shown, f.look?.hookSeconds);
  // The legend only on the scenes that need it (fx.clipMap.legend, core/clip-map.ts).
  vis.legend *= legendAt(clip, time);
  // The number, the comparison, the fact, the conclusion and the step's chart take turns in one lane
  // (core/video-timeline.ts dataLane), the one fading out before the next fades in.
  const ch = f.charts;
  const lane = laneOf(f, shown, format);
  const slot = (kind: DataKind, i?: number) => lane.find((x) => x.kind === kind && (i === undefined || x.step === i));
  for (const k of ['number', 'compare', 'fact', 'conclusion'] as const) vis[k] = slotAlpha(slot(k), time);
  // The step's big words (9:16), in their turn of the lane; while they show, the frame around them stays quiet, and
  // they take the step card's place at the top, the card faded out.
  const bigText = showsBigWords(format, f.platform) && step ? bigTextOf(step, f.manifest, lang) : null;
  const bigA = bigText ? slotAlpha(slot('big', stepNow), time) : 0;
  const quiet = 1 - bigA;
  // The card out over the first half of their fade, the words in over the second (never both at once), and back.
  const cardDim = Math.max(0, 1 - 2 * bigA), bigIn = Math.max(0, 2 * bigA - 1);
  let lineDim = 1;
  const numberAt = slot('number')?.start ?? numberStartsAt(total);
  // The source line names every dataset of this moment, from the place's credits; the chart's own source while it
  // is on (ui/clip-source.ts). The clip's line as before where the place is unknown.
  const chartOn = !!step?.chart && slotAlpha(slot('chart', stepNow), time) > 0;
  // One line for every day: the moment's datasets (#17), else the step's own (the place's credits by step), else the
  // clip's. A step that draws the TimeWalk panels carries its own count and key, so the cards' number, comparison and
  // legend stay out
  const twPanels = (step?.fx as { reveal?: { style?: string; panels?: boolean } } | undefined)?.reveal?.style === 'timewalk';
  const tallSrc = (clip.clip as { sourcesTall?: Record<string, string> } | undefined)?.sourcesTall?.[lang]; /* 18:36: the short fixed line on 16:9 too, so it stays within the room right of the legend */ // 17:45: one fixed short line on 4:5 / 9:16
  const shownCards = { ...cards, ...(twPanels ? { number: null, compare: null, legend: null } : {}), source: tallSrc ?? sourceAt(clip, time, chartOn, lang) ?? (step && cards.sourceFor ? sourceLineOf(cards, step) : null) ?? cards.source };
  const yearNow = step?.epochRun ? clipYear(clip, time, undefined, f.manifest).value : undefined;
  const dataClock = (c: string | undefined) => ((f.story.clip as { clock?: false } | undefined)?.clock === false ? undefined : yearNow !== undefined ? String(Math.floor(yearNow)) : c);
  const brand = brandsDay(f.story.day) && !f.ending ? brandBox(w, h, format, f.captions, rows) : null;
  drawCards(g, w, h, format, shownCards, vis, colors, lang, { brandW: brand ? brand.w + brand.gap : 0, clock: dataClock(f.clock), moving: f.moving, cam: f.cam, look: f.look, room, exaggeration: f.exaggeration, recipe: f.recipe, numberAge: f.countUp === false ? Number.POSITIVE_INFINITY : Math.max(0, time - numberAt), year, hud: f.hud, globe: f.globe, blur: f.blur, captions: f.captions, quiet, sourceRows: rows, compact: f.ending ? undefined : compactFor(clip, lang), ...(isBistro(f.story) ? { bistro: true } : {}), ...(f.surface ? { surface: f.surface } : {}) });
  if (brand) el('brand', g, (g) => drawBrand(g, brand, colors));
  if (step?.label) {
    // The label sat on the football pitches' panel (bottom left); above it while it is on.
    const base = room ?? { left: 0, bottom: sourceRow(w, h, format, f.captions, rows).above };
    const pitchesOn = !f.ending && !!(step.fx as { pitches?: { enabled?: boolean } } | undefined)?.pitches?.enabled;
    const labelRoom = pitchesOn ? { ...base, bottom: Math.min(base.bottom, pitchesBox(w, h, format).y - h * 0.012) } : base;
    const lb = step.label; el('label', g, (g) => drawStyleLabel(g, w, h, format, lb.name[lang], lb.technique, time - startNow, colors.mono, colors.ui, 1, labelRoom));
  }
  // The step's chart, inside its card, in its turn of the lane: once the camera has landed, gone before it leaves.
  const sr = ch && step ? ch.seriesOf(step) : undefined;
  const chartSlot = slot('chart', stepNow);
  let chartNow: CardChartNow | null = null;
  /** How far the step's chart card has come in (0-1), 1 on a step without one: the chapter's title on the chapter's first step waits for it. */
  let cardEntry = 1;
  let cardNow: string | null = null;
  // A step with its own ranking panel (fx.rankPanel, ./cities-draw.ts) shows no chart card
  if (ch && sr && chartSlot && !step.unitDots && !rankPanelOf(step)) {
    const order = (step.fx as { treeOrder?: BloomLook } | undefined)?.treeOrder;
    const s = treeOrderAt(clip, time);
    // On the bloom's own clock (core/tree-bloom.ts): the same progress as the map's; in full under reduced motion.
    const run = sr.id === 'built_ha_by_epoch' || sr.kind === 'race' ? hectareRun(step, f.manifest) : null;
    const cur = sr.id === 'mapped_by_year' ? (order?.seconds && s !== null && f.grow !== false ? stockAt(bloomTiming(s, order, bloomSeriesOf(f.manifest?.trees)).share, sr.values) : -1)
      // The cursor on the epoch the columns have reached (core/hectare-rise.ts chartCursor), in full once risen.
      : run ? (run.look.seconds > 0 && f.grow !== false ? epochCursor(chartCursor(time - startNow, run.schedule, sr.x, run.look.rise), sr.x.length) : -1)
      // The profile to where the ribbon's head is (the same clock as the map's), in full under reduced motion. The
      // bars grow from zero, counted from the chart's own appearance; whole under reduced motion
      : sr.form === 'grouped' && step.chartGrow ? (f.grow !== false ? growShare(time - (chartSlot?.start ?? startNow), step.chartGrow) : -1)
      // The stock grows with the map's own year (the same clock as the layers' epoch), in full under reduced motion
      : sr.form === 'stock' && step.epochRun ? (f.grow !== false ? yearCursor(clipYear(clip, time, undefined, f.manifest).value, sr.x as number[]) : -1)
      : sr.form === 'profile' && (step as { chartGrow?: [number, number][] }).chartGrow && f.grow !== false ? profileStep(knotsAt((step as unknown as { chartGrow: [number, number][] }).chartGrow, time - startNow))   // The line's share by the step's own knots [s, 0..1]
      : sr.form === 'profile' ? (f.grow !== false ? profileStep(step.chart?.startsWith('sight.') || step.chartGrowsWithStep ? Math.min(1, Math.max(0, (time - startNow - landsAt(clip, stepNow) - SIGHT_GROW.delay) / Math.max(0.5, (step.chartGrowsWithStep ? 5 : (step.duration - landsAt(clip, stepNow)) * SIGHT_GROW.share)))) : ribbonAt(clip, time)?.k) : -1)
      // the highlight counted from the chart's own appearance (its turn in the lane, once the camera has landed)
      : sr.form === 'multiples' && step.chartCycle && sr.units?.length ? cycleCard(time - (chartSlot?.start ?? startNow), step.chartCycle, sr.units.length)
      // The dumbbell's rows shown so far, counted from the chart's own appearance; all at -1
      : sr.form === 'dumbbell' && step.chartRows ? (f.grow !== false ? rowsShown(time - (chartSlot?.start ?? startNow), step.chartRows, sr.x.length) : -1)
      : sr.form === 'spans' ? chronologyCursor(sr.spans, step.chartFocus)
      // The time line of the seismograms (or of the travel-time chart) at the second since the origin the rings on the
      // map are drawn at
      : sr.form === 'traces' || sr.form === 'traveltime' ? waveCursorOf(step.fx, stepClockAt(clip, 'waveFronts', time), f.grow === false || f.fade === false)
      // The circle of the years at the year the map's sweep stands at; whole once last night's event is on the map
      : sr.form === 'radialTime' ? radialYearOf(step.fx, historyFit(stepClockAt(clip, 'quakeHistory', time)), f.grow === false || f.fade === false, sr.span)
      // The mark on the Landsat epoch in front, on the same clock as the map's images.
      : sr.form === 'census' ? frontYear(satelliteAt(clip, time, epochsOf(f.manifest))) ?? -1
      : sr.current ?? -1;
    // An hourly chart on a step with a span: the cursor at the half hour of the step's clock.
    const hourNow = followsClock(sr.kind, step) ? hourOf(clockAt(clip, time)) : null;
    const mAt = step.chartMorph ? morphAt(step.chartMorph, time - startNow) : null;
    // The highlighted card's neighbour lit on the map at the same moment (core/ring-reveal.ts setRingCard)
    if (sr.form === 'multiples' && step.chartCycle) cardNow = cur >= 0 ? sr.units?.[cur]?.id ?? null : null;
    // The bar of the UAT in focus lit, the other dimmed, once the bars are whole (the same focus as the map's
    // polygons, core/uat-focus.ts)
    const uf = step.uatFocus && cur === -1 ? uatFocusAt(clip, time, f.grow === false) : null;
    const focusImg = uf?.focus ? ch.images.get(`${step.chart}:f-${uf.focus === UATS[0] ? 'a' : 'b'}`) : undefined;
    const img = focusImg ?? ((mAt && ch.images.get(morphKey(step.chart!, mAt))) || ((hourNow !== null ? ch.images.get(`${step.chart}:h${halfHour(hourNow)}`) : undefined) ?? ch.images.get(`${step.chart}:${mAt ? -1 : cur}`) ?? ch.images.get(`${step.chart}:-1`)));
    // The race of the neighbourhoods keeps its full size (its ranks read), the other bare charts smaller. The title
    // turns with the chart, over the morph's second half.
    const sw = step.chartMorph && time - startNow > step.chartMorph.at ? Math.min(1, Math.max(0, ((time - startNow - step.chartMorph.at) / step.chartMorph.in - 0.5) * 2)) : 0;
    // The circle of the years comes with the first flames on the map, never before them
    const withMarks = sr.form === 'radialTime' && (step.fx as { quakeHistory?: Partial<QuakeHistoryLook> } | undefined)?.quakeHistory?.enabled && f.grow !== false && f.fade !== false ? cardIn(historyFit(stepClockAt(clip, 'quakeHistory', time))) : 1;
    // The chapter's title comes with the step's chart card where that card is delayed (below)
    cardEntry = sr.form === 'radialTime' && withMarks < 1 ? withMarks : Math.min(withMarks, Math.max(0, Math.min(1, (time - (chartSlot?.start ?? startNow)) / KICKER_FADE)));
    const box = (step.fx as { chartBox?: Partial<Record<Format, { w?: number; h?: number; at?: 'tl' | 'tr' | 'tc'; top?: number }>> } | undefined)?.chartBox?.[format];
    if (img) chartNow = { img, alpha: slotAlpha(chartSlot, time) * withMarks, ...(kitChartCard(f.story) ? { kit: true, glass: 0.8, ...(isGlobeCard(f.story) ? { look: 'snowglobe' as const } : {}), ...(isBistro(f.story) ? { roomy: true } : {}), ...((() => { const own = (step as { chartKit?: { wide: { w: number; h: number }; tall: { w: number; h: number; at?: 'top'; y?: number } } }).chartKit ?? (f.story.clip as { kitCard?: { wide: { w: number; h: number }; tall: { w: number; h: number } } } | undefined)?.kitCard; return own ? { lims: own } : {}; })())   /* A step's own chartKit over the clip's kitCard (not step.kitCard: that is the kit's own number card, drawKitCard) */, ...(box?.w ? { kitW: box.w, kitH: box.h, kitAt: box.at ?? 'tl', kitTop: chapterLay ? belowChapter(chapterLay, h) : 0, ...(typeof box.top === 'number' ? { kitTopAt: box.top * h } : {}), glass: 0.9 } : {}), ...(format === '16x9' && (step.fx as { chartBox?: unknown } | undefined)?.chartBox && chapterLay ? { kitTop: belowChapter(chapterLay, h) } : {}), ...(format === '16x9' && (step.fx as { quakeHistory?: { enabled?: boolean; timeline?: boolean } } | undefined)?.quakeHistory?.enabled && (step.fx as { quakeHistory: { timeline?: boolean } }).quakeHistory.timeline ? { kitBottom: true } : {}), ...(TALL_FORMS.includes(sr.form ?? '') ? { tall: true } : {}) } : sr.kind === 'race' ? { scale: 1 } : step.chart === 'ring.shared_border' ? { scale: format === '16x9' ? 0.95 : 0.85, glass: 0.72 } : step.chart === 'ring.neighbours' ? { scale: format === '16x9' ? 1.25 : 1, glass: 0.72 } : step.chartScale?.[format as '16x9' | '4x5' | '9x16'] ? { scale: step.chartScale[format as '16x9' | '4x5' | '9x16']!, glass: 0.8, fit: true } : step.chart?.startsWith('sight.') || step.chart?.startsWith('ring.') || step.chart?.startsWith('utopia.') ? sightCard(format) : {}), ...(sw > 0 ? { title: { text: step.chartMorph!.label[lang], k: sw } } : {}) };
    // The second chart crossfades in the same card, its title and note with it (core/chart-swap.ts)
    const c2 = chart2Of(step), k2 = c2 && chartNow ? chart2Share(step, time - startNow, f.grow === false) : 0;
    const img2 = c2 && k2 > 0 ? ch.images.get(`${c2.id}:-1`) : undefined, sr2 = c2 ? series2Of(f.manifest, c2.id) : undefined;
    if (chartNow && img2 && sr2) {
      const fill = (t: string) => plainMarks(fillNumbers(t, f.manifest, lang));
      chartNow = { ...chartNow, img2: { img: img2, k: k2 }, title: { text: c2!.headline?.[lang] ? fill(c2!.headline[lang]) : sr2.label[lang], k: k2 }, ...(c2!.dek?.[lang] ? { note: { text: fill(c2!.dek[lang]), k: k2 } } : {}) };
    }
  }
  if (bigText && bigA > 0) {
    // In a clip in short lines, under the line's room (the line stays, its reading time kept); else at the card's place
    // (and the line's too, faded out as the card, where they cannot fit under it).
    const sc = f.stepCards, from = short && sc?.area.top ? sc.area.y + (sc.fits[stepNow]?.lead ?? 0) : 0;
    const measure = (t: string, font: string) => { g.font = font; return g.measureText(t).width; };
    let fit = bigWordsFit(bigText, w, h, format, colors.display ?? colors.ui, measure, from);
    if (fit?.overflow && from) { fit = bigWordsFit(bigText, w, h, format, colors.display ?? colors.ui, measure); lineDim = cardDim; }
    if (fit) { const words = fit; el('bigWords', g, (g) => drawBigWords(g, words, colors, bigIn)); }
  }
  // A feature's cartouche (the step's `featureCard`), its attributes as the map has them, nothing before.
  const fc = step?.featureCard;
  if (fc && f.feature) {
    const key = `${fc.layer ?? 'od:copaci'}|${fc.id}`;
    let props = featureMemo.get(key) ?? null;
    if (!props) { props = f.feature(fc.layer ?? 'od:copaci', fc.id); if (props) featureMemo.set(key, props); }
    const u = time - startNow, a = f.fade === false ? (u >= fc.from && u < fc.to ? 1 : 0) : Math.max(0, Math.min(1, (u - fc.from) / 0.3, (fc.to - u) / 0.3));
    if (props && a > 0) { const lines = featureLines(props, lang); el('featureCard', g, (g) => drawFeatureCard(g, w, h, format, lines, colors, a, !!f.blur)); }
  }
  // The step's words: its short line in a clip that speaks in them (its chart, if any, in a card of its own, the cards
  // prepared bare), else its card with its chart (the first step's can wait, `cardAfter`). In 9:16 and 4:5 the first
  // card waits for the title card too (they share the frame's top). The neighborhoods' circles, from the map into a
  // circle pack and back; before the step's words so that its veil stays under the pill
  // (ui/clip-overlay/green-districts-draw.ts)
  if (step?.districtPack && !f.ending) el('districtPack', g, (g) => drawGreenDistricts(g, w, h, format, { step, clip, u: time - startNow, quiet, lang, colors, rows, f: { manifest: f.manifest, project: f.project, grow: f.grow, captions: f.captions } }));
  // The petitions' circles, from the map into a circle pack with the ones that have no clear place
  // (ui/clip-overlay/petition-pack-draw.ts)
  if (step?.petitionPack && !f.ending) setPackTopMin(format !== '16x9' ? Math.max(0, ...stepLegendRectsOverStep(g0, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f }).filter((r) => r.y < h * 0.4).map((r) => r.y + r.h + 8 * (h / 1080))) : 0);
  if (step?.petitionPack && !f.ending) setPackBottomMax(format !== '16x9' ? cueTopOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) - 12 * (h / 1080) : 0);
  if (step?.petitionPack && !f.ending) { setPackLegendAvoid(stepLegendRects(g0, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f })); setPackHeader(g0, w, h, lang, f.manifest, colors.ui); }
  if (step?.petitionPack && !f.ending) el('petitionPack', g, (g) => drawPetitionPack(g, w, h, { step, u: time - startNow, quiet, lang, colors, format, legendTop: infoLay ? belowChapter(infoLay, h) : chapterLay ? belowChapter(chapterLay, h) : undefined, f: { manifest: f.manifest, project: f.project, grow: f.grow } }));
  const waits = stepNow === 0 ? Math.max(step?.cardAfter ?? 0, f.stepCards?.area.top ? titleEndsAt(total, shown) : 0) : 0;
  let cardBox: Rect | undefined;
  // In 16:9 the line keeps right of the sound / energy legend at the bottom left
  const legendNow = format === '16x9' ? soundLegendAt(clip, time, f.fade === false) : null;
  const soundClear = legendNow ? (() => { const b = soundLegendBox(w, h, format, legendNow.kind, legendFoot(w, h, format, f.captions, rows)); return b.x + b.w; })() : 0;
  // In 16:9 the cue also keeps right of the step's MEASURED bottom-left legends, 16 px apart at 1080p
  const stepClear = format === '16x9' && step && !f.ending ? Math.max(0, ...stepLegendRectsOverStep(g0, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f }).filter((r) => r.y + r.h > h * 0.6 && r.x < w * 0.5).map((r) => r.x + r.w + 16 * (h / 1080) - lineFont(w, h, format).size)) : 0;
  const cardClear = format === '16x9' && short && chartNow && f.stepCards && !f.ending ? (() => {
    const st: Record<string | symbol, unknown> = {};
    const dry = new Proxy(st, { get: (t, k) => (k === 'measureText' ? (txt: string) => { g0.font = String(t.font ?? g0.font); return g0.measureText(txt); } : k in t ? t[k] : () => undefined), set: (t, k, v) => { t[k] = v; return true; } }) as unknown as typeof g;
    try { const b = drawStepCard(dry, f.stepCards!, stepNow, time - startNow, colors, f.fade !== false, false, chartNow, cardDim); 
      // On a step that gives its card its own box (fx.chartBox) the line is centered on the frame, and keeps right of
      // the card only where the card would really stand on the line's own box only where the card would really stand
      // on the line's own box (measured for the step's lines, 16 px apart)
      if (!(b && b.y + b.h > h * 0.6 && b.x < w * 0.5)) return 0; if (rules.lineClear) { const cue = step ? cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) : null; if (!cue || b.x + b.w + 8 * (h / 1080) <= cue.x || b.y + b.h + 8 * (h / 1080) <= cue.y) return 0; } return b.x + b.w + 16 * (h / 1080) - lineFont(w, h, format).size;  } catch { return 0; }
  })() : 0;
  const leftClearNow = Math.max(soundClear, stepClear, cardClear);
  // ... and a line that fades out over the start of the next step keeps the place it had on its own step
  const clears = lineClears.get(clip) ?? new Map<string, number>(); lineClears.set(clip, clears);
  if (step && !f.ending) clears.set(`${format}|${w}|${h}|${lang}|${stepNow}`, leftClearNow);
  const leftClear = (at: number) => clears.get(`${format}|${w}|${h}|${lang}|${at}`) ?? leftClearNow;
  // The chart card stands under the step's MEASURED top-left legend (16 px at 1080p), in 16:9 where both sit on the
  // left
  setCardTopMin((format === '16x9' || (step as { chartKit?: { tall?: { at?: string } } } | undefined)?.chartKit?.tall?.at === 'top') && step && !f.ending ?   /* A tall card set at the top keeps under the legend too */ Math.max(0, ...stepLegendRectsOverStep(g0, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f }).filter((r) => r.y < h * 0.4 && r.x < w * 0.5).map((r) => r.y + r.h + 16 * (h / 1080))) : regClear);
  const barTop = format === '16x9' && step && f.cam && !f.ending && clipScaleBarShown(step.fx, f.cam, step.projection)
    ? ((bx) => { const ws = walkScaleAt(f.cam![1], f.cam![2], walkPaceOf(step.fx, f.manifest), f.cam![4] ?? 0); return ws ? walkScaleBox(g0, bx, ws, colors.mono, h / 1080) : bx; })(scaleBarBox(g0, w, h, format, scaleBarAt(f.cam[1], f.cam[2], 110, lang, 0), colors.mono, sourceRow(w, h, format, f.captions, rows).above, h / 1080, short ? cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) : null)).y : 0;
  // Where the step has the timeline (fx.quakeHistory.timeline), the chart card ends on the SAME line as the timeline's
  // foot (the top of the text line and the source row, less the bar's own gap), and stands on it (`kitBottom`), so the
  // two read as one chart
  const timelineFoot = format === '16x9' && step && !f.ending && (step.fx as { quakeHistory?: { enabled?: boolean; timeline?: boolean } } | undefined)?.quakeHistory?.enabled && (step.fx as { quakeHistory: { timeline?: boolean } }).quakeHistory.timeline
    ? (short ? Math.min(sourceRow(w, h, format, f.captions, rows).above, shortRoom(w, h, format, rows).bottom) : sourceRow(w, h, format, f.captions, rows).above) - 0.6 * (h / 100) : 0;
  setCardBottomMax(format !== '16x9' && step && short && !f.ending ? cueTopOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) - 16 * (h / 1080) : timelineFoot > 0 ? timelineFoot : barTop > 0 ? barTop - 16 * (h / 1080) : 0);
  clearCueRect();
  resetChartRect();   // the dry run above measured the card; only the real drawing below counts
  if (short) { if (!f.ending) el('line', g, (g) => drawClipLine(g, w, h, format, f, undefined, lineDim, leftClear)); if (chartNow && f.stepCards?.bare) { const sc = f.stepCards; cardBox = el('chart', g, (g) => drawStepCard(g, sc, stepNow, time - startNow, colors, f.fade !== false, !!f.blur, chartNow, cardDim)); } }
  else if (f.stepCards) {
    // fx.motion.text (the motion kit): the step card's text enters unit by unit, on the card's own clock
    const textKit = f.ending ? null : motionKitOf(step?.fx)?.text;
    setTextMotion(textKit?.enabled ? { age: time - startNow - waits, look: textKit, reduced: f.fade === false } : null);
    const sc = f.stepCards; cardBox = el('chart', g, (g) => drawStepCard(g, sc, stepNow, time - startNow - waits, colors, f.fade !== false, !!f.blur, chartNow, cardDim));
    setTextMotion(null);
  }
  // Where the chart drawing stands this frame, in canvas pixels; null without one and on the ending
  { const r = f.ending ? null : chartRectNow(); (globalThis as { __clipChart?: (ChartRect & { step: number }) | null }).__clipChart = r ? { ...r, step: stepNow } : null; }
  // The step's row of people, above the short line.
  if (step?.people && !f.ending) { const v = step.people; el('people', g, (g) => drawPeople(g, w, h, format, v, lang, colors, quiet * windowAlpha(time - startNow, v.at, v.to, f.fade !== false))); }
  const cue = f.burned ? cueAt(f.burned, time) : null;
  if (cue) el('line', g, (g) => drawSubtitle(g, w, h, format, cue.text, colors));
  // The frame's time in the corner (N4), for every clip that has a clock. Only where the story's clock moves, and
  // the weather only in the weather's stories (core/clip-shows.ts).
  const shows = showsOf(f.story);
  // A step may hide the clock (fx.timecode.enabled false) where the map does not change with the hour.
  const stepClock = (step?.fx as { timecode?: { enabled?: boolean } } | undefined)?.timecode?.enabled !== false;
  const tc0 = shows.timecode && f.showTimecode && stepClock ? timecode(f.clock, lang) : null;
  const scale = f.scales !== false && !f.ending && (rules.scaleLine || f.story.clip?.timeScale) ? clipScale(f, step, time - startNow, lang, !f.story.clip?.timeScale) : null;
  const tc = tc0 && scale ? `${tc0}  ${scale}` : tc0 ?? scale;
  if (tc && quiet > 0) el('timecode', g, (g) => drawTimecode(g, w, h, format, tc, colors, quiet));
  // The split screen's divider and its two clocks (the map drew each half; map/three-layers/traffic.ts).
  { const sp = !f.ending && step ? (step.fx as { trafficScenario?: { split?: { source?: string; ratio?: number; labels?: Record<'before' | 'after' | 'beforeCount' | 'afterCount', Record<'en' | 'ro', string>> } } } | undefined)?.trafficScenario?.split : undefined;
    const fillIt = (t?: Record<'en' | 'ro', string>) => (t ? fillNumbers(t[lang], f.manifest, lang) : undefined);
    if (sp?.source && sp.labels) el('splitScreen', g, (g) => drawSplitDivider(g, w, h, format, sp.ratio ?? 0.5, { before: fillIt(sp.labels!.before) ?? '', after: fillIt(sp.labels!.after) ?? '', beforeCount: fillIt(sp.labels!.beforeCount), afterCount: fillIt(sp.labels!.afterCount) }, quiet, shortRoom(w, h, format, rows).bottom)); }
  // Cirrus, stage 4: the motorcycle is a concept (core/cirrus.ts ILLUSTRATIVE_LABEL): a small line in the clip's
  // language, bottom right over the source row, on every step that rides it (the route itself is the real track).
  if (step?.follow?.model === 'cirrus' && !f.ending && quiet > 0) el('illustrative', g, (g) => drawIllustrativeLabel(g, w, h, format, (step.fx as { illustrativeLabel?: Record<'en' | 'ro', string> } | undefined)?.illustrativeLabel?.[lang] ?? ILLUSTRATIVE_SHORT_OF[lang], colors, quiet, format !== '16x9' && short && step ? Math.min(sourceRow(w, h, format, f.captions, rows).above, (cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows)?.y ?? h) - 8 * (h / 1080)) : sourceRow(w, h, format, f.captions, rows).above, true));   // Above the step's cues in 4:5 and 9:16, not under them
  { const note = step && !f.ending && quiet > 0 ? fillNumbers(frameNoteOf(step.fx, lang), f.manifest, lang) || modelNoteOf(step, clip.modules, (id) => !!modules[id]?.simulation, lang) : ''; if (note && !(LEVEL_NOTE.test(note) && railOf(step!.fx, f.cam, lang))) {
      const foot = short ? Math.min(sourceRow(w, h, format, f.captions, rows).above, shortRoom(w, h, format, rows).bottom) : sourceRow(w, h, format, f.captions, rows).above;
      // The note stands above the step's key where they share the frame's lower right (16:9), never on it
      const keyAt = stepKeyRect(g0, w, h, format, step!.key, lang, colors, rows, (t) => fillNumbers(t, f.manifest, lang));
      el('frameNote', g, (g) => drawIllustrativeLabel(g, w, h, format, note, colors, quiet, keyAt && keyAt.y > h * 0.4 && keyAt.y < foot ? keyAt.y - 8 * (h / 1080) : foot));
    } }
  // The Landsat year as a small tag in the frame's upper left, inside the format's safe area, on the frame.
  if (!f.ending && quiet > 0) {
    const sat = satelliteAt(clip, time, ((f.manifest as unknown as Record<string, { epochs?: Epoch[] }> | null)?.landsat?.epochs ?? []));
    if (sat) el('satelliteYear', g, (g) => drawCornerTag(g, w, h, format, sat.label, colors, quiet));
    // The map's scale at the frame's centre over the descent (fx.scaleCounter, core/scale.ts), in the same corner (no
    // step has both).
    else { const sc = step ? scaleCounterOf(step.fx, f.cam, lang) : ''; if (sc) el('scaleCounter', g, (g) => drawCornerTag(g, w, h, format, sc, colors, quiet)); const tl = step ? tilesLineOf(step.fx, f.cam, lang) : ''; if (tl) el('scaleTiles', g, (g) => drawCornerTag(g, w, h, format, tl, colors, quiet, 1)); const ob = step ? objectsLineOf(step.fx, lang) : ''; if (ob) el('scaleObjects', g, (g) => drawCornerTag(g, w, h, format, ob, colors, quiet, tl ? 2 : 1));
      // The zoom rail at the right, its foot over the step's small note (core/scale.ts railOf).
      const rail = step && f.cam ? railOf(step.fx, f.cam, lang, railNotes(clip.steps, clip.steps.indexOf(step), f.cam[2], (fx) => frameNoteOf(fx, lang))) : null;
      if (rail) { const foot = short ? Math.min(sourceRow(w, h, format, f.captions, rows).above, shortRoom(w, h, format, rows).bottom) : sourceRow(w, h, format, f.captions, rows).above; const own = frameNoteOf(step!.fx, lang); el('zoomRail', g, (g) => drawZoomRail(g, w, h, format, rail, scaleCounterOf(step!.fx, f.cam, lang).split(' ')[0], colors, quiet, foot - (own && !LEVEL_NOTE.test(own) ? 4.5 * (h / 100) : 0)));
        // The scale bar bottom left, on the clip's 1080 px reference frame (core/play-frame.ts)
        const cam = f.cam; el('scaleBar', g, (g) => drawScaleBar(g, w, h, format, scaleBarAt(cam[1], cam[2], 110, lang, cam[4] ?? 0), colors, quiet, sourceRow(w, h, format, f.captions, rows).above, h / 1080, short && step ? cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) : null)); } }
    // The step's boxed labels with dotted leaders at their places on the map (fx.leaderLabels, core/leader-labels.ts)
    // and, with the cut block (fx.sectionBlock.labels, core/section-block.ts), its own labels, its notes in the upper
    // left and the flat profile it dissolves into; every figure from the manifest. The labels come and go with the
    // step in 0.4 s; under reduced motion they stand (f.fade false).
    if (step) {
      const u15 = time - startNow, still = f.fade === false, edge = still ? 1 : Math.max(0, Math.min(1, u15 / 0.4, (step.duration - u15) / 0.4));
      const foot15 = short ? Math.min(sourceRow(w, h, format, f.captions, rows).above, shortRoom(w, h, format, rows).bottom) : sourceRow(w, h, format, f.captions, rows).above;
      const own = leaderLabelsOf(step.fx, lang, f.manifest);
      const cut = sectionOverlayOf(step.fx, canalOf(step.place ?? f.story.place), f.manifest?.canal?.stats as Record<string, unknown> | undefined, lang, u15, still);
      // one layout for the step's labels and the block's, so none sits on another
      const boxed = [...own, ...(cut && cut.labelAlpha > 0 ? cut.labels.map((l) => ({ ...l, alpha: cut.labelAlpha })) : [])];
      if (f.project && boxed.length) el('leaderLabels', g, (g) => drawLeaderLabels(g, w, h, format, boxed.map((l) => ({ ...l, at: f.project!(l.at) })), colors, quiet * edge, foot15));
      // The size legends of the pulses and of the felt points, the cities' seconds between the waves
      // (ui/clip-overlay/hazard-fx-draw.ts); the points and the rings are in the map.
      if (!f.ending) el('hazardMarks', g, (g) => drawHazardFx(g, w, h, format, { fx: step.fx, clip, time, lang, colors, alpha: quiet * edge, foot: foot15, still, project: f.project, timeZone: places[clip.place]?.timezone, avoid: cardBox ? [cardBox] : [], top: chapterLay ? belowChapter(chapterLay, h) : undefined, zoom: f.cam?.[2], wideZoom: (step.cam as number[] | undefined)?.[2], peakZoom: ((step.cam as number[] | undefined)?.[2] ?? 0) + Math.max(0, ...(((step as { camTrack?: { keys?: { zoom?: number[][] } } }).camTrack?.keys?.zoom ?? []).map((k) => k[1]))) }));
      if (cut) {
        cut.notes.forEach((note, i) => el('sectionNotes', g, (g) => drawCornerTag(g, w, h, format, note, colors, quiet * edge, i)));
        if (cut.profile) { const pr = cut.profile; el('sectionProfile', g, (g) => drawCanalProfile(g, w, h, format, pr, colors, quiet * edge * cut.profileAlpha, foot15)); }
      }
    }
    if (step && f.cam && !railOf(step.fx, f.cam, lang) && clipScaleBarShown(step.fx, f.cam, step.projection)) { const cam = f.cam; el('scaleBar', g, (g) => drawScaleBar(g, w, h, format, scaleBarAt(cam[1], cam[2], 110, lang, 0), colors, quiet, sourceRow(w, h, format, f.captions, rows).above, h / 1080, short && step ? cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) : null)); }
    // The walk scale on the meter bar ("5 / 10 / 15 min" at the walking model's pace, fx.walkScale = its manifest
    // key): a double graphic scale
    if (step && f.cam && (step.fx as { scaleBar?: boolean } | undefined)?.scaleBar && (f.cam[4] ?? 0) < 1) { const ws = walkScaleAt(f.cam[1], f.cam[2], walkPaceOf(step.fx, f.manifest), f.cam[4] ?? 0);
      { const cam = f.cam; if (ws) el('walkScale', g, (g) => drawWalkScale(g, scaleBarBox(g0, w, h, format, scaleBarAt(cam[1], cam[2], 110, lang, 0), colors.mono, sourceRow(w, h, format, f.captions, rows).above, h / 1080, short && step ? cueRectOfStep(g0, w, h, format, step, lang, f.manifest, colors.ui, rows) : null), ws, colors, quiet, h / 1080)); } }
    const northAll = !tourist9 && (clip.clip as { north?: boolean } | undefined)?.north === true && !isBistro(clip);
    // On 4:5 and 9:16 the step card spans the frame's top, so the rose stands at the right above the clip's highest
    // cue (one place for the whole clip) and the source row
    if (northAll && step && f.cam && !f.ending && !step.image) { const n = clipNorthRose(g0, w, h, format, clip, lang, colors.ui, rows, f.captions); const turn = f.cam[3] ?? 0; el('north', g, (g) => drawCompassRose(g as CanvasRenderingContext2D, n.cx, n.cy, n.r, turn)); }
    else if (!((clip.clip as { north?: boolean } | undefined)?.north === false) && !tourist9 && !isBistro(clip) && step && f.cam && !f.ending && (rules.northWhen === 'seen' ? northArrowShown({ bearing: f.cam[3] ?? 0, pitch: f.cam[4] ?? 0, zoom: f.cam[2] }, step.projection) : (Math.abs(((f.cam[3] ?? 0) + 540) % 360 - 180) > 1 || ((step as { compass?: boolean }).compass === true && (f.cam[4] ?? 0) > 1)))) { const cam = f.cam; el('north', g, (g) => drawCompass(g, w, h, format, cam[3] ?? 0, cam[4] ?? 0, colors, quiet, sourceRow(w, h, format, f.captions, rows).above)); }
    // The GHS-SMOD layer's legend, every class labelled as the model.
    if (step?.modules?.includes('smod')) {
      const u = time - startNow, a = Math.max(0, Math.min(1, u / 0.4, (step.duration - u) / 0.4));
      const items = legendItems('smod', clip)?.map((it) => ({ label: it.label[lang], color: it.color, kind: it.kind })) ?? [];
      el('layerLegend', g, (g) => drawSwatchLegend(g, w, h, format, modules.smod?.title[lang] ?? 'GHS-SMOD', items, colors, a * quiet));
    }
    // A step's own legend (fx.stepLegend), in./step-legend-draw.ts (tested: every step that declares one draws it)
    setCitiesAvoid(cardBox ? [cardBox] : []);
    if (step) drawStepLegend(g, w, h, format, { step, clip, time, startNow, quiet, lang, colors, rows, f, part: el });
    // The sound layers' permanent legend, bottom left above the source row, with the sweep's marker and the split
    // view's line and labels.
    const sl = soundLegendAt(clip, time, f.fade === false);
    if (sl) {
      const sf = soundAt(clip, time, f.fade === false);
      // in 4:5 and 9:16 the step's line spans the frame: the legend stands above its two rows
      const foot = legendFoot(w, h, format, f.captions, rows);
      el('soundLegend', g, (g) => drawSoundLegend(g, w, h, format, lang, { ...sl, alpha: sl.alpha * quiet, ...(sf?.agree ? { shown: sf.agree.length } : {}) }, colors, foot, sf?.sweepMin ?? null, null));
    }
    // The census-against-the-model grid's legend, with its unit, on the steps that show the layer.
    if (step?.modules?.includes('recensamant')) {
      const u = time - startNow, a = Math.max(0, Math.min(1, u / 0.4, (step.duration - u) / 0.4));
      // B2: people per cell while the census and the model show, the gap's legend as the grid turns to the gap.
      const cw = censusWipeAt(clip, time, f.fade === false), gw = cw ? cw.gap : 1;
      if (gw < 1) el('layerLegend', g, (g) => drawPeopleLegend(g, w, h, format, lang, colors, a * quiet * (1 - gw), RAMP));
      el('layerLegend', g, (g) => drawGapLegend(g, w, h, format, lang, colors, a * quiet * gw, resolveTheme(step.theme ?? clip.theme).palette.bg));
    }
  }
  // The epochs' colours as one compact bar, on the steps that ask for it.
  const bar = epochBarAt(clip, time);
  // The step's own key (a new one fades in where the metric changes). The walk's clock, on the route
  // ribbon's own progress, stopping at the figure the text says.
  if (step?.walkClock && !f.ending) {
    const [a, b] = step.walkClock.minutes.split('.');
    const v = (f.manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.[a]?.stats?.[b];
    const txt = walkClockText(ribbonAt(clip, time)?.k ?? null, typeof v === 'number' ? v : null);
    if (txt) el('walkClock', g, (g) => drawWalkClock(g, w, h, format, txt, colors, quiet, rows));
  }
  if (!f.ending) setRingCard(cardNow);
  // The step's hero figure, top left, no panel.
  const fig = step && !f.ending ? heroFigureAt(step.figure, time - startNow, step.duration, f.manifest, lang) : null;
  // Never over the step's card; under it when they would meet (4:5, 9:16). On a split step the figure keeps below the
  // two models' tags at the top of the frame
  const splitTags = fig && soundLegendAt(clip, time, f.fade === false)?.kind === 'split'
    ? { x: 0, y: 0, w, h: safeInsets(format).top * h + legendUnit(w, h, format).size * 5.2 } : null;
  // the chapter's title starts with the step's chart card on the chapter's first step (a card that waits for the
  // camera or for its marks on the map: the title is not up during the zoom before them); a step without a chart: as before
  const opensChapter = (() => { if (!step?.chapter || !step.chart) return false; let k = clip.steps.indexOf(step) - 1; while (k >= 0 && clip.steps[k].clip === false) k--; const prev = k >= 0 ? clip.steps[k].chapter : undefined; return !prev || prev.en !== step.chapter.en || prev.ro !== step.chapter.ro; })();
  if (chapterNow) el('chapter', g, (g) => drawChapterTitle(g, w, h, format, chapterNow.text[lang], chapterCue, chapterFace, chapterNow.alpha * (opensChapter && f.fade !== false ? cardEntry : 1), f.fade !== false));
  if (infoText) { const ink = roleNow ? roleInk(roleNow.kind, colors, { light: KIT_GREEN_LIGHT, dark: KIT_GREEN_DARK }) : null; el('info', g, (g) => drawInfo(g, w, h, format, infoText, chapterCue, infoTop, colors, f.fade === false ? 1 : infoAlpha, roleText ? { text: roleText, ink: ink ?? (colors.muted ?? colors.secondary) } : undefined)); }
  if (regLay) el('register', g, (g) => drawRegister(g, w, h, format, clip, time, lang, colors, quiet, f.fade !== false, f.manifest));
  // The motion kit (fx.motion, core/motion-kit): the step's lines, callouts, labels and ring, on the kit's clock (from the camera's landing)
  { const kit = step && !f.ending && f.project ? motionKitAt(clip, time, f.fade === false) : null; if (kit) el('motionKit', g, (g) => drawMotionKit(g, w, h, kit, { project: f.project!, colors, lang, manifest: f.manifest, alpha: quiet })); }
  { const notes = step && !f.ending && f.project ? mapNotesAt(step.mapNotes, time - startNow, f.manifest, lang) : []; for (const n of notes) { const pt = f.project!([n.lng, n.lat]); if (pt) el('mapNotes', g, (g) => drawMapNote(g, w, h, [pt[0] * w, pt[1] * h], n, colors, quiet)); } }
  // The step's photo card in a top corner, a fine leader to its point on the map (ui/clip-overlay/photo-card.ts);
  // under a step key at the left it stands at the right
  { const pc = step && !f.ending ? photoCardAt(step.photoCard, time - startNow, step.duration, f.manifest, lang, f.fade !== false) : null;
    if (pc && step?.photoCard) { const pic = f.images?.get(step.photoCard.src), pt = pc.row.lng !== null && pc.row.lat !== null && f.project ? f.project([pc.row.lng, pc.row.lat]) : null;
      // at the right in 16:9 the card stands under the clip's north rose (`clip.north`, top right), never on it
      const rose = pc.side === 'right' && format === '16x9' && (clip.clip as { north?: boolean } | undefined)?.north === true && !isBistro(clip) ? northRoseAt(w, h, format) : null;
      const top = rose ? Math.max(0, rose.cy + rose.r * 2.1 - safeInsets(format).top * h) : 0;
      if (pic && !(typeof HTMLVideoElement !== 'undefined' && pic instanceof HTMLVideoElement)) el('photoCard', g, (g) => drawPhotoCard(g, w, h, format, pc, pic as CanvasImageSource, pt ? [pt[0] * w, pt[1] * h] : null, colors, quiet, top)); } }
  // The history card in ink (place and period, the period struck, the later year under it) in the same column as the
  // photo card (ui/clip-overlay/bistro.ts)
  { const hc = step && !f.ending ? historyCardAt(step.historyCard, time - startNow, step.duration, f.fade !== false) : null;
    if (hc) { const rose = format === '16x9' && (clip.clip as { north?: boolean } | undefined)?.north === true && !isBistro(clip) ? northRoseAt(w, h, format) : null; {
      const top: number | undefined = rose ? rose.cy + rose.r * 2.1 : undefined, area: { x: number; w: number } | undefined = undefined;
      el('historyCard', g, (g) => drawHistoryCard(g, w, h, format, hc, lang, colors, quiet, top, area));
    } } }
  { const dn = step && !f.ending && f.project ? decisionNotesOf(step.fx) : null; if (dn) el('decisionNotes', g, (g) => drawDecisionNotes(g, w, h, format, decisionNotesAt(dn, time - startNow, lang, f.fade === false), f.project!, colors, quiet)); }
  // The unit chart whose dots fly to the map, in place of the chart's card (ui/clip-overlay/green-dots-draw.ts)
  if (step?.unitDots && !f.ending) el('unitDots', g, (g) => drawGreenDots(g, w, h, format, { step, clip, time, startNow, quiet, lang, colors, f: { manifest: f.manifest, project: f.project, grow: f.grow, area: regClear ? { x: f.stepCards?.area.x ?? 0.04 * w, y: Math.max(f.stepCards?.area.y ?? 0.08 * h, regClear) } : f.stepCards?.area, roomBottom: f.stepCards?.room.bottom } }));
  { const kc = step && !f.ending ? kitCardAt(step.kitCard, time - startNow, step.duration, f.manifest, lang) : null; if (kc) el('kitCard', g, (g) => drawKitCard(g, w, h, format, kc, colors, quiet)); }
  // The green heart for OpenStreetMap and the neutral counter of the data requests
  { const hc = step && !f.ending ? heartCardAt((step as { heartCard?: HeartCard }).heartCard, time - startNow, step.duration, f.manifest, lang, f.grow === false) : null; if (hc) el('heartCard', g, (g) => drawHeartCard(g, w, h, format, hc, colors, quiet)); }
  if (fig) el('figure', g, (g) => drawHeroFigure(g, w, h, format, { ...fig, alpha: fig.alpha * quiet }, colors, splitTags ?? cardBox));
  // The cascade of the green and the car park in football pitches, on the steps that ask
  // (ui/data-story/README.md), every figure from the manifest.
  if (step && !f.ending) {
    const reducedC = f.fade === false, uC = time - startNow, fxC = (step.fx ?? {}) as Record<string, never>, cc = { ui: colors.ui, bg: colors.bg };
    const wf = greenWaterfallAt(fxC.greenWaterfall, uC, step.duration, f.manifest, lang, reducedC); if (wf) el('waterfall', g, (g) => drawGreenWaterfall(g, w, h, wf, cc, waterfallBox(w, h, format)));
    const pt = pitchesAt(fxC.pitches, uC, step.duration, f.manifest, lang, reducedC); if (pt) el('pitches', g, (g) => drawPitches(g, w, h, pt, cc, pitchesBox(w, h, format)));
  }
  // The question field, the counter and the two bars (core/ask-clip.ts, ui/data-story/ask-field.ts).
  const ask = !f.ending ? askAt(clip, time, lang, f.fade === false) : null;
  if (ask) el('ask', g, (g) => {
    if (ask.field) drawAskField(g, w, h, format, ask.field, lang, colors);
    if (ask.counter && !ask.bars) drawAskCounter(g, w, h, format, ask.counter, f.manifest, lang, colors);
    if (ask.bars) drawAskBars(g, w, h, format, ask.bars, f.manifest, lang, colors);
    if (ask.toggle && !ask.bars) drawAskToggle(g, w, h, format, ask.toggle, lang, colors);
  });
  // The walkthrough's "step inside" after the arrival (core/step-inside.ts, ui/draw-inside.ts).
  const inside = !f.ending ? insideAt(clip, time, lang, f.fade === false) : null;
  if (inside) el('inside', g0, (g0) => drawInside(g0, w, h, format, inside, lang));
  // The walking map's own screens (core/walk-clip.ts, ui/draw-walk.ts).
  const walkF = !f.ending ? walkAt(clip, time, lang, f.fade === false) : null;
  if (f.popupImage && !f.ending) { const pop = f.popupImage; el('mapPopup', g0, (g) => g.drawImage(pop.img, pop.x * w, pop.y * h, pop.w * w, pop.h * h)); }
  if (walkF) {
    if (walkF.stopAt && f.project) walkF.pickAt = f.project(walkF.stopAt);
    // the popup's "Go to next stop" (drawn in the map, map/ask-pop.ts): where it stands, for the pointer
    if (walkF.nextPick != null && walkF.pickAt && f.mapSize) { const ask = walkMapFrame(clip, time, lang, f.fade === false)?.ask, o = ask ? askNextOffset(ask, Math.max(1, (f.mapSize[1] / 1080) * 1.45)) : null; if (o) walkF.nextAt = [walkF.pickAt[0] + o[0] / f.mapSize[0], walkF.pickAt[1] + o[1] / f.mapSize[1]]; }
    el('walk', g0, (g0) => drawWalk(g0, w, h, format, walkF, lang));
  }
  if (f.cursor && !f.ending) { const c = f.cursor; el('cursor', g0, (g) => drawCursor(g, c.x * w, c.y * h, c.ring, c.press, h / 100, c.hand !== false)); }
  // The quiz's game look (core/quiz-clip.ts, ui/draw-quiz.ts).
  const quiz = !f.ending ? quizAt(clip, time, lang, f.fade === false) : null;
  if (quiz) el('quiz', g, (g) => drawQuiz(g, w, h, format, quiz, lang, colors));
  // The spices key stays all the time: the pyramid on its step, then its short rows (a bead and "Restaurants 32.6%")
  // from the next step on, top left, over the cabbage legend as ONE block (the stacked legends count as one text
  // zone); none on the end card
  { const bis = isBistro(clip) && !tourist, spicesAt = bis ? clip.steps.findIndex((st) => isSpicesKey(st.key)) : -1, spicesKey = spicesAt >= 0 ? clip.steps[spicesAt].key! : null;
    const after = spicesKey && stepNow > spicesAt && !f.ending && format === '16x9', uu = time - startNow;   // 4:5 / 9:16: the pill gives way to the cabbage legend and does not come back
    
    const leadAlpha = !after ? 0 : stepNow === spicesAt + 1 && f.fade !== false ? Math.min(1, Math.max(0, uu / 0.5)) : 1;
    const pyr = bis ? { manifest: f.manifest, landed: spicesState(spicesLook((step?.fx as { tasteRelief?: { spices?: unknown } } | undefined)?.tasteRelief?.spices), uu, f.fade === false), ...(after && spicesKey ? { lead: { key: spicesKey, alpha: leadAlpha * quiet } } : {}) } : undefined;
    const fillK = (t: string) => fillNumbers(t, f.manifest, lang);
    if (step?.key && !f.ending && !tourist && !periodSheet) { const key = step.key; el('key', g, (g) => drawStepKey(g, w, h, format, key, lang, colors, quiet * keyAlpha(clip.steps, stepNow, uu, f.fade !== false), rows, fillK, clip, pyr, f.fade === false ? undefined : uu)); }
    else if (after && spicesKey) el('key', g, (g) => drawBistroShortBlock(g, w, h, format, spicesKey, lang, f.manifest, leadAlpha * quiet, fillK)); }
  // The TimeWalk demo's panels on the steps whose reveal runs in its style (ui/clip-overlay/timewalk-panels.ts)
  if (!f.ending && (step?.fx as { reveal?: { style?: string; panels?: boolean } } | undefined)?.reveal?.style === 'timewalk' && (step?.fx as { reveal?: { panels?: boolean } }).reveal?.panels !== false) {
    const yNow = clipYear(clip, time, f.revealLook, f.manifest).value;
    if (yNow !== undefined) el('timewalk', g, (g) => drawTimewalkPanels(g, w, h, format, yNow, f.manifest, lang, colors, quiet, ((r) => ({ from: r?.panelFrom ?? r?.from, to: r?.panelTo ?? r?.to }))((step?.fx as { reveal?: { from?: number; to?: number; panelFrom?: number; panelTo?: number } }).reveal), timewalkRunning(step?.epochRun, yNow, (step?.fx as { reveal?: { from?: number } }).reveal?.from, (step?.fx as { reveal?: { to?: number } }).reveal?.to)));
    // the date above the building once it has its colour (fx.reveal.label: { lng, lat, from, en, ro })
    const lb = (step?.fx as { reveal?: { label?: { lng: number; lat: number; from: number; en: string; ro: string } } }).reveal?.label;
    if (lb && yNow !== undefined && f.project) {
      // the roof's height on screen, estimated from the step's own zoom; the map's own prism projection is not there
      // on every transform (it threw in the export)
      const pt = f.project([lb.lng, lb.lat]), hm = (lb as { h?: number }).h ?? 0, zm = Number((step?.cam as number[] | undefined)?.[2] ?? 19), lift = hm * 5.2 * (Math.min(w, h) / 1080) * Math.pow(2, zm - 19);
      if (pt) el('yearLabel', g, (g) => drawTimewalkLabel(g, w, h, [pt[0] * w, pt[1] * h - lift], lb[lang], colors, quiet * Math.min(1, Math.max(0, (yNow - lb.from) / 8))));
    }
  }
  if (bar > 0) el('epochBar', g, (g) => drawEpochBar(g, w, h, format, lang, colors, bar, rows, (step?.fx as { hectareRise?: { ramp?: string } } | undefined)?.hectareRise?.ramp));
  // The weather at the clip's hour, for the clip's own place (a step in another place gets none). The weather card
  // waits for the title card to go (in 9:16 they share the top; clip-layout.ts weatherAfterTitle).
  if (shows.weather && quiet > 0 && weatherAfterTitle(vis.title) && f.weather && f.clock && clip.steps.slice(0, stepNow + 1).reduce<string>((p, s) => s.place ?? p, f.story.place) === f.story.place) {
    const card = weatherCard(f.weather.snap, f.clock, f.weather.local);
    const l = card ? weatherLines(card, lang, f.weather.local) : null;
    el('weather', g, (g) => drawWeatherCard(g, w, h, format, l ? [l.main, l.sky, l.when, `${lang === 'ro' ? 'Sursa' : 'Source'}: ${l.source}`] : [NO_DATA[lang]], colors, !!(tc && f.showTimecode), quiet, sourceRow(w, h, format, f.captions, rows).above));
  }
}

/** Where `clip.north`'s rose stands (its center and needle radius `r`; its cream disc is 1.5 r) and the box its disc
 *  takes, at the frame's top right in the safe zone (the layout tests read this box, clip-overlap.test.ts). */
export function northRoseAt(w: number, h: number, format: Format, foot?: number) {
  // `foot`: the y the disc keeps above (the clip's highest cue); the rose then stands at the right just above it
  // instead of at the top, where the step card spans the frame
  const s = safeInsets(format), r = 16 * (Math.min(w, h) / 1080), cx = w * (1 - s.right) - r * 1.6, cy = foot !== undefined && Number.isFinite(foot) ? foot - 1.5 * r : h * s.top + r * 2.2;
  return { cx, cy, r, box: { x: cx - 1.5 * r, y: cy - 1.5 * r, w: 3 * r, h: 3 * r } };
}
/** MapLibre's compass look (a circle, a dark north half and a light south half of the needle), turned by the camera's
 * bearing and squashed by its pitch, bottom right over the source row. */
function drawCompass(g: Ctx, w: number, h: number, format: Format, bearing: number, pitch: number, c: unknown, alpha: number, foot: number) {
  // Its own slot (clip-layout.ts compassBox), the short line keeps clear of it
  const S = h / 1080, { r, cx, cy } = compassBox(w, h, format, foot);
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1.5 * S; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.translate(cx, cy); g.rotate((-bearing * Math.PI) / 180); g.scale(1, Math.max(0.35, Math.cos((pitch * Math.PI) / 180)));
  const L = r * 0.72, W = r * 0.28;
  g.fillStyle = '#333333'; g.beginPath(); g.moveTo(0, -L); g.lineTo(W, 0); g.lineTo(-W, 0); g.closePath(); g.fill();
  g.fillStyle = '#cccccc'; g.beginPath(); g.moveTo(0, L); g.lineTo(W, 0); g.lineTo(-W, 0); g.closePath(); g.fill();
  g.restore(); void c;
}

/** The highest top of the step's cue boxes as they are DRAWN (px; the frame's foot when the step has no line). The
 *  line is drawn with the clip's `lineScale` alone (draw-clip-line.ts), while the rooms measured before it use the
 *  tall formats' own scale; a card that must end above the cue takes the drawn box. */
/** `clip.north`'s rose in this clip's frame (northRoseAt; on 4:5 and 9:16 above the clip's highest cue). */
export function clipNorthRose(g: Ctx, w: number, h: number, format: Format, clip: Parameters<typeof clipCueTop>[4], lang: string, ui: string, rows: number, captions?: boolean) {
  return northRoseAt(w, h, format, format === '16x9' ? undefined : Math.min(sourceRow(w, h, format, captions, rows).above, clipCueTop(g, w, h, format, clip, lang, ui, rows)) - 12 * (Math.min(w, h) / 1080));
}
/** The top of the highest cue any step of the clip draws (drawnCueTop over every step), per clip, frame and
 *  language: the place the north rose keeps above on the tall formats, the same for the whole clip. */
const cueTops = new WeakMap<object, Map<string, number>>();
function clipCueTop(g: Ctx, w: number, h: number, format: Format, clip: { clip?: unknown; steps: { short?: { text: Record<string, string> }[] }[] }, lang: string, ui: string, rows: number): number {
  let m = cueTops.get(clip);
  if (!m) { m = new Map(); cueTops.set(clip, m); }
  const key = `${w}x${h}:${format}:${lang}:${rows}`;
  let v = m.get(key);
  if (v === undefined) { g.save(); v = Math.min(h, ...clip.steps.map((st) => drawnCueTop(g, w, h, format, clip, st, lang, ui, rows))); g.restore(); m.set(key, v); }
  return v;
}
/** The step whose cues are on the frame, this one or the last before it with any. */
function cueStepOf<T extends { short?: unknown[] }>(steps: T[], i: number): T {
  for (let k = i; k >= 0; k--) if (steps[k]?.short?.length) return steps[k];
  return steps[i];
}
function drawnCueTop(g: Ctx, w: number, h: number, format: Format, clip: { clip?: unknown }, step: { short?: { text: Record<string, string> }[] }, lang: string, ui: string, rows: number): number {
  const cc = clipSettingsOf(clip.clip as { lineScale?: number; lineScaleTall?: number } | undefined);
  setLineScale(...drawnLineScale(clip as never));
  const tops = (step.short ?? []).map((l) => shortLineLayout(w, h, format, l.text[lang] ?? '', ui, (t, fnt) => { g.font = fnt; return g.measureText(t).width; }, rows).r.y);
  setLineScale(cc.lineScale, cc.lineScaleTall);
  return tops.length ? Math.min(...tops) : h;
}

/** A value on piecewise-linear knots [[t, v], ...] (held before the first and after the last). */
function knotsAt(k: [number, number][], t: number): number {
  if (!k.length) return 1;
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const [a, va] = k[i - 1], [b, vb] = k[i]; return va + ((vb - va) * (t - a)) / Math.max(1e-6, b - a); }
  return k[k.length - 1][1];
}
