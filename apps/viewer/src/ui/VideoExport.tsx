// The video export of a story: the clip is made in the browser, frame by frame, from the story as a function of time
// (camera, clock, cards), so it is the same however slowly the machine renders. Each frame waits for its tiles, the
// series cards are drawn into it, and WebCodecs encodes it to H.264 in an MP4 (Mediabunny). The map is held still
// during the export; Cancel stops it; progress is announced.
import { secondInStep, setNodeClick, setNodeMarksShown } from '../map/node-click';
import { rasterPopup } from '../map/dom-pop-raster';
import { domPopElement } from '../map/dom-pop';
import { clipClicks, clipClicksOff, type ClipCursor } from '../map/clip-clicks';
let clipCursorNow: ClipCursor | null = null;
let clipClicksMap: import('maplibre-gl').Map | null = null;
import { setSound } from '../core/sound-clip';
import { setEnergy } from '../core/energy-clip';
import { setRiverClock } from '../core/river-pulses';
import { setSeasonPaint } from '../core/season-paint';
import { setTreeSeason } from '../core/tree-season-dance';
import { setSnowRamp } from '../core/snow-ramp';
import { setHistoryClock, setQuakeClock } from '../core/quake-pulses';
import { setWaveClock } from '../core/wave-fronts';
import { setFeltClock } from '../core/felt-sparks';
import { setQuizMap } from '../core/quiz-clip';
import { clipShows, staleWeather } from '../core/clip-shows';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Film, X } from 'lucide-react';
import type { MapExporter } from '../map/MapView';
import { places } from '../core/config';
import { nightVeilAt, type NightVeilLook } from '../core/night-veil';
import { dataUrl } from '@orizont3d/data/data';
import { loadLanes } from '../core/lane-store';
import { preloadTraffic } from '../map/three-layers/traffic';
import { loadRivers } from '../three/split-context';
import type { Manifest } from '@orizont3d/data/manifest';
import { modules } from '../core/modules';
import { gateClip } from '../core/licence/outputs';
import { outputProfileOf, withheldLines } from '@orizont3d/core/licence/output-gate';
import { PROFILE } from '../core/profile';
import { WithheldNote } from './WithheldNote';
import { shareNote, sourceNotices } from '../core/share-note';
import { defaultClipCards, type CardKind, type Format } from '../core/series-cards';
import type { Story, StoryStep } from '../core/stories';
import { endingSwitchesTheme, endingTheme, endsOnCut, hasEnding } from '../core/story-ending';
import type { Lang } from '../core/types';
import { drawStack } from './draw-stack';
import { setClipState } from './clip-state';
import { drawDuotoneLook, drawGradeLook, drawMapFrame, prepareFrameLook } from './frame-look';
import { cuesOf, toSrt, toVtt } from '../core/subtitles';
import { captionNow, type Caption } from '../core/clip-caption';
import { exportNow, exportNowKey, type ExportNow } from '../core/export-now';
import { ExportNowLine } from './ExportNow';
import { withFormatCams } from '../core/format-cams';
import { cameraAt, clipBitrate, clipStory, clockAt, cutFor, estimateSeconds, EXPORT_SIZE, EXPORT_SIZE_BIG, FPS, PLATFORM, totalSeconds, type Platform } from '../core/video-timeline';
import type { RevealLook } from '../core/reveal';
import type { TiltShiftLook } from '../core/tilt-shift';
import { canFilter } from './tilt-shift-draw';
import type { DuotoneLook } from '../core/duotone';
import { drawTear, fibreTile } from './torn-paper-draw';
import { DrawnReveal } from './drawn-reveal-gl';
import { drawDrawnPaper } from './drawn-paper-draw';
import { lensOpen } from '../core/lens';
import { drawStyleLabel, drawTransition, TRANSITION_S } from './style-transition';
import { timeScene, type DrawnInput, type DrawnLook, drawnLeave, windowRevealAt, revealFront, drawnClock, flyOutDissolve, followMatrix } from '../core/drawn-reveal';
import { tearFrom, tearOpen, tearProgress, tearSpan, washProgress } from '../core/torn-paper';
import { DRAWN, drawnBackfill } from '../core/drawn-reveal';
import type { GradeLook } from '../core/grade';
import { GradePass } from './grade-gl';
import { drawMiniTrack, drawTravelChip, readCardColors, type CardsLook } from './draw-cards';
import { clipCards, clipRecipe, clipYear, drawClipFrame, drawClipLine, loadBrand, prepareCharts, prepareClipEnd, speaksShort, stepAtTime } from './clip-overlay';
import { shieldCards, type Box } from '../map/clip-declutter';
import { endProgress } from '../core/export-progress';
import { setCountryBorder } from '../map/country-border';
import { flyOutLook, restoreFlyOut, setFlyOutGrounded, setFlyOutLabels, spaceAtmosphere } from '../map/fly-out-look';
import { descentAt, descentOf } from '../core/descent-fade';
import { OPENING, openingEndT, openingSeconds, openingSlope, opensOnGlobe } from '../core/globe-opening';
import { closeupDrawer } from './clip-overlay/closeup';
import { setReliefPolicy } from './clip-overlay/relief-gl';
import { endingEaseOf } from '../core/ending';
import { drawsBorder } from '../core/country-border';
import { cardsBare, prepareStepCards } from './clip-card';
import { textInOfLink } from './text-focus';
import { dissolveAt, dissolves, withLinkEntries } from '../core/step-entry';
import { withLinkLens } from '../core/step-fov';
import { withDataDelay } from '../core/data-delay';
import { setFloorsClip } from '../core/floor-explode';
import { DEFAULT_FOV } from '../core/plan';
import { clipColors } from './clip-theme';
import { ensureBistroFonts } from './clip-overlay/bistro';
import { ensureGlobeFonts } from './clip-overlay/snowglobe-card';
import { chipText, unitAt } from '../core/travel-chip';
import { bikeAttitude, POV } from '../core/bike';
import type { FeatureCollection } from 'geojson';
import { loadWeatherSnapshot } from './use-weather';
import { extractedLocalOf } from '../core/time';
import { setFollowedCar } from '../core/follow';
import { setTrafficClock } from '../core/traffic-source';
import { pushRideBike } from '../map/ride-bike';
import { applyZoneMask } from '../map/zone-draw';
import { setMorph } from '@orizont3d/core/schematic-morph';
import { licencePreview } from '../core/load-content';
import { setRise } from '../core/contour-rise';
import { setMotionField } from '../core/motion-kit/at';
import { portalAt } from '../core/portal';
import { exportMayStart } from '../core/live-snapshot';
import { setSatellite } from '../core/satellite-epochs';
import { setFloresti } from '../core/floresti-look';
import { setCensusWipe } from '../core/census-wipe';
import { prepareAskClip, setAsk } from '../core/ask-clip';
import { placeFile } from './place-card-data';
import { setFlyingCars } from '../core/flying-cars';
import { setFocus } from '../core/line-focus';
import { setRibbon } from '../core/ribbon-draw';
import { setTreeOrder } from '../core/tree-order';
import { setHectareRise } from '../core/hectare-rise';
import { setDensity } from '../core/density-relief';
import { setHexBoardClock } from '../core/hex-board';
import { setTasteRise } from '../core/taste-rise';
import { setTasteReliefClock } from '../core/taste-relief';
import { setDishClock } from '../core/dish-morph';
import { setSoundRelief } from '../core/sound-relief';
import { setSolarPanels } from '../core/solar-panels';
import { setViewshedReveal } from '../core/viewshed-reveal';
import { setOfficialFloodClock } from '../core/official-flood';
import { setSightScan } from '../core/sight-scan';
import { thumbFrameOf } from '../core/video-timeline/thumb-frame-of';
import { setGrow } from '../core/view-mode';
import { attitude, CHASE, chaseCamera, recordingSeconds, stateAt, toLngLat, trailFrom, type Recording } from '../core/drive';
import { driveMap } from '../map/drive-handle';
import { raceClip } from '../core/race-clip';
import { parseRecording } from '../core/drive-file';
import { drawRaceHud } from './draw-race';
import { setExportTime } from '../core/anim-clock';
import { meanWeight, SHUTTER_DEGREES, SUBFRAMES, subFrameTimes } from '../core/motion-blur';
import { HUD, wantsMiniGlobe, type HudLook } from '../core/hud';
import { miniGlobe } from './mini-globe-draw';
import { mapGlobeInset } from './globe-inset';
import { clipImages, settleFilms } from './clip-images';
import { dropArtGlobe, prepareArtGlobe } from './clip-overlay/art-globe-draw';
import { prepareEndTitles, wantsEndTitles } from './clip-overlay/end-title-draw';
import { resolveTheme } from '../core/config';
import { drawSplitChrome, drawSplitRaw } from './split-draw';
import { drawPhoneFrame } from './phone-frame-draw';
import { drawAscii } from './ascii-draw';
import { useDialog } from './use-dialog';
import { beforeYearOf } from '../core/split';
import { withTimeout } from '../core/with-timeout';
import { WatercolourClip } from './watercolour-clip';
import { decisionNotesOf } from '../core/decision-notes';
import { handFont } from './clip-overlay/decision-notes-draw';
import { prepareSilhouetteCard } from './end-silhouette-draw';

