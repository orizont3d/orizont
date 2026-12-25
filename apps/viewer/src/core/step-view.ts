// What a story step shows, resolved once, for Play (the clip) and Story (the app's steps panel) alike. The two
// differ only in layout: Play draws these elements on the clip's canvas on its clock, Story lays them out in its
// panel and holds the map on the frame Play settles on at the step's end. Pure, so the two modes are compared step
// by step in a test (tests/story-equals-play.test.ts) without a browser.
import type { Lang } from './types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Story, StoryStep } from './stories';
import { stepBody, stepName } from './stories';
import { stepCamera } from './step-state';
import { clipShows } from './clip-shows';
import { clipStory } from './video-timeline/clip-story';
import { settleTime, stepFxAt } from './step-fx';
import type { StepKey } from '../ui/clip-key';

/** The drawings a step asks the clip for that are not a layer, a text or a legend (canvas-drawn pieces). */
export const DRAWINGS = ['unitDots', 'districtPack', 'petitionPack', 'register', 'people', 'veil', 'mapNotes', 'figure', 'featureCard', 'image', 'kitCard', 'chartMorph', 'annotations', 'walkClock', 'epochBar', 'film'] as const;
export type Drawing = typeof DRAWINGS[number];

export interface StepView {
  /** The step's index in the story it was resolved from. */
  index: number;
  /** Whether the clip plays this step. */
  inClip: boolean;
  map: { place: string; theme: string; modules: string[]; projection?: string; epoch?: number; epochRun: boolean; t?: string; t2?: string };
  camera: [number, number, number, number, number];
  /** The base map's own symbols set aside: the named labels, the labels' share, the landmarks decluttered. */
  hidden: { baseHide: string[]; baseLabels: number | null; landmarks: boolean };
  /** The step's effects asked by name (`fx` keys) and the map effects whose clock is set at the step's end (core/step-fx.ts: the clock an extension registers). */
  fx: { asked: string[]; settled: string[] };
  texts: { title: string; body: string; short: string[]; eyebrow?: string; chapter?: string; info?: string; use?: string; chartHeadline?: string; chartDek?: string };
  legend: { title: string; items: { label: string; color: string; shape?: string }[]; low?: string; high?: string; note?: string } | null;
  chart: string | null;
  credits: string[];
  drawings: Drawing[];
  /** The last step: how the clip ends and the objective it reads. */
  ending: { mode: 'cut' | 'fly'; objective: string } | null;
}

const on = (v: unknown) => v !== null && v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0);
const keyView = (k: StepKey | undefined, lang: Lang): StepView['legend'] => (k ? {
  title: k.title?.[lang] ?? '', items: (k.items ?? []).map((it) => ({ label: it.label?.[lang] ?? '', color: it.color, ...(it.shape ? { shape: it.shape } : {}) })),
  ...(k.low ? { low: k.low[lang] } : {}), ...(k.high ? { high: k.high[lang] } : {}), ...(k.note ? { note: k.note[lang] } : {}),
} : null);

/** The short lines of a step in the full clip (the cut-only ones left out, as core/video-timeline/clip-story.ts does). */
export const fullLines = (st: StoryStep, lang: Lang) => (st.short ?? []).filter((ln) => ln.only !== 'cut').map((ln) => ln.text[lang]);

/** The step `i` of `story` as both modes show it. `opts.clip` is the story's clip when the caller holds it already. */
export function resolveStepView(story: Story, i: number, opts: { lang: Lang; manifest?: Manifest | null; reducedMotion?: boolean; clip?: Story }): StepView {
  const { lang } = opts;
  const st = story.steps[i];
  const clip = opts.clip ?? clipStory(story);
  const inClip = st.clip !== false;
  // The map effects at the step's settled end, on the clip's clock (the index counted without the steps out of the clip).
  const j = story.steps.slice(0, i).filter((x) => x.clip !== false).length;
  const t = inClip ? settleTime(clip, j) : null;
  const fxNow = t === null ? null : stepFxAt(clip, t, { lang, manifest: opts.manifest ?? null, reducedMotion: !!opts.reducedMotion });
  const fx = (st.fx ?? {}) as Record<string, unknown>;
  // The ending follows the clip's last step (a step out of the clip after it is not where the clip ends).
  const lastClip = story.steps.reduce((a, x, k) => (x.clip === false ? a : k), -1);
  const last = i === lastClip;
  return {
    index: i, inClip,
    map: { place: st.place ?? story.place, theme: st.theme ?? story.theme, modules: [...(st.modules ?? story.modules)], projection: st.projection ?? story.projection, epoch: st.epochRun ? undefined : st.epoch, epochRun: !!st.epochRun, t: st.t ?? story.t, t2: st.t2 },
    camera: (() => { const c = stepCamera(story, i); return [c.lng, c.lat, c.zoom, c.bearing, c.pitch]; })(),
    hidden: { baseHide: fxNow?.baseHide ?? [], baseLabels: fxNow?.baseLabels ?? null, landmarks: !clipShows(story).landmarks },
    fx: { asked: Object.keys(fx).filter((k) => on(fx[k])).sort(), settled: fxNow ? Object.keys(fxNow).filter((k) => on((fxNow as Record<string, unknown>)[k])).sort() : [] },
    texts: {
      title: stepName(st, lang), body: stepBody(st, lang), short: fullLines(st, lang),
      ...(st.eyebrow ? { eyebrow: st.eyebrow[lang] } : {}), ...(st.chapter ? { chapter: st.chapter[lang] } : {}), ...(st.info ? { info: st.info[lang] } : {}),
      ...(st.use ? { use: st.use[lang] } : {}), ...(st.chartHeadline ? { chartHeadline: st.chartHeadline[lang] } : {}), ...(st.chartDek ? { chartDek: st.chartDek[lang] } : {}),
    },
    legend: keyView(st.key, lang),
    chart: st.chart ?? null,
    credits: [...(st.credits ?? [])],
    drawings: DRAWINGS.filter((d) => (d === 'film' ? !!story.film : on((st as unknown as Record<string, unknown>)[d]))),
    ending: last ? { mode: (story.clip as { ending?: string } | undefined)?.ending === 'cut' ? 'cut' : 'fly', objective: story.objective[lang] } : null,
  };
}

