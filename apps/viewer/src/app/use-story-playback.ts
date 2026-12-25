import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { endingSwitchesTheme, endingTheme } from '../core/story-ending';
import { modules as allModules } from '../core/modules';
import { clockAtProgress, epochAtProgress, scrubs } from '../core/scroll-scrub';
import { stepCamera, stepState } from '../core/step-state';
import type { Story } from '../core/stories';
import type { AppState, Camera, HandoffCamera, Place } from '../core/types';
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
  place: Place;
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
}

/** The story as it is walked through: a step shown on the map, the four ways in (Explore, Play, the scroll, the
 *  slides), the timer that moves Play from step to step, the ending, and the controls (step, pause, stop). */
export function useStoryPlayback({ state, setState, update, goTo, place, reducedMotion, story, play, setPlay, clipView, stopClock, runClock, setEpochRun, runEpochs, unlock, markPlayed, setMapLocked, setStepLook, setStepZoom }: StoryPlaybackArgs) {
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
  // Scroll mode: the steps follow the scroll; the camera is interpolated between step cameras and followed with damping.
  const onRead = (s: Story) => { setFollow(undefined); setPlay({ step: 0, paused: true }); stopClock(); showStep(s, 0); unlock(s.id); update({ mode: 'scroll' }); };
  // Presentation mode (element 4): one slide per step, the map held still until the presenter unlocks it.
  const onPresent = (s: Story) => { setFollow(undefined); setPlay({ step: 0, paused: true }); stopClock(); showStep(s, 0); unlock(s.id); setMapLocked(true); update({ mode: 'slides' }); };
  const [follow, setFollow] = useState<Camera | undefined>();
  const scrollStep = useRef(-1);
  const onScrollProgress = useCallback((progress: number, step: number) => {
    const s = playStory.current;
    if (!s) return;
    // Reduced motion: the camera holds each step's view and changes only from one step to the next, in one cut.
    const at = reducedMotion ? step : progress;
    const i = Math.min(s.steps.length - 1, Math.max(0, Math.floor(at)));
    const a0 = s.steps[i].cam; const b = s.steps[Math.min(s.steps.length - 1, i + 1)].cam; const k0 = at - i;
    const h = reducedMotion ? undefined : s.steps[i].hold;
    const a1 = h ? [a0[0], a0[1], a0[2] + (h.zoom ?? 0), a0[3] + (h.bearing ?? 0), Math.min(85, Math.max(0, a0[4] + (h.pitch ?? 0)))] : a0;
    const inHold = !!h && k0 < 0.7, k = inHold ? k0 / 0.7 : h ? (k0 - 0.7) / 0.3 : k0;
    const e = inHold ? k * k * (3 - 2 * k) : k;
    const from = inHold ? a0 : a1, to = inHold ? a1 : b;
    const lerp = (x: number, y: number) => x + (y - x) * e;
    const db = inHold ? (to[3] - from[3]) : ((to[3] - from[3] + 540) % 360) - 180;
    setFollow({ lng: lerp(from[0], to[0]), lat: lerp(from[1], to[1]), zoom: lerp(from[2], to[2]), bearing: (from[3] + db * e + 360) % 360, pitch: lerp(from[4], to[4]) });
    // A scroll by hand takes over from the tour: pause it, and follow the scroll.
    setPlay((p) => (p && (p.step !== step || !p.paused) ? { step, paused: true } : p));
    if (step !== scrollStep.current) {
      scrollStep.current = step;
      setState((prev) => ({ ...prev, ...stepState(s, step, { camera: false }) }));
    }
    // The progress through the step also drives its light clock (t -> t2) and its epoch run.
    const ci = Math.min(s.steps.length - 1, Math.max(0, reducedMotion ? step : Math.floor(progress)));
    const cur = s.steps[ci];
    if (scrubs(cur)) {
      const t = clockAtProgress(cur, progress - ci, place.timezone, reducedMotion);
      const grower = s.modules.map((id) => allModules[id]).find((mod) => mod?.epochs);
      const epoch = cur.epochRun && grower?.epochs ? epochAtProgress(grower.epochs.values, progress - ci, reducedMotion) : undefined;
      setState((prev) => {
        const nextT = t ?? prev.t, nextEpoch = cur.epochRun ? epoch : prev.epoch;
        return prev.t === nextT && prev.epoch === nextEpoch ? prev : { ...prev, t: nextT, epoch: nextEpoch };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setters are state setters, stable
  }, [reducedMotion, place.timezone]);
  const onStopStory = () => { setPlay(null); stopClock(); setFollow(undefined); scrollStep.current = -1; update({ mode: undefined, step: undefined }); };
  const onPlay = (s: Story) => { setFollow(undefined); setPlay({ step: 0, paused: false }); showStep(s, 0, 3); unlock(s.id); markPlayed(s.id); };
  // Play in the list opens the story as Story, its page read step by step (the tour paused); Video is one press away
  // in the corner (ui/PlayCorner.tsx). The same state as ever: `play.paused`.
  const onStory = (s: Story) => { setFollow(undefined); setPlay({ step: 0, paused: true }); showStep(s, 0, 3); unlock(s.id); markPlayed(s.id); };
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
      } else if (clipOn.current && s.day > 0) setPlay({ ...play, ending: true });
      else setPlay(null);
    }, wait);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);
  const moveTo = (i: number) => {
    if (!story || !play) return;
    setFollow(undefined);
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
    if (play.paused) { setFollow(undefined); showStep(story, play.step, reducedMotion ? 0 : 2); }
    setPlay({ ...play, paused: !play.paused });
  };
  return { showStep, onExplore, onRead, onPresent, onPlay, onStory, onLeave, onStopStory, onScrollProgress, follow, moveTo, pauseTour, endTour, togglePlay };
}
