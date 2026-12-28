import { useEffect, useMemo, useState } from 'react';
import { walkMapFrame } from '../core/walk-clip';
import { setQuizMap } from '../core/quiz-clip';
import { useWalkKeys } from '../map/use-walk-keys';
import { useAskPopup } from '../map/use-ask-popup';
import { clipStory } from '../core/video-timeline/clip-story';
import type { Map as MLMap } from 'maplibre-gl';
import { type Story } from '../core/stories';
import type { PlayState } from '../ui/PlayStory';
import { riseOf, setRise } from '../core/contour-rise';
import type { Lang } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';

const loadClipFx = () => import('../core/clip-fx');


interface StoryStepOnMapArgs {
  story: Story | null | undefined;
  play: PlayState | null;
  stepIndex: number;
  clipView: boolean;
  driving: boolean;
  exportOpen: boolean;
  mapInst: MLMap | null;
  lang: Lang;
  manifest: Manifest | null;
  reducedMotion: boolean;
  moveTo: (i: number) => void;
  /** The scroll runs the step's effects (the reading's moment): the step's end state is not set over it. */
  clocked?: boolean;
}

/** A story step shown on the map out of the clip (the paused tour, the scroll, the slides) stands on what the clip
 *  shows at the step's end: the walk and its quiz popup, the clip's map effects, the valley's rise. */
export function useStoryStepOnMap({ story, play, stepIndex, clipView, driving, exportOpen, mapInst, lang, manifest, reducedMotion, moveTo, clocked = false }: StoryStepOnMapArgs) {
  // On a walk step out of the clip, the map shows the walk as it stands at the step's end (the prints walked so far
  // cyan, the ring at the building)
  useEffect(() => {
    const st = story?.steps[stepIndex];
    if (!story || clipView || clocked || !(st?.fx as { walkTour?: unknown } | undefined)?.walkTour && !(st?.fx as { stepInside?: unknown } | undefined)?.stepInside) return;
    const at = story.steps.slice(0, stepIndex + 1).reduce((a, x) => a + x.duration, 0) - 0.01;
    // the quiz popup out of the clip opens on the user's own click on the "?" (map/use-ask-popup.ts), not on its own
    { const fr = walkMapFrame(story, at, lang); if (fr) { delete fr.ask; if ((st?.fx as { walkTour?: { screen?: string } } | undefined)?.walkTour?.screen === 'stop') delete fr.hatch; } setQuizMap(fr); }
    return () => setQuizMap(null);
  }, [story, stepIndex, clipView, clocked, lang]);
  // W / S walk the walker along the tour's route, A / D turn the view (out of the clip)
  const walkKeysOn = !!story && !!play && !clipView && !driving && !exportOpen && !!story.steps.some((x) => (x.fx as { walkTour?: unknown } | undefined)?.walkTour);
  useWalkKeys(mapInst, story ?? null, stepIndex, walkKeysOn, lang, moveTo);
  // The "?" on the stop's building opens the real quiz popup on the map the stop answered in the
  // popup (the cards show the place then); reset with every step
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);
  useAskPopup(mapInst, story ?? null, stepIndex, lang, walkKeysOn, () => moveTo(stepIndex + 1), () => setAnsweredAt(stepIndex));
  // The valley in the Story mode on the step's own clock, as the clip runs it (core/contour-rise.ts riseOf): the step
  // that leads into it holds the map before the drawing (no streets fading there), the drawing starts when its own
  // step is reached and holds its end; under reduced motion each step's end.
  const storyStep = story && play && !clipView && !exportOpen && !driving ? play.step : null;
  // Outside Play nothing drove the park's state (the lawn, the dropped streets); a story step shown in the app holds
  // its end state. Every map effect of the clip, not the park's alone, at the frame Play settles on at the step's end
  // (core/clip-fx.ts, the same values Play sets): the trays, the relief, the base labels set aside. A step the clip
  // leaves out has none.
  const storyClip = useMemo(() => (story ? clipStory(story) : null), [story]);
  useEffect(() => {
    if (storyStep === null || clocked || !story || !storyClip) return;
    let live = true, applied: (() => void) | null = null;
    void loadClipFx().then(({ applyClipFx, clearClipFx, clipFxAt, settleTime }) => {
      if (!live) return;
      const j = story.steps.slice(0, storyStep).filter((x) => x.clip !== false).length;
      const t = story.steps[storyStep]?.clip === false ? null : settleTime(storyClip, j);
      if (t === null) { clearClipFx(); return; }
      const walk = !!((story.steps[storyStep]?.fx as { walkTour?: unknown; stepInside?: unknown } | undefined)?.walkTour || (story.steps[storyStep]?.fx as { stepInside?: unknown } | undefined)?.stepInside);
      applyClipFx(clipFxAt(storyClip, t, { lang, manifest, reducedMotion }), walk ? ['quizMap'] : []);
      applied = clearClipFx;
    });
    return () => { live = false; applied?.(); };
  }, [story, storyClip, storyStep, clocked, lang, manifest, reducedMotion]);
  useEffect(() => {
    if (storyStep === null || clocked || !story || riseOf(story.steps, storyStep, 0) === null) return;
    const dur = story.steps[storyStep].duration, t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const into = reducedMotion ? dur : Math.min(dur, (performance.now() - t0) / 1000);
      setRise(riseOf(story.steps, storyStep, Math.min(into, dur - 0.001)));
      if (into < dur) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); setRise(null); };
  }, [story, storyStep, clocked, reducedMotion]);
  return { walkKeysOn, answeredAt, storyStep };
}
