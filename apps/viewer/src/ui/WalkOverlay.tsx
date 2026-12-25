// The walking map's cards (ui/draw-walk.ts, the clip's
// own) over the map out of the clip too, as the step stands: at a stop before its answer the closed gift box (the quiz
// is the user's own click on the "?", map/use-ask-popup.ts), after the right answer the place; on a walk and at the end
// as the clip ends them. Drawn on a canvas that lets every click through to the map.
import { useEffect, useRef } from 'react';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { walkAt, PICK_FROM, PICK_FROM_FIRST } from '../core/walk-clip';
import { drawWalk } from './draw-walk';

export default function WalkOverlay({ story, stepIndex, lang, answered }: { story: Story; stepIndex: number; lang: Lang; answered: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      const g = c.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, c.width, c.height);
      const start = story.steps.slice(0, stepIndex).reduce((a, x) => a + x.duration, 0), st = story.steps[stepIndex];
      const screen = (st?.fx as { walkTour?: { screen?: string; stop?: number } } | undefined)?.walkTour;
      // a stop before its answer: just before the click (no quiz on the frame, the gift box); otherwise the step's end
      const t = screen?.screen === 'stop' && !answered ? start + (screen.stop === 0 ? PICK_FROM_FIRST : PICK_FROM) - 0.05 : start + (st?.duration ?? 0) - 0.01;
      const f = walkAt(story, t, lang, false);
      if (f) { f.enter01 = 1; drawWalk(g as never, c.width, c.height, '16x9', f, lang); }
    };
    draw();
    const ro = new ResizeObserver(draw); ro.observe(c);
    return () => ro.disconnect();
  }, [story, stepIndex, lang, answered]);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 4 }} />;
}
