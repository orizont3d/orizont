// SPDX-License-Identifier: Apache-2.0
// The story's reading (scrollytelling) draws the same elements as the video, with the video's own drawing code and from
// the same story file: the marks on the map, the headlines, the charts, the cards and the legend. Only the step's
// texts are left to the page's panel. The moment drawn is the scroll's: a step read from its start to its end is the
// step's clip from its first second to its last. The chart is drawn into the step's card on the page.
import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '@orizont3d/viewer/core/stories';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Lang, Theme } from '@orizont3d/viewer/core/types';
import type { Format } from '@orizont3d/viewer/core/series-cards';
import { totalSeconds, clockAt } from '@orizont3d/viewer/core/video-timeline';
import { readingClip, readingOnly } from './reading-clip';
import { withFormatCams } from '@orizont3d/viewer/core/format-cams';
import { themeVars } from '@orizont3d/viewer/core/theme-vars';
import { cardsBare, chartOfManifest, prepareStepCards, type StepCards } from '@orizont3d/viewer/ui/clip-card';
import { clipColors } from '@orizont3d/viewer/ui/clip-theme';
import { readCardColors, type CardColors } from '@orizont3d/viewer/ui/draw-cards';
import { compassBox, sourceRow } from '@orizont3d/viewer/ui/clip-layout';
import { clipCards, drawClipFrame, loadBrand, prepareCharts, type ClipCharts } from '@orizont3d/viewer/ui/clip-overlay';
import { ensureGlobeFonts } from '@orizont3d/viewer/ui/clip-overlay/snowglobe-card';
import { drawStepRide, type RideFx } from '@orizont3d/viewer/ui/clip-minimap';

/** The step's texts, which the panel carries: emptied, not removed (the drawing reads them). The scale bar, the
 *  sources row and the mark are the page's own (its scale and its credits at the foot, the same on every map). */
const TEXTS = new Set(['sub', 'chapter', 'eyebrow', 'endTitle', 'key']);
const blank = { en: '', ro: '' };
const quiet = (s: Story): Story => ({
  ...s,
  steps: s.steps.map((st) => {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(st)) {
      if (TEXTS.has(k)) continue;
      o[k] = k === 'fx' ? { ...(v as object), scaleBar: false } : k === 'text' ? blank : k === 'short' && Array.isArray(v) ? v.map((l) => ({ ...(l as object), text: blank })) : v;
    }
    if (!o.fx) o.fx = { scaleBar: false };
    return o as unknown as Story['steps'][number];
  }),
});

const cardColors = (theme: Theme): CardColors => {
  const v = themeVars(theme), g = (k: string, d: string) => v[k] ?? d;
  return clipColors({ panel: g('--surface-panel', 'rgba(18,18,44,0.82)'), border: g('--border-default', '#2a2a55'), text: g('--text-primary', theme.palette.ink), secondary: g('--text-secondary', theme.palette.ink), accent: g('--clip-accent', '') || g('--accent-primary', theme.palette.accent), ui: g('--font-ui', 'system-ui, sans-serif'), mono: g('--font-mono', 'monospace'), display: g('--font-display', '') || g('--font-ui', 'system-ui, sans-serif'), muted: g('--text-muted', theme.palette.ink), bg: theme.palette.bg });
};

const formatFor = (w: number, h: number): Format => { const r = w / Math.max(1, h); return r >= 1.2 ? '16x9' : r >= 0.7 ? '4x5' : '9x16'; };

type Rect = { x: number; y: number; w: number; h: number; alpha: number; step: number; second?: { x: number; y: number; w: number; h: number; alpha: number } };

/** A chart copied into the card keeps its own shape, the card's width and the height that follows. The pixel size of
 *  a canvas for a chart of `w` x `h` (frame pixels) in a card `cardW` CSS pixels wide. Pure. */
export function chartCopySize(cardW: number, dpr: number, w: number, h: number): { width: number; height: number } {
  const width = Math.max(2, Math.round(cardW * (dpr || 1)));
  return { width, height: Math.max(2, Math.round((width * h) / Math.max(1, w))) };
}

export interface StoryOverlay {
  /** The moment to draw: `progress` in steps (2.5 = halfway through the third step's clip). */
  at(progress: number): void;
  /** Shown (reading) or hidden (Play, Video). */
  show(on: boolean): void;
  destroy(): void;
}

