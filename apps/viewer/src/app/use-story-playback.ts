import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { endingSwitchesTheme, endingTheme, hasEnding } from '../core/story-ending';
import { modules as allModules } from '../core/modules';
import type { Map as MLMap } from 'maplibre-gl';
import { formatOfBox, withFormatCams } from '../core/format-cams';
import { momentRun, type Moment } from '../core/reading-moment';
import { readingClip, readingShare } from '../core/reading-clip';
import { arrivalOf, renderStep } from '../core/render-step';
import type { Format } from '../core/series-cards';
import type { Cam } from '../core/video-timeline';
import { directView, shortTurn } from '../core/video-timeline/direct-view';
import { applyClipCamera } from '../map/clip-camera';
import { stepCamera, stepState } from '../core/step-state';
import type { Story } from '../core/stories';
import type { AppState, Camera, HandoffCamera } from '../core/types';
import type { PlayState } from '../ui/PlayStory';
import type { useClockRun, useEpochRun } from '../ui/use-clocks';
import type { StepLook } from './use-shown-theme';
import { saveLastStory } from '../core/last-story';
import { openPanel } from '../core/ui-simple';

interface StoryPlaybackArgs {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  update: (patch: Partial<AppState>) => void;
  goTo: (cam?: Camera, duration?: number, from?: HandoffCamera, delay?: number) => void;
  reducedMotion: boolean;
  /** The open story and where its tour stands (app/use-open-story.ts). */
  story: Story | null | undefined;
  play: PlayState | null;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  /** Play shows the clip (not the paused tour, the slides or an export). */
  clipView: boolean;
  stopClock: ReturnType<typeof useClockRun>['stopClock'];
  runClock: ReturnType<typeof useClockRun>['runClock'];
  setEpochRun: ReturnType<typeof useEpochRun>['setEpochRun'];
  runEpochs: ReturnType<typeof useEpochRun>['runEpochs'];
  /** The story marked as opened, and as played, on this browser. */
  unlock: (id: string) => void;
  markPlayed: (id: string) => void;
  setMapLocked: (locked: boolean) => void;
  setStepLook: Dispatch<SetStateAction<StepLook>>;
  setStepZoom: Dispatch<SetStateAction<number | null>>;
  /** The map the reading's camera moves. */
  map?: MLMap | null;
  /** The reading's moment on each of its frames: the step and how far it is read (0 to 1). */
  onMoment?: (step: number, p: number) => void;
}

/** The seconds the map takes from where the reader left it back to the story's view. */
const GLIDE_S = 0.6;
const moved = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[0]) > 1e-6 || Math.abs(a[1] - b[1]) > 1e-6 || Math.abs(a[2] - b[2]) > 1e-3 || Math.abs(shortTurn(a[3] - b[3])) > 0.05 || Math.abs(a[4] - b[4]) > 0.05;

/** The story as it is walked through: a step shown on the map, the four ways in (Explore, Play, the scroll, the
 *  slides), the timer that moves Play from step to step, the ending, and the controls (step, pause, stop). */
