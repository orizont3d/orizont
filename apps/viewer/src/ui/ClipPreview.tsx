// Play shows the clip: while a tour plays, the interface steps aside and the screen shows what the exported clip will,
// nothing else: the same overlays, drawn by the export's own functions (ui/clip-overlay.ts) on a canvas over the map,
// on the clip's clock; the clip's 16:9 frame marked when the window is not 16:9, the ending with the globe and the
// ring after the last step. Escape or a click pauses and the interface comes back; nothing of that control is drawn. A
// switch shows it in 16:9, 9:16 or 4:5 (`frame=` in the link, core/play-frame.ts): in 9:16 and 4:5 the map itself
// takes the frame's size, so the camera frames what the export's does, and the cards take that format's layout. The
// step texts stay readable to a screen reader (aria-live). `ui=full` keeps the interface; `card=subtitle` in the link
// keeps the old burned subtitle instead of the step card, `caption=none` shows neither.
import { preloadTraffic } from '../map/three-layers/traffic';
import { secondInStep, setNodeClick, setNodeMarksShown } from '../map/node-click';
import { clipClicks, clipClicksOff, type ClipCursor } from '../map/clip-clicks';
import { mapSizeOf, projectPrism, projectShare } from '../map/project-share';
import { fitCamLimits } from '../core/eye-cam';
import { setSound } from '../core/sound-clip';
import { energyAt, setEnergy } from '../core/energy-clip';
import { setRiverClock } from '../core/river-pulses';
import { setSeasonPaint } from '../core/season-paint';
import { setHistoryClock, setQuakeClock } from '../core/quake-pulses';
import { setWaveClock } from '../core/wave-fronts';
import { setFeltClock } from '../core/felt-sparks';
import { setQuizMap } from '../core/quiz-clip';
import { SplitSlider } from './SplitSlider';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { places } from '../core/config';
import { nightVeilAt, type NightVeilLook } from '../core/night-veil';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { CardKind, Cards } from '../core/series-cards';
import { PUBLIC } from '../core/public-build';
import { unpadForPlay } from '../map/play-padding';
import { PLAY_FRAMES, playBarRect, playExportRect, playFrameOf, withPlayFrame, type PlayFrame } from '../core/play-frame';
import { withFormatCams } from '../core/format-cams';
import { stepBody, stepName, type Story } from '../core/stories';
import { cuesOf } from '../core/subtitles';
import { captionNow } from '../core/clip-caption';
import { extractedLocalOf } from '../core/time';
import type { Lang } from '../core/types';
import { HUD, wantsMiniGlobe, type HudLook } from '../core/hud';
import type { RevealLook } from '../core/reveal';
import type { CloudSnapshot } from '../core/real-clouds';
import { cameraAt, clipStory, clockAt, totalSeconds, rideAt } from '../core/video-timeline';
import { pushRideBike } from '../map/ride-bike';
import { setTrafficClock, trafficTauAt } from '../core/traffic-source';
import { pushTrailProgress } from '../map/trail-progress';
import { pushZoneDraw } from '../map/zone-draw';
import { zoneDrawAt } from '../core/video-timeline/zone-draw-at';
import { trailProgressAt } from '../core/video-timeline/trail-progress-at';
import { setTreeOrder } from '../core/tree-order';
import { setHectareRise } from '../core/hectare-rise';
import { setDensity } from '../core/density-relief';
import { setHexBoardClock } from '../core/hex-board';
import { setTasteRise, tasteRiseAt } from '../core/taste-rise';
import { setTasteReliefClock } from '../core/taste-relief';
import { tasteReliefAt } from '../core/video-timeline/taste-relief-at';
import { setDishClock } from '../core/dish-morph';
import { dishMorphAt } from '../core/video-timeline/dish-morph-at';
import { setSoundRelief } from '../core/sound-relief';
import { setSolarPanels } from '../core/solar-panels';
import { setViewshedReveal } from '../core/viewshed-reveal';
import { officialFloodAt, setOfficialFloodClock } from '../core/official-flood';
import { setSightScan } from '../core/sight-scan';
import { setRise } from '../core/contour-rise';
import { setMotionField } from '../core/motion-kit/at';
import { portalAt, setPortalClip } from '../core/portal';
import type { DrawnInput, DrawnLook } from '../core/drawn-reveal';
import { bakeDeadline, viewReadable, DRAWN, drawnBackfill, drawnClock, drawnLeave, flyOutDissolve, followMatrix, holdClipStart, revealFront, timeScene, washFrom, windowRevealAt } from '../core/drawn-reveal';
import { tearFrom, tearProgress, tearSpan, washProgress } from '../core/torn-paper';
import { DrawnReveal } from './drawn-reveal-gl';
import { drawDrawnPaper } from './drawn-paper-draw';
import { lensOpen } from '../core/lens';
import { holdUntil } from '../core/image-step';
import { fibreTile } from './torn-paper-draw';
import { setSheetFade } from '../core/sheet-fade';
import { setRing } from '../core/ring-reveal';
import { setParkGrow } from '../core/park-grow';
import { effectClock } from '../fx/clock';
import { setSatellite } from '../core/satellite-epochs';
import { setFloresti } from '../core/floresti-look';
import { setCensusWipe } from '../core/census-wipe';
import { prepareAskClip, setAsk } from '../core/ask-clip';
import { placeFile } from './place-card-data';
import { setFlyingCars } from '../core/flying-cars';
import { setTerrainLift } from '../core/terrain-lift';
import { setFocus } from '../core/line-focus';
import { setRibbon } from '../core/ribbon-draw';
import { applyClipFx, clipFxAt } from '../core/clip-fx';
import { setTreeSeason } from '../core/tree-season-dance';
import { setSnowRamp } from '../core/snow-ramp';
import type { Map as MLMap } from 'maplibre-gl';
import type { EndingMode } from '../core/ending';
import { endsOnCut } from '../core/story-ending';
import { endingSecondsOf, playMarks, seekTarget } from '../core/play-seek';
import { readCardColors, type CardColors, type CardsLook } from './draw-cards';
import { whenStyleReady } from '../map/style-ready';
import { paintReader } from '../map/paint-read';
import { clipColors } from './clip-theme';
import { bistroColors, ensureBistroFonts } from './clip-overlay/bistro';
import { ensureGlobeFonts } from './clip-overlay/snowglobe-card';
import { clipCards, clipRecipe, clipStartOf, drawClipFrame, drawClipLine, drawFrameSource, loadBrand, prepareCharts, prepareClipEnd, speaksShort, EXPORT_FRAME_W, type ClipCharts } from './clip-overlay';
import { featureProps } from '../map/feature-props';
import { shieldCards, type Box } from '../map/clip-declutter';
import { cardsBare, prepareStepCards, type StepCards } from './clip-card';
import { textInOfLink } from './text-focus';
import { clipStepAt, dissolveAt, dissolves, stillsOf, withLinkEntries } from '../core/step-entry';
import { playDissolve } from './play-dissolve';
import { fovAt, withLinkLens } from '../core/step-fov';
import { withDataDelay } from '../core/data-delay';
import { floorsInClip, setFloorsClip } from '../core/floor-explode';
import { DEFAULT_FOV } from '../core/plan';
import { loadWeatherSnapshot } from './use-weather';
import { miniGlobe } from './mini-globe-draw';
import { mapGlobeInset } from './globe-inset';
import { clipImages } from './clip-images';
import { drawArtGlobe, dropArtGlobe, prepareArtGlobe } from './clip-overlay/art-globe-draw';
import { prepareEndTitles, wantsEndTitles } from './clip-overlay/end-title-draw';
import { resolveTheme } from '../core/config';
import './clip-preview.css';
import { flyOutLook, restoreFlyOut, setFlyOutGrounded, setFlyOutLabels, spaceAtmosphere } from '../map/fly-out-look';
import { descentAt, descentOf } from '../core/descent-fade';
import { OPENING, openingEndT, openingSeconds, openingSlope, opensOnGlobe } from '../core/globe-opening';
import { closeupDrawer } from './clip-overlay/closeup';
import { endingEaseOf, globeZoom } from '../core/ending';
import { drawsBorder } from '../core/country-border';
import { playKeyAction } from './play-keys';
import { useClipMusic, type ClipMusic } from './clip-music';
import { closeBitmaps } from './close-bitmaps';
import { clockDue } from '../core/clock-throttle';
import { perfDone, startPerf } from '../core/perf';
import { clearCountryBorder, setCountryBorder } from '../map/country-border';
import { holdForTrees, treesReadyFor } from '../map/trees-ready';
import { WatercolourClip } from './watercolour-clip';
import { decisionNotesOf } from '../core/decision-notes';
import { handFont } from './clip-overlay/decision-notes-draw';
import { prepareSilhouetteCard, type SilhouetteCard } from './end-silhouette-draw';

import { text as i18nText, catalogPair } from '../i18n';
import { debugParam } from '../core/debug-flags';
import { END_SERIAL_FLAG, endPrepHolds, opensDrawContext } from '../core/end-prep-serial';
interface Props {
  story: Story;
  manifest: Manifest | null;
  lang: Lang;
  /** The step the tour is on (in the story's steps; a step left out of the clip shows the next one's start). */
  step: number;
  /** The last step is done: the clip's ending plays, then `onEnded`. */
  ending: boolean;
  reducedMotion: boolean;
  asked: CardKind[];
  cardsLook?: CardsLook;
  hud?: HudLook;
  revealLook?: RevealLook;
  /** The night veil over the frame, by the Sun at the clip's clock (core/night-veil.ts). */
  nightVeil?: NightVeilLook;
  showTimecode: boolean;
  /** The weather card is on, with the snapshot's extraction time. */
  weather?: { extracted?: string | null };
  exaggeration?: number;
  realClouds?: boolean;
  fxSources?: import('../core/fx-sources').FxSource[];
  onPause: () => void;
  onEnded: () => void;
  /** The map, driven on the clip's clock while the preview plays (its camera, the trees' order, the relief's rise). */
  map?: MLMap | null;
  /** The preview's own pause: the clip held, the interface still aside. */
  held?: boolean;
  onHold?: (held: boolean, into: number) => void;
  onStep?: (i: number) => void;
  /** Opened held this many seconds into its step (`clipAt=` in the link, core/clip-moment.ts). */
  startInto?: number;
  /** A still of the clip's frame (the covers, the first frame's check): the controls stay hidden. */
  still?: boolean;
  /** The cut Play shows (`play=`): the big words only in TikTok's; 'full' otherwise. */
  platform?: import('../core/video-timeline').Platform;
  /** The still is the clip's cover (core/cover.ts): its card instead of the clip's overlays, the source line kept; the
   *  cover's moment published as `data-cover-at` (seconds into the clip) for `npm run thumbs -- --covers`. The same
   *  moment with nothing drawn over the map (the story's thumbnail, `npm run thumbs`). */
  cover?: boolean | 'bare';
  /** The clip's clock to the map's sun (light, sky, fog, relief shading), as the export's frames set it; null when
   *  the preview ends (the app's own time back). */
  onClock?: (t: string | null) => void;
  /** The drawn paper on the clip's clock, as the export draws it: the drawing read from the map at the step's first
   *  frame, then a function of the time since. */
  drawn?: { look: DrawnLook; paper: string; input: (look?: DrawnLook) => DrawnInput | null; /** The window's circle on the map's screen: the one given (the portal's, on the clip's clock) or the sheet window's. */ window?: (at?: { lng: number; lat: number; radius: number } | null) => { x: number; y: number; r: number } | null; /** Whether the sources the look draws from have their tiles for this view (today's buildings at the map's zoom). */ ready?: (look?: DrawnLook) => boolean; /** The map's projection (container px) and zoom, for a drawing that follows the map on the zoom-out. */ project?: (ll: [number, number]) => [number, number] | null; unproject?: (p: [number, number]) => [number, number] | null; zoom?: () => number; /** Add every source the story's drawn steps read, when the clip starts. */ preload?: (looks: Record<string, unknown>[]) => void; /** The finished drawing laid on the ground between the frame's corners (map/drawn-sheet.ts), and taken off. */ drape?: (canvas: HTMLCanvasElement, corners: [[number, number], [number, number], [number, number], [number, number]]) => void; undrape?: () => void };
}

