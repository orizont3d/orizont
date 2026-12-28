// 18:10 (the 21 cities and the legend cannot share one camera in 16:9 and in the tall formats): a step may
// give its own camera for a format, `fx.camFor: { '4x5': [...], '9x16': [...] }` (the same five numbers as `cam`); the clip in that format
// flies to it instead; `fx.circleScaleFor: { '4x5': 0.6 }` likewise becomes the step's `fx.circleScale` (the proportional circles drawn at that
// share of their size: the tall formats, which show no size legend, keep the 21 cities apart). Pure: the story in, the story for that format
// out (the same object when no step asks).
import type { Story } from './stories';
import type { Format } from './series-cards';

export function withFormatCams<S extends Pick<Story, 'steps'>>(story: S, format: Format): S {
  type Fx = { camFor?: Record<string, number[]>; circleScaleFor?: Record<string, number>; chartOnly?: string[]; trackZoomFor?: Record<string, number> } | undefined;
  // `fx.trackZoomFor: { '9x16': 2 }` scales the step's own zoom track (its push-in) in that format
  type Track = { keys?: { zoom?: [number, number, ...unknown[]][] } } | undefined;
  const zoomed = (st: Story['steps'][number]) => { const k = (st.fx as Fx)?.trackZoomFor?.[format], tr = (st as { camTrack?: Track }).camTrack; return typeof k === 'number' && k > 0 && tr?.keys?.zoom ? { camTrack: { ...tr, keys: { ...tr.keys, zoom: tr.keys.zoom.map((key) => [key[0], key[1] * k, ...key.slice(2)]) } } } : {}; };
  // 23:30 (the ranking over the map in 4:5): `fx.chartOnly` lists the formats that keep the step's chart
  const dropChart = (st: Story['steps'][number]) => { const o = (st.fx as Fx)?.chartOnly; return !!o && !!st.chart && !o.includes(format); };
  if (!story.steps.some((st) => (st.fx as Fx)?.camFor?.[format] || (st.fx as Fx)?.circleScaleFor?.[format] || (st.fx as Fx)?.trackZoomFor?.[format] || dropChart(st))) return story;
  return { ...story, steps: story.steps.map((st) => {
    const fx = st.fx as Fx, c = fx?.camFor?.[format], k = fx?.circleScaleFor?.[format];
    return { ...st, ...(zoomed(st) as object), ...(dropChart(st) ? { chart: undefined, chartHeadline: undefined, chartDek: undefined } : {}), ...(Array.isArray(c) && c.length >= 5 ? { cam: c as never } : {}), ...(typeof k === 'number' && k > 0 ? { fx: { ...(st.fx as object), circleScale: k } as never } : {}) };
  }) };
}

/** The clip's format whose cameras a window w x h takes. */
export const formatOfBox = (w: number, h: number): Format => { const r = w / Math.max(1, h); return r >= 1 ? '16x9' : r >= 0.7 ? '4x5' : '9x16'; };