export async function createStoryOverlay(o: { map: MLMap; story: Story; manifest: Manifest | null; lang: Lang; theme: Theme; reduced: boolean; charts: () => Map<number, HTMLElement> }): Promise<StoryOverlay> {
  const { map, lang, manifest } = o;
  const story = quiet(o.story);
  const box = map.getContainer();
  const canvas = document.createElement('canvas');
  canvas.className = 'story-overlay'; canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', top: '0', bottom: '0', right: '0', left: '0', pointerEvents: 'none', zIndex: '2' });
  box.append(canvas);
  const g = canvas.getContext('2d')!;
  // the frame with its chart, off screen: the chart is taken from it into the step's card on the page
  const off = document.createElement('canvas'); const og = off.getContext('2d')!;
  // the cards' colors as the video takes them: the page's theme tokens as they are now (the step's theme, set on the
  // root by the scene), read again on each frame; the theme given at the start was the default one before the story's
  // own was applied
  const colorsNow = () => clipColors(readCardColors());
  let colors: CardColors = colorsNow(), colorsKey = JSON.stringify(colors);
  void cardColors;
  await loadBrand();
  await ensureGlobeFonts(story);
  await document.fonts?.ready;
  // the layer's full legend is the page's own (its "Layers and legend" box): the video's legend card is left out
  const cards = { ...(await clipCards(story, manifest, lang, [], {})), legend: null } as Awaited<ReturnType<typeof clipCards>>;
  let w = 0, h = 0, format: Format = '16x9', clip: Story = story, stepCards: StepCards | null = null, charts: ClipCharts | null = null;
  let starts: number[] = [], durs: number[] = [];
  let progress = 0, on = true, gone = false, raf = 0;
  const layout = async () => {
    // the video's frame is the map's part the reader sees: right of the story's panel on a wide screen, so its cards
    // (the step's key, its numbers) keep their place in the video, by the panel's edge, never under it
    const b = box.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return;
    const panel = document.querySelector('.play-story:not(.is-sheet)')?.getBoundingClientRect();
    const left = panel && panel.width < b.width * 0.6 ? Math.max(0, Math.round(panel.right - b.left + 8)) : 0;
    canvas.style.left = `${left}px`;
    const r = { width: b.width - left, height: b.height };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = Math.round(r.width * dpr); h = Math.round(r.height * dpr); format = r.width >= r.height ? '16x9' : formatFor(r.width, r.height);
    canvas.width = w; canvas.height = h; off.width = w; off.height = h;
    clip = readingClip(withFormatCams(story, format));
    stepCards = manifest ? prepareStepCards(g, clip, manifest, lang, w, h, format, colors, { bare: cardsBare('card', clip) }) : null;
    charts = await prepareCharts(clip, manifest, lang, w, h, format);
    durs = clip.steps.map((s) => s.duration);
    starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
    paint();
  };
  const mirror = (r: Rect | null, i: number) => {
    for (const [k, el] of o.charts()) {
      let c = el.querySelector<HTMLCanvasElement>('canvas.ex-chart-clip:not(.ex-chart-second)');
      // a chart the page draws itself (the step's data series as a figure, StepChart) is not copied from the video: its
      // own drawing, its own type sizes. Only the video's own charts (a profile, a timeline) are.
      const own = !!el.querySelector(':scope > figure, :scope > svg');
      const show = !own && !!(r && k === i && r.step === i && r.w > 2 && r.h > 2);
      const c2 = el.querySelector<HTMLCanvasElement>('canvas.ex-chart-clip.ex-chart-second');
      if (!show) { if (c) c.removeAttribute('data-on'); c2?.removeAttribute('data-on'); el.querySelector('.ex-chart-head')?.removeAttribute('data-on'); continue; }
      if (!c) {
        // the chart's title, what it shows and its note, as the video's card names them (the same function)
        const named = chartOfManifest(manifest, lang, true)(clip.steps[k] ?? o.story.steps[k]);
        const head = document.createElement('div'); head.className = 'ex-chart-head';
        for (const [cls, text] of [['ex-chart-title', named?.title], ['ex-chart-shows', named?.shows], ['ex-chart-note', named?.note]] as const) {
          if (!text) continue; const t = document.createElement('p'); t.className = cls; t.textContent = text; head.append(t);
        }
        el.append(head);
      }
      if (!c) { c = document.createElement('canvas'); c.className = 'ex-chart-clip'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', el.querySelector('.ex-chart-title')?.textContent ?? 'Chart'); el.append(c); el.dataset.seen = ''; }
      const { width: cw, height: ch } = chartCopySize(el.clientWidth, window.devicePixelRatio || 1, r!.w, r!.h);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      c.setAttribute('data-on', ''); el.querySelector('.ex-chart-head')?.setAttribute('data-on', '');
      const cg = c.getContext('2d'); if (!cg) continue;
      cg.clearRect(0, 0, cw, ch);
      // with a second chart the Video fades the first one out as the second comes; the card keeps both, the first whole
      const b0 = r!.second, both = !!(b0 && b0.w > 2 && b0.h > 2);
      cg.globalAlpha = both ? 1 : Math.max(0, Math.min(1, r!.alpha)); cg.drawImage(off, r!.x, r!.y, r!.w, r!.h, 0, 0, cw, ch);
      cg.globalAlpha = 1;
      // the step's second chart under the first, in a canvas of its own, its own shape
      const b = r!.second;
      if (b && b.w > 2 && b.h > 2) {
        let d = c2;
        if (!d) { d = document.createElement('canvas'); d.className = 'ex-chart-clip ex-chart-second'; d.setAttribute('role', 'img'); d.setAttribute('aria-label', c.getAttribute('aria-label') ?? 'Chart'); c.after(d); }
        const two = chartCopySize(el.clientWidth, window.devicePixelRatio || 1, b.w, b.h);
        if (d.width !== two.width || d.height !== two.height) { d.width = two.width; d.height = two.height; }
        d.setAttribute('data-on', '');
        const dg = d.getContext('2d');
        if (dg) { dg.clearRect(0, 0, two.width, two.height); dg.globalAlpha = Math.max(0, Math.min(1, b.alpha)); dg.drawImage(off, b.x, b.y, b.w, b.h, 0, 0, two.width, two.height); dg.globalAlpha = 1; }
      } else c2?.removeAttribute('data-on');
    }
  };
  const paint = () => {
    raf = 0;
    if (gone || !w) return;
    g.clearRect(0, 0, w, h);
    if (!on) { mirror(null, -1); return; }
    const i = Math.max(0, Math.min(clip.steps.length - 1, Math.floor(progress)));
    const st = clip.steps[i];
    if (!st || st.clip === false || readingOnly(st)) { mirror(null, -1); return; }
    { const c = colorsNow(), k = JSON.stringify(c); if (k !== colorsKey) { colors = c; colorsKey = k; stepCards = manifest && clip ? prepareStepCards(g, clip, manifest, lang, w, h, format, colors, { bare: cardsBare('card', clip) }) : stepCards; } }
    const time = starts[i] + Math.min(durs[i] - 0.001, Math.max(0, progress - i) * durs[i]);
    // the camera is the reading's own (the scroll's); the marks are placed for it, its center the window's center
    const r = canvas.getBoundingClientRect(), mb = box.getBoundingClientRect();
    const c = map.unproject([r.left - mb.left + r.width / 2, r.top - mb.top + r.height / 2]);
    const cam = [c.lng, c.lat, map.getZoom(), map.getBearing(), map.getPitch()] as unknown as Parameters<typeof drawClipFrame>[4]['cam'];
    const hook = globalThis as { __clipChart?: Rect | null };
    const frame = { story, clip, time, total: totalSeconds(clip), lang, colors, manifest, cards, asked: [], cam, clock: clockAt(clip, time), moving: false, showTimecode: false, platform: 'full', stepCards, charts, fade: !o.reduced, countUp: !o.reduced, grow: !o.reduced, mapSize: [w, h] } as Parameters<typeof drawClipFrame>[4];
    let rect: Rect | null = null;
    if (charts && clip.steps[i]?.chart) {
      try { og.clearRect(0, 0, w, h); drawClipFrame(og, w, h, format, frame); rect = hook.__clipChart ?? null; } catch (e) { console.warn(e); }
    }
    mirror(rect, i);
    const bare = Object.fromEntries(Object.keys(cards ?? {}).map((k) => [k, k === 'sourceFor' ? undefined : null]));
    const mapStory = { ...story, day: 0, clip: { ...((story as { clip?: object }).clip ?? {}), clock: false } };
    // the clip without its panels (the video's: keys, legends, epoch bar, chapter titles, weather, mini maps, lists,
    // quizzes, profiles, registers); what is drawn on the ground stays (labels, rings, lines, effects)
    const mapClip = mapClipOf(clip);
    try { drawClipFrame(g, w, h, format, { ...frame, story: mapStory, clip: mapClip, clock: undefined, charts: null, stepCards: null, cards: bare, scales: false } as unknown as Parameters<typeof drawClipFrame>[4]); } catch (e) { console.warn(e); }
    // the sources row at the foot is the page's (its credits line): the video's is left out
    const row = sourceRow(w, h, format, false, 3);
    g.clearRect(0, row.y - 4, w, h - row.y + 4);
    // and its north arrow, in the corner over it: the north is MapLibre's own (its compass, the same on every map)
    g.clearRect(Math.round(w * 0.9), Math.round(row.y - h * 0.16), w, h);
    // the clip's own north sits elsewhere on the other formats (4:5, 9:16): cleared where the clip draws it, for every
    // number of source rows it may count, so only the map's compass (bottom right) shows
    for (const rows of [1, 2, 3]) {
      try { const { r, cx, cy } = compassBox(w, h, format, sourceRow(w, h, format, false, rows).above); const p = Math.ceil(r * 1.4); g.clearRect(Math.floor(cx - p), Math.floor(cy - p), 2 * p, 2 * p); } catch { /* no slot on this format */ }
    }
    // the step's ride, the Video's own drawing at the scroll's moment, over the map the reader sees (its own camera,
    // the canvas beside the panel); whole at once under reduced motion. Drawn last, so no cleared corner cuts it.
    drawStepRide(g, w, h, st.fx as RideFx | undefined, time - starts[i], onCanvas(r, mb), o.reduced);
  };
  /** Where a place falls on the overlay canvas, as shares of its width and height (the map's own projection). */
  const onCanvas = (r: DOMRect, mb: DOMRect) => (p: [number, number]): [number, number] | null => {
    const q = map.project(p);
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || r.width < 1 || r.height < 1) return null;
    return [(q.x + mb.left - r.left) / r.width, (q.y + mb.top - r.top) / r.height];
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
  map.on('render', ask);
  const ro = new ResizeObserver(() => { void layout(); });
  ro.observe(box);
  await layout();
  return {
    at(p) { progress = p; ask(); },
    show(v) { on = v; canvas.style.display = v ? 'block' : 'none'; ask(); },
    destroy() { gone = true; map.off('render', ask); ro.disconnect(); cancelAnimationFrame(raf); canvas.remove(); },
  };
}

/** The video's panels, by their field in a clip's step, its effects and the clip itself: left out of the frame drawn on
 *  the reading's map, where the page shows its own step card, legend and chart. The step's texts (`overlay`) and figure
 *  are in the page's card. A field a clip does not have is no matter. */
export const STEP_PANELS = ['overlay', 'people', 'figure', 'featureCard', 'heartCard', 'photoCard', 'districtPack', 'walkClock', 'unitDots', 'kitCard', 'elevation', 'key', 'epochBar', 'chapter', 'chapterTitle', 'info', 'register', 'label', 'quiz', 'petitionPack', 'historyCard', 'follow', 'profile', 'ask', 'subtitle', 'heroFigure'] as const;
export const FX_PANELS = ['pitches', 'greenWaterfall', 'scaleBar', 'stepLegend', 'stepLegendAfter', 'soundLegend', 'miniGlobe', 'trailList', 'scaleCounter', 'chartBox', 'chart2', 'infoAfter', 'frameNote', 'timecode', 'clujSlide', 'projectionExplorer', 'northDiagram', 'areaSquares', 'quizMap', 'askMap', 'clipMap', 'weatherDance'] as const;
export const CLIP_PANELS = ['weather', 'timecode', 'yearCounter', 'chapterLabel', 'chapterOnFirst', 'furniture', 'ringThumbs', 'north', 'intro', 'opening', 'ending', 'endTitles', 'everyStep', 'zoneMap'] as const;
export function mapClipOf(clip: Story): Story {
  const steps = clip.steps.map((st) => {
    const s = { ...(st as unknown as Record<string, unknown>) };
    for (const k of STEP_PANELS) delete s[k];
    const fx = s.fx && typeof s.fx === 'object' ? { ...(s.fx as Record<string, unknown>) } : {};
    for (const k of FX_PANELS) delete fx[k];
    const rv = fx.reveal as { panels?: boolean } | undefined;
    if (rv && typeof rv === 'object') fx.reveal = { ...rv, panels: false, style: (rv as { style?: string }).style === 'timewalk' ? 'plain' : (rv as { style?: string }).style };
    // the scale bar is on unless a step turns it off (core/scale.ts clipScaleBarShown `scaleBar === false`): left
    // out above it came back, the video's big "1 km" over the reading's map beside the page's own scale; off, its
    // walk scale goes too (draw-clip-frame.ts, `fx.scaleBar` truthy)
    fx.scaleBar = false;
    s.fx = fx;
    return s as unknown as Story['steps'][number];
  });
  const c = { ...((clip as unknown as { clip?: Record<string, unknown> }).clip ?? {}) };
  for (const k of CLIP_PANELS) delete c[k];
  // the year counter is on unless a clip turns it off (draw-clip-frame.ts `yearCounter === false`): left out above it
  // came back, the big "2026 / Year" box over the reading's map; its year is in the step's card (card-panels.js)
  c.yearCounter = false;
  return { ...clip, steps, clip: c } as unknown as Story;
}