/** `verify=1` in the link (the gate's automatic check per format): the frame's panels on window.__odFrame. */
const VERIFY = typeof window !== 'undefined' && !!(window as unknown as { __odVerifyOn?: boolean }).__odVerifyOn; // set by main.tsx from the first link (the app rewrites it)
// With verify=1, every text drawn with a maxWidth narrower than the text is noted (window.__odSqueezed, emptied each
// frame by the check), so the automatic check per format fails on it
if (VERIFY && typeof CanvasRenderingContext2D !== 'undefined') {
  const was = CanvasRenderingContext2D.prototype.fillText;
  const list: { text: string; w: number; max: number }[] = [];
  (window as unknown as { __odSqueezed?: unknown }).__odSqueezed = list;
  CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, max?: number) {
    if (text && /\{[\w.-]+\}/.test(String(text)) && list.length < 200) list.push({ text: String(text).slice(0, 80), w: -1, max: -1 });   // a key left unfilled
    if (max !== undefined && text) { const w = this.measureText(text).width; if (w > max + 0.5 && list.length < 200) list.push({ text: String(text).slice(0, 80), w: Math.round(w), max: Math.round(max) }); }
    return max === undefined ? was.call(this, text, x, y) : was.call(this, text, x, y, max);
  };
}
const T = catalogPair('clipPreview');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;


/** The clip's mini-globe, MapLibre's own (fx.hud.miniGlobeSource 'map': the country's outline, the place's dot) with
 *  the painted skin standing in when it cannot be made, else the skin. */
async function globeFor(story: Story, hud: { miniGlobeSource?: 'skin' | 'map' } | undefined, at: [number, number], px: number, lang: Lang): Promise<OffscreenCanvas | null> {
  if (hud?.miniGlobeSource === 'map') {
    const theme = resolveTheme(story.theme), pl = places[story.place];
    const made = await mapGlobeInset(theme.basemap.style, { lng: at[0], lat: at[1], name: pl?.name?.[lang] ?? '' }, Math.round(px), lang, { dot: theme.palette.accent, border: '#ffffff' });
    if (made) return made;
  }
  return miniGlobe(import.meta.env.BASE_URL, at[0], at[1], px);
}

