// SPDX-License-Identifier: Apache-2.0
// The scene of a story as the viewer plays it: its map (MapView: the step's theme, layers, effects, light, 3D) and its
// clip (ClipPreview: the camera, the clock, the cards, the charts, the numbers, the ending), driven by the same hooks
// the viewer's own page uses, with none of its interface. The page around it (the story panel, the controls) is the
// story library's; it asks the scene for a step, for the video, and hears where the video is.
import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { fillNumbers } from '@orizont3d/data/manifest';
import { pitchesAt, type PitchesLook } from '@orizont3d/viewer/ui/data-story/pitches';
import { createRoot } from 'react-dom/client';

import { clipScale } from '@orizont3d/viewer/ui/clip-overlay/hectare-run';
import { reliefNote } from '@orizont3d/viewer/core/scale';
import { sourceAt } from '@orizont3d/viewer/ui/clip-source';
import { specLegendRows, type LegendSpec } from '@orizont3d/viewer/ui/clip-minimap';
import { useOwnDem } from './dem';

declare const __OWN_DEM__: string;
useOwnDem(__OWN_DEM__ || undefined);
import '@orizont3d/viewer/index.css';
import type { Map as MLMap } from 'maplibre-gl';
import { NavigationControl } from 'maplibre-gl';
import content from 'virtual:scene-content';
import { loadContent } from '@orizont3d/viewer/core/load-content';
import { fillPlaces, places } from '@orizont3d/viewer/core/config';
import { fillStories, storyById, type Story } from '@orizont3d/viewer/core/stories';
import { prepareStory, storyFiles } from '@orizont3d/viewer/core/content';
import { fxOf } from '@orizont3d/viewer/core/fx';
import { activeModules } from '@orizont3d/viewer/core/module';
import { modules as allModules } from '@orizont3d/viewer/core/modules';
import { stepState } from '@orizont3d/viewer/core/step-state';
import { stepThemes } from '@orizont3d/viewer/core/step-theme';
import { initialState } from '@orizont3d/viewer/core/initial-state';
import { prefersReducedMotion } from '@orizont3d/viewer/core/motion';
import { clipShows } from '@orizont3d/viewer/core/clip-shows';
import { useBoundary } from '@orizont3d/viewer/core/boundary';
import { getClipReveal, setClipReveal, subscribeClipReveal } from '@orizont3d/viewer/core/clip-reveal';
import { clipYear } from '@orizont3d/viewer/ui/clip-overlay/clip-year';
import { defaultClipCards } from '@orizont3d/viewer/core/series-cards';
import type { AppState, Camera, HandoffCamera } from '@orizont3d/viewer/core/types';
import { MapView } from '@orizont3d/viewer/map/MapView';
import { setClip } from '@orizont3d/viewer/map/clip-plan';
import { setClipState } from '@orizont3d/viewer/ui/clip-state';
import { readingClip } from '@orizont3d/viewer/core/reading-clip';
import { hasEnding } from '@orizont3d/viewer/core/story-ending';
import { endingSecondsOf } from '@orizont3d/viewer/core/play-seek';
import { wantsEndTitles } from '@orizont3d/viewer/ui/clip-overlay/end-title-draw';
import { SCENE_FIELDS } from '@orizont3d/viewer/core/step-elements';
import { arrivalOf, secondOf } from '@orizont3d/viewer/core/render-step';
import { applyClipFov } from '@orizont3d/viewer/map/clip-camera';
// the steps a reader sees (the Video's, the checked ones): the one rule of the page and the engine
import { SHOWN_RULE, shownSteps, shownStory } from '@orizont3d/maplibre-story/layout/story-settings.js';
import { drawnCapOf, drawnFromOf, drawnInputOf, drawnSourcesReady, setDrawnSources } from '@orizont3d/viewer/map/drawn-scene';
import { drapeDrawnSheet, sheetBuildings, undrapeDrawnSheet } from '@orizont3d/viewer/map/drawn-sheet';
import { circleOnScreen, sheetWindowOnScreen } from '@orizont3d/viewer/map/sheet-window';
import { DrawnPaper } from '@orizont3d/viewer/ui/DrawnPaper';
import { clipCardVars, clipColors } from '@orizont3d/viewer/ui/clip-theme';
import { readCardColors } from '@orizont3d/viewer/ui/draw-cards';
import { drawnBackfill, DRAWN } from '@orizont3d/viewer/core/drawn-reveal';
import { portalNow } from '@orizont3d/viewer/map/portal';
import { dataUrl as paperDataUrl } from '@orizont3d/data/data';
import { useClockRun, useEpochRun } from '@orizont3d/viewer/ui/use-clocks';
import { useMapTheme, useShownTheme, useStepLook, useStepLookSync } from '@orizont3d/viewer/app/use-shown-theme';
import { useOpenStory } from '@orizont3d/viewer/app/use-open-story';
import { useStoryPlayback } from '@orizont3d/viewer/app/use-story-playback';
import { useStepMapFx } from '@orizont3d/viewer/app/use-step-map-fx';
import { useFxSources } from '@orizont3d/viewer/app/use-map-effects';
import { useStoryStepOnMap } from '@orizont3d/viewer/app/use-story-step-on-map';
import { useThemeCssVars } from '@orizont3d/viewer/app/use-page-sync';
import { useSubunits } from '@orizont3d/viewer/core/subunits';
import { useLayerInspection } from '@orizont3d/viewer/app/use-layer-inspection';

