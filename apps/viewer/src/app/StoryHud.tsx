import { Suspense, useCallback, useEffect } from 'react';
import { type Story } from '../core/stories';
import { SlideShow } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';
import type { FxSource } from '../core/fx-sources';
import { drawnCapOf, drawnFromOf, drawnInputOf, drawnSourcesReady, setDrawnSources } from '../map/drawn-scene';
import { drapeDrawnSheet, sheetBuildings, undrapeDrawnSheet } from '../map/drawn-sheet';
import { circleOnScreen, sheetWindowOnScreen } from '../map/sheet-window';
import { defaultClipCards } from '../core/series-cards';
import { FilmFrame } from '../ui/FilmFrame';
import type { Dispatch, SetStateAction } from 'react';
import type { useOpenStory } from './use-open-story';
import type { useStoryPlayback } from './use-story-playback';
import { ClipPreview, PlayStory } from './lazy-views';
import { PlayCorner } from '../ui/PlayCorner';
import type { AppView } from './view';
import { stepCamera } from '../core/step-state';
import { useExplored } from './use-explored';
import { useReadingClock } from './use-reading-clock';
import type { OdModule } from '../core/module';
import type { StoryLegendData } from '../ui/StoryLegend';

interface StoryHudProps {
  view: AppView;
  /** The open story and where its tour stands (both set: the piece is shown only while a tour is open). */
  story: Story;
  play: PlayState;
  playback: ReturnType<typeof useStoryPlayback>;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  /** The platform's cut the link asks Play for (`play=x`). */
  playCut: ReturnType<typeof useOpenStory>['playCut'];
  playPitch: boolean;
  /** The clip held at a moment of the link (`clipAt=`), and its cover. */
  still: boolean;
  coverStill: boolean | 'bare';
  /** Play shows the clip. */
  clipView: boolean;
  mapLocked: boolean;
  setMapLocked: (locked: boolean) => void;
  terrainBase: number | undefined;
  /** The clouds, the rain or the snow come from the recorded sky. */
  realSky: boolean;
  fxSrc: FxSource[];
  /** The place's layers and the Layers panel's switch, for the story's "Layers and legend" box in Story. */
  layers?: { available: OdModule[]; onToggle: (mod: OdModule, on: boolean) => void };
}

