import { loadSheet1918 } from './harta1918-frame.public';
import { type Step } from './step-at-time';
import { type Manifest, type Series } from '@orizont3d/data/manifest';
import { type Story } from '../../core/stories';
import { type Lang } from '../../core/types';
import { type Format } from '../../core/series-cards';
import { cardArea } from '../clip-layout';
import { hectareRun } from './hectare-run';
import { MORPH_FRAMES, morphKey, morphOf, morphRows } from '../../core/race-morph';
import { PROFILE_STEPS, profileCursor } from '../../core/height-profile';
import { chronologyCursor } from '../../core/chronology';
import { resolveTheme } from '../../core/config';
import { themeVars } from '../../core/theme-vars';
import { setThousands } from '@orizont3d/data/manifest';
import { epochMark, stepEpochYears } from '../../core/census-chart';
import { epochsOf } from './step-at-time';
import { followsClock, halfHoursOf } from '../../core/hour-cursor';
import { WAVE_FRONTS, chartCursors, type WaveFrontsLook } from '../../core/wave-fronts';
import { boxedChart, tallChart } from '../tall-chart';
import { chart2Of } from '../../core/chart-swap';
import { bistroSeries, isBistro } from './bistro';
import { kitChartCard } from '../../core/bistro-style';
import { globeChartCss, isGlobeCard } from './snowglobe-card';

/** A series by its <layer>.<id> name (a step's second chart). */
export const series2Of = (manifest: Manifest | null, id: string): Series | undefined => { const [layer, sid] = id.split('.'); return manifest?.[layer]?.series?.find((x) => x.id === sid); };

/** The steps' charts: the app's own chart as an image (ui/chart-image.ts), once per chart and, for the trees'
 *  mapped-by-year chart, once per cursor position; as wide as the step card's inside, its labels 14 px at 1080p or
 *  more, the stock's too. */
export interface ClipCharts { lib: typeof import('../chart-image'); images: Map<string, ImageBitmap>; seriesOf: (st: Step) => Series | undefined }

/** A step chart's width in the frame (the card's inside) and its least label size, both in the frame's pixels: 14 px at
 *  1080p, the kit's 18 px after its card's scale. The story page's copy of the chart shows its labels at
 *  `least * shownWidth / width`. Pure. */
export function chartText(w: number, h: number, format: Format, kitOn = false): { width: number; least: number } {
  const area = cardArea(w, h, format), width = Math.round(area.w - 2 * area.base);
  // the kit shows a card at ~30 % of the frame (16:9) or 80 % (4:5, 9:16): its axis labels stay at 18 px at 1080p after that scale
  const kitK = Math.min(1, ((format === '16x9' ? 0.26 : 0.72) * w) / Math.max(1, area.w));
  return { width, least: ((kitOn ? 18 / Math.max(0.2, kitK) : 14) * Math.min(w, h)) / 1080 };
}

