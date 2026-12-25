// The walkthrough's "step inside" after the arrival, on the clip's clock. A step with `fx.stepInside` { from, views:
// [{ label, caption }] } fades a stylised scene over the frame from `from` seconds in and walks its views in turn, as
// the walkthrough's buttons do. A cut too short for it (under MIN_STEP s) keeps the map. Pure; ui/draw-inside.ts
// paints it. The scene is an ILLUSTRATION, said on the frame.
import type { Story } from './stories';
import type { Lang } from './types';

type L10n = Record<Lang, string>;
/** The scenes painted (ui/draw-inside.ts): St Michael's square, and one a stop for the walk. */
export type InsideScene = 'church' | 'cathedral' | 'theatre' | 'bastion' | 'gothic';
export interface InsideFx { from?: number; title: L10n; kicker: L10n; scene: InsideScene; views: { label: L10n; caption: L10n }[]; /** the walkthrough's panel text */ text?: L10n }
export interface InsideFrame { alpha: number; view: number; viewK: number; t: number; title: string; kicker: string; labels: string[]; caption: string; scene: InsideScene }

export const INSIDE_FADE = 0.35;
/** A step (or a cut of it) shorter than this keeps the map: the scene needs its views' time. */
export const INSIDE_MIN_STEP = 4;

export function insideAt(s: Pick<Story, 'steps'>, t: number, lang: Lang, reduced = false): InsideFrame | null {
  let start = 0;
  for (const st of s.steps) {
    const last = st === s.steps[s.steps.length - 1];
    if (t < start + st.duration || last) {
      const fx = (st.fx as { stepInside?: InsideFx } | undefined)?.stepInside;
      if (!fx || st.duration < INSIDE_MIN_STEP) return null;
      const u = t - start, from = fx.from ?? 1.6;
      if (u < from) return null;
      const span = Math.max(0.5, st.duration - from), k = Math.min(0.999, (u - from) / span);
      const n = fx.views.length, view = Math.min(n - 1, Math.floor(k * n)), viewK = k * n - view;
      const alpha = reduced ? 1 : Math.min(1, (u - from) / INSIDE_FADE, (st.duration - u) / INSIDE_FADE + 0.0001);
      return { alpha: Math.max(0, alpha), view, viewK, t: u - from, title: fx.title[lang], kicker: fx.kicker[lang], labels: fx.views.map((v) => v.label[lang]), caption: fx.views[view].caption[lang], scene: fx.scene };
    }
    start += st.duration;
  }
  return null;
}