import { text as i18nText, catalogPair } from '../i18n';
import { codeOf, seenOfThrown } from '../core/error-code';
import { reportError } from '../core/errors';
interface Props {
  /** The sky is the real one (fx.clouds.source 'real'): its source goes into the credits and the cartouche. */
  realClouds?: boolean;
  fxSources?: import('../core/fx-sources').FxSource[];
  /** Duotone over the map, the same as the live filter. */
  duotone?: DuotoneLook;
  /** Torn paper over the map, torn open on the clip's clock. */
  tear?: { look: import('../core/torn-paper').TearLook; paper: string };
  /** The drawn paper: its look, its paper and the view read as its input. */
  drawn?: { look: DrawnLook; paper: string; input: (look?: DrawnLook) => DrawnInput | null; /** The window's circle on the map's screen: the one given (the portal's, on the clip's clock) or the sheet window's. */ window?: (at?: { lng: number; lat: number; radius: number } | null) => { x: number; y: number; r: number } | null; /** Whether the sources the look draws from have their tiles for this view (today's buildings at the map's zoom). */ ready?: (look?: DrawnLook) => boolean; /** The map's projection (container px) and zoom, for a drawing that follows the map on the zoom-out. */ project?: (ll: [number, number]) => [number, number] | null; unproject?: (p: [number, number]) => [number, number] | null; zoom?: () => number; /** Add every source the story's drawn steps read, when the clip starts. */ preload?: (looks: Record<string, unknown>[]) => void; /** The finished drawing laid on the ground between the frame's corners (map/drawn-sheet.ts), and taken off. */ drape?: (canvas: HTMLCanvasElement, corners: [[number, number], [number, number], [number, number], [number, number]]) => void; undrape?: () => void };
  /** The frame's time in the corner of the clip (N4; fx.timecode.enabled). */
  showTimecode?: boolean;
  /** The cards' look (fx.cards): title style, hook seconds, clock size, the cartouche's fields and "drawn by". */
  cardsLook?: CardsLook;
  /** Viewfinder corners and the mini-globe. */
  hud?: HudLook;
  /** The real weather card in frame (the weather widget is on), with the snapshot's extraction time. */
  /** The terrain's effective vertical exaggeration (module x tune), for the cartouche. */
  exaggeration?: number;
  weather?: { extracted?: string | null };
  /** The reveal's look (fx.reveal): the counter's pace and size, for a story that runs through the years (M3). */
  revealLook?: RevealLook;
  /** The night veil over the frame, by the Sun at the clip's clock (core/night-veil.ts). */
  nightVeil?: NightVeilLook;
  /** Tilt-shift on the frames; drawn only when enabled. */
  tiltShift?: TiltShiftLook;
  /** Vignette, grain and grade on the frames; drawn only when something is set. */
  grade?: GradeLook;
  story: Story;
  manifest: Manifest | null;
  exporter: { current: MapExporter | null };
  lang: Lang;
  onClose: () => void;
  /** Switch the map to a step's place, theme, layers and look (a tour across places; the clip's own step, so a cut's
   *  steps are the ones applied); resolves once applied. */
  applyStep?: (step: StoryStep) => Promise<void>;
  /** Start by itself with these settings, and download when done (the batch script that pre-renders the clips). */
  auto?: { format: Format; cards: CardKind[]; platform?: Platform; /** The link named a format with the cut (`cut=tiktok&export=16x9`, the short Mastodon clip): the cut's sequence in that frame. */ formatGiven?: boolean; filmGrade?: boolean; /** The 16:9 clip at 2560 x 1440 instead of 1920 x 1080, the 9:16 at 1440 x 2560. */ big?: boolean; /** The animatic: half size, the shot number and the time burned in. */ animatic?: boolean; /** The step's words in the clip: false is the clean variant (no card, no subtitle); `card=subtitle` in the link keeps the old burned subtitle. */ subtitles?: boolean; /** Motion blur: 8 sub-frames per frame (the link's `blur=1`); the batch script keeps it off unless asked. */ motionBlur?: boolean };
  /** A recorded drive: the clip follows the vehicle instead of the story's camera, frame-exact from the recording. */
  drive?: Recording;
  /** The finished frame inside a drawn phone on a gradient. */
  phoneFrame?: import('../core/phone-frame').PhoneFrameLook;
  /** The frame as letters. */
  ascii?: import('../core/ascii').AsciiLook;
}

const T = catalogPair('videoExport');
const KINDS: CardKind[] = ['title', 'number', 'compare', 'fact', 'panel', 'cartouche', 'clock', 'hook', 'credit', 'stamp', 'conclusion'];

/** The big sizes: the 16:9 and the 9:16 at 1440p (core/video-timeline/cut-story.ts EXPORT_SIZE_BIG). */
const BIG = EXPORT_SIZE_BIG;

/** The frames of an export's time range (`from`, `to` in seconds of the clip, either missing: the clip's end or start),
 *  or null when no range is asked; clamped to the clip, at least one frame. */
/** How long an export waits for a step to be set. The export draws its own frames, so the wait never shows in the
 *  clip. */
const STEP_SET_SECONDS = 180;

export function rangeOf(q: URLSearchParams, total: number, fps: number): [number, number] | null {
  const from = Number(q.get('from')), to = Number(q.get('to'));
  if (!q.has('from') && !q.has('to')) return null;
  const f0 = Math.max(0, Math.min(total - 1, q.has('from') && Number.isFinite(from) ? Math.round(from * fps) : 0));
  const f1 = Math.max(f0 + 1, Math.min(total, q.has('to') && Number.isFinite(to) ? Math.round(to * fps) : total));
  return [f0, f1];
}
/** Every frame of the export: the clip's, then the ending's whole (`endN`: the fly-out, the cross-fade and the hold),
 *  or the fly-out alone without an end card. A time range is clamped to this. */
export const allFrames = (frames: number, flyN: number, endN: number | null) => frames + (endN ?? flyN);

/** Seconds the export gives the end card's preparation (its globe still) before it fails the clip. */
const END_PREP_S = 45;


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