import { StepChart } from './step-chart';
import { createStoryOverlay, type OverlayLooks, type StoryOverlay } from './story-overlay';
const ClipPreview = lazy(() => import('@orizont3d/viewer/ui/ClipPreview').then((m) => ({ default: m.ClipPreview })));

type Lang = 'en' | 'ro';
type Listener = (e: { type: 'step' | 'video' | 'end' | 'pause' | 'notes'; index: number; open?: boolean }) => void;

/** What the page drives: set by the host component once it runs. */
interface Remote { end?: (share: number | null) => void; buildings?: (i: number) => { mode: string; facades: boolean; ink: boolean } | null; epoch?: () => number | null; year?: () => number | null; pitches?: (i: number) => { count: number; head: string; sub: string } | null; fill?: (text: string) => string | null; scroll?: (progress: number, step: number, share?: number) => void; arrival?: (i: number) => number; chartsAt?: Map<number, HTMLElement>; notes?: { scale: string | null; source: string | null }[]; charts?: (at: Map<number, HTMLElement>) => void; show?: (i: number, running?: boolean, left?: number) => void; run?: (on: boolean, left?: number) => void; video?: (open: boolean, from?: number) => void }

let filled: Promise<void> | null = null;
/** The viewer's own content, then the place and the stories of these examples over it, prepared as the viewer does. */
function fill(): Promise<void> {
  if (!filled) filled = loadContent().then(() => {
    fillPlaces(content.places as never);
    const ours = Object.fromEntries(Object.entries(content.stories).map(([id, s]) => [`stories/${id}.json`, prepareStory(s as unknown as Story)]));
    fillStories({ ...storyFiles, ...ours });
  });
  return filled;
}