export async function prepareCharts(clip: Story, manifest: Manifest | null, lang: Lang, w: number, h: number, format: Format): Promise<ClipCharts | null> {
  setThousands(clip.thousands);
  await loadSheet1918(clip);
  if (!clip.steps.some((st) => st.chart || chart2Of(st))) return null;
  const lib0 = await import('../chart-image');
  // The charts in the card's faces, embedded in each SVG (snowglobe-card.ts)
  const globeCss = isGlobeCard(clip) ? await globeChartCss() : '';
  const lib: typeof lib0 = globeCss ? { ...lib0, chartImage: (sr, lg, wd, minPx, vars, hour, extra = '') => lib0.chartImage(sr, lg, wd, minPx, vars, hour, globeCss + extra) } : lib0;
  const images = new Map<string, ImageBitmap>();
  // `chartStyle` draws the step's chart in the map's colors (the accent's bar, the bread's ink, the walk's bands),
  // over the series' own.
  const seriesOf = (st: Step) => { const [layer, id] = (st.chart ?? '').split('.'); const sr = st.chart ? manifest?.[layer]?.series?.find((x) => x.id === id) : undefined; const own = sr && st.chartStyle ? { ...sr, ...st.chartStyle } : sr; return own && isBistro(clip) ? bistroSeries(own) : own; };   // The highlighted bar in the accent, the rest gray (ui/clip-overlay/bistro.ts)
  const kitOn = kitChartCard(clip), { width, least } = chartText(w, h, format, kitOn);
  // Each chart in the colours of its step's theme.
  const varsOf = (st: Step) => themeVars(resolveTheme(st.theme ?? clip.theme));
  // A step's second chart (fx.chart2, core/chart-swap.ts), drawn whole once, under its own id
  for (const st of clip.steps) {
    const c2 = chart2Of(st), sr2 = c2 ? series2Of(manifest, c2.id) : undefined;
    if (!c2 || !sr2 || images.has(`${c2.id}:-1`)) continue;
    const img = await lib.chartImage(sr2, lang, width, least, varsOf(st));
    if (img) images.set(`${c2.id}:-1`, img);
  }
  for (const st of clip.steps) {
    let sr = seriesOf(st);
    if (!sr) continue;
    // A chart-only card drawn larger (step.chartScale) is rasterised at that size, so it stays sharp; a dumbbell
    // whose rows come in one by one (step.chartRows): one image per count of rows shown, all at -1.
    const kit = kitChartCard(clip);
    const tall = tallChart(sr, lang, w, h, format, kit);
    if (tall && tall.rowK < 1) sr = { ...sr, rowK: tall.rowK } as Series;
    const big = kit || format === '9x16' ? 1 : Math.max(1, st.chartScale?.[format as '16x9' | '4x5'] ?? 1);
    if (sr.form === 'dumbbell' && st.chartRows) {
      for (const k of [-1, ...sr.x.map((_, i) => i)]) {
        const key = `${st.chart}:${k}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, ...(k >= 0 ? { rows: k } : {}) }, lang, Math.round(width * big), least * big, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // Small multiples with a highlight passing over the cards in turn (step.chartCycle), one image a card.
    if (sr.form === 'multiples' && st.chartCycle && sr.units?.length) {
      for (const k of [-1, ...sr.units.map((_, i) => i)]) {
        const key = `${st.chart}:${k}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, ...(k >= 0 ? { current: k } : {}) }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The lit-series images for the highlight to the map (f-a, f-b), whole bars, the other series at 35 %
    if (sr.form === 'grouped' && (st as { uatFocus?: unknown }).uatFocus) {
      for (const [k, f] of [['f-a', 'a'], ['f-b', 'b']] as const) { const key = `${st.chart}:${k}`; if (!images.has(key)) { const img = await lib.chartImage({ ...sr, uatFocus: f }, lang, width, least, varsOf(st)); if (img) images.set(key, img); } }
    }
    // A grouped chart whose bars grow from zero: one image per tenth of the growth, the whole one at -1
    if (sr.form === 'grouped' && st.chartGrow) {
      for (const q of [-1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, ...(q === -1 ? {} : { grow: Math.max(0.001, q) }) }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // A stock on a step that runs the years (`epochRun`) grows with the map's own year, drawn every quarter of a year,
    // in full at -1 (the same images as the trees' stock, the same lookup key; the cursor is the year's index,
    // core/video-timeline year-at).
    if (sr.form === 'stock' && st.epochRun && sr.id !== 'mapped_by_year') {
      for (const q of [-1, ...Array.from({ length: Math.max(0, (sr.values.length - 1) * 4) }, (_, i) => i / 4)]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, form: 'stock', cursor: q === -1 ? undefined : q }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The trees' stock grows with their bloom, drawn every quarter of a year (stockAt), in full at -1.
    if (sr.id === 'mapped_by_year') {
      const follows = (st.fx as { treeOrder?: unknown } | undefined)?.treeOrder;
      for (const q of [-1, ...(follows ? Array.from({ length: Math.max(0, (sr.values.length - 1) * 4) }, (_, i) => i / 4) : [])]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, form: 'stock', cursor: q === -1 ? undefined : q }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The built hectares by epoch grow with the columns rising, every quarter of an epoch. The same clock for the
    // race, the step's `chartFocus` kept and lit.
    if ((sr.id === 'built_ha_by_epoch' || sr.kind === 'race') && hectareRun(st, manifest)) {
      const runs = (hectareRun(st, manifest)?.look.seconds ?? 0) > 0;
      for (const q of [-1, ...(runs ? Array.from({ length: Math.max(0, (sr.x.length - 1) * 4) }, (_, i) => i / 4) : [])]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const groups = hectareRun(st, manifest)?.look.groups;
        const shape = sr.kind === 'race' ? { form: 'race' as const, focus: st.chartFocus, ...(groups?.length ? { groups } : {}) } : { form: 'stock' as const, epochs: true };
        const img = await lib.chartImage({ ...sr, ...shape, cursor: q === -1 ? undefined : q }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      // The race turning into the comparison, its frames and its lit states.
      if (sr.kind === 'race' && st.chartMorph) {
        const rows = morphRows(st.chartMorph, manifest);
        if (rows.length) {
          const ats = [...Array.from({ length: MORPH_FRAMES - 1 }, (_, i) => ({ frame: i + 1 })), ...[-1, ...(st.chartMorph.lit ?? []).map((_, j) => j)].map((lit) => ({ lit }))];
          for (const at of ats) {
            const key = morphKey(st.chart!, at);
            if (images.has(key)) continue;
            const img = await lib.chartImage({ ...sr, form: 'race', focus: st.chartFocus, morph: morphOf(st.chartMorph, rows, at) }, lang, width, least, varsOf(st));
            if (img) images.set(key, img);
          }
        }
      }
      continue;
    }
    // The height along the line grows with the ribbon, PROFILE_STEPS images along the ride.
    if (sr.form === 'profile') {
      for (const q of [-1, ...Array.from({ length: PROFILE_STEPS + 1 }, (_, i) => i)]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, cursor: profileCursor(q, sr.values.length) }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The seismograms (or the travel-time chart) on the step of the P and S fronts: one image per whole second its
    // time line takes (core/wave-fronts.ts chartCursors: the seconds since the origin the rings on the map are drawn
    // at), the plain one at -1
    if (sr.form === 'traces' || sr.form === 'traveltime') {
      const own = (st.fx as { waveFronts?: Partial<WaveFrontsLook> } | undefined)?.waveFronts, wl = own?.enabled ? { ...WAVE_FRONTS, ...own } : null;
      for (const q of [-1, ...(wl?.chartCursor ? chartCursors(wl, st.duration) : [])]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        // a step's own box for the card (fx.chartBox): the chart drawn for that box (ui/tall-chart.ts boxedChart)
        const boxed = boxedChart(sr, st.fx, lang, w, h, format);
        const img = await lib.chartImage(q === -1 ? (boxed?.own ?? sr) : { ...(boxed?.own ?? sr), cursor: q }, lang, width, boxed ? (boxed.minFont * width) / 300 : least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The circle of the years on the region step's time animation (fx.quakeHistory): one image per year the map's
    // sweep can stand at (the year before the span: the empty circle), the whole chart at -1
    if (sr.form === 'radialTime' && (st.fx as { quakeHistory?: { enabled?: boolean } } | undefined)?.quakeHistory?.enabled && sr.span) {
      const y0 = Math.floor(sr.span[0]) - 1, y1 = Math.floor(sr.span[1]);
      for (const q of [-1, ...Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i)]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        // a step's own box for the card (fx.chartBox): the circle with its legend under it, drawn for that box (boxedChart)
        const flames = !!(st.fx as { quakeHistory?: { flames?: boolean } }).quakeHistory?.flames, boxed = boxedChart(sr, st.fx, lang, w, h, format, flames);
        const own = boxed?.own ?? ({ ...sr, glow: flames } as typeof sr), wpx = Math.round(width * big);
        const img = await lib.chartImage(q === -1 ? own : { ...own, cursor: q }, lang, wpx, boxed ? (boxed.minFont * wpx) / 300 : least * big, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The forecast and the season years rasterised AS DRAWN FOR THEIR BOX (boxedChart's own series), the same drawing
    // the card's layout measured; the plain series was drawn before
    if (sr.form === 'meteo' || sr.form === 'year') {
      const key = `${st.chart}:${sr.current ?? -1}`;
      if (images.has(key)) continue;
      const boxed = boxedChart(sr, st.fx, lang, w, h, format), wpx = Math.round(width * big);
      const img = await lib.chartImage(boxed?.own ?? sr, lang, wpx, boxed ? (boxed.minFont * wpx) / 300 : least * big, varsOf(st));
      if (img) images.set(key, img);
      continue;
    }
    // The sources' spans, the step's own span lit (chartFocus), once per focus and once unlit.
    if (sr.form === 'spans') {
      for (const q of [-1, chronologyCursor(sr.spans, st.chartFocus)]) {
        const key = `${st.chart}:${q}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage({ ...sr, cursor: q === -1 ? undefined : q }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // The censuses with a mark at each Landsat epoch the step shows (core/census-chart.ts), and none.
    if (sr.form === 'census') {
      for (const y of [-1, ...stepEpochYears(st, epochsOf(manifest))]) {
        const key = `${st.chart}:${y}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage(y === -1 ? sr : { ...sr, mark: epochMark(y) }, lang, width, least, varsOf(st));
        if (img) images.set(key, img);
      }
      continue;
    }
    // An hourly chart with its cursor at each half hour of the step.
    if (followsClock(sr.kind, st)) {
      for (const q of [-1, ...halfHoursOf(st.t, st.t2)]) {
        const key = `${st.chart}:${q === -1 ? -1 : `h${q}`}`;
        if (images.has(key)) continue;
        const img = await lib.chartImage(sr, lang, Math.round(width * big), least * big, varsOf(st), q === -1 ? undefined : q);
        if (img) images.set(key, img);
      }
      continue;
    }
    const key = `${st.chart}:${sr.current ?? -1}`;
    if (images.has(key)) continue;
    // Labels at 14 px at 1080p or more (the frame's short side), the treemap turned to bars where they cannot fit.
    const img = await lib.chartImage(sr, lang, Math.round(width * big), least * big, varsOf(st));
    if (img) images.set(key, img);
  }
  return { lib, images, seriesOf };
}