export function useStoryPlayback({ state, setState, update, goTo, reducedMotion, story, play, setPlay, clipView, stopClock, runClock, setEpochRun, runEpochs, unlock, markPlayed, setMapLocked, setStepLook, setStepZoom, map, onMoment }: StoryPlaybackArgs) {
  const showStep = (s: Story, i: number, flySeconds?: number) => {
    const step = s.steps[i];
    const cam = stepCamera(s, i);
    update(stepState(s, i, { flySeconds }));
    goTo(cam, flySeconds);
    // In scroll mode the scroll position drives the clock and the epochs (onScrollProgress), not a timer.
    if (state.mode === 'scroll') { stopClock(); setEpochRun(null); return; }
    // While the clip plays, its own clock drives the map's time (ClipPreview onClock, the same as the chart's and the
    // export's); a second clock here ran ahead of it
    if (step.t && step.t2 && !(play && !play.paused)) runClock(step.t, step.t2, step.duration, (step as { tCurve?: [number, number][] }).tCurve, (step as { tSlow?: number }).tSlow); else stopClock();
    const grower = s.modules.map((id) => allModules[id]).find((mod) => mod?.epochs);
    if (step.epochRun && grower?.epochs) runEpochs(grower.epochs.values); else setEpochRun(null);
  };
  const onExplore = (s: Story) => { setPlay(null); showStep(s, 0); unlock(s.id); };
  // Scroll mode: the scroll is the clip's clock (onScrollProgress): the camera, the light and the years are the Video's.
  const onRead = (s: Story) => { stopReading(); setPlay({ step: 0, paused: true }); stopClock(); showStep(s, 0); unlock(s.id); update({ mode: 'scroll' }); };
  // Presentation mode (element 4): one slide per step, the map held still until the presenter unlocks it.
  const onPresent = (s: Story) => { stopReading(); setPlay({ step: 0, paused: true }); stopClock(); showStep(s, 0); unlock(s.id); setMapLocked(true); update({ mode: 'slides' }); };
  const scrollStep = useRef(-1);
  // The reading's frame at one moment of a step, the Video's own (core/render-step.ts), from the scroll in place of time.
  const now = useRef({ map, onMoment, reducedMotion }); now.current = { map, onMoment, reducedMotion };
  /** What the story's page adds on each frame of the reading (its effects' clock). */
  const pageMoment = useRef<((step: number, p: number) => void) | null>(null);
  const setPageMoment = useCallback((fn: ((step: number, p: number) => void) | null) => { pageMoment.current = fn; }, []);
  const read = useRef<{ story: Story; format: Format; clip: Story } | null>(null);
  const seen = useRef<{ cam: readonly number[] | null; from: Cam | null; t: number }>({ cam: null, from: null, t: 0 });
  const clipRead = (s: Story): Story => {
    const box = now.current.map?.getContainer(), format = box ? formatOfBox(box.clientWidth, box.clientHeight) : '16x9';
    if (read.current?.story !== s || read.current.format !== format) read.current = { story: s, format, clip: readingClip(withFormatCams(s, format)) };
    return read.current.clip;
  };
  const drawMoment = (m: Moment, dt: number): boolean => {
    const s = playStory.current, { map: on, reducedMotion: still, onMoment: more } = now.current;
    if (!s) return false;
    const clip = clipRead(s), step = Math.min(clip.steps.length - 1, m.i), p = still ? 1 : m.p;
    const f = renderStep(clip, step, p, { mode: 'story', still });
    // A scroll by hand takes over from the tour: pause it, and follow the scroll.
    setPlay((x) => (x && (x.step !== step || !x.paused) ? { step, paused: true } : x));
    const cur = s.steps[step], first = step !== scrollStep.current, sweeps = !!(cur.t && cur.t2), epoch = still ? undefined : f.year;
    scrollStep.current = step;
    if (first || sweeps || cur.epochRun) setState((prev) => {
      const base = first ? { ...prev, ...stepState(s, step, { camera: false }) } : prev;
      const t = sweeps && f.clock ? f.clock : base.t, e = cur.epochRun ? epoch : base.epoch;
      return base === prev && prev.t === t && prev.epoch === e ? prev : { ...base, t, epoch: e };
    });
    let gliding = false;
    if (on) {
      const w = seen.current, c = on.getCenter(), at: Cam = [c.lng, c.lat, on.getZoom(), on.getBearing(), on.getPitch()];
      // the reader moved the map (or it stood elsewhere): it glides to the story's view, never jumps
      if (!still && (!w.cam || moved(w.cam, at))) { w.from = at; w.t = 0; }
      w.t += dt;
      const k = w.from ? Math.min(1, w.t / GLIDE_S) : 1;
      const cam = w.from && k < 1 ? directView(w.from, f.camera, k * k * (3 - 2 * k)) : f.camera;
      if (k >= 1) w.from = null; else gliding = true;
      applyClipCamera(on, cam);
    }
    more?.(step, p); pageMoment.current?.(step, p);
    // (after them: the opening flies the map itself)
    if (on) { const e = on.getCenter(); seen.current.cam = [e.lng, e.lat, on.getZoom(), on.getBearing(), on.getPitch()]; }
    return gliding;
  };
  const drawRef = useRef(drawMoment); drawRef.current = drawMoment;
  const run = useRef<ReturnType<typeof momentRun> | null>(null);
  useEffect(() => () => { run.current?.stop(); run.current = null; }, [reducedMotion]);
  const readTo = useCallback((step: number, p: number, jump = false) => {
    const s = playStory.current;
    if (!s) return;
    run.current ??= momentRun((m, dt) => drawRef.current(m, dt), reducedMotion);
    if (jump) scrollStep.current = -1;
    run.current.to({ i: Math.min(s.steps.length - 1, Math.max(0, step)), p }, jump);
  }, [reducedMotion]);
  /** The reading's ending, after its last step (`on`), or back on that step: the scene draws it (story-overlay.ts). */
  const readEnding = (on: boolean) => {
    const s = playStory.current, last = s ? s.steps.length - 1 : -1;
    if (!s || last < 0) return;
    if (on) { stopReading(); drawRef.current({ i: last, p: 1 }, 1e3); stopReading(); setPlay({ step: last, paused: true, ending: true }); }
    else { scrollStep.current = -1; seen.current = { cam: null, from: null, t: 0 }; setPlay({ step: last, paused: true }); }
  };
  const stopReading = () => { run.current?.stop(); seen.current = { cam: null, from: null, t: 0 }; };
  /** The page's scroll: `progress` in steps, `step` the card in view; `share`: how far the step is read, when the page says. */
  const onScrollProgress = useCallback((progress: number, step: number, share?: number) => readTo(step, share ?? readingShare(progress, step)), [readTo]);
  /** A step opened by its number: it stands where its camera has arrived. */
  const readStep = (i: number) => { const s = playStory.current; if (s) readTo(i, arrivalOf(clipRead(s), i), true); };
  const onStopStory = () => { setPlay(null); stopClock(); stopReading(); scrollStep.current = -1; update({ mode: undefined, step: undefined }); };
  const onPlay = (s: Story) => { stopReading(); setPlay({ step: 0, paused: false }); showStep(s, 0, 3); unlock(s.id); markPlayed(s.id); };
  // Play in the list opens the story as Story, its page read step by step (the tour paused); Video is one press away
  // in the corner (ui/PlayCorner.tsx). The same state as ever: `play.paused`.
  const onStory = (s: Story) => { stopReading(); setPlay({ step: 0, paused: true }); showStep(s, 0, 3); unlock(s.id); markPlayed(s.id); };
  // Leaving the story, from the corner's "Map", Escape (Story and Video) or the browser's Back, is one action: the
  // story closes, the camera goes back to the place's own view, and the Stories list opens on the story just left (it
  // stays the selected one, and the list's "last opened").
  const onLeave = () => {
    const s = story;
    onStopStory();
    goTo();
    if (s) saveLastStory(s.id);
    openPanel('stories');
  };
  const playStory = useRef(story);
  playStory.current = story;
  // The clip ends on the theme it starts with; a last step on a sister theme hands the map back to the story's own
  // before the first fly-out frame (core/story-ending.ts endingTheme).
  useEffect(() => {
    if (!play?.ending || !story || !endingSwitchesTheme(story)) return;
    update({ theme: endingTheme(story), modules: story.modules, projection: story.projection });
    setStepLook(null); setStepZoom(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!play?.ending, story?.id]);
  // A clip opened held at a moment (`clipAt=`, the covers and thumbnails) stands on that step's look (its theme,
  // layers, clock) as Play does there, not on the story's first.
  const heldShown = useRef(false);
  useEffect(() => {
    if (heldShown.current || !story || !play?.held) return;
    heldShown.current = true;
    showStep(story, play.step, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, play?.held]);
  // Play shows the clip (ClipPreview): set at each render below; after the last step its ending plays, then the tour ends.
  const clipOn = useRef(false);
  clipOn.current = clipView;
  useEffect(() => {
    const s = playStory.current;
    if (!play || play.paused || play.ending || play.held || !s) return;
    const step = s.steps[play.step];
    // While Play shows the clip, the steps left out of it (`clip: false`) are passed over as the export does; before,
    // Play stood on them for their whole duration, the clip frozen on the next step's start.
    let next = play.step + 1;
    if (clipOn.current) while (next < s.steps.length && s.steps[next].clip === false) next++;
    const wait = clipOn.current && step.clip === false ? 0 : (step.duration - (play.into ?? 0)) * 1000;
    const timer = window.setTimeout(() => {
      if (next < s.steps.length) {
        setPlay({ step: next, paused: false });
        showStep(s, next, Math.min(4, s.steps[next].duration * 0.6));
      } else if (clipOn.current && hasEnding(s)) setPlay({ ...play, ending: true });
      else setPlay(null);
    }, wait);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  const moveTo = (i: number) => {
    if (!story || !play) return;
    stopReading();
    // The ending is a section of its own (`story.steps.length`), chosen from the controls.
    if (i >= story.steps.length) { setPlay({ step: story.steps.length - 1, paused: play.paused, ending: true }); return; }
    scrollStep.current = i;
    setPlay({ step: i, paused: play.paused });
    showStep(story, i, reducedMotion ? 0 : 2);
  };
  // Escape or a click on the clip: the tour pauses and the interface comes back.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setPlay is a state setter, stable
  const pauseTour = useCallback(() => setPlay((p) => (p ? { step: p.step, paused: true } : p)), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setPlay is a state setter, stable
  const endTour = useCallback(() => setPlay(null), []);
  const togglePlay = () => {
    if (!story || !play) return;
    if (play.paused) { stopReading(); showStep(story, play.step, reducedMotion ? 0 : 2); }
    setPlay({ ...play, paused: !play.paused });
  };
  return { showStep, onExplore, onRead, onPresent, onPlay, onStory, onLeave, onStopStory, onScrollProgress, readStep, readEnding, stopReading, setPageMoment, moveTo, pauseTour, endTour, togglePlay };
}
