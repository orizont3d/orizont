// The keyboard way (WCAG 2.1.1): Q opens, A / B / C or 1 / 2 / 3 answer, N goes on. A polite live region says it all
// for a screen reader. Here the controller runs on the wall clock, redrawn while it moves.
import { useEffect, useRef } from 'react';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { askControllerOf, ASK_HIT_PX } from './ask-controller';

export function useAskPopup(m: MLMap | null, story: Story | null, stepIndex: number, lang: Lang, active: boolean, onNext?: () => void, onAnswered?: (stop: number) => void) {
  const go = useRef(onNext); go.current = onNext;
  const done = useRef(onAnswered); done.current = onAnswered;
  useEffect(() => {
    if (!m || !story || !active) return;
    const ctl = askControllerOf(m);
    let raf = 0;
    const loop = () => { ctl.render(); raf = ctl.moving() ? requestAnimationFrame(loop) : 0; };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    ctl.setStep(story, stepIndex, lang, 'wall');
    ctl.onNext = () => go.current?.();
    ctl.onAnswered = (j) => { done.current?.(j); };
    // the controller answers the click on the map itself; the pop-in and the hatch going run from here
    const after = () => kick();
    m.on('click', after);
    const hover = (e: MapMouseEvent) => {
      const a = ctl.askAt, p = a ? m.project(a) : null;
      m.getCanvas().style.cursor = p && !ctl.isOpen && Math.hypot(e.point.x - p.x, e.point.y - p.y) <= ASK_HIT_PX ? 'pointer' : '';
    };
    m.on('mousemove', hover);
    const key = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)))) return;
      if (ctl.stopIndex < 0) return;
      if (e.code === 'KeyQ') { e.preventDefault(); ctl.open(); kick(); return; }
      if (!ctl.isOpen) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); ctl.close(); return; }
      if (e.code === 'KeyN') { e.preventDefault(); ctl.next(); return; }
      const k = ['KeyA', 'KeyB', 'KeyC'].indexOf(e.code) >= 0 ? ['KeyA', 'KeyB', 'KeyC'].indexOf(e.code) : ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (k >= 0) { e.preventDefault(); e.stopPropagation(); ctl.pick(k); kick(); }
    };
    window.addEventListener('keydown', key, true);
    m.getCanvas().setAttribute('aria-keyshortcuts', 'q a b c n');
    return () => {
      cancelAnimationFrame(raf);
      m.off('click', after); m.off('mousemove', hover);
      window.removeEventListener('keydown', key, true);
      m.getCanvas().removeAttribute('aria-keyshortcuts'); m.getCanvas().style.cursor = '';
      ctl.onNext = undefined; ctl.onAnswered = undefined;
      ctl.setStep({ steps: [] }, -1, lang, 'wall');
    };
  }, [m, story, stepIndex, lang, active]);
}