export function ClipPreview({ story, manifest, lang, step, ending, reducedMotion, asked, cardsLook, hud, revealLook, nightVeil, showTimecode, weather, exaggeration, realClouds, fxSources, onPause, onEnded, map, held = false, onHold, onStep, startInto, still = false, cover = false, platform = 'full', onClock, drawn }: Props) {
  const onClockRef = useRef(onClock);
  // `kept` = finished drawings a later look shows inside its window (look.keep / look.windowFrom); `prev` = the
  // drawing before the current look, erased by its wipe (look.wipe). `lastMap` = the map as last drawn (copied in
  // its render event, the buffer is valid there); `tear` = the whole frame before the current look (map + paper +
  // marks), torn open by its wipe; `pending` = the look's clock not started yet (its drawing not ready), the frame
  // before still whole.
  /** `&perf=1`: the drawn paper's clock and state on `window.__odDrawn`, for the headless checks (numbers only). */
const PERF_PROBE = typeof location !== 'undefined' && /[?&]perf=1/.test(location.search);
/** 14:25: &tearDebug=1 paints the frame torn open solid magenta. */
const TEAR_DEBUG = debugParam('tearDebug') === '1';   // Never in the public build (core/debug-flags.ts)
  const drawnRef = useRef<{ look: DrawnLook | null; art: DrawnReveal | null; start: number; size: [number, number] | null; kept: Map<string, { art: DrawnReveal; size: [number, number] | null; /** 14:29: the finished drawing as a solid 2D canvas (the tear outside the hole, the portal inside), never read from a GL context again. */ frame: HTMLCanvasElement }>; prev: { art: DrawnReveal; size: [number, number] | null } | null; lastMap: OffscreenCanvas | null; tear: HTMLCanvasElement | null; /** The look's drawing with its lines alone, shown behind the tear's edge. */ ink: HTMLCanvasElement | null; /** 14:29: the last second logged under &perf=1. */ loggedSec: number; /** The earlier drawings to bake first when the clip opened here (a seek, a still), in order; when the wait began. */ backfill: { look: DrawnLook; keep: string | null; previous: boolean }[] | null; backfillSince: number; /** When the look arrived (real time): the bake's deadline counts from here, so a still or a seek waits for the tiles too. */ lookAt: number; pending: boolean; /** When the drawing beneath the tear was read (the tear's clock starts there). */ tearAt: number | null; /** Two ground points at the bake, for the zoom-out. */ anchors: { px: [[number, number], [number, number]]; ll: [[number, number], [number, number]] } | null; /** The frame's corners on the ground at the bake, for the draped sheet; whether one is on the map. */ corners: [[number, number], [number, number], [number, number], [number, number]] | null; draped: boolean; /** The clip's clock held at its start until the first drawing's sources are in. */ holdSince: number | null; holdDone: boolean; }>({ look: null, art: null, start: 0, size: null, kept: new Map(), prev: null, lastMap: null, tear: null, ink: null, loggedSec: -1, backfill: null, backfillSince: 0, lookAt: 0, pending: false, tearAt: null, anchors: null, corners: null, draped: false, holdSince: null, holdDone: false });
  // A look that asked to be draped lays its finished drawing (no window) on the ground when it ends.
  const drapeDrawn = (d: NonNullable<Props['drawn']>, look: DrawnLook, art: DrawnReveal, size: [number, number] | null) => {
    const dr = drawnRef.current; if (!look.drape || !dr.corners || !d.drape) return;
    const [w, h] = size ?? [1920, 1080]; const c = document.createElement('canvas'); c.width = w; c.height = h; const g2 = c.getContext('2d'); if (!g2) return;
    if (!fibres.current) fibres.current = fibreTile(256, 7);
    drawDrawnPaper(g2, w, h, { ...look, window: false }, d.paper, fibres.current, art.render(Infinity), null, size ?? undefined);
    d.drape(c, dr.corners); dr.draped = true;
  };
  const drawnPropRef = useRef(drawn); drawnPropRef.current = drawn;
  // A step without a drawn look has no drawn prop, but the drawing of the step before is draped at that very moment;
  // the last prop seen is kept for that (its map callbacks are the same).
  const drawnLastRef = useRef(drawn); if (drawn) drawnLastRef.current = drawn;
  /** 14:29: a drawing's frame copied into a plain 2D canvas (never read from a GL context again). */
  const snap2d = (src: CanvasImageSource): HTMLCanvasElement => { const s = src as { width: number; height: number }; const c = document.createElement('canvas'); c.width = Math.max(1, s.width); c.height = Math.max(1, s.height); c.getContext('2d')!.drawImage(src, 0, 0); return c; };
  const paperRgb = (hex: string): [number, number, number] => { const h = hex.replace('#', ''); return h.length >= 6 ? [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] : [203, 200, 189]; };
  /** The share (%) of a frame's pixels that are not the paper (sampled on a 64 px wide copy). */
  const nonPaperShare = (frame: HTMLCanvasElement, paper: string): number => { const c = document.createElement('canvas'); c.width = 64; c.height = Math.max(1, Math.round((64 * frame.height) / Math.max(1, frame.width))); const cg = c.getContext('2d')!; cg.fillStyle = paper; cg.fillRect(0, 0, c.width, c.height); cg.drawImage(frame, 0, 0, c.width, c.height); const d = cg.getImageData(0, 0, c.width, c.height).data, p = paperRgb(paper); let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - p[0]) + Math.abs(d[i + 1] - p[1]) + Math.abs(d[i + 2] - p[2]) > 40) n++; return Math.round((100 * n) / (d.length / 4)); };
  // When the map under a step's picture was ready (its tiles in), so the picture stays full until then.
  const pictureReady = useRef<{ step: number; readyAt: number | null }>({ step: -1, readyAt: null });
  /** A step's clock held at its start until its trees are in. */
  const treeHold = useRef<{ step: number; since: number; done: boolean }>({ step: -1, since: 0, done: true });
  const dropDrawn = () => { const dr = drawnRef.current; if (dr.draped) { drawnPropRef.current?.undrape?.(); dr.draped = false; } dr.holdSince = null; dr.holdDone = false; const keep = new Set([...dr.kept.values()].map((k) => k.art)); if (dr.art && !keep.has(dr.art)) dr.art.dispose(); if (dr.prev && !keep.has(dr.prev.art) && dr.prev.art !== dr.art) dr.prev.art.dispose(); for (const k of dr.kept.values()) k.art.dispose(); dr.kept.clear(); dr.prev = null; dr.tear = null; dr.ink = null; dr.backfill = null; dr.pending = false; dr.tearAt = null; dr.art = null; dr.look = null; };
  const fibres = useRef<OffscreenCanvas | null>(null);
  const watercolour = useRef(new WatercolourClip());
  const sunClock = useRef<string | null>(null), sunAt = useRef(0);
  // `&perf=1`, the measure in the app (core/perf.ts).
  const perfStep = useRef(step);
  perfStep.current = step;
  useEffect(() => startPerf(map ?? null, () => perfStep.current), [map]);
  onClockRef.current = onClock;
  const t = T[lang];
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // The clip's format: from the link, else 9:16 on a phone held upright, else 16:9.
  const [fmt, setFmt] = useState<PlayFrame>(() => playFrameOf(window.location?.search ?? '', window.innerWidth, window.innerHeight));
  // A step's own camera for the frame shown (fx.camFor, core/format-cams.ts)
  const clip = useMemo(() => { const c = withFormatCams(clipStory(withLinkLens(withLinkEntries(story, window.location?.search ?? ''), window.location?.search ?? '')), fmt); return c.clip?.dataDelay ? withDataDelay(c) : c; }, [story, fmt]);
  // The end card on the terrain's silhouette (card.silhouette), as the export draws it.
  const silhouette = useRef<SilhouetteCard | null>(null);
  silhouette.current = useMemo(() => prepareSilhouetteCard(story, clip, manifest, lang), [story, clip, manifest, lang]);
  // The close-up under the map's last zoom (ui/clip-overlay/closeup.ts); null for every other story.
  const closeup = useMemo(() => closeupDrawer(clip), [clip]);
  useEffect(() => { void closeup?.ready(); return () => closeup?.dispose(); }, [closeup]);
  // The clip's traffic scenarios loaded as soon as the preview opens, so each step's pulses and bundles are there on
  // its first frame
  useEffect(() => { const pl = places[clip.place]; if (pl) void preloadTraffic(clip.steps, pl); }, [clip]);
  const total = useMemo(() => totalSeconds(clip), [clip]);
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // The export's frame for this format and cut, its map and overlay drawn at the export's CSS size and scaled whole
  // into the window (core/play-frame.ts playExportRect): no zoom offset, the export's radii, lines, tiles and labels
  const frame = playExportRect(size.w, size.h, fmt, platform === 'instagram' ? 'linkedin' : platform);
  // A format brings its own cut (16:9 the whole clip, 4:5 LinkedIn / Facebook, 9:16 TikTok); 16:9 has three (whole, X,
  // the short Mastodon one = the TikTok cut in 16:9). A change of cut or language reloads the page (the cut and the
  // language are read when the story opens); a change of frame alone is live.
  const cutNow = platform === 'instagram' ? 'linkedin' : platform;
  const go = (f: PlayFrame, cut: 'full' | 'x' | 'tiktok' | 'linkedin' | 'youtube', l: Lang) => {
    const q = new URLSearchParams(withPlayFrame(window.location.search, f, window.innerWidth, window.innerHeight));
    if (cut === 'full') q.delete('play'); else q.set('play', cut);
    q.set('l', l); q.delete('lang');
    const url = `${window.location.pathname}?${q.toString().replace(/%2C/g, ',')}${window.location.hash}`;
    if (cut === cutNow && l === lang) { chooseFrame(f); return; }
    window.location.assign(url);
  };
  const cutFor = (f: PlayFrame): 'full' | 'x' | 'tiktok' | 'linkedin' => (f === '4x5' ? 'linkedin' : f === '9x16' ? 'tiktok' : cutNow === 'x' || cutNow === 'tiktok' ? (fmt === '16x9' ? cutNow : 'full') : 'full');
  const chooseFrame = (f: PlayFrame) => {
    setFmt(f);
    const search = withPlayFrame(window.location.search, f, window.innerWidth, window.innerHeight);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${search}${window.location.hash}`);
  };

  // The interface steps aside (the stylesheet hides it while the root carries the mark); focus comes to the pause
  // control, and goes back where it was once the interface returns.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    document.documentElement.dataset.clip = '1';
    window.dispatchEvent(new Event('od:relayout'));
    button.current?.focus({ preventScroll: true });
    // The map's container grows as the interface steps aside; MapLibre's own observer resized its canvas but left its
    // camera at the old height while the preview drove it, so the clip came out stretched (11 % taller with the time
    // bar gone). Resized here once the layout is in, and again once it has settled.
    const fit = () => live.current.map?.resize();
    const raf = requestAnimationFrame(fit), later = window.setTimeout(fit, 300);
    return () => {
      cancelAnimationFrame(raf); window.clearTimeout(later);
      delete document.documentElement.dataset.clip;
      window.dispatchEvent(new Event('od:relayout'));
      if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
    };
  }, []);

  // 9:16 and 4:5: the map takes the frame's size and place (clip-preview.css), so MapLibre's camera frames it as the
  // export's canvas of that format does (the same aspect, its zoom offset below); 16:9 keeps the window's map, its frame
  // marked over it (as before). Resized once the layout is in, and back when the format or the preview goes.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.clipFrame = fmt;
    const vars: [string, number][] = [['--clip-x', frame.x], ['--clip-y', frame.y], ['--clip-w', frame.w], ['--clip-h', frame.h]];
    for (const [k, v] of vars) root.style.setProperty(k, `${v}px`);
    root.style.setProperty('--clip-scale', String(frame.scale));
    const fit = () => live.current.map?.resize();
    fit();
    const raf = requestAnimationFrame(fit);
    return () => {
      cancelAnimationFrame(raf);
      delete root.dataset.clipFrame;
      for (const [k] of vars) root.style.removeProperty(k);
      root.style.removeProperty('--clip-scale');
      requestAnimationFrame(() => live.current.map?.resize());
    };
  }, [fmt, frame.x, frame.y, frame.w, frame.h, frame.scale]);

  // The map at pixel ratio 1 while Play is open, as the export draws it (map/exporter.ts); its own ratio back when
  // Play closes
  useEffect(() => {
    const m = map;
    if (!m) return;
    const was = m.getPixelRatio();
    if (was !== 1) { m.setPixelRatio(1); m.resize(); }
    return () => { if (was !== 1) { m.setPixelRatio(was); m.resize(); } };
  }, [map]);

  // Escape pauses before anything else hears it (the Play page's own Escape leaves the tour).
  const pause = useRef(onPause);
  pause.current = onPause;
  const stepTo = useRef<(i: number) => void>(() => {});
  // The ending is a section of its own, `story.steps.length`, reached by next, End and a seek.
  const endSecs = endingSecondsOf(story, reducedMotion);
  stepTo.current = (i: number) => { if (i >= 0 && i < story.steps.length + (endSecs > 0 ? 1 : 0)) onStep?.(i); };
  // The controls: shown at a move of the pointer or a focus, gone 2 s later (not while the focus is in them).
  const [shown, setShown] = useState(false);
  const [now, setNow] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const wake = useRef(() => {});
  useEffect(() => {
    let t = 0;
    wake.current = () => { setShown(true); window.clearTimeout(t); t = window.setTimeout(() => { if (!bar.current?.contains(document.activeElement)) setShown(false); }, 2000); };
    const on = () => wake.current();
    window.addEventListener('pointermove', on);
    return () => { window.removeEventListener('pointermove', on); window.clearTimeout(t); };
  }, []);
  useEffect(() => {
    const where = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return { inSlider: !!t?.closest?.('[role="slider"]'), inButton: !!t?.closest?.('.clip-controls button, button'), finished: live.current.finished }; };
    const onKey = (e: KeyboardEvent) => {
      // Space holds / plays from anywhere, the arrows go a step back or on, Escape leaves (ui/play-keys.ts); the
      // controls show.
      const act = playKeyAction(e.key, where(e));
      if (!act) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (act === 'pause') { pause.current(); return; }
      wake.current();
      if (act === 'restart') stepTo.current(0);
      else if (act === 'hold') hold.current();
      else stepTo.current(stepAt.current.step + (act === 'back' ? -1 : 1));
    };
    // A focused button acts on Space's keyup: kept from it, so Space never also presses the button.
    const onUp = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Spacebar') && where(e).inButton) { e.preventDefault(); e.stopImmediatePropagation(); } };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onUp, true); };
  }, []);

  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setSize({ w: window.innerWidth, h: window.innerHeight })); };
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  // What the clip's overlays are drawn from, prepared once (the charts and the ending again at a new frame size).
  const [prep, setPrep] = useState<{ cards: Cards; recipe: Awaited<ReturnType<typeof clipRecipe>>; globe: OffscreenCanvas | null; snap: CloudSnapshot | null; images: Map<string, import("./clip-images").ClipPic> | null } | null>(null);
  useEffect(() => {
    let gone = false;
    const at = places[story.place]?.center;
    void (async () => {
      const colors = clipColors(readCardColors());
      // One piece that fails never holds the whole overlay back (a throw here left `prep` unset: no clock, no text, no
      // title, no legend, no sources). The cards are made again without the live paint; a piece that only adds to the
      // frame (the mini-globe, the weather, the pictures, a font) is left out.
      const opt = <T,>(p: Promise<T> | T, none: T, what: string): Promise<T> => Promise.resolve(p).catch((e) => { if (import.meta.env.DEV) console.warn(`clip preview: ${what} left out`, e); return none; });
      const opts = { drawnBy: cardsLook?.drawnBy, realClouds, fxSources };
      const [cards, recipe, globe, snap, images] = await Promise.all([
        clipCards(story, manifest, lang, asked, { ...opts, paint: map ? paintReader(map) : undefined }).catch((e) => { if (import.meta.env.DEV) console.warn('clip preview: cards made without the live paint', e); return clipCards(story, manifest, lang, asked, opts); }),
        clipRecipe(story, clip, asked, lang),
        opt((hud?.miniGlobe || wantsMiniGlobe(story)) && at ? globeFor(story, hud, at, (frame.h * (hud?.miniGlobeSize ?? HUD.miniGlobeSize)) / 100, lang) : null, null, 'the mini-globe'),
        opt(weather ? loadWeatherSnapshot(story.place) : null, null, 'the weather'),
        opt(clipImages(clip), null, 'the pictures'),
        colors.display && colors.display !== colors.ui ? document.fonts.load(`600 48px ${colors.display}`).catch(() => []) : null,
        Promise.all([colors.ui, colors.mono].filter((f) => /Gelasio/.test(f)).flatMap((f) => [document.fonts.load(`400 48px ${f}`, 'Aa0ăâîșț·'), document.fonts.load(`600 48px ${f}`, 'Aa0ăâîșț·')])).catch(() => []),
        // Fraunces for the title, the cover and the chapter labels, loaded before the first frame draws it (the same
        // call in the export)
        opt(ensureBistroFonts(story), undefined, 'the title font'),
        opt(ensureGlobeFonts(story), undefined, 'the globe card fonts'),   // The snow globe card's faces (clip.cardStyle)
        // The Art globe of a clip that opens on it, ready before the first frame
        opt(prepareArtGlobe(clip), undefined, 'the art globe'),
        // The end titles' sheet and the days' lines, read before the first frame (the same call in the export)
        opt(prepareEndTitles(clip), undefined, 'the end titles'),
        clip.steps.some((st) => decisionNotesOf(st.fx)) ? document.fonts.load(handFont(48, colors.ui)).catch(() => []) : null,   // The hand of the decision notes
      ]);
      if (!gone) setPrep({ cards, recipe, globe, snap, images });
    })();
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, manifest, lang, asked.join(), cardsLook?.drawnBy, realClouds, !!weather, hud?.miniGlobe]);

  // The step cards (ui/clip-card.ts): the clip's text, set for the frame's size once the fonts are in.
  const caption = useMemo(() => captionNow(), []);
  const [stepCards, setStepCards] = useState<StepCards | null>(null);
  useEffect(() => {
    // Without step text (caption=none, card=subtitle) the steps' charts still have their card, alone.
    if (caption !== 'card' && !clip.steps.some((st) => st.chart)) { setStepCards(null); return; }
    let gone = false;
    void ensureGlobeFonts(clip).then(() => document.fonts.ready).then(() => { if (!gone) setStepCards(prepareStepCards(document.createElement('canvas').getContext('2d')!, clip, manifest, lang, frame.w, frame.h, fmt, clipColors(readCardColors()), { bare: cardsBare(caption, clip), captions: caption === 'none', textIn: textInOfLink(window.location?.search ?? '') })); });
    return () => { gone = true; };
  }, [caption, clip, manifest, lang, frame.w, frame.h, fmt]);

  // The recorded answer of the question service for Play (the same check as the export's).
  useEffect(() => { void prepareAskClip(clip, manifest, lang, (p) => placeFile(p)).then((r) => { if (!r.ok) console.warn(r.error); }); }, [clip, manifest, lang]);
  const [charts, setCharts] = useState<ClipCharts | null>(null);
  useEffect(() => {
    let gone = false;
    // The charts replaced (or never shown) have their bitmaps closed (ui/close-bitmaps.ts).
    void loadBrand();
    void prepareCharts(clip, manifest, lang, frame.w, frame.h, fmt).then((c) => { if (gone) { closeBitmaps(c?.images); return; } setCharts((old) => { if (old && old !== c) closeBitmaps(old.images); return c; }); });
    return () => { gone = true; };
  }, [clip, manifest, lang, frame.w, frame.h, fmt]);
  useEffect(() => () => setCharts((old) => { closeBitmaps(old?.images); return null; }), []);

  type End = Awaited<ReturnType<typeof prepareClipEnd>>;
  const [endOrFail, setEnd] = useState<End | 'failed' | null>(null);
  const end = endOrFail === 'failed' ? null : endOrFail;
  const endWait = endPrepHolds(END_SERIAL_FLAG.enabled, useMemo(() => opensDrawContext(clip), [clip]), story.day <= 0 || wantsEndTitles(story) || endOrFail !== null);
  useEffect(() => {
    if (story.day <= 0) return;
    // The drawn end titles end on their own pen globe and the question (drawClipFrame draws only them), never on the
    // end card; preparing it anyway made its WebGL globe scene (two 2560 x 1440 contexts) at the clip's start, the
    // main thread held for seconds and the map's context at risk. Without an end card the clip ends on its last step,
    // as the export does (VideoExport).
    if (wantsEndTitles(story)) { setEnd('failed'); return; }
    let gone = false;
    // The ending's scene at the screen's pixels (as the canvas draws them), up to the export's 1920 px width (its bloom
    // samples 8 times a pixel: a 4K frame would ask the GPU for half a gigabyte), never under one per frame pixel.
    void prepareClipEnd(story, manifest, frame.w, frame.h, fmt, lang, Math.min(window.devicePixelRatio || 1, Math.max(1, EXPORT_FRAME_W / frame.w)), caption === 'none', PUBLIC)
      .then((e) => { if (gone) { closeBitmaps(e); return; } setEnd((old) => { if (old && old !== 'failed' && old !== e) closeBitmaps(old); return e; }); }, () => { if (!gone) setEnd('failed'); });
    return () => { gone = true; };
  }, [story, manifest, lang, frame.w, frame.h, fmt, caption]);

  // The clip's clock: the step's start on it, plus the time since the step began here.
  const stepAt = useRef({ step, since: performance.now() - (held ? startInto ?? 0 : 0) * 1000 });
  // Until the clip is prepared the drawing loop sends no energy frame, so the roofs layer showed its own filter (every
  // roof) and lost them at the first frame (steps 0-2 keep them out). The first frame's state now reaches the map as
  // soon as the preview opens.
  useLayoutEffect(() => { setEnergy(energyAt(clip, clipStartOf(story, stepAt.current.step), reducedMotion)); }, [clip, story, reducedMotion]);
  // The hold: the step's time frozen where it was; on resume the clock goes on from there. A new step starts at 0.
  const heldInto = useRef<number | null>(null);
  // A seek lands `pending` seconds into its step.
  const pending = useRef<number | null>(null);
  // A dissolving step's old frame is the one before the step changed (its look not yet on the map).
  if (stepAt.current.step !== step) playDissolve().freeze();
  if (stepAt.current.step !== step) { const p = pending.current ?? 0; pending.current = null; stepAt.current = { step, since: performance.now() - p * 1000 }; heldInto.current = held ? p : null; }
  const intoNow = () => { const st = story.steps[stepAt.current.step]; return heldInto.current ?? (st && st.clip !== false ? Math.min(st.duration - 0.001, (performance.now() - stepAt.current.since) / 1000) : 0); };
  if (held && heldInto.current === null) heldInto.current = intoNow();
  if (!held && heldInto.current !== null) { stepAt.current = { step, since: performance.now() - heldInto.current * 1000 }; heldInto.current = null; }
  const hold = useRef<(h?: boolean) => void>(() => {});
  const heldRef = useRef(held);
  heldRef.current = held;
  hold.current = (h = !held) => onHold?.(h, intoNow());
  // A seek into the ending (past the steps) lands `endPending` seconds into it; a hold there freezes its clock.
  const endPending = useRef<number | null>(null);
  const endFrozen = useRef<number | null>(null);
  const seek = (time: number) => {
    const to = seekTarget(time, story.steps, total, endSecs);
    if (to.ending) {
      if (ending) { endAt.current = performance.now() - to.into * 1000; endFrozen.current = held ? to.into : null; }
      else { endPending.current = to.into; onStep?.(to.step); }
      onHold?.(held, 0);
      return;
    }
    const { step: i, into } = to;
    if (i === step && !ending) { stepAt.current = { step, since: performance.now() - into * 1000 }; if (held) heldInto.current = into; }
    else { pending.current = into; onStep?.(i); }
    onHold?.(held, into);
  };
  const seekRef = useRef(seek);
  seekRef.current = seek;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const on = (e: Event) => { e.preventDefault(); const d = (e as CustomEvent<{ t: number; hold?: boolean }>).detail; seekRef.current(d.t); if (d.hold && !heldRef.current) hold.current(true); };
    window.addEventListener('od-editor-seek', on);
    return () => window.removeEventListener('od-editor-seek', on);
  }, []);
  const seekAt = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (total + endSecs)); };
  const endAt = useRef<number | null>(null);
  const ended = useRef(onEnded);
  ended.current = onEnded;
  // The clip's end: the preview stays on its last frame, paused, the controls shown with a replay; only Escape
  // leaves.
  const [finished, setFinished] = useState(false);
  useEffect(() => perfDone(finished), [finished]);
  // The ending's fly-out turns the globe projection on; the view's own projection and padding come back when
  // the ending is left (a replay, a step chosen) or the preview closes.
  const unGlobe = useRef<{ projection: ReturnType<MLMap['getProjection']>; padding: ReturnType<MLMap['getPadding']>; minZoom: number; terrain: ReturnType<MLMap['getTerrain']> } | null>(null);
  // The layers the fly-out hid below FLYOUT_BARE_Z (map/fly-out-look.ts), back with the view.
  const flyHidden = useRef(new Map<string, string>());
  const starsSet = useRef(false);
  // The opening's look and star sky while the clip is on the globe projection.
  const openHidden = useRef(new Map<string, string>());
  const openSky = useRef<string | null>(null);
  const openPadded = useRef<number | null>(null);
  const restoreView = () => {
    const m = live.current.map, was = unGlobe.current;
    unGlobe.current = null;
    if (m) { restoreFlyOut(m, openHidden.current); openSky.current = null; m.getContainer().style.backgroundColor = ''; if (openPadded.current !== null) { m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); m.setMinZoom(openPadded.current); m.getCanvas().style.opacity = ''; openPadded.current = null; } restoreFlyOut(m, flyHidden.current); clearCountryBorder(m); m.getContainer().style.backgroundImage = ''; m.getCanvas().style.opacity = ''; }
    if (m && was) whenStyleReady(m, () => { m.setProjection(was.projection); m.setPadding(was.padding); m.setMinZoom(was.minZoom); if (was.terrain) m.setTerrain(was.terrain); });
  };
  const landed = useRef(false);
  useEffect(() => { if (!ending) { endAt.current = null; endFrozen.current = null; landed.current = false; starsSet.current = false; setFinished(false); restoreView(); } }, [ending]);
  // A day without its ending or an ending that could not be made: the tour ends with its last step.
  useEffect(() => { if (ending && (story.day <= 0 || endOrFail === 'failed')) ended.current(); }, [ending, story.day, endOrFail]);

  const burned = useMemo(() => (caption === 'subtitle' ? cuesOf(clip, manifest, lang) : null), [caption, clip, manifest, lang]);

  // The cover's card (its own chunk) and its moment, once the manifest is in (the climax reads its series).
  const [coverNow, setCover] = useState<{ draw: typeof import('./cover-draw').drawCover; eyebrow: string; line: string | null; dek?: string | null } | null>(null);
  useEffect(() => {
    if (!cover || !manifest) return;
    let gone = false;
    void Promise.all([import('./cover-draw'), import('../core/cover')]).then(([d, c]) => {
      if (gone) return;
      // The cover may take another moment and line in one language (cover.byLang)
      const own = c.coverIn(story, lang);
      const t = c.coverText(own, lang, manifest);
      setCover({ draw: d.drawCover, ...t });
      const at = c.coverMoment(clip, manifest, own);
      if (at !== null) document.documentElement.dataset.coverAt = at.toFixed(3);
    });
    return () => { gone = true; delete document.documentElement.dataset.coverAt; };
  }, [cover, story, clip, lang, manifest]);
  const wxLocal = weather ? extractedLocalOf(weather.extracted, places[story.place]?.timezone ?? 'UTC') : undefined;

  // The drawing, every animation frame, from the clip's clock alone.
  const clipTime = useRef(0);
  // The official flood look's clock is given back when the preview ends.
  useEffect(() => () => setOfficialFloodClock(null), []);
  const music = useClipMusic((clip.clip as { music?: ClipMusic } | undefined)?.music, platform, clipTime, !still && !cover && !held && !finished);
  const live = useRef({ prep, endWait, charts, stepCards, end, ending, reducedMotion, exaggeration, wxLocal, frame, fmt, burned, map, clipTime, finished, coverNow, held });
  live.current = { prep, endWait, charts, stepCards, end, ending, reducedMotion, exaggeration, wxLocal, frame, fmt, burned, map, clipTime, finished, coverNow, held };
  // The zoom added to the clip's camera (so the clip's frame shows the export's ground); taken off when the preview ends.
  const offset = useRef(0);
  useEffect(() => () => {
    setTrafficClock(null);
    dropDrawn(); dropArtGlobe(); pushTrailProgress(null); pushZoneDraw(null); setFlyOutLabels(false); setTreeOrder(null); setRise(null); setRibbon(null); setHectareRise(null); setMotionField(null); setDensity(null); setHexBoardClock(null); setTasteRise(null); setTasteReliefClock(null); setDishClock(null); setSoundRelief(null); setSolarPanels(null); setViewshedReveal(null); setSightScan(null); setFocus(null); setPortalClip(undefined); setSheetFade(null); setRing(null); setParkGrow(null); setSatellite(null); setFloresti(null); setCensusWipe(null); setFlyingCars(null); setTerrainLift(null); pushRideBike(null, 0); setAsk(null); setSound(null); setEnergy(null); setRiverClock(null); setQuakeClock(null); setHistoryClock(null); setWaveClock(null); setFeltClock(null); setTreeSeason(null); setSnowRamp(null); setQuizMap(null); setSeasonPaint(null); if (map) clipClicksOff(map);
    onClockRef.current?.(null);
    restoreView();
    const m = live.current.map;
    if (m && offset.current) m.jumpTo({ zoom: m.getZoom() - offset.current });
    offset.current = 0;
  }, []);
  // No map padding while Play runs, as in the export (map/play-padding.ts); declared after the close above, so the
  // app's padding is the last thing put back.
  useEffect(() => (map ? unpadForPlay(map) : undefined), [map]);
  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g) return;
    let raf = 0, lastClock: string | undefined, colors: CardColors = clipColors(readCardColors()), colorsStep = -1;
    // The boxes of the cards the last frame drew (the frame's pixels), kept off the map's labels.
    let cardBoxes: Box[] = [];
    const onMap = (m: MLMap, f: { x: number; y: number }, boxes: Box[]) => {
      const c = el.getBoundingClientRect(), r = m.getContainer().getBoundingClientRect();
      return boxes.map((b) => ({ x: c.left + f.x + b.x - r.left, y: c.top + f.y + b.y - r.top, w: b.w, h: b.h }));
    };
    setFlyOutLabels(story.flyOutLabels === false);
    // The old frame kept for the steps that dissolve in (none made for a clip without).
    const dz = dissolves(clip, true) ? playDissolve() : null;
    // The map whose field of view the lenses moved, given back to MapLibre's own when the preview goes.
    let fovMap: MLMap | null = null;
    drawn?.preload?.(story.steps.map((st) => ((st.fx as { drawn?: Record<string, unknown> } | undefined)?.drawn) ?? {}).filter((d) => d.enabled));
    // Every step's trees prepared ahead (data, variants, places), so each step's are in by its first frame.
    if (story.steps.some((st) => (st.fx as { streetTrees?: { enabled?: boolean }; parkTrees?: { enabled?: boolean } } | undefined)?.streetTrees?.enabled || (st.fx as { parkTrees?: { enabled?: boolean } } | undefined)?.parkTrees?.enabled))
      void import('../map/street-trees').then((x) => x.prewarmTrees(story.steps.map((st) => st.fx as Record<string, unknown> | undefined))).catch(() => undefined);
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const L = live.current, f = L.frame, fm = L.fmt;
      let clipCursor: ClipCursor | null = null;
      if (PERF_PROBE) (window as unknown as { __odLoop?: unknown }).__odLoop = { prep: !!L.prep, map: !!L.map, step: stepAt.current.step, fonts: document.fonts.status };
      // The map holds the frame alone in 9:16 and 4:5 (its canvas the frame's size, at its place).
      const own = true; // Every format's map holds the frame alone (the export's size, scaled)
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // The clip's frame marked: what falls outside it is dimmed (16:9, the map behind), or dark (9:16, 4:5: no map there).
      g.fillStyle = own ? '#03060c' : 'rgba(0, 0, 0, 0.6)';
      const sw = f.w * f.scale, sh = f.h * f.scale;
      if (f.x > 0) { g.fillRect(0, 0, f.x, window.innerHeight); g.fillRect(f.x + sw, 0, window.innerWidth - f.x - sw, window.innerHeight); }
      if (f.y > 0) { g.fillRect(f.x, 0, sw, f.y); g.fillRect(f.x, f.y + sh, sw, window.innerHeight - f.y - sh); }
      g.save();
      try {
      g.translate(f.x, f.y);
      g.scale(f.scale, f.scale);
      g.beginPath(); g.rect(0, 0, f.w, f.h); g.clip();
      // The theme's colours, read again when a step brings its own look.
      if (colorsStep !== stepAt.current.step) { colors = clipColors(readCardColors()); colorsStep = stepAt.current.step; }
      if (L.ending && L.end) {
        if (cardBoxes.length && L.map) { shieldCards(L.map, null); cardBoxes = []; }
        // Entered by a seek, `endPending` seconds in; held, its clock frozen where it was (resumed from there).
        if (endAt.current === null) { endAt.current = performance.now() - (endPending.current ?? 0) * 1000; endPending.current = null; }
        if (L.held) { if (endFrozen.current === null) endFrozen.current = (performance.now() - endAt.current) / 1000; }
        else if (endFrozen.current !== null) { endAt.current = performance.now() - endFrozen.current * 1000; endFrozen.current = null; }
        // The ending on the export's timings (core/ending.ts): the fly-out, the cross-fade, the hold. Reduced motion:
        // no fly-out, the end card at once, still.
        const mode: EndingMode = L.reducedMotion ? 'still' : endsOnCut(story) ? 'cut' : 'fly';
        const seconds = L.end.seconds(mode), e = endFrozen.current ?? (performance.now() - endAt.current) / 1000, t = Math.min(e, seconds - 0.001);
        const ph = L.end.at(t, mode);
        const m = L.map;
        if (m && mode === 'fly') {
          // The map flies out from the last step's view (as the preview showed it, with its zoom offset) and holds where
          // it lands while the end card fades in over it.
          if (!unGlobe.current) {
            const was = unGlobe.current = { projection: m.getProjection() ?? { type: 'mercator' }, padding: m.getPadding(), minZoom: m.getMinZoom(), terrain: m.getTerrain() };
            if (was.projection.type !== 'globe') whenStyleReady(m, () => m.setProjection({ type: 'globe' }));
            // The relief's terrain off for the move (unseen at the globe's scale; with it MapLibre moves the globe's centre).
            if (was.terrain) m.setTerrain(null);
            // A small window lands under zoom 0 (the globe as wide as the end card's).
            m.setMinZoom(-2);
          }
          const last = cameraAt(clip, total - 0.001);
          // The frame's place on the map's container (the Play page: the map under the whole window), so the map's
          // globe and the star backdrop (the end card's still) stand where the end card's globe does.
          const cr = el.getBoundingClientRect(), mr = m.getContainer().getBoundingClientRect();
          const fx = own ? 0 : cr.left + f.x - mr.left, fy = own ? 0 : cr.top + f.y - mr.top;
          const fly = L.end.fly([last[0], last[1], last[2] + offset.current, last[3], last[4]], Math.min(t, L.end.flyFor(mode)), own ? f.h : mr.height, fy, own ? undefined : { frameX: fx, canvasW: mr.width });
          // The landing is set once whatever the frame rate (a slow frame can skip the cross-fade's half second).
          if (ph.fly !== null || !landed.current) { m.jumpTo({ center: [fly.cam[0], fly.cam[1]], zoom: fly.cam[2], bearing: fly.cam[3], pitch: fly.cam[4], padding: fly.pad }); setFlyOutGrounded(m, drawsBorder(story)); flyOutLook(m, flyHidden.current); }
          // The country's outline over the map's globe, gone before the hand-over.
          setCountryBorder(m, L.end.border(t, mode), lang);
          // The map dissolves under the end card's globe disc as it fades in (clip-overlay.ts mapAlpha).
          m.getCanvas().style.opacity = String(L.end.mapAlpha(t, mode, m.getZoom()));
          // The star sky behind the map's globe (its space transparent below zoom 8), the frame's own scale.
          if (!starsSet.current) { starsSet.current = true; void L.end.backdropUrl().then((url: string | null) => { const box = live.current.map?.getContainer(); if (url && box && unGlobe.current) { box.style.backgroundImage = `url(${url})`; box.style.backgroundRepeat = 'no-repeat'; box.style.backgroundSize = `${f.w}px ${f.h}px`; box.style.backgroundPosition = `${fx}px ${fy}px`; } }); }
          landed.current = ph.fly === null;
        }
        if (ph.cards > 0 && L.prep) {
          // The last step's cards over the fly-out's first half second, going; the cinema bands stay behind them.
          drawClipFrame(g, f.w, f.h, fm, { platform, story, clip, time: total - 0.001, total, lang, colors, manifest, cards: L.prep.cards, asked, look: cardsLook, hud, globe: L.prep.globe, images: L.prep.images ?? undefined, revealLook, cam: cameraAt(clip, total - 0.001), clock: clockAt(clip, total - 0.001), moving: false, exaggeration: L.exaggeration, recipe: L.prep.recipe, charts: L.charts, stepCards: L.stepCards, fade: true, burned: L.burned, showTimecode, weather: weather ? { snap: L.prep.snap, local: L.wxLocal } : null, countUp: true, grow: true, ending: true, feature: L.map ? (layer, id) => featureProps(L.map!, layer, id) : undefined });
          g.globalCompositeOperation = 'destination-out';
          g.fillStyle = `rgba(0, 0, 0, ${1 - ph.cards})`; g.fillRect(0, 0, f.w, f.h);
          g.globalCompositeOperation = 'source-over';
        }
        // A clip in short lines: its last line rides the fly-out and leaves before the end card's words.
        if (mode === 'fly' && speaksShort({ story, stepCards: L.stepCards })) drawClipLine(g, f.w, f.h, fm, { clip, time: total - 0.001, lang, manifest, colors, fade: true, stepCards: L.stepCards }, { t, leaveBy: L.end.lineOut(mode) });
        if (cardsLook?.letterbox && fm === '16x9' && mode === 'fly' && ph.card < 1) { const bar = (f.h - f.w / 2.35) / 2; g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000000'; g.fillRect(0, 0, f.w, bar); g.fillRect(0, f.h - bar, f.w, bar); g.globalCompositeOperation = 'source-over'; }
        // The last drawing follows the map out, on its paper, and fades as the city gets small (flyOutPaper on the
        // map's zoom); the globe shows through after.
        { const dr = drawnRef.current, d = drawn;
          if (d && dr.art && dr.anchors && L.map && story.flyOutLabels === false && !dr.draped) {
            const a = flyOutDissolve(t);
            const n0 = d.project?.(dr.anchors.ll[0]), n1 = d.project?.(dr.anchors.ll[1]);
            const fm = n0 && n1 ? followMatrix(dr.anchors.px, [n0, n1]) : null;
            if (a > 0.002 && fm) {
              const cr = el.getBoundingClientRect(), mr = L.map.getContainer().getBoundingClientRect();
              const at = new DOMMatrix([1, 0, 0, 1, -(cr.left + f.x - mr.left), -(cr.top + f.y - mr.top)]).multiply(new DOMMatrix(fm));
              if (!fibres.current) fibres.current = fibreTile(256, 7);
              g.save(); g.globalAlpha = a; drawDrawnPaper(g, f.w, f.h, { ...d.look, sheet: d.look.sheet * a }, d.paper, fibres.current, dr.art.render(Infinity), at, dr.size ?? undefined); g.restore();
            }
          } }
        L.end.draw(g, t, mode, colors, dpr, L.map?.getZoom());
        L.clipTime.current = total + t;
        if (e >= seconds && !L.finished) setFinished(true);
      } else if (L.prep && L.endWait) {
        // The clip's clock waits at its start (nothing of the overlay drawn) until the end card is prepared
        stepAt.current.since = performance.now();
        if (PERF_PROBE) { const w = ((window as unknown as { __odEndWait?: { from: number; ms: number } }).__odEndWait ??= { from: performance.now(), ms: 0 }); w.ms = Math.round(performance.now() - w.from); }
      } else if (L.prep) {
        // On the first step the clock waits (at most 3 s) until the drawing's sources are in, so the first frame
        // already has the sheet's lines, never blank paper.
        { const dr0 = drawnRef.current, d0 = drawnPropRef.current;
          if (d0 && stepAt.current.step === 0 && !dr0.holdDone) {
            if (dr0.holdSince === null) dr0.holdSince = performance.now();
            // 14:27: the hold ends when the first drawing is read (the bake below runs while held), 3 s at most.
            if (holdClipStart(!!dr0.art, (performance.now() - dr0.holdSince) / 1000)) stepAt.current.since = performance.now(); else dr0.holdDone = true;
          } }
        // A step with procedural trees (fx.streetTrees / parkTrees) waits at its first frame until they are on the map
        // and on the ground (map/trees-ready.ts), 4 s at most; a seek into the middle of a step never waits.
        { const th = treeHold.current, sfx = story.steps[stepAt.current.step]?.fx as Record<string, unknown> | undefined;
          if (th.step !== stepAt.current.step) { th.step = stepAt.current.step; th.since = performance.now(); th.done = intoNow() > 0.1 || treesReadyFor(sfx); }
          if (!th.done) { if (holdForTrees(treesReadyFor(sfx), (performance.now() - th.since) / 1000)) stepAt.current.since = performance.now(); else th.done = true; } }
        const into = intoNow();
        const time = Math.min(total - 0.001, clipStartOf(story, stepAt.current.step) + Math.max(0, into));
        // A step that dissolves in freezes the frame as last shown before its camera cuts; under reduced motion a clip
        // asking for `reducedMotion: "dissolve"` plays its steps as stills.
        const dk = dz && dissolves(clip, L.reducedMotion) ? dissolveAt(clip, time, L.reducedMotion) : 0;
        if (dz && L.map) {
          dz.attach(L.map); dz.begin(dk, clipStepAt(clip, time));
          // The next step dissolves in: its look reaches the map before its first frame (the theme with the step
          // change), so the old frame is frozen in the last 0.15 s of this one.
          const nx = clip.steps[stepAt.current.step + 1];
          if (nx?.entry === 'dissolve' && dk <= 0 && time > clipStartOf(story, stepAt.current.step + 1) - 0.15) dz.freeze();
        }
        const cam = cameraAt(L.reducedMotion ? stillsOf(clip) : clip, time, L.reducedMotion), clock = clockAt(clip, time);
        let openT: number | null = null;
        L.clipTime.current = time;
        // The map on the clip's clock, as the export drives it: its camera, the trees' order, the relief's rise.
        offset.current = f.zoom;
        if (L.map) {
          // An eye-level camera brings the view centre's elevation (a sixth number) and may pass the map's limits
          const elev = (cam as unknown as number[])[5];
          fitCamLimits(L.map, cam);
          if (L.map.getCenterClampedToGround() === (elev !== undefined)) L.map.setCenterClampedToGround(elev === undefined);
          // The opening, the ending's fly-out backwards on the ending's own code.
          openT = L.end && opensOnGlobe(story) && !L.reducedMotion && !cover ? openingEndT(time, L.end.flyFor('fly'), endingEaseOf(story), openingSlope((cameraAt(clip, openingSeconds() + 0.1)[2] - cameraAt(clip, openingSeconds())[2]) / 0.1, globeZoom((fm === '9x16' ? f.w * 0.46 : f.h * 0.34) / 2, f.h, clip.steps[0].cam[1]) /* the end card's globe (end-card-draw endGlobePx), not imported: its own chunk */, clip.steps[0].cam[2])) : null;
          if (openT !== null && L.end) {
            const m = L.map, c0 = clip.steps[0].cam;
            // The ending turns the map to the globe itself (unGlobe); the opening relied on the step's projection,
            // which a theme's style reload drops (a flat Mercator world under the Three.js globe). The opening now
            // asks for the globe the same way.
            if (m.getProjection()?.type !== 'globe') whenStyleReady(m, () => { if (m.getProjection()?.type !== 'globe') m.setProjection({ type: 'globe' }); });
            const cr = el.getBoundingClientRect(), mr = m.getContainer().getBoundingClientRect();
            const fx = own ? 0 : cr.left + f.x - mr.left, fy = own ? 0 : cr.top + f.y - mr.top;
            const fly = L.end.fly([c0[0], c0[1], c0[2] + offset.current, c0[3], c0[4]], openT, own ? f.h : mr.height, fy, own ? undefined : { frameX: fx, canvasW: mr.width });
            if (openPadded.current === null) { openPadded.current = m.getMinZoom(); m.setMinZoom(-2); }
            m.jumpTo({ center: [fly.cam[0], fly.cam[1]], zoom: fly.cam[2], bearing: fly.cam[3], pitch: fly.cam[4], padding: fly.pad });
            m.getCanvas().style.opacity = String(L.end.mapAlpha(openT, 'fly', m.getZoom()));
          } else {
            if (openPadded.current !== null) { L.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); L.map.setMinZoom(openPadded.current); L.map.getCanvas().style.opacity = ''; openPadded.current = null; }
            L.map.jumpTo({ center: [cam[0], cam[1]], zoom: cam[2] + offset.current, bearing: cam[3], pitch: cam[4], elevation: elev });
          }
          shieldCards(L.map, onMap(L.map, f, cardBoxes));
          // The opening on the end card's globe (core/globe-opening.ts), as the export draws it: on the globe
          // projection the map's space transparent and the still's stars behind it, laid on the first frame's globe. A
          // clip that asks (`clip.descent`) keeps the same star sky on its globe steps, and the stars and a thin
          // atmosphere on the limb leave by the zoom, not at once at the bare zoom.
          const descent = descentOf(story);
          if (L.end && (opensOnGlobe(story) || descent)) {
            const m = L.map, box = m.getContainer(), on = clip.steps[stepAt.current.step]?.projection === 'globe' && !L.reducedMotion && m.getZoom() - offset.current < OPENING.bareBelow;
            if (on) {
              flyOutLook(m, openHidden.current);
              const dn = descent ? descentAt(m.getZoom() - offset.current, descent) : null;
              // as the opening above: the step's globe asked for again (a theme's style reload drops the projection)
              if (dn && m.getProjection()?.type !== 'globe') whenStyleReady(m, () => { if (m.getProjection()?.type !== 'globe') m.setProjection({ type: 'globe' }); });
              if (dn) spaceAtmosphere(m, dn.atmosphere);
              const cr = el.getBoundingClientRect(), mr = box.getBoundingClientRect(), ox = cr.left + f.x - mr.left, oy = cr.top + f.y - mr.top;
              const key = `${ox},${oy},${f.w},${f.h},${dn?.veil ?? ''}`;
              if (openSky.current !== key) { openSky.current = key; void L.end.backdropUrl().then((url: string | null) => { if (!url || openSky.current !== key) return; box.style.backgroundColor = '#03060c'; box.style.backgroundImage = dn ? `linear-gradient(${dn.veil}, ${dn.veil}), url(${url})` : `url(${url})`; box.style.backgroundRepeat = 'no-repeat'; box.style.backgroundSize = `${f.w}px ${f.h}px`; box.style.backgroundPosition = `${ox}px ${oy}px`; }); }
            } else if (openSky.current !== null) { openSky.current = null; restoreFlyOut(m, openHidden.current); box.style.backgroundImage = ''; box.style.backgroundColor = ''; }
          }
        }
        // The step's lens on the clip's clock (a story that names none leaves the map's own field of view alone).
        { const fv = L.map ? fovAt(clip, time, L.reducedMotion) : null;
          if (L.map && fv !== null) { fovMap = L.map; if (Math.abs(L.map.getVerticalFieldOfView() - fv) > 1e-6) L.map.setVerticalFieldOfView(fv); } }
        // The interior's floors apart on the clip's clock (null: no step asks, the button's state stays).
        setFloorsClip(floorsInClip(clip, time, L.reducedMotion));
        // The official flood scenarios in turn, on the clip's second (core/official-flood.ts).
        setOfficialFloodClock(L.reducedMotion ? null : officialFloodAt(clip, time));
        const boxes: Box[] = [];
        // The step's full picture holds until the map is ready.
        let imageHold: number | undefined;
        { const st = clip.steps[stepAt.current.step], ins = st?.image?.inset, elapsed = time - clipStartOf(story, stepAt.current.step);
          if (ins?.hold !== undefined) {
            const pr = pictureReady.current; if (pr.step !== stepAt.current.step) { pr.step = stepAt.current.step; pr.readyAt = null; }
            if (pr.readyAt === null && elapsed > 0.3 && L.map && L.map.loaded() && L.map.areTilesLoaded()) pr.readyAt = elapsed;
            imageHold = holdUntil(ins.hold, pr.readyAt, elapsed);
          } }
        effectClock(clip, time, L.reducedMotion, lang);
        // The traffic scenario's time at this frame, the same function of the clip's second as in the export.
        setTrafficClock(trafficTauAt(clip, time, L.reducedMotion));
        // The cursor on the nodes, pressed on the clip's second in its step (map/node-click.ts).
        setNodeClick(L.map ?? undefined, L.reducedMotion ? null : secondInStep(clip.steps, time));
        setNodeMarksShown(L.map ?? undefined, time < clip.steps.reduce((a, st) => a + st.duration, 0));   // Off on the ending's fly-out, as the export
        setTasteRise(L.reducedMotion ? null : tasteRiseAt(clip, time));   // The prisms rise out of the paper on the clip's clock
        // The surface of taste and the map-to-dish morph on the clip's clock (under reduced motion each shows its
        // still state)
        setTasteReliefClock(L.reducedMotion ? null : tasteReliefAt(clip, time)); setDishClock(L.reducedMotion ? null : dishMorphAt(clip, time));
        // Every map effect's value from one resolved frame (core/clip-fx.ts), the one Story stands on at a step's end.
        applyClipFx(clipFxAt(clip, time, { lang, manifest, reducedMotion: L.reducedMotion })); pushRideBike(rideAt(clip, time, L.reducedMotion), 1 / 60); pushTrailProgress(trailProgressAt(clip, time)); pushZoneDraw(zoneDrawAt(clip, time, L.reducedMotion));
        // The quiz's real clicks, given by the clip at their times (map/clip-clicks.ts), and the pointer where they
        // land
        clipCursor = L.map ? clipClicks(L.map, clip, time, lang) : null;
        // Under the map's last zoom the close-up takes over, from the clip's own camera (the frame's place in the
        // window's map counted in), cross-fading by the zoom while the camera moves.
        if (closeup && !cover && closeup.share(cam) > 0) {
          const mr = own ? null : L.map?.getContainer().getBoundingClientRect(), cr = el.getBoundingClientRect();
          closeup.draw(g, f.w, f.h, cam, clock, { zoom: cam[2] + f.zoom, mapH: mr ? mr.height / f.scale : f.h, offset: mr ? [(cr.left + f.x + (f.w * f.scale) / 2 - (mr.left + mr.width / 2)) / f.scale, (cr.top + f.y + (f.h * f.scale) / 2 - (mr.top + mr.height / 2)) / f.scale] : undefined, dpr });
        }
        // The drawn paper under the clip's overlays, on the clip's clock. A new look (a step turning it on, or
        // changing it) reads the view again and starts its clock here; the drawing waits for the sheet's sources
        // (GeoJSON, loaded async) up to 1.5 s before it draws without them.
        const dr = drawnRef.current;
        // The drawn prop can be gone for a frame at a step change (the step's look arrives through the app's state);
        // the drawings are kept while the story's step has a drawn look, the last prop standing in for that frame.
        const stepHasDrawn = !!((clip.steps[stepAt.current.step]?.fx as { drawn?: { enabled?: boolean } } | undefined)?.drawn?.enabled);
        const drawnNow = drawn ?? (stepHasDrawn ? drawnLastRef.current : undefined);
        if (PERF_PROBE && !drawnNow) (window as unknown as { __odDrawn?: unknown }).__odDrawn = { hasDrawn: false, time };
        if (drawnNow) { const drawn = drawnNow;
          const cr0 = el.getBoundingClientRect(), mr0 = L.map ? L.map.getContainer().getBoundingClientRect() : cr0;
          const ox0 = (cr0.left + f.x - mr0.left) / f.scale, oy0 = (cr0.top + f.y - mr0.top) / f.scale; // In the export's pixels (the frame scaled)
          // The frame torn open by a wipe: the map as last drawn, the paper and the drawing before (`oldFrame`, a 2D canvas).
          const makeTear = (oldLook: DrawnLook, oldFrame: HTMLCanvasElement | null, size: [number, number] | null) => {
            const tc = document.createElement('canvas'); tc.width = Math.max(1, Math.round(f.w)); tc.height = Math.max(1, Math.round(f.h)); const tg = tc.getContext('2d')!;
            if (dr.lastMap && L.map) { const pr = dr.lastMap.width / Math.max(1, mr0.width / f.scale); tg.drawImage(dr.lastMap, ox0 * pr, oy0 * pr, f.w * pr, f.h * pr, 0, 0, f.w, f.h); }
            if (!fibres.current) fibres.current = fibreTile(256, 7);
            const fr = revealFront(oldLook, Infinity, f.w, f.h);
            drawDrawnPaper(tg, f.w, f.h, oldLook, drawn.paper, fibres.current, oldFrame, new DOMMatrix([1, 0, 0, 1, -ox0, -oy0]), size ?? undefined, null, null, fr === null ? null : { x: f.w * oldLook.cx, y: f.h * oldLook.cy, r: fr });
            if (TEAR_DEBUG) { tg.fillStyle = '#ff00ff'; tg.fillRect(0, 0, f.w, f.h); }
            dr.tear = tc; if (PERF_PROBE) console.info(`[od] tear frame made at step ${stepAt.current.step + 1}, old drawing ${oldFrame ? 'yes' : 'NO'}`);
          };
          if (dr.look !== drawn.look) {
            // The old drawing: kept under its name, continued by the new look, or let go; with a wipe, the whole frame
            // before (the map as last drawn, the paper, the drawing) is kept to be torn open.
            const old = dr.art, oldLook = dr.look, keepAs = oldLook?.keep;
            if (old && oldLook) drapeDrawn(drawn, oldLook, old, dr.size);
            const oldFrame = old ? snap2d(old.render(Infinity)) : null;
            if (old && keepAs && oldFrame) { dr.kept.set(keepAs, { art: old, size: dr.size, frame: oldFrame }); if (PERF_PROBE) console.info(`[od] kept '${keepAs}' frame ${oldFrame.width}x${oldFrame.height}, non-paper ${nonPaperShare(oldFrame, drawn.paper)}%`); }
            dr.tear = null; dr.tearAt = null; dr.ink = null;
            if (drawn.look.wipe > 0 && oldLook) makeTear(oldLook, oldFrame, dr.size);
            // Opened here (a seek, a still, Next step): the earlier drawings this look reads are baked first, below.
            if (!oldLook) { const bf = drawnBackfill(clip.steps, stepAt.current.step, DRAWN); dr.backfill = bf.length ? bf : null; dr.backfillSince = performance.now(); }
            dr.prev = null;
            if (drawn.look.continue && old) { dr.art = old; }
            else { if (old && !keepAs) old.dispose(); dr.art = null; }
            // The look's clock is the step's (from its landing): a look that arrives late (a raster module loading)
            // does not lag behind the step's lines; before landing (a flight into the step) nothing is read.
            const st0 = clipStartOf(story, stepAt.current.step) + ((clip.steps[stepAt.current.step] as { fly?: number } | undefined)?.fly ?? 0);
            // The look's clock is the step's landing, always (a still or a seek opens late into the step: the drawing stands where the clip's clock says).
            dr.look = drawn.look; dr.start = st0; dr.pending = !dr.art && drawn.look.wipe > 0; dr.lookAt = performance.now();
            if (dr.backfill && drawn.look.wipe > 0) dr.pending = true;
          }
          // The map as last drawn, for the next tear (copied in the map's render event: the WebGL buffer is valid there).
          if (L.map && !(L.map as unknown as { __odSnap?: boolean }).__odSnap) {
            (L.map as unknown as { __odSnap?: boolean }).__odSnap = true;
            L.map.on('render', () => { const c = L.map!.getCanvas(); if (!c.width) return; if (!dr.lastMap || dr.lastMap.width !== c.width || dr.lastMap.height !== c.height) dr.lastMap = new OffscreenCanvas(c.width, c.height); dr.lastMap.getContext('2d')!.drawImage(c, 0, 0); });
          }
          // The earlier drawings first (a seek, a still): each once its sources are in (3 s at most), kept under its
          // name and, for the step before a wipe, torn open as the old frame.
          if (dr.backfill?.length && L.map) {
            const b = dr.backfill[0], waited = (performance.now() - dr.backfillSince) / 1000;
            if ((drawn.ready?.(b.look) ?? true) || waited > 10) {
              const inp = drawn.input(b.look);
              if (inp) {
                const art = new DrawnReveal(timeScene(inp, inp.w * b.look.cx, inp.h * b.look.cy, b.look), b.look, 1), frame = snap2d(art.render(Infinity)), size: [number, number] = [inp.w, inp.h];
                if (b.keep) dr.kept.set(b.keep, { art, size, frame }); else art.dispose();
                if (b.previous) makeTear(b.look, frame, size);
                if (PERF_PROBE) console.info(`[od] backfilled ${b.keep ? `'${b.keep}'` : 'the step before'} at step ${stepAt.current.step + 1} after ${waited.toFixed(1)}s: ${inp.buildings.length} buildings, ${inp.roads.length} lines, non-paper ${nonPaperShare(frame, drawn.paper)}%`);
              }
              dr.backfill.shift(); dr.backfillSince = performance.now();
              if (!dr.backfill.length) dr.backfill = null;
            }
          }
          if (!dr.art && L.map && !dr.backfill) {
            const input = drawn.input();
            // The view is read once its tiles are in (never in the first quarter second after the jump, when the map
            // has not asked for them yet), and a look drawing from the sheet's own sources (GeoJSON, async) once those
            // are in too; 2.5 s at most.
            const waits = !!drawn.look.buildingsFrom && drawn.look.buildingsFrom !== 'none';
            const landed = time >= dr.start - 0.05;
            const holding = stepAt.current.step === 0 && !dr.holdDone, heldFor = dr.holdSince === null ? 0 : (performance.now() - dr.holdSince) / 1000;
            // The map's tiles in too (the streets, the water, the green), never only the drawing's sources; the
            // deadline below bounds the wait.
            void heldFor; const ready = landed && (time - dr.start > 0.25 || holding) && viewReadable({ tilesLoaded: L.map.areTilesLoaded(), sourcesIn: (!waits || (input?.buildings.length ?? 0) > 0) && (drawn.ready?.() ?? true), waited: 0, deadline: 1 });
            const stc = clip.steps[stepAt.current.step] as { duration: number; fly?: number } | undefined;
            // The deadline in real seconds since the look arrived (a still or a seek sits late into the step: on the clip's clock the deadline had passed at once and the view was read with half its tiles).
            // Held (a still, a seek): nothing runs, so the read can wait up to 20 real seconds for the sources.
            if (input && landed && (ready || (performance.now() - dr.lookAt) / 1000 > (held ? 20 : bakeDeadline(stc?.duration ?? 8, stc?.fly ?? 0)))) { dr.art = new DrawnReveal(timeScene(input, input.w * drawn.look.cx, input.h * drawn.look.cy, drawn.look), drawn.look, 1); dr.size = [input.w, input.h];
              { const p0: [number, number] = [input.w * 0.4, input.h * 0.6], p1: [number, number] = [input.w * 0.6, input.h * 0.6], l0 = drawn.unproject?.(p0), l1 = drawn.unproject?.(p1); dr.anchors = l0 && l1 ? { px: [p0, p1], ll: [l0, l1] } : null;
                const ks = ([[0, 0], [input.w, 0], [input.w, input.h], [0, input.h]] as [number, number][]).map((q) => drawn.unproject?.(q) ?? null); dr.corners = ks.every((k) => !!k) ? (ks as [number, number][]) as never : null; }
              if (PERF_PROBE) console.info(`[od] step ${stepAt.current.step + 1} drawing read at ${Math.round((time - clipStartOf(story, stepAt.current.step)) * 1000)} ms into the step (${Math.round(time * 1000)} ms into the clip): ${input.buildings.length} buildings, ${input.roads.length} lines, tiles ${L.map.areTilesLoaded() ? 'in' : 'loading'}`);
              // A read more than 1.2 s into the step is a seek or a still (clipAt): the tear counts from the step's start then.
              if (dr.pending) { dr.pending = false; dr.tearAt = time - dr.start > 1.2 ? dr.start : time; } }
          }
          const cr = el.getBoundingClientRect(), mr = L.map ? L.map.getContainer().getBoundingClientRect() : cr;
          const ox = cr.left + f.x - mr.left, oy = cr.top + f.y - mr.top;
          if (!fibres.current) fibres.current = fibreTile(256, 7);
          const leave = drawnLeave(drawn.look, time - dr.start);
          const at = new DOMMatrix([1, 0, 0, 1, -ox, -oy]);
          // The window's circle: the portal's on the clip's clock when the step has one, else the sheet window's.
          const wn = drawn.look.window ? drawn.window?.(portalAt(clip, time, L.reducedMotion)) : null;
          const inner = drawn.look.windowFrom ? dr.kept.get(drawn.look.windowFrom) : undefined;
          const win = wn ? { x: wn.x - ox, y: wn.y - oy, r: wn.r * (drawn.look.windowLens ? lensOpen(time - dr.start) : 1), reveal: windowRevealAt(drawn.look, time - dr.start), inner: inner ? inner.frame : null, innerAt: at, innerSize: inner?.size ?? undefined, grainT: L.reducedMotion ? 0 : Math.floor((time - dr.start) * 12) } : null;
          // The tear: shut while the look's drawing is not ready yet, then opening over the look's wipe seconds.
          const tt = time - tearFrom(dr.start, dr.tearAt), open = dr.pending ? 0 : tearProgress(drawn.look.wipe, tt), wash = dr.pending ? 0 : washProgress(drawn.look.wipe, tt);
          if (dr.tear && !dr.pending && tt > tearSpan(drawn.look.wipe) + 0.3) dr.tear = null;
          const wipe = dr.tear ? { x: f.w * drawn.look.cx, y: f.h * drawn.look.cy, r: 0, frame: dr.tear, open, ink: null, wash } : null;
          const fr = revealFront(drawn.look, dr.pending ? 0 : time - dr.start, f.w, f.h);
          const front = fr === null ? null : { x: f.w * drawn.look.cx, y: f.h * drawn.look.cy, r: fr };
          if (PERF_PROBE) (window as unknown as { __odDrawn?: unknown }).__odDrawn = { time, start: dr.start, pending: dr.pending, art: !!dr.art, tear: !!dr.tear, front: front?.r ?? null, open, wash, ink: !!dr.ink, reveal: drawn.look.reveal, wipe: drawn.look.wipe, size: dr.size };
          // The portal is drawn in 2D by the painter (its ragged cut, drawCutEdge), no GL lens.
          if (leave > 0.002) { g.save(); g.globalAlpha = leave; drawDrawnPaper(g, f.w, f.h, drawn.look, drawn.paper, fibres.current, dr.art?.render(dr.pending ? 0 : drawnClock(drawn.look, time - dr.start)), at, dr.size ?? undefined, win, wipe, front); g.restore(); }
          // 14:29: one line a second in the console under &perf=1: the step's clock, the tear's radius, the lines' and
          // the washes' share, the buildings read, the GL state, what the portal shows.
          if (PERF_PROBE && Math.floor(time) !== dr.loggedSec) {
            dr.loggedSec = Math.floor(time);
            const lk = drawn.look, tc0 = time - dr.start, ck = drawnClock(lk, tc0), pct = (x: number) => `${Math.round(Math.min(1, Math.max(0, x)) * 100)}%`;
            const lines = dr.pending || !dr.art ? '0%' : ck === Infinity ? '100%' : pct((ck - lk.delay) / Math.max(0.01, lk.inkTime));
            const washes = dr.pending || !dr.art ? '0%' : lk.wipe > 0 ? `${pct(wash)} (wave)` : ck === Infinity ? '100%' : pct((ck - lk.delay - washFrom(lk)) / Math.max(0.01, lk.washTime));
            const tearPx = dr.tear ? Math.round((Math.hypot(f.w, f.h) / 2) * 1.35 * open) : 0;
            let portal = '-';
            if (win && lk.window) { const dpr = Math.min(2, window.devicePixelRatio || 1); let hit = 0; const pap = paperRgb(drawn.paper); for (const [dx, dy] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]]) { const px = Math.round((f.x + win.x + dx * win.r) * dpr), py = Math.round((f.y + win.y + dy * win.r) * dpr); if (px < 0 || py < 0 || px >= el.width || py >= el.height) continue; const d = g.getImageData(px, py, 1, 1).data; if (Math.abs(d[0] - pap[0]) + Math.abs(d[1] - pap[1]) + Math.abs(d[2] - pap[2]) > 40) hit++; } portal = `${hit}/9 non-paper samples inside, r=${Math.round(win.r)}px, 1955 frame ${inner ? 'kept' : 'MISSING'}`; }
            console.info(`[od] step ${stepAt.current.step + 1} t=${tc0.toFixed(1)}s tear=${tearPx}px edge=${pct(open)} lines=${lines} washes=${washes} buildings=${dr.art ? dr.art.counts.buildings : 0} gl=${dr.art ? dr.art.glState : 'none'} kept=${[...dr.kept.keys()].join(',') || '-'} portal=${portal}`);
          }
        } else if (dr.look) { const d0 = drawnPropRef.current ?? drawnLastRef.current; if (dr.art && d0) drapeDrawn(d0, dr.look, dr.art, dr.size); const draped = dr.draped; dropDrawn(); dr.draped = draped; }
        // A step's watercolour (fx.watercolour) built up on the clip's clock, as the export draws it.
        if (cover !== 'bare') watercolour.current.draw(g, f.w, f.h, clip, time, L.reducedMotion, false, Math.min(2, window.devicePixelRatio || 1));
        // The cinema bands, as the export draws them under the cards.
        if (cardsLook?.letterbox && fm === '16x9') { const bar = (f.h - f.w / 2.35) / 2; g.fillStyle = '#000000'; g.fillRect(0, 0, f.w, bar); g.fillRect(0, f.h - bar, f.w, bar); }
        // A cover still: its card, and the frame's source line alone (nothing else of the clip's overlays). The
        // opening: the end card's globe over the map's, dissolving by the zoom, in motion (core/globe-opening.ts).
        if (openT !== null && L.end) L.end.draw(g, openT, 'fly', colors, dpr, L.map?.getZoom());
        if (cover === 'bare') { /* the map alone */ }
        else if (cover) { drawArtGlobe(g, f.w, f.h, { clip, time, still: true, cam, project: L.map ? (p) => projectShare(L.map!, p) : undefined, ink: colors.text }); if (L.coverNow?.line) { L.coverNow.draw(g, f.w, f.h, fm, L.coverNow.eyebrow, L.coverNow.line, bistroColors(colors, story), false, L.coverNow.dek); drawFrameSource(g, f.w, f.h, fm, { clip, time, cards: L.prep.cards, colors, lang, stepCards: L.stepCards }); } }
        else drawClipFrame(g, f.w, f.h, fm, { platform, story, clip, time, total, lang, colors, manifest, cards: L.prep.cards, asked, look: cardsLook, hud, globe: L.prep.globe, images: L.prep.images ?? undefined, imageHold, revealLook, night: nightVeilAt(nightVeil, places[story.place], clock), cam, clock, moving: !!clock && clock !== lastClock, exaggeration: L.exaggeration, recipe: L.prep.recipe, charts: L.charts, stepCards: L.stepCards, captions: caption === 'none', fade: !L.reducedMotion, burned: L.burned, showTimecode, weather: weather ? { snap: L.prep.snap, local: L.wxLocal } : null, countUp: !L.reducedMotion, grow: !L.reducedMotion, feature: L.map ? (layer, id) => featureProps(L.map!, layer, id) : undefined, project: L.map ? (p) => projectShare(L.map!, p) : undefined, projectPrism: L.map ? (p, hm) => projectPrism(L.map!, p, hm) : undefined, mapSize: L.map ? mapSizeOf(L.map) : undefined, cursor: clipCursor, boxes });
        cardBoxes = boxes;
        // With `verify=1`, the frame's drawn panels in the export's pixels, the format and the clock, read headless
        // (window.__odFrame)
        if (VERIFY) (window as unknown as { __odFrame?: unknown }).__odFrame = { fmt: fm, w: f.w, h: f.h, time, total, step: stepAt.current.step, cover: !!cover, squeezed: ((window as unknown as { __odSqueezed?: { text: string }[] }).__odSqueezed ?? []).splice(0), boxes: boxes.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })) };
        if (!cover) silhouette.current?.draw(g, f.w, f.h, fm, time, total, colors, { reduced: L.reducedMotion, captions: caption === 'none', rows: L.stepCards?.rows });
        if (dz && dissolves(clip, L.reducedMotion)) dz.end(g, el, L.map?.getContainer() ?? null, dk);
        if (PERF_PROBE) (window as unknown as { __odPictures?: unknown }).__odPictures = { step: stepAt.current.step, time, images: L.prep.images ? [...L.prep.images.entries()].map(([k, b]) => [k, b.width, b.height]) : null, imageHold: imageHold ?? null };
        if (clock && clock !== lastClock && (clockDue(sunClock.current, clock, performance.now() - sunAt.current) || time >= total - 0.05)) { sunClock.current = clock; sunAt.current = performance.now(); onClockRef.current?.(clock); }
        lastClock = clock;
      }
      } finally { g.restore(); }
    };
    raf = requestAnimationFrame(draw);
    // The time shown in the controls, a few times a second.
    const tick = window.setInterval(() => setNow(clipTime.current), 250);
    // The drawings' GL contexts let go with the loop.
    const wc = watercolour.current;
    return () => { cancelAnimationFrame(raf); window.clearInterval(tick); const m = live.current.map; if (m) shieldCards(m, null); dropDrawn(); wc.dispose(); dz?.release(); if (fovMap) fovMap.setVerticalFieldOfView(DEFAULT_FOV); setFloorsClip(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, clip, total, lang, manifest, asked.join(), cardsLook, hud, revealLook, nightVeil, showTimecode, !!weather]);

  const st = story.steps[step];
  return (
    <div className="clip-preview" role="region" aria-label={t.region} onClick={() => { wake.current(); hold.current(); }}>
      <canvas ref={canvas} aria-hidden="true" />
      <SplitSlider lang={lang} />
      {/* The video controls: never drawn in the clip; Space, the arrows and Escape do the same. */}
      {/* Under the clip's frame where the window has room, else at its top: never over the clip's foot (its text). */}
      <div ref={bar} className={`clip-controls${!still && (shown || held || finished) ? ' is-shown' : ''}`} role="group" aria-label={t.controls} onClick={(e) => e.stopPropagation()} onFocus={() => wake.current()}
        style={playBarRect(size.w, size.h, frame)}>
        {finished && <button type="button" className="clip-replay" onClick={() => stepTo.current(0)}>{t.replay}</button>}
        {!PUBLIC && <button type="button" aria-label={t.prev} onClick={() => stepTo.current(ending ? step : step - 1)} disabled={step === 0 && !ending}>⏮</button>}
        <button type="button" aria-label={held ? t.resume : t.hold} onClick={() => hold.current()}>{held ? '▶' : '⏸'}</button>
        {music.has && <button type="button" className="clip-mute" aria-label={music.muted ? t.unmute : t.mute} aria-pressed={music.muted} title={music.muted ? t.unmute : t.mute} onClick={music.toggle}>{music.muted ? '🔇' : '🔊'}</button>}
        {!PUBLIC && <button type="button" aria-label={t.next} onClick={() => stepTo.current(step + 1)} disabled={ending || step >= story.steps.length - (endSecs > 0 ? 0 : 1)}>⏭</button>}
        <div className="clip-progress" role="slider" tabIndex={0}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seekAt(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seekAt(e); }} aria-label={t.progress} aria-valuemin={1} aria-valuemax={story.steps.length + (endSecs > 0 ? 1 : 0)} aria-valuenow={ending ? story.steps.length + 1 : step + 1}
          aria-valuetext={ending ? `${t.ending}, ${mmss(now)}` : `${t.step} ${step + 1} ${t.of} ${story.steps.length}, ${mmss(now)}`}
          onKeyDown={(e) => { const k = { ArrowLeft: -1, ArrowRight: 1, Home: -step, End: story.steps.length - (endSecs > 0 ? 0 : 1) - step }[e.key]; if (k !== undefined) { e.preventDefault(); stepTo.current((ending ? story.steps.length : step) + k); } }}>
          <span className="clip-progress-fill" style={{ width: `${Math.min(100, (now / (total + endSecs)) * 100)}%` }} />
          {playMarks(story.steps, total, endSecs).map((m) => (
            <span key={m.step} aria-hidden="true" className={`clip-mark${m.ending ? ' is-ending' : ''}${(m.ending ? ending : m.step === step && !ending) ? ' is-current' : ''}`} style={{ left: `${m.at * 100}%` }} />
          ))}
        </div>
        <span className="clip-time mono" aria-hidden="true">{mmss(now)} / {mmss(total + endSecs)}</span>
        {/* The clip's format: what the export makes in each; the step and the clock go on through a switch. */}
        {!PUBLIC && <div className="clip-frame-switch" role="group" aria-label={t.frame}>
          {PLAY_FRAMES.map((f) => <button key={f} type="button" aria-pressed={fmt === f} className={fmt === f ? 'is-active' : ''} onClick={() => go(f, cutFor(f), lang)}>{f.replace('x', ':')}</button>)}
        </div>}
        {!PUBLIC && fmt === '16x9' && <div className="clip-frame-switch" role="group" aria-label={t.cut}>
          {([['full', i18nText(lang, 'export.whole')], ['x', 'X'], ['tiktok', 'Mastodon']] as const).map(([c, label]) => <button key={c} type="button" aria-pressed={cutNow === c} onClick={() => go('16x9', c, lang)}>{label}</button>)}
        </div>}
        <div className="clip-frame-switch" role="group" aria-label={t.langs}>
          {(['en', 'ro'] as Lang[]).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => go(fmt, cutNow ?? 'full', l)}>{l.toUpperCase()}</button>)}
        </div>
        {!PUBLIC && <span className="clip-time mono">{t.exportFrame} {frame.w}x{frame.h}</span>}
      </div>
      <button ref={button} type="button" className="visually-hidden" onClick={(e) => { e.stopPropagation(); onPause(); }}>{t.pause}</button>
      {/* The step's text, read as the tour moves on (the panels that show it are hidden). */}
      <p className="visually-hidden" aria-live="polite">{st ? `${t.step} ${step + 1} ${t.of} ${story.steps.length}: ${stepName(st, lang)}. ${fillNumbers(stepBody(st, lang), manifest, lang)}` : ''}</p>
    </div>
  );
}
