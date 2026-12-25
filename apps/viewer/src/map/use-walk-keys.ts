// Out of the clip, on a story with a
// walking tour, W / S walk the walker forward and back along the tour's own route (never off it), A / D turn the view,
// Shift walks faster. The camera keeps the walker at the map's centre; reaching a stop (within ARRIVE_M) moves the story
// to that stop's step, so its cards and quiz come as they do. The arrows stay the story's own (steps), untouched.
import { useEffect, useRef } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { HeldKeys } from '../core/held-keys';
import { routeOf, tourOf, walkMapFrame } from '../core/walk-clip';
import { cumulative, pointAlong } from '../core/walk-geo';
import { setQuizMap } from '../core/quiz-clip';
import { askControllerOf } from './ask-controller';
import { ARRIVE_M } from '../core/walk';

/** A person's pace (m/s), and with Shift (the tour's 1.7 km in about two minutes). */
export const WALK_MS = 1.4, WALK_FAST_MS = 14;
/** Degrees a second the view turns while A or D is held. */
export const TURN_DEG_S = 90;

type Act = 'fwd' | 'back' | 'left' | 'right';
const KEYS: Record<string, Act> = { KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right' };

export function useWalkKeys(m: MLMap | null, story: Story | null, stepIndex: number, active: boolean, lang: Lang, onStep: (i: number) => void) {
  // the step changer is a new function every render; read it from a ref so a render does not reset the walk
  const step = useRef(onStep); step.current = onStep;
  useEffect(() => {
    const tour = story ? tourOf(story) : null;
    if (!m || !story || !tour || !active) return;
    const route = routeOf(tour), cum = cumulative(route), total = cum[cum.length - 1] ?? 0;
    const stopAt = tour.stops.map((_, i) => tour.legs.slice(0, i).reduce((a, l) => a + l.m, 0));
    const stepOfStop = (j: number) => story.steps.findIndex((x) => { const w = (x.fx as { walkTour?: { screen?: string; stop?: number } } | undefined)?.walkTour; return w?.screen === 'stop' && w.stop === j; });
    const end = story.steps.slice(0, stepIndex + 1).reduce((a, x) => a + x.duration, 0) - 0.01;
    const base = walkMapFrame(story, end, lang);
    if (!base) return;
    delete base.ask; // the quiz popup is the user's own click here (map/use-ask-popup.ts)
    let d = base.walkedM ?? 0;
    // the stop stood at now does not count as reached again
    let arrived = stopAt.findIndex((s) => Math.abs(s - d) < ARRIVE_M);
    const keys = new HeldKeys(KEYS);
    let fast = false, raf = 0, last = 0;
    const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      const dir = (keys.has('fwd') ? 1 : 0) - (keys.has('back') ? 1 : 0), turn = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
      if (!dir && !turn) { raf = 0; last = 0; setQuizMap({ ...base, walkedM: d, walking: false }); return; }
      d = Math.max(0, Math.min(total, d + dir * (fast ? WALK_FAST_MS : WALK_MS) * dt));
      setQuizMap({ ...base, walkedM: d, walking: dir !== 0 });
      // the walker at the map's centre, as in the clip; A / D turn the map
      const at = pointAlong(route, cum, d).point;
      m.jumpTo({ center: at, bearing: (m.getBearing() + turn * TURN_DEG_S * dt + 360) % 360 });
      if (dir > 0) {
        const j = stopAt.findIndex((s, i) => i !== arrived && Math.abs(s - d) < ARRIVE_M && s >= d - ARRIVE_M);
        if (j > 0) { arrived = j; keys.clear(); raf = 0; last = 0; const i = stepOfStop(j); if (i >= 0) step.current(i); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // the quiz open: A / B / C answer it, not the walk's look (map/use-ask-popup.ts)
      if (askControllerOf(m).isOpen) return;
      fast = e.shiftKey;
      if (!keys.set(e.code, true)) return;
      e.preventDefault(); e.stopPropagation();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const up = (e: KeyboardEvent) => { fast = e.shiftKey; keys.set(e.code, false); };
    const blur = () => keys.clear();
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', blur);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); };
  }, [m, story, stepIndex, active, lang]);
}
