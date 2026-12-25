import { type Story, type StoryStep } from '../stories';
import { type RibbonDraw } from '../ribbon-draw';
import { stepAt } from './step-at';
import { holdProgress } from './hold-progress';

/** The route ribbon's head at t: on a step that travels its line and draws the ribbon (`along`, fx.routeRibbon.draw),
 *  the same progress as the camera's move (0 until it leaves, 1 once it lands; null, the whole ribbon at once, under
 *  reduced motion), with the line it is measured on; a later step that keeps the same line: the whole ribbon on that
 *  line. Null elsewhere. */
export function ribbonAt(s: Story, t: number, still = false): RibbonDraw | null {
  const { i, start } = stepAt(s, t);
  const rib = (st: StoryStep | undefined) => (st?.fx as { routeRibbon?: { enabled?: boolean; draw?: boolean; ref?: string } } | undefined)?.routeRibbon;
  const st = s.steps[i], r = rib(st);
  if (!r || r.enabled === false) return null;
  if (st.along && r.draw) return { k: still ? null : holdProgress(s, i, t - start), line: st.along.line };
  for (let j = i - 1; j >= 0; j--) {
    const p = s.steps[j], q = rib(p);
    if (p.along && q?.draw && (q.ref ?? '') === (r.ref ?? q.ref ?? '')) return { k: null, line: p.along.line };
  }
  return null;
}