/** The open story over the map: the slides, or the clip (while Play runs) with the story's page and its controls. */
export function StoryHud({ view, story, play, playback, setPlay, playCut, playPitch, still, coverStill, clipView, mapLocked, setMapLocked, terrainBase, realSky, fxSrc, layers }: StoryHudProps) {
  const { state, update, lang, place, theme, looks, mapInst, manifest, reducedMotion } = view;
  const { moveTo, onStopStory, onLeave, pauseTour, endTour, onScrollProgress, setPageMoment, togglePlay } = playback;
  // The reader moved the map on a paused step (Story, not the clip, not the scroll): its card offers the step's view
  // again. Only the camera goes back (goTo), so no source, layer or theme is made again between steps.
  const stepIndex = Math.min(play.step, story.steps.length - 1);
  const [explored, settled] = useExplored(mapInst, `${story.id}:${stepIndex}`, play.paused && !clipView && !play.ending && state.mode !== 'scroll' && state.mode !== 'slides');
  const backToStep = explored ? () => { settled(); view.goTo(stepCamera(story, stepIndex), reducedMotion ? 0 : 1.5); } : undefined;
  // In Story the scroll is the step's clock (the bloom, the ribbon, the card's chart), as in the examples
  const clockOn = !clipView && state.mode !== 'slides';
  const toClock = useReadingClock(story, lang, manifest, reducedMotion, clockOn, play.step);
  useEffect(() => { setPageMoment((step, p) => toClock(step + p - 0.5, step)); return () => setPageMoment(null); }, [setPageMoment, toClock]);
  const onScroll = useCallback((progress: number, at: number) => onScrollProgress(progress, at), [onScrollProgress]);
  // The "Layers and legend" box at the top right, in Story only (Video's clip has its own legend)
  const legend: StoryLegendData | undefined = !clipView && layers ? {
    place, theme, activeIds: state.modules, variant: state.variant, available: layers.available, onToggle: layers.onToggle,
    opacity: (story.steps[stepIndex] as { opacity?: Record<string, number> } | undefined)?.opacity,
    buildings: { mode: looks.extrusion.mode, facades: looks.realFacade.enabled, ink: looks.ink.enabled },
  } : undefined;
  // The corner's "Map", Escape in Story (PlayStory) and in Video (the clip's own Escape) and the browser's Back
  // (PlayStory's history entry) all leave the same way; Story / Video is `play.paused`.
  return (
    <Suspense fallback={null}>{state.mode === 'slides' ? (
        <SlideShow story={story} lang={lang} manifest={manifest} step={play.step} locked={mapLocked} onStep={moveTo} onLock={setMapLocked} onExit={onStopStory} />
      ) : (
        <>
          {clipView && story.film && <FilmFrame dir={story.film.dir} lang={lang} title={story.title[lang]} onClose={onLeave} />}
          {clipView && !story.film && <Suspense fallback={null}><ClipPreview platform={playCut ?? (playPitch ? 'x' : 'full')} story={story} manifest={manifest} lang={lang} step={play.step} ending={!!play.ending} reducedMotion={reducedMotion} drawn={looks.drawn.enabled ? { look: looks.drawn, paper: looks.drawn.paper || theme.palette.bg, input: (lk = looks.drawn) => (mapInst ? drawnInputOf(mapInst, place.id, drawnCapOf(lk), drawnFromOf(lk)) : null), window: (at) => (mapInst ? (at ? circleOnScreen(mapInst, at) : sheetWindowOnScreen(mapInst, theme)) : null), ready: (lk = looks.drawn) => drawnSourcesReady(mapInst, place.id, lk), project: (ll) => { if (!mapInst) return null; const p = mapInst.project(ll); return [p.x, p.y]; }, unproject: (p) => { if (!mapInst) return null; const l = mapInst.unproject(p); return [l.lng, l.lat]; }, zoom: () => mapInst?.getZoom() ?? 0, preload: (ls) => { if (mapInst) for (const l of ls) setDrawnSources(mapInst, place, l as never); }, drape: (c, k) => { if (mapInst) { drapeDrawnSheet(mapInst, c, k); sheetBuildings(mapInst, place); } }, undrape: () => { if (mapInst) undrapeDrawnSheet(mapInst); } } : undefined}
            asked={state.cards?.length ? state.cards : defaultClipCards(story)} cardsLook={looks.cards} hud={looks.hud} revealLook={looks.reveal} nightVeil={looks.nightVeil} showTimecode={looks.timecode.enabled}
            weather={{ extracted: manifest?.clouds?.extracted }} exaggeration={terrainBase && state.projection !== 'globe' ? terrainBase * looks.terrain.exaggeration : undefined}
            realClouds={realSky} fxSources={fxSrc} onPause={onLeave} onEnded={endTour} map={mapInst} held={!!play.held}
            onClock={(t) => { const m = mapInst; if (t) update({ t }); if (m) void import('../map/style-layers').then((x) => { if (m.isStyleLoaded()) x.applyTime(m, place, theme, t ?? state.t); }); }}
            onHold={(held, into) => setPlay((p) => (p && p.held && held && p.into !== undefined ? p : p && { ...p, held, into }))} onStep={moveTo} startInto={play.held ? play.into : undefined} still={still && !!play.held} cover={play.held ? coverStill : false} /></Suspense>}
          <PlayStory story={story} lang={lang} manifest={manifest} place={place} reducedMotion={reducedMotion} step={play.step} paused={play.paused} scroll={state.mode === 'scroll'}
            onStep={moveTo} onScroll={onScroll} onTogglePlay={togglePlay} onExit={onLeave} onBackToStep={backToStep} legend={legend} />
          {!still && <PlayCorner lang={lang} video={clipView} onExit={onLeave} onStory={pauseTour} onVideo={() => { if (play.paused) togglePlay(); }} />}
        </>
    )}</Suspense>
  );
}