function Host({ id, lang, remote, emit, onMap, allSteps = false }: { id: string; lang: Lang; remote: Remote; emit: Listener; onMap: (m: MLMap) => void; allSteps?: boolean }) {
  const written = storyById(id)!;
  const [state, setState] = useState<AppState>(() => ({ ...initialState(), ...stepState(written, 0), story: id, home: false, view: 'map', mode: undefined, lang, step: 0 } as AppState));
  const reducedMotion = useMemo(prefersReducedMotion, []);
  const place = places[state.place];
  const update = (patch: Partial<AppState>) => setState((s) => ({ ...s, ...patch }));
  const { stepLook, setStepLook, stepZoom, setStepZoom } = useStepLook();
  const { lookTheme, theme } = useShownTheme({ themeId: state.theme, presetName: null, tune: {}, stepLook, stepZoom, lite: false, story: written });
  useThemeCssVars(theme);
  const looks = fxOf(theme);
  const realSky = (looks.clouds.mode !== 'off' && looks.clouds.source === 'real') || looks.precip.source === 'real' || looks.snow.cover === 'real';
  const active = useMemo(() => activeModules(state.modules, allModules, place), [state.modules, place]);
  const clock = useClockRun(place.timezone, update);
  const { runClock, stopClock } = clock;
  const { setEpochRun, revealYear, runEpochs } = useEpochRun(looks.reveal, reducedMotion, update);
  const revealMod = useMemo(() => active.find((m) => m.epochs && m.requires.includes('buildings')), [active]);
  const clipYearNow = useSyncExternalStore(subscribeClipReveal, getClipReveal, () => null);
  const yearShown = clipYearNow ?? revealYear;
  const reveal = useMemo(() => (yearShown !== null && revealMod ? { year: yearShown, mod: revealMod } : null), [yearShown, revealMod]);
  const [go, setGo] = useState<{ id: number; cam?: Camera; duration?: number; from?: HandoffCamera; delay?: number }>({ id: 0 });
  const goTo = (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => setGo((g) => ({ id: g.id + 1, cam, duration, from, delay }));
  const { story: openStory, manifest, play, setPlay, playCut, playPitch, still, coverStill } = useOpenStory(state, place);
  // the reading and its Video run the steps the reader sees only (layout/story-settings.js): a Story-only step's layers
  // and camera never run; the Video plays the same clip (it leaves those steps out itself)
  const story = useMemo(() => (openStory ? shownStory(openStory, { all: allSteps }) : openStory), [openStory, allSteps]);
  const mapTheme = useMapTheme(theme, story);
  // the neighbourhood names on the map, as the exported clips have them (the metric only where the story asks for it)
  const subunits = useSubunits(place);
  const { exportLabels } = useLayerInspection({ active, inspectId: undefined, subunits, lang, story: story ?? null, rows: {} });
  const [video, setVideo] = useState(false);
  const [storyRun, setStoryRun] = useState(false);
  // the clip's looks kept the same objects while their contents stay (the scene renders on every clock tick; a new
  // object each time would start the clip's drawing loop over, its time display never updated)
  const same = <T,>(v: T): T => { const k = JSON.stringify(v ?? null); const r = useRef<{ k: string; v: T } | null>(null); if (!r.current || r.current.k !== k) r.current = { k, v }; return r.current.v; };
  const asked = same(story ? (state.cards?.length ? state.cards : defaultClipCards(story)) : []);
  const cardsLook = same(looks.cards), hud = same(looks.hud), revealLook = same(looks.reveal), nightVeil = same(looks.nightVeil);
  const clipView = !!(story && play && !play.paused && (video || storyRun));
  const [, setMapLocked] = useState(true);
  const [mapInst, setMapInst] = useState<MLMap | null>(null);
  // what else the reading shows at its moment (set below, once the clip and the overlay are there)
  const onMoment = useRef<(i: number, p: number) => void>(() => undefined);
  const playback = useStoryPlayback({ state, setState, update, goTo, reducedMotion, story, play, setPlay, clipView, stopClock, runClock, setEpochRun, runEpochs, unlock: () => undefined, markPlayed: () => undefined, setMapLocked, setStepLook, setStepZoom, map: mapInst, onMoment: (i, p) => onMoment.current(i, p) });
  const { moveTo, showStep } = playback;
  // a paint property a layer does not have is read as "none" (the clip's legend asks every layer for its color),
  // not as an error that stops the clip before its first frame
  useEffect(() => {
    if (!mapInst) return;
    const m = mapInst as MLMap & { __safePaint?: boolean };
    if (m.__safePaint) return;
    const own = m.getPaintProperty.bind(m);
    m.getPaintProperty = ((id: string, prop: string) => { try { return own(id, prop as never); } catch { return undefined; } }) as MLMap['getPaintProperty'];
    m.__safePaint = true;
  }, [mapInst]);
  const fxSrc = useFxSources(looks, place);
  const outline = useBoundary(place, manifest);
  const stepIndex = play ? play.step : 0;
  // the 3D effects a step does not use are hidden when another step uses them again, else removed (map/clip-plan.ts).
  // The video only goes forward ("later" steps); the reading goes back too: there every step of the story counts, so
  // the trees, the park, the cars are hidden and shown again, not rebuilt on each scroll back
  useMemo(() => setClip(story?.steps as never, video ? stepIndex : -1), [story, stepIndex, video]);
  const stepOwn = story?.steps[stepIndex];
  useStepLookSync(stepOwn, false, setStepLook, setStepZoom);
  const { mapOpacity, fx } = useStepMapFx({ story, stepIndex, mapInst, place, lang, manifest, exportOpen: false, opacity: {} });
  useStoryStepOnMap({ story, play, stepIndex, clipView, driving: false, exportOpen: false, mapInst, lang, manifest, reducedMotion, moveTo, clocked: true });
  const terrainBase = place.sources.terrain ? state.modules.map((m) => allModules[m]?.terrain).find((x): x is number => !!x) : undefined;

  // the story opens on its first step, paused (the page's reading); the page moves it from here
  useEffect(() => { if (story && !play) setPlay({ step: 0, paused: true }); }, [story, play, setPlay]);
  const playRef = useRef(play); playRef.current = play;
  // the story's play: the clip itself (its clock, its charts, cards, legend and sources) drawn beside the story's
  // panel, `left` pixels in; the page follows its steps
  const storyFrame = (left: number | null) => {
    const w = window as unknown as { __storyFrame?: { left: number } };
    if (left === null) { delete w.__storyFrame; document.documentElement.classList.remove('is-story-play'); }
    else { w.__storyFrame = { left }; document.documentElement.style.setProperty('--story-left', `${left}px`); document.documentElement.classList.add('is-story-play'); }
  };
  const lastLeft = useRef(0);
  // the page's reading (scrollytelling): the step's look, from the same story file as the video; the scroll then moves
  // the camera between the steps' views and runs the step's clock and epochs (remote.scroll)
  remote.show = (i, running = false, left?: number) => {
    if (!story) return;
    if (left !== undefined) lastLeft.current = left;
    if (running && storyRun) { moveTo(i); return; }
    leaveEnd(); setVideo(false); setStoryRun(false); storyFrame(null);
    setPlay({ step: i, paused: true });
    // in the reading the scroll runs the step's clock and years (remote.scroll): no timer of their own
    stopClock(); setEpochRun(null); playback.readStep(i);
  };
  // the video's own elements over the reading's map, at the scroll's moment (./story-overlay.ts)
  const overlay = useRef<StoryOverlay | null>(null);
  // after the last step the scroll reads the Video's ending (null: the reader is on the steps)
  const atEnd = useRef<number | null>(null);
  // the step's looks on the frame, the same the Video's preview is given (below)
  const overlayLooks = useRef<OverlayLooks>(null!);
  overlayLooks.current = { cards: cardsLook, hud, reveal: revealLook, nightVeil, timecode: looks.timecode.enabled, weather: manifest?.clouds?.extracted ?? null };
  useEffect(() => {
    if (!mapInst || !story || !manifest) return;
    let live = true, made: StoryOverlay | null = null;
    void createStoryOverlay({ map: mapInst, story, manifest, lang, reduced: reducedMotion, all: allSteps, looks: () => overlayLooks.current, card: (i) => document.querySelector<HTMLElement>(`#step-${i + 1} .play-card-inner`) })
      .then((x) => { if (live) { made = x; overlay.current = x; x.at(playRef.current?.step ?? 0); if (atEnd.current !== null) x.end(atEnd.current); } else x.destroy(); })
      .catch((e) => console.warn(e));
    return () => { live = false; made?.destroy(); overlay.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapInst, story, manifest, lang]);
  useEffect(() => { overlay.current?.show(!video && !storyRun); }, [video, storyRun]);
  // a module's layers leave the map with the module: the modules the step before had and this one has not (as the
  // map resolves them, `active`) have all their layers hidden, their extra rings or labels included
  const shownMods = useRef<Set<string>>(new Set());
  useEffect(() => {
    const m = mapInst; if (!m) return;
    const now = new Set(active.map((x) => x.id));
    const gone = [...shownMods.current].filter((id) => !now.has(id));
    shownMods.current = now;
    if (!gone.length) return;
    const hide = () => {
      if (!m.isStyleLoaded()) return;
      for (const l of m.getStyle().layers ?? []) {
        if (!l.id.startsWith('od:')) continue;
        const id = l.id.slice(3);
        if (gone.some((k) => id === k || id.startsWith(`${k}-`)) && !now.has(id) && m.getLayoutProperty(l.id, 'visibility') !== 'none') m.setLayoutProperty(l.id, 'visibility', 'none');
      }
    };
    hide(); m.once('idle', hide);
  }, [mapInst, active]);
  // the reading's clip clock: the step's effects (the trees' bloom, a rise, a sweep) at the scroll's moment, set by the
  // same function the clip sets them with on each frame (ui/clip-state.ts): the step's start + the share read of it
  const clipOf = useMemo(() => (story ? readingClip(story) : null), [story]);
  onMoment.current = (i, p) => {
    overlay.current?.at(i + Math.min(p, 1 - 1e-6));
    if (!clipOf) return;
    const time = secondOf(clipOf, i, p);
    try { const { fov } = setClipState(clipOf, time, false, lang, manifest); if (mapInst) applyClipFov(mapInst, fov); } catch (e) { console.warn(e); }
    // the year the clip shows at that moment (a reveal's rise, the module's epochs), from the one function the video's
    // counter, the map's rise and the export read (core/clip-fx.ts clipReveal): the reading's years follow its scroll,
    // never a clock of their own
    try { setClipReveal(reducedMotion ? null : clipYear(clipOf, time, undefined, manifest).value ?? null); } catch (e) { console.warn(e); }
  };
  // the story's numbers ({ring.perimeter_km_round}) filled from the place's manifest, for the page's own text (null:
  // not loaded) the step's football pitches as the video counts them at the step's end, for the page's card
  // (ui/data-story/pitches.ts; the map keeps the city clear)
  remote.pitches = (i) => { const st = story?.steps[i]; const look = (st?.fx as { pitches?: PitchesLook } | undefined)?.pitches; if (!st || !look?.enabled || !manifest) return null; const u = Math.max(0, ((look as { to?: number }).to ?? st.duration - 0.3) - 0.05); const p = pitchesAt(look, u, st.duration, manifest, lang, true); return p ? { count: p.count, head: p.head, sub: p.sub } : null; };
  remote.fill = (t) => (manifest ? fillNumbers(t, manifest, lang, null) : null);
  // how a step draws the buildings (its theme with its preset and effects, as the map shows it): the page's legend lists
  // the height classes only where the buildings are colored by height ('ramp', no facades, no ink)
  remote.buildings = (i) => { const st = story?.steps[i]; if (!st || !story) return null; try { const raw = stepThemes(st.theme ?? story.theme, (st as { preset?: string }).preset, st.fx as Record<string, unknown> | undefined, {}, null).raw; const lk = fxOf(raw); return { mode: lk.extrusion.mode, facades: !!lk.realFacade.enabled, ink: !!lk.ink.enabled }; } catch { return null; } };
  // the year the map shows now while a step runs its epochs (the app's year counter; the page puts it in the card)
  remote.epoch = () => (typeof state.epoch === 'number' ? state.epoch : null);
  // the year of the step's year run as the reading shows it now: the clip's year (above), else the map's epoch; the page
  // puts it in the step's card (the video's year counter, never over the reading's map)
  remote.year = () => { const y = getClipReveal(); return typeof y === 'number' ? y : remote.epoch?.() ?? null; };
  remote.scroll = (progress, i, share) => {
    if (!story || video || storyRun || atEnd.current !== null || !(i >= 0 && i < story.steps.length)) return;
    playback.onScrollProgress(progress, i, share);
  };
  remote.end = (share) => {
    if (!story || video || storyRun || share === atEnd.current) return;
    const was = atEnd.current; atEnd.current = share;
    if (share !== null && was === null) playback.readEnding(true);
    overlay.current?.end(share);
    if (share === null) playback.readEnding(false);
  };
  // the ending left for a step shown by its number, the Video or the play
  const leaveEnd = () => { if (atEnd.current === null) return; atEnd.current = null; overlay.current?.end(null); playback.readEnding(false); };
  remote.arrival = (i) => (clipOf && !reducedMotion ? arrivalOf(clipOf, i) : 0);
  remote.run = (on, left = 0) => {
    if (!story || video) return;
    if (on) { leaveEnd(); playback.stopReading(); storyFrame(left); setStoryRun(true); setPlay((p) => ({ step: p?.step ?? 0, paused: false })); }
    else { setStoryRun(false); storyFrame(null); setPlay((p) => (p ? { step: p.step, paused: true } : p)); }
  };
  remote.video = (open, from) => {
    if (!story) return;
    setStoryRun(false); storyFrame(null);
    if (!open) { setVideo(false); setPlay((p) => (p ? { step: p.step, paused: true } : p)); return; }
    const i = from ?? playRef.current?.step ?? 0;
    leaveEnd(); playback.stopReading(); setVideo(true); setPlay({ step: i, paused: false }); showStep(story, i, 3);
  };
  // the story's play ends on its last step (the fly-out to the globe and the end card are the video's)
  useEffect(() => {
    if (!storyRun || !play?.ending) return;
    setStoryRun(false); storyFrame(null);
    setPlay({ step: story ? story.steps.length - 1 : 0, paused: true });
    emit({ type: 'end', index: story ? story.steps.length - 1 : 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyRun, play?.ending]);
  // each step's chart in its card on the page (where the page asked for it)
  const [chartAt, setChartAt] = useState<Map<number, HTMLElement>>(() => remote.chartsAt ?? new Map());
  remote.charts = (at) => setChartAt(new Map(at));
  const stepCharts = story ? [...chartAt].map(([i, el]) => {
    const [layer, id] = (el.dataset.chart ?? '').split('.');
    const sr = layer ? manifest?.[layer]?.series?.find((x) => x.id === id) : undefined;
    return sr ? createPortal(<StepChart series={sr} lang={lang} />, el, `chart-${i}`) : null;
  }) : null;
  // the video's card for the page: the colours the video's cards take for the step's theme (its panel at the cards'
  // glass, its text, muted text and key held at AA over it, its line), written on the page for its cards, header and
  // legend box (layout/story.css reads them: the page's tokens come from the video's, never the reverse)
  useEffect(() => {
    const vars = clipCardVars(clipColors(readCardColors())), root = document.documentElement.style;
    for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
  }, [theme]);
  // the page's own charts in the video's colors: the theme's tokens held at AA over the card, as the video's cards
  // take them (ui/clip-theme.ts clipColors); the theme's bare tokens were the default dark ones on a light paper
  useEffect(() => {
    const c = clipColors(readCardColors());
    const vars: Record<string, string> = { '--text-primary': c.text, '--text-secondary': c.secondary, '--text-muted': c.muted ?? c.secondary, '--accent-primary': c.accent, '--accent-graphic': c.accent };
    for (const el of chartAt.values()) for (const [k, v] of Object.entries(vars)) if (v) el.style.setProperty(k, v);
  }, [chartAt, theme]);
  // each step's scales (the relief's exaggeration) and sources, as the video writes them, for the page's panel
  useEffect(() => {
    if (!story || !manifest) return;
    let t = 0;
    const notes = story.steps.map((st) => {
      const at = t + Math.min(0.5, st.duration / 2); t += st.duration;
      let scale: string | null = null, source: string | null = null;
      try { scale = clipScale({ story, manifest }, st, 0, lang, true); } catch { /* none */ }
      try { source = sourceAt(story, at, !!st.chart, lang); } catch { /* none */ }
      return { scale, source };
    });
    remote.notes = notes;
    emit({ type: 'notes', index: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, manifest, lang]);
  // where the video is, for the page's dots; its end and its close
  const last = useRef(-1);
  useEffect(() => { if (play && play.step !== last.current) { last.current = play.step; emit({ type: 'step', index: play.step }); } }, [play, emit]);
  useEffect(() => { if (mapInst) onMap(mapInst); }, [mapInst, onMap]);

  const sheetOver = looks.drawn.enabled && (looks.drawn.sheet ?? 1) >= 0.9;
  useEffect(() => {
    const m = mapInst; if (!m) return;
    const ids = ['od:cladiri-3d', 'od:cladiri-3d-ghost', 'od:cladiri-3d-ghost-edge'];
    const saved = new Map<string, unknown>();
    const apply = () => { for (const id of ids) { if (!m.getLayer(id)) continue; if (!saved.has(id)) saved.set(id, m.getPaintProperty(id, 'fill-extrusion-opacity' as never)); if (m.getPaintProperty(id, 'fill-extrusion-opacity' as never) !== 0) m.setPaintProperty(id, 'fill-extrusion-opacity' as never, 0 as never); } };
    if (!sheetOver) return;
    apply(); m.on('styledata', apply);
    return () => { m.off('styledata', apply); for (const [id, v] of saved) if (m.getLayer(id)) m.setPaintProperty(id, 'fill-extrusion-opacity' as never, (v ?? 1) as never); };
  }, [mapInst, sheetOver]);
  const paperBackfill = useMemo(() => (story ? drawnBackfill(story.steps, stepIndex, DRAWN) : undefined), [story, stepIndex]);
  const drawn = looks.drawn.enabled ? {
    look: looks.drawn, paper: looks.drawn.paper || theme.palette.bg,
    input: (lk = looks.drawn) => (mapInst ? drawnInputOf(mapInst, place.id, drawnCapOf(lk), drawnFromOf(lk)) : null),
    window: (at?: unknown) => (mapInst ? (at ? circleOnScreen(mapInst, at as never) : sheetWindowOnScreen(mapInst, theme)) : null),
    ready: (lk = looks.drawn) => drawnSourcesReady(mapInst, place.id, lk),
    project: (ll: [number, number]) => { if (!mapInst) return null; const p = mapInst.project(ll); return [p.x, p.y] as [number, number]; },
    unproject: (p: [number, number]) => { if (!mapInst) return null; const l = mapInst.unproject(p); return [l.lng, l.lat] as [number, number]; },
    zoom: () => mapInst?.getZoom() ?? 0,
    preload: (ls: unknown[]) => { if (mapInst) for (const l of ls) setDrawnSources(mapInst, place, l as never); },
    drape: (c: unknown, k: unknown) => { if (mapInst) { drapeDrawnSheet(mapInst, c as never, k as never); sheetBuildings(mapInst, place); } },
    undrape: () => { if (mapInst) undrapeDrawnSheet(mapInst); },
  } : undefined;

  return (
    <>
      <MapView
        place={place} theme={mapTheme} lookTheme={lookTheme} modules={active} time={state.t} projection={state.projection} camera={state.cam}
        reducedMotion={reducedMotion} drift={!!play && !play.paused} still={false} home={false}
        moment={{ when: null, quakes: [] } as never} cities={[]} onPickCity={() => undefined}
        labels={exportLabels} opacity={mapOpacity} variant={state.variant} epoch={state.epoch} scene={state.scene} storyFx={fx}
        declutter={!!story && !clipShows(story).landmarks} effects={story?.effects} outline={outline}
        label={place.name[lang]} onCameraChange={(cam) => update({ cam })} onMap={setMapInst} reveal={reveal} go={go}
        onFeatures={() => undefined} onLoading={() => undefined} onContextLost={() => undefined} {...({ onContextRestored: () => undefined } as unknown as Record<string, never>)}
        {...({} as Record<string, never>)}
      />
      {/* the drawn paper over the map in the reading, as the app lays it (app/MapOverlays.tsx MapPapers); the video draws its own */}
      {looks.drawn.enabled && !clipView && !play?.ending && (
        <DrawnPaper look={looks.drawn} paper={looks.drawn.paper || theme.palette.bg} reducedMotion={reducedMotion} map={mapInst} placeId={place.id} place={place}
          backfill={paperBackfill} window={mapInst ? () => { const p = portalNow(mapInst); return p ? circleOnScreen(mapInst, p) : sheetWindowOnScreen(mapInst, theme); } : undefined}
          trees={{ mapped: place.sources.trees?.kind === 'pmtiles' ? `pmtiles://${paperDataUrl(place.sources.trees.url)}` : undefined, canopy: place.sources['trees-canopy']?.kind === 'pmtiles' ? `pmtiles://${paperDataUrl(place.sources['trees-canopy'].url)}` : undefined }} />
      )}
      {clipView && story && (
        <Suspense fallback={null}>
          <ClipPreview platform={playCut ?? (playPitch ? 'x' : 'full')} story={story} manifest={manifest} lang={lang} step={play!.step} ending={!!play!.ending} reducedMotion={reducedMotion}
            drawn={drawn as never} asked={asked} cardsLook={cardsLook} hud={hud} revealLook={revealLook} nightVeil={nightVeil}
            showTimecode={looks.timecode.enabled} weather={{ extracted: manifest?.clouds?.extracted }}
            exaggeration={terrainBase && state.projection !== 'globe' ? terrainBase * looks.terrain.exaggeration : undefined}
            realClouds={realSky} fxSources={fxSrc} map={mapInst}
            onPause={() => { if (storyRun) { setStoryRun(false); storyFrame(null); setPlay((p) => (p ? { step: p.step, paused: true } : p)); emit({ type: 'pause', index: playRef.current?.step ?? 0 }); return; } setVideo(false); setPlay((p) => (p ? { step: p.step, paused: true } : p)); emit({ type: 'video', index: playRef.current?.step ?? 0, open: false }); }}
            onEnded={() => { setStoryRun(false); storyFrame(null); setVideo(false); setPlay((p) => (p ? { step: p.step, paused: true } : p)); emit({ type: 'end', index: playRef.current?.step ?? 0 }); }}
            held={!!play!.held}
            onClock={(t) => { const m = mapInst; if (t) update({ t }); if (m) void import('@orizont3d/viewer/map/style-layers').then((x) => { if (m.isStyleLoaded()) x.applyTime(m, place, theme, t ?? state.t); }); }}
            onHold={(held, into) => setPlay((p) => (p && p.held && held && p.into !== undefined ? p : p && { ...p, held, into }))}
            onStep={moveTo} startInto={play!.held ? play!.into : undefined} still={still && !!play!.held} cover={play!.held ? coverStill : false} />
        </Suspense>
      )}
      {stepCharts}
    </>
  );
}

export interface Scene {
  /** The MapLibre map the scene draws on (the viewer's own MapLibre). */
  map: MLMap;
  /** The story as the reader sees it: the steps its Video plays and the checked ones (layout/story-settings.js), in
   *  the story file's order; every step with `allSteps`. */
  story: Story;
  /** The steps it shows (story-settings.js): its rule, how many steps the story has, the indices it shows (from 0).
   *  The page shows the same ones (layout/story-page.js pageSteps). */
  /** `all`: every step and panel (a dev build's `?all-steps=1`). */
  shown: { rule: string; of: number; steps: number[]; /** every step and panel asked for (`?all-steps=1`) */ all?: boolean };
  /** The step fields the scene draws in the cards itself, with the Video's code: the page writes none of them. */
  docked: readonly string[];
  /** The page's reading: the step's look and the flight to it. */
  show(i: number, running?: boolean, left?: number): void;
  /** Each step's scales (relief) and sources, as the video writes them (after a 'notes' event). */
  notes(): { scale: string | null; source: string | null }[];
  /** The relief's exaggeration the map draws now (a step's lift included), in the words of the map's foot ("relief
   *  ×2.6", core/scale.ts reliefNote); '' at 1 or without terrain. The legend's scale line reads it. */
  relief(): string;
  /** The page's scroll: `progress` in steps (2.4 = 40 % of the way from the third card to the fourth), the step in
   *  view, and the moment of that step's clip drawn over the map (0 its start, 1 its end). */
  scroll(progress: number, step: number, share?: number): void;
  /** The ending's seconds (the fly-out and the end card, as the Video's), 0 without one: the page adds its scroll after
   *  the last step. */
  endingSeconds(): number;
  /** The ending at `share` (0..1) of it; null: back on the last step. */
  end(share: number | null): void;
  /** The share of step i after which its camera has arrived: where the page brings a step opened by its number. */
  arrival(i: number): number;
  /** The steps' charts drawn into the page's elements (step index to element, its `data-chart`). */
  charts(at: Map<number, HTMLElement>): void;
  /** A text with the story's numbers in braces, filled from the place's data; null while the data loads. */
  fill(text: string): string | null;
  /** The year the map shows now on a step that runs its epochs (x-epochRun), else null. */
  epoch(): number | null;
  /** The year of the step's year run as the reading shows it now (the clip's own year at the scroll's moment: a
   *  reveal's rise, the module's epochs), else the map's epoch, else null: the video's year counter, for the card. */
  year(): number | null;
  /** How step i draws the buildings: 'ramp' = by height (the legend's classes), else one color / by use; facades; ink. */
  buildings(i: number): { mode: string; facades: boolean; ink: boolean } | null;
  /** Step `i`'s football pitches as the video counts them (count, its line and what it measures); null without. */
  pitches(i: number): { count: number; head: string; sub: string } | null;
  /** The Video's own legend rows of step i (fx.legend), with their words and symbols, for "Layers and legend". */
  legend(i: number): ReturnType<typeof specLegendRows>;
  /** The page's play: the clip beside the panel (`left` pixels in), or stopped. */
  run(on: boolean, left?: number): void;
  /** The video: from step `from` (else the current one), or closed. */
  video(open: boolean, from?: number): void;
  on(cb: Listener): () => void;
  destroy(): void;
}

/** Mounts the scene of story `id` (a story of the content, e.g. "02-liniile-cluj") in `container`. */
/** Mounts the scene of a story: one of the built-in stories (`id`), or a story given at run time (`story`, in the
 *  scene's own format: theme, modules, effects, clip), on one of the built-in places. */
export async function mountScene(container: HTMLElement, opts: { id?: string; story?: Record<string, unknown>; lang: Lang; north?: boolean; allSteps?: boolean }): Promise<Scene> {
  await fill();
  if (opts.story) { const s = prepareStory(opts.story as unknown as Story); fillStories({ ...storyFiles, ...Object.fromEntries(Object.entries(content.stories).map(([id, x]) => [`stories/${id}.json`, prepareStory(x as unknown as Story)])), [`stories/${s.id}.json`]: s }); opts = { ...opts, id: s.id }; }
  if (!opts.id) throw new Error('a story id or a story is needed');
  const written = storyById(opts.id);
  if (!written) throw new Error(`story ${opts.id} is not in the content`);
  const keep = shownSteps(written.id, written.steps, { all: !!opts.allSteps });
  const story = shownStory(written, { all: !!opts.allSteps });
  const remote: Remote = {};
  const listeners = new Set<Listener>();
  const emit: Listener = (e) => { for (const l of listeners) l(e); };
  let fail: (e: unknown) => void = () => undefined;
  const root = createRoot(container, { onUncaughtError: (e) => fail(e) });
  const map = await new Promise<MLMap>((done, reject) => {
    let got = false;
    fail = (e) => { if (!got) reject(e); else console.error(e); };
    root.render(<Host id={opts.id!} lang={opts.lang} allSteps={!!opts.allSteps} remote={remote} emit={emit} onMap={(m) => { if (!got) { got = true; done(m); } }} />);
  });
  // MapLibre's own north
  if (opts.north !== false) map.addControl(new NavigationControl({ showZoom: false, visualizePitch: true }), 'bottom-right');
  return {
    map, story, docked: SCENE_FIELDS, shown: { rule: SHOWN_RULE, of: written.steps.length, steps: keep, all: !!opts.allSteps },
    show: (i, running, left) => remote.show?.(i, running, left),
    run: (on, left) => remote.run?.(on, left),
    scroll: (p, i, k) => remote.scroll?.(p, i, k),
    arrival: (i) => remote.arrival?.(i) ?? 0,
    endingSeconds: () => (hasEnding(story) && !wantsEndTitles(story) ? endingSecondsOf(story, prefersReducedMotion()) : 0),
    end: (share) => remote.end?.(share),
    charts: (at) => { remote.chartsAt = at; remote.charts?.(at); },
    notes: () => remote.notes ?? [],
    relief: () => reliefNote(map.getTerrain()?.exaggeration, opts.lang === 'ro' ? 'ro' : 'en'),
    fill: (t) => remote.fill?.(t) ?? null,
    epoch: () => remote.epoch?.() ?? null,
    year: () => remote.year?.() ?? null,
    buildings: (i) => remote.buildings?.(i) ?? null,
    pitches: (i) => remote.pitches?.(i) ?? null,
    // the Video's own legend of the step, its words and symbols, for the page's "Layers and legend"
    legend: (i) => specLegendRows((story.steps[i]?.fx as { legend?: LegendSpec[] } | undefined)?.legend, opts.lang === 'ro' ? 'ro' : 'en'),
    video: (open, from) => remote.video?.(open, from),
    on(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    destroy() { root.unmount(); listeners.clear(); },
  };
}