/** The steps as Play plays them: the clip's steps, each resolved over the clip itself. */
export function playViews(story: Story, lang: Lang, manifest?: Manifest | null): StepView[] {
  const clip = clipStory(story);
  return clip.steps.map((_, j) => resolveStepView(clip, j, { lang, manifest, clip }));
}

/** The pieces Story's layout has a place for today (ui/PlayStory.tsx and the map under it, App.tsx); the rest of a
 *  step's drawings are Play's alone until Story gets them. */
export const STORY_DRAWINGS: readonly Drawing[] = ['annotations', 'figure', 'kitCard', 'image'];

/** The steps as Story shows them: the story's own steps resolved over the story, the drawings without a place in
 *  Story's layout left out (that is the difference the test lists). */
export function storyViews(story: Story, lang: Lang, manifest?: Manifest | null): StepView[] {
  const clip = clipStory(story);
  return story.steps.map((_, i) => { const v = resolveStepView(story, i, { lang, manifest, clip }); return { ...v, drawings: v.drawings.filter((d) => STORY_DRAWINGS.includes(d)) }; });
}

/** A view flattened to compared keys (layout is not in a view, so nothing is taken out here but the step's index). */
export function elementsOf(v: StepView): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (k: string, x: unknown) => { if (x !== undefined && x !== null && !(Array.isArray(x) && !x.length)) out[k] = typeof x === 'string' ? x : JSON.stringify(x); };
  for (const [k, x] of Object.entries(v.map)) put(`map.${k}`, x);
  put('camera', v.camera.map((n) => Math.round(n * 1e5) / 1e5));
  put('hidden.baseHide', v.hidden.baseHide); put('hidden.baseLabels', v.hidden.baseLabels); put('hidden.landmarks', v.hidden.landmarks);
  put('fx.asked', v.fx.asked); put('fx.settled', v.fx.settled);
  for (const [k, x] of Object.entries(v.texts)) put(`texts.${k}`, x);
  if (v.legend) { put('legend.title', v.legend.title); put('legend.items', v.legend.items); put('legend.low', v.legend.low); put('legend.high', v.legend.high); put('legend.note', v.legend.note); }
  put('chart', v.chart); put('credits', v.credits);
  for (const d of v.drawings) put(`drawing.${d}`, true);
  if (v.ending) { put('ending.mode', v.ending.mode); put('ending.objective', v.ending.objective); }
  return out;
}

export interface StepDiff { step: number; kind: 'story-only step' | 'missing' | 'extra' | 'differs'; key?: string; play?: string; story?: string }

/** Story against Play for one story: the clip's step j against the j-th step of the story that the clip plays; the
 *  story's steps out of the clip are a difference of their own. */
export function storyVsPlay(story: Story, lang: Lang, manifest?: Manifest | null): StepDiff[] {
  const play = playViews(story, lang, manifest), own = storyViews(story, lang, manifest);
  const diffs: StepDiff[] = [];
  let j = 0;
  own.forEach((sv, i) => {
    if (!sv.inClip) { diffs.push({ step: i, kind: 'story-only step' }); return; }
    const pv = play[j++];
    if (!pv) { diffs.push({ step: i, kind: 'story-only step' }); return; }
    const a = elementsOf(pv), b = elementsOf(sv);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) diffs.push({ step: i, kind: 'missing', key: k, play: a[k] });
      else if (!(k in a)) diffs.push({ step: i, kind: 'extra', key: k, story: b[k] });
      else if (a[k] !== b[k]) diffs.push({ step: i, kind: 'differs', key: k, play: a[k], story: b[k] });
    }
  });
  return diffs;
}