export function VideoExport({ story, manifest, exporter, lang, onClose, auto, applyStep, drive, showTimecode = true, cardsLook, revealLook, nightVeil, tiltShift, grade, hud, realClouds, fxSources, tear, drawn, duotone , phoneFrame, ascii, weather, exaggeration }: Props) {
  const t = T[lang];
  // In the public build a stopped export says so calmly, with the reference code (core/error-code.ts); the
  // reason itself goes only to the console and the error report, as everywhere else in the app.
  const stoppedBy = (e: unknown) => {
    if (import.meta.env.VITE_PUBLIC !== '1') return `${t.failed}: ${e instanceof Error ? e.message : String(e)}`;
    const seen = seenOfThrown(e), code = codeOf(seen);
    console.error(`Code ${code}: export stopped: ${seen.message}`);
    reportError(seen);
    return `${t.failed}. ${i18nText(lang, 'notices.code', { code })}`;
  };
  const [format, setFormat] = useState<Format>(auto?.platform && auto.platform !== 'full' && !auto.formatGiven ? PLATFORM[auto.platform].format : auto?.format ?? '1x1');
  const [platform, setPlatform] = useState<Platform>(auto?.platform ?? 'full');
  // 2560 x 1440 for the 16:9 clip, 1440 x 2560 for the 9:16; 4:5 and 1:1 keep theirs.
  const [big, setBig] = useState(!!auto?.big);
  // The steps change the modules (and so the relief) during the export: the loop reads the latest.
  const exaggerationNow = useRef(exaggeration);
  exaggerationNow.current = exaggeration;
  // The step's own card in every format (the default), the old burned subtitle of the 16:9 clip, or nothing (clean).
  const [caption, setCaption] = useState<Caption>(() => (auto?.subtitles === false ? 'none' : captionNow()));
  const sizeOf = (f: Format): [number, number] => (auto?.animatic ? [EXPORT_SIZE[f][0] / 2, EXPORT_SIZE[f][1] / 2] : big && BIG[f] ? BIG[f]! : EXPORT_SIZE[f]);
  // The clip: the whole story, or its cut for the platform chosen. `entry=dissolve` in the link dissolves the jumps
  // between views that do not touch (core/step-entry.ts). `lens=2:tele` in the link gives a step a lens
  // (core/step-fov.ts).
  const clipFrom = useMemo(() => withLinkLens(withLinkEntries(story, window.location?.search ?? ''), window.location?.search ?? ''), [story]);
  // A step's own camera for the format exported (fx.camFor, core/format-cams.ts)
  const clip0 = withFormatCams(platform === 'full' ? clipStory(clipFrom) : cutFor(clipFrom, platform), format);
  // The data a second after the landing, where the story asks.
  const clip = clip0.clip?.dataDelay ? withDataDelay(clip0) : clip0;
  // The layer legend is on by default for Manhattan's clips.
  const [asked, setAsked] = useState<CardKind[]>(auto?.cards ?? defaultClipCards(story));
  // Item 9: the film grade on the GPU, export only and off by default, so a clip matches the live map unless asked.
  const [filmGrade, setFilmGrade] = useState(!!auto?.filmGrade);
  // Motion blur at export: 8 sub-frames per output frame, the clock stepped inside a 180 degree shutter; on in the dialog, off in a batch run unless asked.
  const [motionBlur, setMotionBlur] = useState(auto ? !!auto.motionBlur : true);
  const [progress, setProgress] = useState<{ frame: number; total: number; left?: number; end?: { frame: number; total: number } } | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; view?: string; subs?: { vtt: string; srt: string; vttName: string; srtName: string }; thumb?: { url: string; name: string } } | null>(null);
  const [error, setErrorState] = useState<string | null>(null);
  // In a batch run, the dialog's error also goes to the console, so the script reports why the export did not start
  // instead of a silent stall.
  const setError = (e: string | null) => { if (auto && e) console.error(`export: error: ${e}`); setErrorState(e); };
  const [note, setNote] = useState<string | null>(null);
  const cancel = useRef(false);
  // The place and step being exported, in the DOM above the canvas, from the clip's own cues (as the .srt).
  const placeLabel = (id: string) => places[id]?.name[lang] ?? id;
  const [now, setNow] = useState<ExportNow | null>(null);
  // The looks that change with a step's preset: read fresh every frame, not from the clip's start.
  const live = useRef({ tear, drawn, duotone });
  live.current = { tear, drawn, duotone };
  const preview = useRef<HTMLCanvasElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const running = progress !== null && !result && !error;
  // Focus set once when the dialog opens and given back when it closes, Tab kept inside; Escape closes it unless a
  // clip is being made.
  useDialog(closeBtn, () => { if (!running) onClose(); });
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  // The batch script: start once the map has drawn its first view and the manifest is in.
  const started = useRef(false);
  useEffect(() => {
    if (!auto || started.current || !manifest) return;
    // F6: a story with a recorded snapshot waits for that file to settle one tick before frame 0 (core/live-snapshot.ts).
    let settled = false;
    const go = () => {
      const ds = document.documentElement.dataset;
      if (!started.current && exportMayStart(ds.mapIdle, ds.liveSnapshot, settled)) { started.current = true; void run(); return; }
      settled = ds.liveSnapshot === 'ready' || ds.liveSnapshot === 'missing';
    };
    const timer = window.setInterval(go, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, manifest]);

  // C10b: the one license gate over every step's layers and the effects' sources (path `video`): a clip that would
  // carry a withheld source (level D on the public profiles; B on a commercial build) is not exported, and the dialog
  // says which source and why (WithheldNote), before the start. 'illustrative' marks a drawing (the theme's clouds),
  // not data, so it has no license to gate; it still shows among the clip's sources.
  const clipGate = gateClip(story, places, modules, outputProfileOf(PROFILE), (fxSources ?? []).map((f) => f.credit).filter((c) => !!c && c !== 'illustrative'));   // an empty credit has no license either
  const gateStop = () => { if (clipGate.ok) return false; if (auto) console.error(`export: gate withheld ${JSON.stringify(clipGate).slice(0, 600)} fx=${JSON.stringify((fxSources ?? []).map((f) => [f.key, f.credit]))}`); setError(withheldLines(clipGate, lang).join(' ')); return true; };
  // The looks of the clip as one picture, 4 x 4 cells of the same place, the tilt growing from cell to cell (a flat
  // map first, the oblique city last); each cell with its look's paper / duotone and its label. PNG.
  const labelled = clip.steps.map((s, i) => ({ s, i })).filter((x) => x.s.label).slice(0, 16);
  const runGrid = async () => {
    const ex = exporter.current;
    if (!ex || !applyStep || !labelled.length) return;
    if (gateStop()) return;
    let nrGrid: { label: (c: OffscreenCanvasRenderingContext2D, cw: number, ch: number) => void; save: (file: string) => unknown } | null = null;
    if (import.meta.env.VITE_PUBLIC !== '1') {
      const nr = (await import('../core/no-rules-output')).clipOutput('image');
      if (nr?.stop) { setError(nr.stop); return; }
      nrGrid = nr;
    }
    setError(null); setResult(null);
    // A square grid when the count is a square (2 x 2 lights, 3 x 3 themes), four across otherwise.
    const sq = Math.sqrt(labelled.length), cols = Number.isInteger(sq) && sq > 1 ? sq : 4, rows = Math.ceil(labelled.length / cols), cw = 640, ch = 360, gap = 6;
    const out = new OffscreenCanvas(cols * cw + (cols + 1) * gap, rows * ch + (rows + 1) * gap);
    const go = out.getContext('2d')!;
    go.fillStyle = '#111317'; go.fillRect(0, 0, out.width, out.height);
    const cell = new OffscreenCanvas(cw, ch);
    const cg = cell.getContext('2d')!;
    const colors = clipColors(readCardColors());
    const pitchTo = Math.max(...clip.steps.map((s) => s.cam[4]));
    setProgress({ frame: 0, total: labelled.length });
    try {
      await ex.begin(cw, ch);
      for (let c = 0; c < labelled.length; c++) {
        if (cancel.current) break;
        const { s } = labelled[c];
        await applyStep(s);
        const pitch = labelled.length > 1 ? (pitchTo * c) / (labelled.length - 1) : s.cam[4];
        await ex.frame([s.cam[0], s.cam[1], s.cam[2], s.cam[3], pitch], clip.t, (map) => { cg.globalAlpha = 1; cg.drawImage(map, 0, 0, cw, ch); });
        const { tear, drawn, duotone } = live.current;
        drawDuotoneLook(cg, cw, ch, duotone);
        if (drawn) {
          const input = drawn.input();
          const art = input ? new DrawnReveal(timeScene(input, input.w * drawn.look.cx, input.h * drawn.look.cy, drawn.look), drawn.look, cw / Math.max(1, input.w)) : null;
          const wn = drawn.look.window && input ? drawn.window?.() : null, k = input ? cw / Math.max(1, input.w) : 1;
          drawDrawnPaper(cg, cw, ch, drawn.look, drawn.paper, fibreTile(256, 7), art?.render(Infinity), null, undefined, wn ? { x: wn.x * k, y: wn.y * k, r: wn.r * k, reveal: windowRevealAt(drawn.look, Infinity) } : null);
          art?.dispose();
        }
        if (tear) drawTear(cg, cw, ch, tear.look, 0.55, tear.paper, fibreTile(256, tear.look.seed));
        drawStyleLabel(cg, cw, ch, '16x9', s.label!.name[lang], s.label!.technique, 1, colors.mono, colors.ui, 2.4);
        go.drawImage(cell, gap + (c % cols) * (cw + gap), gap + Math.floor(c / cols) * (ch + gap));
        setProgress({ frame: c + 1, total: labelled.length });
      }
      if (!cancel.current) {
        if (import.meta.env.VITE_PUBLIC !== '1') nrGrid?.label(go, out.width, out.height);
        const blob = await out.convertToBlob({ type: 'image/png' });
        setResult({ url: URL.createObjectURL(blob), name: `ziua-${String(story.day).padStart(2, '0')}-${story.id}-grila-${cols}x${rows}.png` });
        if (import.meta.env.VITE_PUBLIC !== '1') nrGrid?.save(`ziua-${String(story.day).padStart(2, '0')}-${story.id}-grila-${cols}x${rows}.png`);
      } else setProgress(null);
    } catch (e) {
      setError(stoppedBy(e));
    } finally {
      ex.end();
    }
  };

  const run = async () => {
    const ex = exporter.current;
    const canvas = preview.current;
    if (!ex || !canvas) { if (auto) console.error(`export: error: no ${!ex ? 'exporter' : 'canvas'}`); return; }
    // A page that previews the steps on an unconfirmed licence never exports them.
    if (licencePreview()) { setError(t.preview); return; }
    // The data the street and the split build from, loaded BEFORE the first frame (the layers share these caches, so
    // their first build already has them): the lane store of every step that names one and the rivers of the split.
    // Without it the first frames drew the tiles' roads, then everything was built again.
    {
      const lanes = new Set<string>();
      for (const st of clip.steps) { const fx = st.fx as { streetSurface?: { lanes?: string }; cars?: { lanes?: string }; trafficScenario?: { split?: unknown } } | undefined; for (const u of [fx?.streetSurface?.lanes, fx?.cars?.lanes]) if (u) lanes.add(u); }
      const split = clip.steps.some((st) => !!(st.fx as { trafficScenario?: { split?: unknown } } | undefined)?.trafficScenario?.split);
      await Promise.all([...[...lanes].map((u) => loadLanes(dataUrl(u))), ...(split ? [loadRivers(dataUrl('data/cluj-napoca/traffic/rivers.json'))] : []), ...(places[clip.place] ? [preloadTraffic(clip.steps, places[clip.place])] : [])]);
    }
    if (gateStop()) return;
    let nrLabel: ((c: CanvasRenderingContext2D, cw: number, ch: number) => void) | null = null, nrSave: ((clipName: string) => unknown) | null = null, nrTags: { comment: string; description: string } | null = null;
    if (import.meta.env.VITE_PUBLIC !== '1') {
      const nr = (await import('../core/no-rules-output')).clipOutput();
      if (nr?.stop) { setError(nr.stop); if (auto) { console.error(`export: ${nr.stop}`); document.documentElement.dataset.exportDone = 'error'; } return; }
      if (nr) { nrLabel = nr.label; nrSave = nr.save; nrTags = nr.tags; }
    }
    const mb = await import('mediabunny');
    const [w, h] = sizeOf(format);
    // The split 9:16 draws the map as a 16:9 band, so the map itself is rendered at 16:9.
    const stack = format === '9x16' && !drive && cardsLook?.stack?.enabled ? cardsLook.stack : null;
    const [mw, mh] = stack ? (big ? BIG['16x9']! : EXPORT_SIZE['16x9']) : [w, h];
    // H.264 in MP4 where the browser has it; VP9 in WebM otherwise (a browser without proprietary codecs).
    const avc = await mb.canEncodeVideo('avc', { width: w, height: h });
    if (!avc && !(await mb.canEncodeVideo('vp9', { width: w, height: h }))) { setError(t.noCodec); return; }
    cancel.current = false;
    setError(null); setResult(null);
    const cards = await clipCards(story, manifest, lang, asked, { drawnBy: cardsLook?.drawnBy, realClouds, fxSources, paint: ex.paint });
    const colors = clipColors(readCardColors());
    const recipe = await clipRecipe(story, clip, asked, lang);
    // A self-hosted display face is fetched only when used: load it before the first frame draws it.
    if (colors.display && colors.display !== colors.ui) await document.fonts.load(`600 48px ${colors.display}`).catch(() => []);
    // A self-hosted UI / mono face (Gelasio) is loaded too, both weights, with the Romanian letters
    await Promise.all([colors.ui, colors.mono].filter((f) => /Gelasio/.test(f)).flatMap((f) => [document.fonts.load(`400 48px ${f}`, 'Aa0ăâîșț·'), document.fonts.load(`600 48px ${f}`, 'Aa0ăâîșț·')])).catch(() => []);
    await ensureBistroFonts(story);
    await ensureGlobeFonts(story);   // The snow globe card's faces (clip.cardStyle)
    // The hand of the decision notes, loaded before the first frame writes with it
    if (clip.steps.some((st) => decisionNotesOf(st.fx))) await document.fonts.load(handFont(48, colors.ui)).catch(() => []);
    await document.fonts.ready;
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d')!;
    const output = new mb.Output({ format: avc ? new mb.Mp4OutputFormat() : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    // The same provenance inside the file (its comment and description tags), beside the provenance.json
    if (import.meta.env.VITE_PUBLIC !== '1' && nrTags) output.setMetadataTags(nrTags);
    // A fixed high bitrate (core/video-timeline.ts clipBitrate), constant, so a moving view gets the bits it needs
    // (the encoder still spends less on a view with little in it).
    const source = new mb.CanvasSource(canvas, { codec: avc ? 'avc' : 'vp9', quality: new mb.Quality({ bitrate: clipBitrate(w, h), bitrateMode: 'constant' }) });
    output.addVideoTrack(source, { frameRate: FPS });
    // A challenge's drive (its recording carries the finish) is ramped to the hero shot's length (`raceS` in the link,
    // 8 s by default) with the real stopwatch, km and held keys; any other drive plays at the recorded pace.
    const raceS = Number(new URLSearchParams(window.location?.search ?? '').get('raceS')) || 8;
    const rc = drive ? raceClip(drive, raceS) : null;
    const recAt = (c: number) => (rc ? rc.recordingAt(c) : c);
    const total = rc ? rc.seconds : drive ? recordingSeconds(drive) : totalSeconds(clip);
    // A story step that plays a recorded challenge (`fx.driveRecording.src`, a drive saved from the panel): over that
    // step the clip follows the car with the chase camera, ramped to the step's length, with the real stopwatch, km
    // and keys; the rest of the story as usual. No file (or a wrong one): the step stays the map.
    const embed = !drive ? await (async () => {
      let at = 0;
      for (const st of clip.steps) {
        const src = (st.fx as { driveRecording?: { src?: string } } | undefined)?.driveRecording?.src;
        if (src) {
          const text = await fetch(dataUrl(src)).then((r) => (r.ok ? r.text() : null)).catch(() => null);
          const rec = text ? parseRecording(text) : null;
          const race = rec ? raceClip(rec, st.duration) : null;
          return rec && race ? { rec, rc: race, start: at, end: at + st.duration } : null;
        }
        at += st.duration;
      }
      return null;
    })() : null;
    const embedAt = (t: number) => (embed && t >= embed.start && t < embed.end ? embed : null);
    let embedShown = false;
    const frames = Math.round(total * FPS);
    setProgress({ frame: 0, total: frames });
    const t0 = performance.now();
    let drawnArt: DrawnReveal | null = null;
    let gradePass: GradePass | null = null;
    // The drawings kept for a later look's window (and whether one is kept), declared before the try: the finally lets them go.
    const drawnKept = new Map<string, DrawnReveal>(), drawnKeptFrames = new Map<string, HTMLCanvasElement>();
    const keptArt = (a: DrawnReveal | null) => !!a && [...drawnKept.values()].includes(a);
    // The frame's corners on the ground at the bake; the finished drawing draped on the map when its look ends
    // (undraped in the finally).
    let drawnCorners: [[number, number], [number, number], [number, number], [number, number]] | null = null, drawnDraped = false;
    // The map whose field of view the clip's lenses set (given back to MapLibre's own in the finally).
    let fovMap: import('maplibre-gl').Map | null = null;
    // The close-up under the map's last zoom (its renderer let go in the finally).
    let closeup: ReturnType<typeof closeupDrawer> = null;
    try {
      setReliefPolicy('export');
      await ex.begin(mw, mh);
      await output.start();
      // While the camera and the clock hold, the map frame is the same: it is kept and only the cards are redrawn
      // (most of a story is held views, so most frames skip the wait for the map).
      const still = new OffscreenCanvas(mw, mh);
      const sg = still.getContext('2d')!;
      // Tilt-shift: a scratch canvas for the blurred copy; a browser without canvas filters exports the frame as is.
      // The tilt-shift's scratch, the grain, the film grade's GPU pass (ui/frame-look.ts, shared with the short).
      const look = prepareFrameLook(w, h, { tiltShift, grade, filmGrade });
      const { tilt, grain, overlay } = look;
      if (tilt && !canFilter(g)) setNote(t.noFilter);
      gradePass = look.gradePass;
      if (filmGrade && !gradePass) setNote(t.noGl);
      const fibreTiles = new Map<number, OffscreenCanvas>();
      const fibresOf = (seed: number) => { let f = fibreTiles.get(seed); if (!f) { f = fibreTile(256, seed); fibreTiles.set(seed, f); } return f; };
      // The last frame of the look (map and its paper / duotone), kept for the next step's transition.
      const lastStyled = new OffscreenCanvas(w, h), prevStyled = new OffscreenCanvas(w, h);
      // The last composed frame, kept while a clip has steps that dissolve in (core/step-entry.ts).
      const heldFrame = !drive && dissolves(clip) ? new OffscreenCanvas(w, h) : null;
      // Every step's chart in the clip, the app's own chart as an image (ui/chart-image.ts); the trees' mapped-by-year
      // chart once per cursor position, its cursor following the lighting of the trees.
      const charts = await prepareCharts(clip, manifest, lang, w, h, format);
      // The clip's answer is the query service's recorded one, on this manifest's data; none, or another data
      // version, or other counts: no export (never stale numbers).
      const askReady = await prepareAskClip(clip, manifest, lang, (p) => placeFile(p));
      if (!askReady.ok) throw new Error(askReady.error);
      await loadBrand();
      // The step's own card (the app's story card: title, text in full, key line, "n / m"), set once for this frame size; the
      // other cards and the chart keep to the room it leaves. The split 9:16 has its own words, a drive has none.
      // Without step text (the clean variant, the burned subtitle) the steps' charts still have their card, alone.
      const stepCards = !drive && !stack && (caption === 'card' || clip.steps.some((st) => st.chart)) ? prepareStepCards(g, clip, manifest, lang, w, h, format, colors, { bare: cardsBare(caption, clip), captions: caption === 'none', textIn: textInOfLink(window.location?.search ?? '') }) : null;
      // The ending after every day's clip, on the timings it shares with Play: the fly-out to the globe is drawn by
      // this loop as more map frames, on the export's clock; then the end card fades in over the map's last frame and
      // holds. The split 9:16 (its map a band) cuts to it. At most END_PREP_S s (its globe is a WebGL scene of its
      // own): past that the clip fails, saying so, instead of waiting at frame 0.
      const end = !drive && hasEnding(story) && !wantsEndTitles(clip) ? await withTimeout(prepareClipEnd(clip, manifest, w, h, format, lang, 1, caption === 'none').catch(() => null), END_PREP_S, 'the end card (its globe scene) was not ready') : null;
      // The export's milestones in the console (scripts/clips.mjs prints the "export:" lines).
      if (auto) console.info(`export: the end card ${end ? 'ready' : 'left out'}`);
      // The cut's own ending (cutClips.<cut>.ending, merged into the cut's clip by cutFor) decides as the story's does
      const endMode = stack || endsOnCut(story) || endsOnCut(clip) ? 'cut' as const : 'fly' as const;
      // The close-up scene ready before the first frame (a story without one: null)
      closeup = stack || drive ? null : closeupDrawer(clip);
      if (closeup) await closeup.ready();
      // The opening is the ending played backwards: from the end card's globe at the landing, the fly-out reversed to
      // the first step's view, the end card's globe dissolving into the map's by the zoom (in motion); the stars
      // behind the map's globe while the clip is on the globe projection.
      const opening = !!end && !stack && !drive && endMode === 'fly' && opensOnGlobe(story);
      // A clip that asks (`clip.descent`) keeps the star sky behind the map's globe on its globe steps; the stars and
      // a thin atmosphere on the limb leave by the zoom, as Play shows them.
      const descent = !!end && !stack && !drive ? descentOf(story) : null;
      const openHidden = new Map<string, string>();
      let openLook = false;
      const firstCam = clip.steps[0]?.cam as [number, number, number, number, number] | undefined;
      const openEase = endingEaseOf(story), openOs = openingSeconds();
      const openSlope = opening && end && firstCam ? openingSlope((cameraAt(clip, openOs + 0.1)[2] - cameraAt(clip, openOs)[2]) / 0.1, end.fly(firstCam, end.flyFor('fly'), mh).cam[2], firstCam[2]) : 0;
      const openT = (ts: number) => (opening && end ? openingEndT(ts, end.flyFor('fly'), openEase, openSlope) : null);
      const endAt = frames / FPS;
      const flyN = end ? Math.round(end.flyFor(endMode) * FPS) : 0;
      const allN = allFrames(frames, flyN, end ? Math.round(end.seconds(endMode) * FPS) : null);
      setProgress({ frame: 0, total: frames + flyN });
      const lastCam = cameraAt(clip, total - 0.001);
      const bare = flyN ? new OffscreenCanvas(w, h) : null;
      // The clip's last short line over the fly-out and the cross-fade (core/short-lines.ts).
      const lineRides = !!end && endMode === 'fly' && speaksShort({ story, stepCards });
      // The end card on the terrain's silhouette, over the last seconds of the last step and gone before the fly-out
      // (core/end-silhouette.ts); only a story that asks for it (card.silhouette).
      const silhouette = !drive && !stack ? prepareSilhouetteCard(story, clip, manifest, lang) : null;
      const lineless = new OffscreenCanvas(lineRides ? w : 1, lineRides ? h : 1);
      let globeOn = false;
      let drawnLook: unknown = null, drawnStart = 0, drawnScale = 1, stepStart = 0;
      // The drawings kept for a later look's window, and the one before the current look for its wipe.
      setFlyOutLabels(story.flyOutLabels === false);
      const snap2d = (src: CanvasImageSource): HTMLCanvasElement => { const s = src as { width: number; height: number }; const c = document.createElement('canvas'); c.width = Math.max(1, s.width); c.height = Math.max(1, s.height); c.getContext('2d')!.drawImage(src, 0, 0); return c; };
      // The frame as composed after the paper, kept each frame; the frame before a look, torn open.
      const drawnLast = new OffscreenCanvas(w, h); let drawnTear: OffscreenCanvas | null = null, drawnPending = false, drawnTearAt: number | null = null;
      let drawnArtSize: [number, number] | null = null;
      const watercolour = new WatercolourClip();
      let drawnAnchors: { px: [[number, number], [number, number]]; ll: [[number, number], [number, number]] } | null = null;
      const drapeDrawn = (look: DrawnLook, art: DrawnReveal, size: [number, number] | null) => {
        if (!look.drape || !drawnCorners || !drawn?.drape) return;
        const [cw2, ch2] = size ?? [w, h]; const c = document.createElement('canvas'); c.width = cw2; c.height = ch2; const g2 = c.getContext('2d'); if (!g2) return;
        drawDrawnPaper(g2, cw2, ch2, { ...look, window: false }, drawn.paper, fibresOf(7), art.render(Infinity), new DOMMatrix([cw2 / Math.max(1, size?.[0] ?? cw2) / drawnScale, 0, 0, ch2 / Math.max(1, size?.[1] ?? ch2) / drawnScale, 0, 0]), size ?? undefined);
        drawn.drape(c, drawnCorners); drawnDraped = true;
        console.info(`export: sheet draped (${cw2} x ${ch2} px), under the basemap's buildings and streets`);
      };
      const thumbFrame = thumbFrameOf(clip, FPS);
      let thumb: Blob | null = null;
      // The mini-globe, drawn once for the clip's place.
      const at = places[story.place]?.center;
      const globe = (hud?.miniGlobe || wantsMiniGlobe(story)) && at ? await globeFor(story, hud, at, (h * (hud?.miniGlobeSize ?? HUD.miniGlobeSize)) / 100, lang) : null;
      // The steps' pictures (the engraving), decoded once.
      const images = (await clipImages(clip)) ?? undefined;
      // The Art globe of a clip that opens on it, ready before the first frame
      await prepareArtGlobe(clip);
      // The end titles' sheet and the days' lines, read before the first frame
      await prepareEndTitles(clip);
      // The place's weather snapshot, once per clip; null offline (the card then says "no data").
      const wxSnap = weather ? await loadWeatherSnapshot(story.place) : null;
      // A weather story exported with a forecast older than a day: said, not stopped.
      if (weather && clipShows(story).weather && staleWeather(weather.extracted, Date.now())) setNote(i18nText(lang, 'export.theWeatherForecastIsFrom', { slice: String(weather.extracted?.slice(0, 10)) }));
      // F18: the neighbourhoods' outlines for a drive clip's chip (none offline or without subunits).
      const unitsUrl = drive || embed ? places[story.place]?.sources.subunits?.url : undefined;
      const unitsFc: FeatureCollection | null = unitsUrl ? await fetch(dataUrl(unitsUrl)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
      const wxLocal = weather ? extractedLocalOf(weather.extracted, places[story.place]?.timezone ?? 'UTC') : undefined;
      // The raw half, drawn by a second pass of the same frame (kept while the frame holds).
      const split = cardsLook?.split?.enabled && !stack ? cardsLook.split : null;
      const raw = split ? new OffscreenCanvas(w, h) : null;
      // Before / after: the clip's layer with years, cut at the before year; without one, the data mode.
      const dated = clip.modules.map((id) => modules[id]).find((mod) => mod?.epochs);
      const beforeYear = split?.mode === 'before-after' && dated?.epochs ? beforeYearOf(dated.epochs.values, split.beforeYear) : null;
      const flat = split?.mode === '2d-vs-3d';
      const names: [string, string] | undefined = beforeYear !== null ? [String(beforeYear), i18nText(lang, 'export.now')] : flat ? ['2D', '3D'] : undefined;
      const rg = raw?.getContext('2d') ?? null;
      let lastKey = '';
      // The boxes of the cards the last frame drew (the frame's pixels are the map's), the map's labels kept from
      // under them; a change of boxes redraws the map. Not in the split 9:16 (its map is a band).
      let cardBoxes: Box[] = [];
    let lastClock: string | undefined;
      let incomplete = 0;
      const missingSources = new Set<string>();
      let lastStep = -1, endingThemed = false;
      // The old burned subtitle: the 16:9 clip's, the same cues as the.vtt.
      const burned = format === '16x9' && !drive && caption === 'subtitle' ? cuesOf(clip, manifest, lang) : null;
      // The same cues for the page's place / step line (none for a drive: it has no steps' words).
      const nowCues = drive ? [] : burned ?? cuesOf(clip, manifest, lang);
      let lastNow = '';
      // An export of a time range alone (`?from=&to=` seconds, scripts/clips.mjs --from --to): the frames
      // outside it are not drawn; the clip starts at `from`, named with the range.
      const range = auto ? rangeOf(new URLSearchParams(window.location.search), allN, FPS) : null;
      const [f0, f1] = range ?? [0, allN];
      if (auto) console.info(`export: the first of ${allN} frames${range ? ` (${f0} to ${f1} only)` : ''}`);
      // The map's frames: the clip's and the fly-out's (the cross-fade and the hold are drawn after, over its last frame).
      for (let f = f0; f < Math.min(f1, frames + flyN); f++) {
        if (cancel.current) break;
        const time = f / FPS;
        // A frame of the fly-out (past the last step): the globe projection on for it, the horizon curving as it rises.
        const out = f >= frames;
        if (out && !globeOn) { ex.globe(); globeOn = true; lastKey = ''; }
        // A step that changes the place, the theme or the layers: switch them before its first frame.
        const { i: stepNow, start: startNow } = stepAtTime(clip, time);
        const looksPerStep = clip.steps.some((s) => s.preset || s.fx);
        // The clip ends on the theme it starts with: before the first fly-out frame the story's own theme comes back
        // (core/story-ending.ts), as Play does.
        if (out && !endingThemed && applyStep && endingSwitchesTheme(story)) { endingThemed = true; await withTimeout(applyStep({ theme: endingTheme(story), modules: story.modules, projection: story.projection } as StoryStep), 60, 'the ending\'s theme was not set'); lastKey = ''; }
        if (stepNow !== lastStep) {
          // The old look's last frame stays for the transition; then the new step's place, theme, layers and look.
          if (lastStep >= 0) prevStyled.getContext('2d')!.drawImage(lastStyled, 0, 0);
          lastStep = stepNow; stepStart = startNow;
          const st = clip.steps[stepNow];
          // The tree order's clock cleared before a step's look, so the look shows nothing until this step's own frame
          // sets it (map/tree-order.ts; the previous step's seconds would show its trees at the wrong moment).
          if (applyStep && (st.place || st.modules || st.theme || st.projection || looksPerStep)) { setTreeOrder(null); await withTimeout(applyStep(st), STEP_SET_SECONDS, `the step ${st.title?.en ?? ""} was not set`); lastKey = ''; }
        }
        const { tear, drawn, duotone } = live.current;
        // The DOM line follows the frame, set only when its words change.
        if (!drive) {
          const n = exportNow(clip, nowCues, out ? total - 0.001 : time, lang, placeLabel);
          const key = exportNowKey(n);
          if (key !== lastNow) { lastNow = key; setNow(n); }
        }
        const step = clip.steps[stepNow];
        // Everything the map shows at clip time `ts`: the vehicle and the chase camera of a drive, the camera, the story's
        // clock, the follow / morph / rise / tree order / grow tracks, the reveal's year, and the animated effects' clock.
        // `salt` tells a drive's sub-frames apart (every drive frame is drawn). Called once per sub-frame, then once at the
        // frame's own time for what is drawn over the map (the cards read the sharp pose).
        const poseAt = (ts: number, salt: string) => {
          const fxTime = ts;
          // A drive: the vehicle at this time, pushed to the map, and the chase camera behind it.
          const emb = embedAt(ts);
          const D = drive ?? emb?.rec ?? null;
          const rt = drive ? recAt(ts) : emb ? emb.rc.recordingAt(ts - emb.start) : ts;
          const v = D ? stateAt(D, rt) : null;
          const groundUnder = D && v ? (driveMap.current?.ground(...toLngLat(D.origin, v.x, v.y)) ?? 0) : 0;
          if (D && v) {
            const before = stateAt(D, Math.max(0, rt - 0.1)) ?? v;
            driveMap.current?.push({ kind: D.kind, pov: !!D.pov, view: D.pov ? POV : undefined, origin: D.origin, state: v, follow: false, dt: 1 / FPS, ground: groundUnder, attitude: D.kind === 'bike' ? bikeAttitude(before, v, rt > 0.1 ? 0.1 : rt || 0.1) : attitude(before, v, rt > 0.1 ? 0.1 : rt || 0.1, D.kind), trail: trailFrom(D, rt, 6, 0.1), route: D.route });
            embedShown = !drive;
          } else if (embedShown) { driveMap.current?.push(null); embedShown = false; }
          // The chase camera reads the smoothed terrain proxy (N6): its ground under the vehicle, and the centre's elevation.
          const camGround = D && v ? (driveMap.current?.proxyGround(...toLngLat(D.origin, v.x, v.y)) ?? groundUnder) : 0;
          const chase = D && v ? chaseCamera(v, D.origin, D.kind, h, camGround, D.pov ? POV : CHASE[D.kind]) : null;
          // The fly-out: its camera and padding (clip-overlay.ts prepareClipEnd); every track stays on the last step's end.
          const flying = end && ts >= endAt ? end.fly(lastCam, ts - endAt, mh) : null;
          // The opening's reversed fly-out (its padding put back to none once it is over)
          const ot = !flying && firstCam ? openT(ts) : null;
          const opened = ot !== null && end && firstCam ? end.fly(firstCam, ot, mh) : null;
          if (flying) ts = Math.min(ts, total - 0.001);
          const cam: [number, number, number, number, number, number?] = chase ? [chase.lng, chase.lat, chase.zoom, chase.bearing, chase.pitch, driveMap.current?.proxyGround(chase.lng, chase.lat)] : flying ? flying.cam : opened ? opened.cam : cameraAt(clip, ts);
          const clock = clockAt(clip, ts);
          // The step's lens (null for a story without one: the map's own field of view stays).
          const { fov, floors, rise, focus, ribbon, order, hectares, density } = setClipState(clip, ts, !!drive, lang, manifest);
          // The reveal's year (M3): the counter of a step that runs through the epochs, from the clip's time alone.
          const year = clipYear(clip, ts, revealLook, manifest).value;
          const key = D ? `drive:${salt}` : `${cam.map((x) => x?.toFixed(6) ?? '').join()}|${clock ?? ''}|${year === undefined ? '' : year.toFixed(2)}|${flying ? flying.pad.top.toFixed(2) + flying.pad.bottom.toFixed(2) : opened ? opened.pad.top.toFixed(2) + opened.pad.bottom.toFixed(2) : ''}|${order === null ? '' : order.toFixed(3)}|${ribbon?.k == null ? '' : ribbon.k.toFixed(4)}|${hectares === null ? '' : hectares.toFixed(3)}|${density === null ? '' : density.toFixed(3)}|${rise === null ? '' : rise.toFixed(3)}|${focus ? `${focus.stops.toFixed(3)}${focus.mode ?? ''}${focus.k.toFixed(3)}` : ''}|${flying ? '' : cardBoxes.map((b) => [b.x, b.y, b.w, b.h].map(Math.round).join()).join(';')}${fov === null ? '' : `|fov${fov.toFixed(3)}`}${floors === null ? '' : `|fl${floors.toFixed(3)}`}`;
          // The animated effects follow the frame's time, not the wall clock (the same clip on every render).
          setExportTime(fxTime);
          return { v, groundUnder, cam, clock, year, key, pad: flying?.pad ?? opened?.pad ?? (opening ? { top: 0, bottom: 0, left: 0, right: 0 } : undefined), fov, ot };
        };
        // Motion blur: the map is drawn at SUBFRAMES times across the shutter (kept inside this frame's step, so a cut is
        // never mixed) and averaged into `still` (and the raw half) with a running mean; the cards are drawn once, after.
        const times = motionBlur ? (out ? subFrameTimes(time, FPS, SUBFRAMES, SHUTTER_DEGREES, endAt, endAt + flyN / FPS) : subFrameTimes(time, FPS, SUBFRAMES, SHUTTER_DEGREES, startNow, Math.min(startNow + step.duration, total))) : [time];
        let pose!: ReturnType<typeof poseAt>;
        for (let j = 0; j < times.length; j++) {
          const p = pose = poseAt(times[j], `${f}:${j}`);
          const weight = motionBlur ? meanWeight(j) : 1;
          // In the fly-out the space round the map's globe is transparent (map/fly-out-look.ts SPACE_SKY): the end
          // card's star sky goes under the map frame, at the frame's own scale. On the hand-over's frames the map's
          // globe is measured off the map canvas first (end-card-draw globeWidthOn), so the end card's disc takes the
          // size the map really drew.
          const onGlobe = (opening || !!descent) && !out && clip.steps[stepNow]?.projection === 'globe' && p.cam[2] < OPENING.bareBelow;
          const dn = descent && onGlobe ? descentAt(p.cam[2], descent) : null;
          const om = p.ot !== null && end ? end.mapAlpha(p.ot, 'fly', p.cam[2]) : 1;
          const grab = (map: HTMLCanvasElement) => { if (out && end) end.measure(map, time - endAt, endMode, p.pad, mw, mh); sg.globalAlpha = weight; if (out && end) end.backdrop(sg, mw, mh); if (onGlobe && end) { end.backdrop(sg, mw, mh); if (dn && dn.stars < 1) { sg.fillStyle = dn.veil; sg.fillRect(0, 0, mw, mh); } } sg.globalAlpha = weight * (out && end ? end.mapAlpha(time - endAt, endMode) : om); sg.drawImage(map, 0, 0, mw, mh); sg.globalAlpha = 1; applyZoneMask(sg, map, mw, mh); };
          // The step's film at this frame, seeked and decoded before the frame is drawn.
          await settleFilms(images, clip, time);
          // The step's second set on EVERY frame, before the map draws: the node clicks, the check's lines and bars,
          // and the street's timed cars (three/cars-layer.ts stepSecondNow) all read it; it was set only in the moved
          // frames' hook (not at all when the camera is driven), so a still camera froze them.
          setNodeClick(clipClicksMap ?? undefined, secondInStep(clip.steps, times[j]));
          const moved = p.key !== lastKey;
          if (moved) {
            const lens = p.fov === null ? null : (m: import('maplibre-gl').Map) => { fovMap = m; if (m.getVerticalFieldOfView() !== p.fov) m.setVerticalFieldOfView(p.fov!); };
            const missing = await ex.frame(p.cam, p.clock, grab, p.year, p.pad, stack || drive ? (lens ?? undefined) : (m) => { if (opening || descent) { if (onGlobe) { if (m.getProjection()?.type !== 'globe') m.setProjection({ type: 'globe' }); /* As the ending's unGlobe (a style reload drops it) */ flyOutLook(m, openHidden); if (dn) spaceAtmosphere(m, dn.atmosphere); openLook = true; } else if (openLook) { restoreFlyOut(m, openHidden); openLook = false; } } lens?.(m); clipClicksMap = m; clipCursorNow = out ? null : clipClicks(m, clip, times[j], lang); setNodeClick(m, secondInStep(clip.steps, times[j])); setNodeMarksShown(m, !out); shieldCards(m, out ? null : cardBoxes); setFlyOutGrounded(m, drawsBorder(story)); if (end) setCountryBorder(m, out ? end.border(time - endAt, endMode) : 0, lang); });
            if (missing.length) { incomplete++; missingSources.add(missing.join(', ')); }
            lastKey = p.key;
          } else {
            // The clip's clicks run on every frame, also the ones where the camera does not move (they were only in
            // the moved frames' hook)
            if (!stack && !drive && clipClicksMap) clipCursorNow = out ? null : clipClicks(clipClicksMap, clip, times[j], lang);
            await ex.redraw(grab);
          }
          // The raw half is drawn when the map moved; when blurring, for every sub-frame (it is averaged the same way).
          if (split && rg && (moved || motionBlur)) {
            const toRaw = (map: HTMLCanvasElement) => { rg.globalAlpha = weight; rg.drawImage(map, 0, 0, w, h); rg.globalAlpha = 1; };
            await (beforeYear !== null ? ex.before(beforeYear, toRaw) : flat ? ex.flat(toRaw) : ex.raw(split.rawColor, toRaw));
          }
        }
        // What is drawn over the map reads the sharp pose at the frame's own time (and the effects' clock goes back to it).
        const { v, groundUnder, cam, clock } = motionBlur ? poseAt(time, `${f}`) : pose;
        if (split && raw) drawSplitRaw(sg, raw, w, h, split);
        g.globalAlpha = 1;
        if (stack) {
          // The map band, the series label, the number and the hook word by word; no other cards.
          drawStack(g, w, h, still, cards, time, stack, colors, lang);
          if (ascii?.enabled) drawAscii(g, w, h, ascii);
          if (phoneFrame?.enabled) drawPhoneFrame(g, w, h, phoneFrame);
          if (import.meta.env.VITE_PUBLIC !== '1') nrLabel?.(g, w, h);
          await withTimeout(source.add(time - f0 / FPS, 1 / FPS), 60, "the encoder did not take the frame");
          // One total for the whole run, the fly-out's frames counted from the start.
          if (f % 5 === 0 || f === frames - 1) setProgress({ frame: f + 1, total: frames + flyN, left: ((performance.now() - t0) / 1000 / (f + 1)) * (frames + flyN - f - 1) });
          continue;
        }
        drawMapFrame(g, still, w, h, look);
        // Under the map's last zoom the close-up takes over, from this frame's camera and clock.
        if (closeup && !out && !stack && !drive) closeup.draw(g, w, h, [cam[0], cam[1], cam[2], cam[3], cam[4]], clock);
        // The duotone on the map (before the paper, the grade and the cards).
        drawDuotoneLook(g, w, h, duotone);
        // The sheet over the map, torn open on the clip's clock, under the grade and the cards. The drawn paper, the
        // drawing baked from the clip's first view, then a function of the clip's time.
        if (drawn) {
          // A new drawn look (the clip's start, or a step turning it on): read the view again, its clock from here.
          if (drawnLook !== drawn.look) {
            const old: DrawnReveal | null = drawnArt, keepAs = (drawnLook as DrawnLook | null)?.keep;
            if (old && drawnLook) drapeDrawn(drawnLook as DrawnLook, old, drawnArtSize);
            if (old && keepAs) { drawnKept.set(keepAs, old); drawnKeptFrames.set(keepAs, snap2d(old.render(Infinity))); }
            drawnTear = null; drawnTearAt = null;
            if (drawn.look.wipe > 0 && drawnLook) { drawnTear = new OffscreenCanvas(w, h); drawnTear.getContext('2d')!.drawImage(drawnLast, 0, 0); }
            if (drawn.look.continue && old) drawnArt = old;
            else { if (old && !keepAs) old.dispose(); drawnArt = null; }
            const land0 = stepStart + ((clip.steps[lastStep] as { fly?: number } | undefined)?.fly ?? 0);
            // Opened here (a range export, `?from=`): the earlier drawings this look reads are baked first, each once
            // its sources are in (3 s at most): kept under their names, the step before torn open as the old frame.
            if (!drawnLook) for (const b of drawnBackfill(clip.steps, lastStep, DRAWN)) {
              const t0 = performance.now(); while (!(drawn.ready?.(b.look) ?? true) && performance.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50));
              const inp = drawn.input(b.look); if (!inp) continue;
              const art = new DrawnReveal(timeScene(inp, inp.w * b.look.cx, inp.h * b.look.cy, b.look), b.look, w / Math.max(1, inp.w)), frame = snap2d(art.render(Infinity));
              if (b.keep) { drawnKept.set(b.keep, art); drawnKeptFrames.set(b.keep, frame); } else art.dispose();
              if (b.previous && drawn.look.wipe > 0) { drawnTear = new OffscreenCanvas(w, h); drawDrawnPaper(drawnTear.getContext('2d')!, w, h, b.look, drawn.paper, fibresOf(7), frame, null, undefined); }
            }
            drawnLook = drawn.look; drawnStart = land0; drawnPending = !drawnArt && drawn.look.wipe > 0;
          }
          // The export waits (at most 3 s) for a drawing's sources before its first frame, never a blank one. Before a
          // view is read, the map's own tiles too (the streets, the water, the green), not only the drawing's sources:
          // the exporter's idle (20 s at most), then the sources (10 s at most).
          if (!drawnArt && time >= drawnStart - 0.05) { await ex.idle(); if (drawn.ready && !drawn.ready()) { const t0 = performance.now(); while (!drawn.ready() && performance.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50)); } }
          if (!drawnArt && time >= drawnStart - 0.05) {
            const input = drawn.input();
            if (input) { const q = [0, 0, 0, 0]; for (const r of input.roads) { const p = r.line[Math.floor(r.line.length / 2)]; if (p) q[(p[1] > input.h / 2 ? 2 : 0) + (p[0] > input.w / 2 ? 1 : 0)]++; } console.info(`export: drawing read at ${time.toFixed(2)} s: ${input.roads.length} roads (NW ${q[0]}, NE ${q[1]}, SW ${q[2]}, SE ${q[3]}), ${input.buildings.length} buildings, ${input.green.length} greens`); }
            if (input) { drawnArt = new DrawnReveal(timeScene(input, input.w * drawn.look.cx, input.h * drawn.look.cy, drawn.look), drawn.look, w / Math.max(1, input.w)); drawnScale = w / Math.max(1, input.w); drawnArtSize = [input.w, input.h];
              { const p0: [number, number] = [input.w * 0.4, input.h * 0.6], p1: [number, number] = [input.w * 0.6, input.h * 0.6], l0 = drawn.unproject?.(p0), l1 = drawn.unproject?.(p1); drawnAnchors = l0 && l1 ? { px: [p0, p1], ll: [l0, l1] } : null;
                const ks = ([[0, 0], [input.w, 0], [input.w, input.h], [0, input.h]] as [number, number][]).map((q) => drawn.unproject?.(q) ?? null); drawnCorners = ks.every((k) => !!k) ? (ks as [number, number][]) as never : null; }
              if (drawnPending) { drawnPending = false; drawnTearAt = time - drawnStart > 1.2 ? drawnStart : time; } }
          }
          const leave = drawnLeave(drawn.look, time - drawnStart);
          const wn = drawn.look.window ? drawn.window?.(portalAt(clip, time)) : null;
          const inner = drawn.look.windowFrom ? drawnKept.get(drawn.look.windowFrom) : undefined;
          const win = wn ? { x: wn.x * drawnScale, y: wn.y * drawnScale, r: wn.r * drawnScale * (drawn.look.windowLens ? lensOpen(time - drawnStart) : 1), reveal: windowRevealAt(drawn.look, time - drawnStart), inner: inner ? (drawnKeptFrames.get(drawn.look.windowFrom!) ?? inner.render(Infinity)) : null, grainT: Math.floor((time - drawnStart) * 12) } : null;
          const tt = time - tearFrom(drawnStart, drawnTearAt), open = drawnPending ? 0 : tearProgress(drawn.look.wipe, tt), wash = drawnPending ? 0 : washProgress(drawn.look.wipe, tt);
          if (drawnTear && !drawnPending && tt > tearSpan(drawn.look.wipe) + 0.3) drawnTear = null;
          const wipe = drawnTear ? { x: w * drawn.look.cx, y: h * drawn.look.cy, r: 0, frame: drawnTear, open, ink: null, wash } : null;
          const fr = revealFront(drawn.look, drawnPending ? 0 : time - drawnStart, w, h);
          const front = fr === null ? null : { x: w * drawn.look.cx, y: h * drawn.look.cy, r: fr };
          // On the fly-out the last drawing follows the map out on its paper and fades as the city gets small.
          if (out && story.flyOutLabels === false && !drawnDraped) {
            const a = flyOutDissolve((f - frames) / FPS), n0 = drawnAnchors ? drawn.project?.(drawnAnchors.ll[0]) : null, n1 = drawnAnchors ? drawn.project?.(drawnAnchors.ll[1]) : null;
            const fm = drawnAnchors && n0 && n1 ? followMatrix(drawnAnchors.px, [n0, n1]) : null;
            if (a > 0.002 && fm && drawnArt) { g.save(); g.globalAlpha = a; drawDrawnPaper(g, w, h, { ...drawn.look, sheet: drawn.look.sheet * a }, drawn.paper, fibresOf(7), drawnArt.render(Infinity), new DOMMatrix([drawnScale, 0, 0, drawnScale, 0, 0]).multiply(new DOMMatrix(fm)), drawnArtSize ?? undefined); g.restore(); }
          } else if (leave > 0.002) { g.save(); g.globalAlpha = leave; drawDrawnPaper(g, w, h, drawn.look, drawn.paper, fibresOf(7), drawnArt?.render(drawnPending ? 0 : drawnClock(drawn.look, time - drawnStart)), null, undefined, win, wipe, front); g.restore(); }
          drawnLast.getContext('2d')!.drawImage(g.canvas, 0, 0);
        } else if (drawnLook) { if (drawnArt) drapeDrawn(drawnLook as DrawnLook, drawnArt, drawnArtSize); if (!keptArt(drawnArt)) drawnArt?.dispose(); drawnArt = null; drawnLook = null; }
        // A step's watercolour (fx.watercolour) built up on the clip's clock; the view read once the map is idle.
        if (watercolour.needsRead(clip, time, w, h)) await ex.idle();
        watercolour.draw(g, w, h, clip, time, false, true);
        if (tear) drawTear(g, w, h, tear.look, tearOpen(tear.look, time - (looksPerStep ? stepStart : 0)), tear.paper, fibresOf(tear.look.seed));
        // Keep this look's frame, then the old look leaving through the step's transition.
        lastStyled.getContext('2d')!.drawImage(g.canvas, 0, 0);
        if (step.transition && step.transition !== 'cut' && stepNow > 0 && time - stepStart < TRANSITION_S) drawTransition(g, w, h, prevStyled, step.transition, (time - stepStart) / TRANSITION_S, stepNow * 7 + 3);
        const ungrade = out && end && (gradePass || (overlay && grain)) ? Math.min(1, Math.max(0, (time - endAt) / Math.max(0.001, end.flyFor(endMode)))) : 0;
        drawGradeLook(g, w, h, look, f, ungrade);
        if (split) drawSplitChrome(g, w, h, split, colors, lang, names);
        // The cinema bands, a 2.35:1 picture in the 16:9 frame; the cards (the source line too) sit over them.
        if (format === '16x9' && cardsLook?.letterbox) { const bar = Math.round((h - w / 2.35) / 2); g.globalAlpha = 1; g.fillStyle = '#000000'; g.fillRect(0, 0, w, bar); g.fillRect(0, h - bar, w, bar); }
        // The cards, the step's label and chart, the step card (or the old subtitle), the timecode and the weather (shared with the Play preview).
        // During the fly-out, the last step's, going over its first half second (the map without them laid back over).
        const cardsOut = out && end && bare ? 1 - end.at(time - endAt, endMode).cards : 0;
        if (cardsOut > 0 && cardsOut < 1 && bare) bare.getContext('2d')!.drawImage(canvas, 0, 0);
        const boxes: Box[] = [];
        // MapLibre's quiz popup is HTML over the map: copied into the frame here (map/dom-pop-raster.ts)
        let popupImage: { img: CanvasImageSource; x: number; y: number; w: number; h: number } | null = null;
        if (!out && clipClicksMap) { const mc = clipClicksMap.getContainer(), r = await rasterPopup(domPopElement(clipClicksMap), mc); if (r) popupImage = { img: r.img, x: r.x / mc.clientWidth, y: r.y / mc.clientHeight, w: r.w / mc.clientWidth, h: r.h / mc.clientHeight }; }
        // The opening: the end card's globe over the map's, dissolving by the zoom (core/globe-opening.ts).
        if (opening && end && !out) { const ot = openT(time); if (ot !== null) end.draw(g, ot, 'fly', colors, 1, cam[2]); }
        if (cardsOut < 1) drawClipFrame(g, w, h, format, { platform, story, clip, time: out ? total - 0.001 : time, total, lang, colors, manifest, cards, asked, look: cardsLook, hud, globe, images, revealLook, night: nightVeilAt(nightVeil, places[story.place], clock), cam: [cam[0], cam[1], cam[2], cam[3], cam[4]], clock, moving: !!clock && clock !== lastClock, exaggeration: exaggerationNow.current, recipe, charts, stepCards, blur: true, burned, captions: caption === 'none' && !drive, showTimecode, weather: weather ? { snap: wxSnap, local: wxLocal } : null, ending: out, feature: ex.feature, project: ex.project, projectPrism: ex.projectPrism, mapSize: ex.mapSize(), cursor: clipCursorNow, popupImage, boxes });
        cardBoxes = boxes;
        if (silhouette && !out) silhouette.draw(g, w, h, format, time, total, colors, { captions: caption === 'none' && !drive, rows: (stepCards || undefined)?.rows });
        if (cardsOut > 0 && cardsOut < 1 && bare) { g.globalAlpha = cardsOut; g.drawImage(bare, 0, 0); g.globalAlpha = 1; }
        // A step that dissolves in: the last frame of the step before over this one, going over DISSOLVE_S on the
        // clip's clock; otherwise this frame is kept as the next dissolve's old one.
        if (heldFrame && !out) { const k = dissolveAt(clip, time); if (k > 0) { g.globalAlpha = k; g.drawImage(heldFrame, 0, 0); g.globalAlpha = 1; } else heldFrame.getContext('2d')!.drawImage(canvas, 0, 0); }
        // A clip in short lines: its last line rides the fly-out (the frame kept without it for the cross-fade).
        if (out && end && lineRides) {
          lineless.getContext('2d')!.drawImage(canvas, 0, 0);
          drawClipLine(g, w, h, format, { clip, time: total - 0.001, lang, manifest, colors, fade: true, blur: true, stepCards }, { t: time - endAt, leaveBy: end.lineOut(endMode) });
        }
        // The end card's globe handed over in flight, as the Play preview draws it.
        if (out && end) {
          end.draw(g, time - endAt, endMode, colors, 1, pose.cam[2]);
          // The hand-over's frames logged (the two globes' sizes and opacities), read by scripts/clips.mjs. Only for
          // the batch export (`auto`, the script that reads them): a visitor's export keeps the console quiet.
          const line = auto ? end.log(time - endAt, endMode, pose.cam[2]) : null;
          if (line) console.log(line);
          // The check on the composed frame (one line, on the first frame without the map).
          const chk = auto ? end.check(canvas, time - endAt, endMode) : null;
          if (chk) console.log(chk);
        }
        lastClock = clock;
        // The animatic burns the shot (the storyboard's number) and the clip's time, top left.
        if (auto?.animatic) {
          const shot = clip.steps[stepNow]?.board?.shot ?? stepNow + 1, fs = Math.round(h * 0.04);
          const label = `${i18nText(lang, 'export.shot')} ${shot} · ${time.toFixed(1)} s`;
          g.save(); g.font = `600 ${fs}px ${colors.mono}`; g.textBaseline = 'top';
          g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(fs * 0.5, fs * 0.5, g.measureText(label).width + fs, fs * 1.6);
          g.fillStyle = '#ffffff'; g.fillText(label, fs, fs * 0.8); g.restore();
        }
        const embNow = embedAt(time), DD = drive ?? embNow?.rec ?? null, rcD = drive ? rc : embNow?.rc ?? null, lt = drive ? time : time - (embNow?.start ?? 0);
        if (DD && v) {
          const [vl, va] = toLngLat(DD.origin, v.x, v.y);
          const street = DD.kind !== 'plane' ? driveMap.current?.street(DD.origin, vl, va, v.heading)?.way?.name ?? null : null;
          // F19: the minimap of the clip, the track ridden so far around the vehicle, north up.
          drawMiniTrack(g, w, h, format, DD.frames.slice(0, Math.floor((rcD ? rcD.recordingAt(lt) : lt) * DD.rate) + 1).filter((_, i) => i % 5 === 0).concat([v]), v, DD.kind === 'plane' ? 3000 : DD.kind === 'bike' ? 250 : 500, colors);
          drawTravelChip(g, w, h, format, chipText({ kind: DD.kind, street, area: unitAt(unitsFc, vl, va), kmh: v.speed * 3.6, agl: DD.kind === 'plane' ? v.alt - groundUnder : null }, lang), colors);
          if (rcD) drawRaceHud(g, w, h, format, { timer: rcD.timer(lt), km: rcD.km(lt), keys: rcD.keys(lt), finished: rcD.run.endAt !== null && rcD.recordingAt(lt) >= rcD.run.endAt, to: places[story.place]?.challenge?.to.name ?? '' }, lang, colors);
        }
        // The finished frame as letters, then (216) the phone around it; the same order in the 9:16 stack.
        if (ascii?.enabled) drawAscii(g, w, h, ascii);
        if (phoneFrame?.enabled) drawPhoneFrame(g, w, h, phoneFrame);
        if (import.meta.env.VITE_PUBLIC !== '1') nrLabel?.(g, w, h);
        // The clip's thumbnail is a frame from inside it, not the first (thumbFrameOf).
        if (f === thumbFrame) thumb = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        await withTimeout(source.add(time - f0 / FPS, 1 / FPS), 60, "the encoder did not take the frame");
        if (f % 5 === 0 || f === frames + flyN - 1) setProgress({ frame: f + 1, total: frames + flyN, left: ((performance.now() - t0) / 1000 / (f + 1)) * (frames + flyN - f - 1) });
      }
      // The rest of the ending, over the map's last frame (the fly-out's landing): the cross-fade, then the hold.
      if (!cancel.current && end) {
        const last = new OffscreenCanvas(w, h);
        last.getContext('2d')!.drawImage(lineRides && flyN ? lineless : canvas, 0, 0);
        const n = Math.round(end.seconds(endMode) * FPS);
        for (let e = flyN; e < n && !cancel.current; e++) {
          if (range && (frames + e < f0 || frames + e >= f1)) continue;
          g.globalAlpha = 1;
          g.drawImage(last, 0, 0);
          if (lineRides) drawClipLine(g, w, h, format, { clip, time: total - 0.001, lang, manifest, colors, fade: true, blur: true, stepCards }, { t: e / FPS, leaveBy: end.lineOut(endMode) });
          end.draw(g, e / FPS, endMode, colors);
          if (import.meta.env.VITE_PUBLIC !== '1') nrLabel?.(g, w, h);
          await withTimeout(source.add(endAt + e / FPS - f0 / FPS, 1 / FPS), 60, "the encoder did not take the frame");
          // The ending's own progress ("end frame n of m"): the bar is full by now, and a long hold is hundreds of frames.
          const ended = endProgress(e, flyN, n);
          if (ended) setProgress({ frame: frames + flyN, total: frames + flyN, end: ended });
        }
      }
      if (cancel.current) { await output.cancel(); setProgress(null); return; }
      await output.finalize();
      const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer!;
      const name = drive ? `plimbare-${story.place}-${drive.kind}-${format}.${avc ? 'mp4' : 'webm'}` : `ziua-${String(story.day).padStart(2, '0')}-${story.id}-${platform === 'full' ? '' : `${platform}-`}${auto?.animatic ? 'animatic-' : ''}${format}${range ? `-t${Math.round(f0 / FPS)}-${Math.round(f1 / FPS)}` : ''}.${avc ? 'mp4' : 'webm'}`;
      const url = URL.createObjectURL(new Blob([buf], { type: avc ? 'video/mp4' : 'video/webm' }));
      // The subtitles beside the clip (the step texts on the clip's own times), WebVTT and SubRip.
      const subs = drive ? undefined : (() => {
        const cues = cuesOf(clip, manifest, lang);
        const stem = name.replace(/\.(mp4|webm)$/, '');
        return { vtt: URL.createObjectURL(new Blob([toVtt(cues)], { type: 'text/vtt' })), srt: URL.createObjectURL(new Blob([toSrt(cues)], { type: 'application/x-subrip' })), vttName: `${stem}.${lang}.vtt`, srtName: `${stem}.${lang}.srt` };
      })();
      const thumbUrl = thumb ? URL.createObjectURL(thumb) : undefined, thumbName = name.replace(/\.(mp4|webm)$/, '-thumb.png');
      setResult({ url, name, view: window.location.href, subs, thumb: thumbUrl ? { url: thumbUrl, name: thumbName } : undefined });
      if (import.meta.env.VITE_PUBLIC !== '1') nrSave?.(name);
      // Said out loud: frames drawn with tiles still missing after the wait, and which sources.
      if (incomplete) setError(`${t.incomplete}: ${incomplete} (${[...missingSources].join('; ')})`);
      if (auto) {
        // The batch script waits for this mark, with the browser's downloads pointed at the clips folder.
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        for (const [href, file] of [...(subs ? [[subs.vtt, subs.vttName], [subs.srt, subs.srtName]] : []), ...(thumbUrl ? [[thumbUrl, thumbName]] : [])]) { const b = document.createElement('a'); b.href = href; b.download = file; b.click(); }
        document.documentElement.dataset.exportDone = name;
      }
    } catch (e) {
      setError(stoppedBy(e));
      // The reason in the console too, so the clip script's log names it (it only saw "the export failed").
      console.error(`export failed: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)}`);
      if (auto) document.documentElement.dataset.exportDone = 'error';
    } finally {
      if (!keptArt(drawnArt)) drawnArt?.dispose(); for (const k of drawnKept.values()) k.dispose(); drawnKept.clear(); if (drawnDraped) { drawn?.undrape?.(); drawnDraped = false; }
      gradePass?.dispose();
      closeup?.dispose();
      // M1d review: the Art globe's own WebGL context is given back when the export ends, whatever the end
      dropArtGlobe();
      if (fovMap) (fovMap as import('maplibre-gl').Map).setVerticalFieldOfView(DEFAULT_FOV);
      setExportTime(null);
      setFloorsClip(null);
      setFollowedCar(null);
      setTrafficClock(null);
      pushRideBike(null, 0);
      setSatellite(null);
      setFloresti(null);
      setCensusWipe(null); setAsk(null); setSound(null); setEnergy(null); setRiverClock(null); setQuakeClock(null); setHistoryClock(null); setWaveClock(null); setFeltClock(null); setTreeSeason(null); setSnowRamp(null); setQuizMap(null); setSeasonPaint(null); clipClicksMap && clipClicksOff(clipClicksMap);
      setFlyingCars(null);
      setMorph(null);
      setReliefPolicy('play');
      setRise(null);
      setFocus(null);
      setRibbon(null);
      setOfficialFloodClock(null);
      setTreeOrder(null); setHectareRise(null); setMotionField(null); setDensity(null); setHexBoardClock(null); setTasteRise(null); setTasteReliefClock(null); setDishClock(null); setSoundRelief(null); setSolarPanels(null); setViewshedReveal(null); setSightScan(null);
      setGrow(null);
      if (drive || embed) driveMap.current?.push(null);
      ex.end();
    }
  };

  const fileNote = shareNote('file', lang, [...new Set([{ place: story.place, modules: story.modules }, ...story.steps].flatMap((st) => {
    const pl = places[st.place ?? story.place];
    return pl ? sourceNotices((st.modules ?? story.modules).map((id) => modules[id]), pl, lang) : [];
  }))]);

  return (
    <div className="space-view video-export" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <div className="export-stage">
        {!drive && <ExportNowLine now={now ?? exportNow(clip, cuesOf(clip, manifest, lang), 0, lang, placeLabel)} running={running} />}
        <canvas ref={preview} className={`export-preview fmt-${format}`} aria-hidden="true" />
      </div>
      <header className="space-head panel">
        <span className="eyebrow accent mono">{story.title[lang]}</span>
        <h2 id="export-title">{t.title}</h2>
        <fieldset className="export-group" disabled={running}>
          <legend className="small">{t.platform}</legend>
          <div className="segmented" role="group">
            {(['full', 'x', 'tiktok', 'instagram', 'linkedin', 'youtube'] as Platform[]).map((p) => (
              <button key={p} type="button" aria-pressed={platform === p} className={platform === p ? 'is-active' : ''}
                onClick={() => { setPlatform(p); if (p !== 'full') setFormat(PLATFORM[p].format); }}>{p !== 'full' && (story.cuts?.[p] ?? (p === 'instagram' ? story.cuts?.tiktok : undefined)) ? t.platforms[p].replace(/\d+ s$/, `${Math.round(totalSeconds(cutFor(story, p)))} s`) : t.platforms[p]}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className="export-group" disabled={running}>
          <legend className="small">{t.format}</legend>
          <div className="segmented" role="group">
            {(['16x9', '4x5', '1x1', '9x16'] as Format[]).map((f) => <button key={f} type="button" aria-pressed={format === f} className={format === f ? 'is-active' : ''} onClick={() => setFormat(f)}>{f.replace('x', ':')}</button>)}
          </div>
          {BIG[format] && <button type="button" className="chip" aria-pressed={big} onClick={() => setBig((v) => !v)}>{BIG[format]!.join(' x ')}</button>}
          <button type="button" className="chip" aria-pressed={caption !== 'none'} onClick={() => setCaption((v) => (v === 'card' ? 'subtitle' : v === 'subtitle' ? 'none' : 'card'))}>{{ card: i18nText(lang, 'export.stepTextCard'), subtitle: i18nText(lang, 'export.stepTextBurnedSubtitle'), none: i18nText(lang, 'export.noTextCleanVariant') }[caption]}</button>
        </fieldset>
        <fieldset className="export-group" disabled={running}>
          <legend className="small">{t.cards}</legend>
          <div className="moment-row">
            {KINDS.map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={asked.includes(k)} onClick={() => setAsked((a) => (a.includes(k) ? a.filter((x) => x !== k) : KINDS.filter((x) => x === k || a.includes(x))))}>{t.kinds[k]}</button>
            ))}
          </div>
        </fieldset>
        <label className="small export-option">
          <input type="checkbox" checked={filmGrade} disabled={running} onChange={(e) => setFilmGrade(e.target.checked)} /> {t.filmGrade}
        </label>
        <label className="small export-option">
          <input type="checkbox" checked={motionBlur} disabled={running} onChange={(e) => setMotionBlur(e.target.checked)} /> {t.motionBlur}
        </label>
        <p className="small muted">{drive ? Math.round(recordingSeconds(drive)) : totalSeconds(clip)} {t.seconds} · {sizeOf(format).join(' x ')} · {FPS} fps · H.264 {clipBitrate(...sizeOf(format)) / 1e6} Mbit/s</p>
        {/* A map frame takes about half a second to settle here; a held frame only redraws the cards. */}
        {/* The day's whole package (every format, cut, language, the covers and texts) is made outside the browser. */}
        {!drive && <p className="small muted">{t.pack} <code>npm run pack</code></p>}
        {!running && !result && <p className="small">{t.estimate}: ~{Math.max(1, Math.round(estimateSeconds(clip, 0.6, 0.03, FPS, motionBlur ? SUBFRAMES : 1) / 60))} {t.minutes}</p>}
        {!running && !result && <button type="button" className="primary-action export-start" onClick={() => void run()}><Film size={14} strokeWidth={1.5} aria-hidden="true" /> {t.start}</button>}
        {!running && !result && labelled.length > 1 && applyStep && <button type="button" className="chip" onClick={() => void runGrid()}>{t.grid}</button>}
        {running && progress && (
          <>
            <progress max={progress.total} value={progress.frame} data-end-frame={progress.end?.frame} data-end-total={progress.end?.total} />
            <p className="small mono" aria-live="polite">{t.frame} {progress.frame} {t.of} {progress.total}{progress.left !== undefined ? ` · ${t.left} ~${Math.max(1, Math.round(progress.left / 60))} ${t.minutes}` : ''}{progress.end ? ` · ${t.endFrame} ${progress.end.frame} ${t.of} ${progress.end.total}` : ''}</p>
            <button type="button" className="chip" onClick={() => { cancel.current = true; }}>{t.cancel}</button>
          </>
        )}
        {note && <p className="small" role="status">{note}</p>}
        {result && <p className="small" aria-live="polite">{t.done}: <a href={result.url} download={result.name}>{result.name.endsWith('.png') ? 'PNG' : t.download}</a> <span className="mono">({result.name})</span>{result.subs && <> · <a href={result.subs.vtt} download={result.subs.vttName}>{i18nText(lang, 'export.subtitles')} .vtt</a> · <a href={result.subs.srt} download={result.subs.srtName}>.srt</a></>}{result.thumb && <> · <a href={result.thumb.url} download={result.thumb.name}>{i18nText(lang, 'export.thumbnail')} PNG</a></>}{result.view && <> · <a href={result.view} target="_blank" rel="noreferrer">{i18nText(lang, 'export.openThisExactView')}</a></>}</p>}
        {error && <p className="small" role="alert">{error}</p>}
        <WithheldNote result={clipGate} lang={lang} />
        <p className="small muted">{t.note}</p>
        <p className="small share-file-note">{fileNote}</p>
      </header>
      {!running && <button ref={closeBtn} type="button" className="icon-button space-close" onClick={onClose} aria-label={t.close} title={t.close}><X size={16} strokeWidth={1.5} aria-hidden="true" /></button>}
    </div>
  );
}
