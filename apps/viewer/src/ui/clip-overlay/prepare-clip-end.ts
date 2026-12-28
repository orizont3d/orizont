import { type CardKind, type Format } from '../../core/series-cards';
import { thumbs } from '../story-thumbs';
import { seriesRing } from '../../core/series-days';
import { type EndClear } from '../end-card-draw';
import { stories, type Story } from '../../core/stories';
import { type Manifest } from '@orizont3d/data/manifest';
import { dataLane, showsBigWords, type DataSlot } from '../../core/video-timeline';
import { type ClipFrame } from './record-cards';
import { bigTextOf } from './big-text-of';
import { stockCursor } from '../../core/stock';
import { clipShows } from '../../core/clip-shows';
import { type Lang } from '../../core/types';
import { places } from '../../core/config';
import { modules } from '../../core/modules';
import { dayCreditKeys, endCreditLine } from '../../core/clip-credits';
import { placeTime } from '../../core/time';
import { limbCull } from '../../core/limb-cull';
import { borderAlpha, drawsBorder } from '../../core/country-border';
import { type Cam, type Ctx } from './step-at-time';
import { type CardColors } from '../draw-cards';
import { type EndingMode } from '../../core/ending';
import { endingFadeOf } from '../../core/ending'; // A cut's dissolve (clip.endingFade)
import { cameraHeights } from '@orizont3d/core/globe-camera';
import { lineOutOf } from '../../core/story-ending';

/** When the clip's title card has gone (its window and a breath): the first step's chart, big words and, in the top
 *  formats, card wait for it (they take the same top of the frame). */
export const titleEndsAt = (total: number, shown: CardKind[]) => (shown.includes('title') ? Math.min(3.5, total * 0.25) + 0.5 : 0);

/** The frame's data lane, made once per clip, cards asked, charts ready and format (the first step's chart and big words
 *  after the title card: they take the same corner in the phone formats; the big words only in 9:16). */
let laneMemo: { clip: Story; manifest: Manifest | null; key: string; lane: DataSlot[] } | null = null;
export function laneOf(f: ClipFrame, shown: CardKind[], format: Format): DataSlot[] {
  const { clip, total, cards, charts, manifest, lang } = f;
  const kinds = (['number', 'compare', 'fact', 'conclusion'] as const).filter((k) => shown.includes(k) && !!cards[k]);
  const key = `${total}|${kinds.join()}|${!!charts}|${shown.includes('title')}|${format}|${lang}|${f.platform ?? ''}`;
  if (laneMemo && laneMemo.clip === clip && laneMemo.manifest === manifest && laneMemo.key === key) return laneMemo.lane;
  const titleEnd = titleEndsAt(total, shown);
  const after = (i: number) => (i === 0 ? titleEnd : 0);
  const lane = dataLane(clip, total, [...kinds, 'chart', 'big'], (i) => (charts && charts.seriesOf(clip.steps[i]) ? after(i) : null),
    (i) => (showsBigWords(format, f.platform) && bigTextOf(clip.steps[i], manifest, lang) ? after(i) : null));
  laneMemo = { clip, manifest, key, lane };
  return lane;
}

/** The epochs' chart at a cursor, to the nearest quarter of an epoch drawn (prepareCharts); -1 once in full. */
/** The stock's cursor at a year: the index of the year in the series' x (a quarter of a year at most), -1 in full or with no year. */
export function yearCursor(year: number | undefined, xs: number[]): number {
  if (year === undefined || !xs.length) return -1;
  return epochCursor(Math.max(0, year - xs[0]), xs.length);
}

export function epochCursor(c: number, n: number): number {
  const q = Math.round(Math.max(0, c) * 4) / 4;
  return q >= n - 1 ? -1 : q;
}

/** The trees' chart grown to progress k, to the nearest quarter of a year drawn (prepareCharts); -1 once in full. */
export function stockAt(k: number, values: (number | null)[]): number {
  const c = Math.round(stockCursor(k, values) * 4) / 4;
  return c >= values.length - 1 ? -1 : c;
}

export const shown = new WeakMap<Story, ReturnType<typeof clipShows>>();
export const showsOf = (s: Story) => { let v = shown.get(s); if (!v) { v = clipShows(s); shown.set(s, v); } return v; };

/** The ending of a day's clip: its assets, its timings (core/ending.ts) and its drawing. Romanian only on the Romanian
 *  verticals (TikTok), English otherwise. Its own chunk. The camera flies out from the last step to the globe
 *  (`landing`), the end card's globe fades in over the map's with the same place at its centre and the same size, then
 *  the hold. */
/** The end card's language: the clip's own. */
export const endCardLang = (_format: Format, lang: Lang): Lang => lang;

export async function prepareClipEnd(story: Story, manifest: Manifest | null, w: number, h: number, format: Format, lang: Lang, scale = 1, captions = false, neutral = false, clear?: EndClear) {
  // the ring of days is drawn from the days' pictures: the story's series (stories/series), else the stories' own
  // (stories/thumbs); without any, the ending is the neutral one. `clear`: the frame's top left corner kept free.
  const app = !seriesRing(story) && (neutral || !Object.keys(thumbs).length);
  const { prepareEndCard, drawEndCard, endGlobePx, globeWidthOn, END_GLOBE_CY } = await import('../end-card-draw');
  const { differingSpan, ringStray } = await import('../../core/row-span');
  const { endPlaces, appEndOf } = await import('@od/story-scene/start/core/end-card');
  const { ENDING, centreAt, endingAt, endingEaseOf, endingFlyOf, endingLength, flyOutCam, flyOutPadding, globeRadiusAt, globeZoom, handoverAt } = await import('../../core/ending');
  const { endHoldOf } = await import('../../core/constellation');
  const { dataBytes, subjectCount, weightLine } = await import('../../core/weight');
  // The canvas faces the theme names are loaded before the card is laid out
  if (typeof document !== 'undefined' && document.fonts) {
    const cs = getComputedStyle(document.documentElement), faces = [cs.getPropertyValue('--font-mono'), cs.getPropertyValue('--font-ui'), cs.getPropertyValue('--font-display')].map((x) => x.trim()).filter(Boolean);
    await Promise.all(faces.flatMap((f) => [document.fonts.load(`400 22px ${f}`, 'Aa0ăâîșț·'), document.fonts.load(`500 22px ${f}`, 'Aa0ăâîșț·'), document.fonts.load(`600 22px ${f}`, 'Aa0ăâîșț·')])).catch(() => []);
  }
  const at = places[story.place]?.center ?? [0, 0];
  const endLang = endCardLang(format, lang);
  const firstLayer = modules[story.modules[0]]?.requires[0];
  const pl = places[story.place];
  // No source block on the end card (the sources are on the steps and in the first comment)
  const noEndSources = !!(story.clip as { endNoSources?: boolean } | undefined)?.endNoSources;
  // The row written out by the story (`clip.endSources`), when it has one
  const endSources = (story.clip as { endSources?: Record<string, string> } | undefined)?.endSources?.[endLang];
  const firstSource = noEndSources ? null : endSources ?? endCreditLine(pl, pl ? [...dayCreditKeys(story, { ...story, steps: story.steps.filter((st) => st.clip !== false) }, pl, (id) => modules[id]?.credits(pl) ?? []), ...(pl.credits['nasa-svs'] ? ['nasa-svs'] : [])] /* The clip's steps only; the end card's sky (NASA SVS Deep Star Maps) credited too */ : undefined, endLang) ?? (firstLayer && manifest?.[firstLayer]?.source) ?? null;
  // Each story's credit lines (its modules' sources in its place).
  const creditsOf = (s: Story) => { const pl = places[s.place]; return pl ? s.modules.flatMap((id) => modules[id]?.credits(pl) ?? []).map((key) => pl.credits[key]?.text ?? '') : []; };
  const globePx = endGlobePx(w, h, format);
  // The start globe's scene at the clip's moment (the story's time in its place), the places with a story on the
  // day named on it as on the start.
  const tz = places[story.place]?.timezone;
  const when = story.t && tz ? placeTime(story.t, tz) : new Date();
  const cities = limbCull(endPlaces(story.day, story.place, stories).filter((id) => places[id]).map((id) => ({ id, name: places[id].name[endLang], lng: places[id].center[0], lat: places[id].center[1] })), [at[0], at[1]]);
  const end = await prepareEndCard(story, stories, [at[0], at[1]], globePx, endLang, null, firstSource, creditsOf, { w, h, format, scale, when, cities }, app ? appEndOf(story, endLang) : null);
  // The clean YouTube variant: the end card's lines keep above the platform's captions too.
  end.captions = captions;
  end.clear = clear;
  { const { finalCartouche, finalCartoucheOn } = await import('../../core/final-cartouche'); if (finalCartoucheOn(story)) { const { clipStory } = await import('../../core/video-timeline'); end.cartouche = finalCartouche(story, clipStory(story).steps, places[story.place]?.name[endLang] ?? '', endLang); } }
  // The weight, counted when the hold first shows it (the data fetched by then, the fly-out's tiles too): the day's
  // subject from the manifest and the data, no frame rate.
  const count = subjectCount(story, manifest, (id) => modules[id]?.requires[0]);
  let weighed = false;
  const weigh = () => { if (weighed) return; weighed = true; end.weight = weightLine({ count, bytes: dataBytes(performance.getEntriesByType('resource') as PerformanceResourceTiming[]) }, endLang); };
  // The hold: 3 s.
  const hold = endHoldOf(story, ENDING.hold);
  // The story's own fly-out.
  const flyS = endingFlyOf(story), flyEase = endingEaseOf(story), fadeS = endingFadeOf(story as never);
  let layer: OffscreenCanvas | null = null;
  // The fly-out's last start and landing zooms (fly), for the hand-over drawn in flight (draw).
  let zooms: { from: number; land: number; canvasH: number } | null = null;
  // The map's globe as measured off its last drawn frames (frame px), for the log alone; the export sets it
  // (measure), Play has no read-back.
  let lastMeasured: number | null = null;
  // The check on the composed frame (check): the globe's width on the last frame the map showed, the disc's on the
  // first without it, said once.
  let lastMapSpan: { t: number; width: number; centre: number; r: number } | null = null, checked = false;
  /** The hand-over at `t` seconds into a 'fly' ending (null outside the fly-out). */
  const border = drawsBorder(story);
  const handover = (t: number, zoom?: number) => { const e = endingAt(t, hold, 'fly', flyS); return e.fly !== null && zooms ? handoverAt(e.fly, zooms.from, zooms.land, flyEase, { r0: globePx / 2, c: cameraHeights() * zooms.canvasH }, zoom) : null; };
  /** One row of a canvas at `y` (frame px, the canvas `cw` wide), read back. */
  const rowOf = (src: CanvasImageSource, cw: number, y: number) => { const c = new OffscreenCanvas(cw, 1), cg = c.getContext('2d', { willReadFrequently: true })!; cg.drawImage(src, 0, -Math.round(y)); return cg.getImageData(0, 0, cw, 1).data; };
  // The still as an image URL for Play's map container (made once, when first asked).
  let backdropUrl: Promise<string | null> | null = null;
  /** The end card drawn whole on its own layer, laid over the canvas at `alpha`. */
  const viaLayer = (g: Ctx, alpha: number, hold: number, colors: CardColors, show: Parameters<typeof drawEndCard>[7], scale: number) => {
    const lw = Math.round(w * scale), lh = Math.round(h * scale);
    if (!layer || layer.width !== lw || layer.height !== lh) layer = new OffscreenCanvas(lw, lh);
    const lg = layer.getContext('2d')!;
    // Cleared each frame (the hand-over draws a disc alone; the frames before stayed on the layer: rings).
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lw, lh);
    lg.setTransform(scale, 0, 0, scale, 0, 0);
    drawEndCard(lg, w, h, format, hold, end, colors, show);
    g.save(); g.globalAlpha = alpha; g.drawImage(layer, 0, 0, w, h); g.restore();
  };
  return {
    backdrop: (g: Ctx, bw: number, bh: number) => { if (end.sky) g.drawImage(end.sky, 0, 0, bw, bh); else { g.fillStyle = '#03060c'; g.fillRect(0, 0, bw, bh); } },
    /** One line for the export's log on a frame of the hand-over (the map's globe fading, the end card's coming in),
     *  null on any other: the time, the zoom, the map's and the card's opacity, the card's disc against the map's globe
     *  (globeRadiusAt), on the map canvas. */
    log: (t: number, mode: EndingMode, zoom: number) => {
      if (mode !== 'fly' || !zooms) return null;
      const ho = handover(t, zoom);
      if (!ho || (ho.map >= 1 && ho.card <= 0)) return null;
      return `export: hand-over t ${t.toFixed(2)} s zoom ${zoom.toFixed(3)} map ${ho.map.toFixed(2)} card ${ho.card.toFixed(2)} disc radius ${(ho.scale * (globePx / 2)).toFixed(0)} px (scale ${ho.scale.toFixed(3)}) map globe radius: model ${globeRadiusAt(zoom, zooms.canvasH, at[1]).toFixed(0)} px, off the map canvas ${lastMeasured === null ? '-' : lastMeasured.toFixed(0) + ' px'}`;
    },
    /** The hand-over checked on the composed frame `frame` (what goes to the encoder, `w` by `h`), not on the map
     *  canvas: along the row through the globe's centre, the width of what differs from the backdrop's sky (the map's
     *  globe, or the end card's disc), kept on each frame the map shows; on the first frame without the map, one line:
     *  that last width against the disc's now (under 2 % apart is the pass), and how far the ring from 1.05 to 1.5 of
     *  the disc's radius strays from the sky (0 = continuous, no halo, no edge). Null elsewhere. */
    check: (frame: CanvasImageSource, t: number, mode: EndingMode) => {
      // One globe, centred: the map's and the disc's spans centred on the frame (1 % of its width), the disc's no
      // wider than the formula's (2 %; a second globe beside it widens it).
      const centred = (sp: { left: number; right: number } | null, map: { centre: number } | null, rr: number) => {
        const off = (c: number) => Math.abs(c - (w - 1) / 2), tol = w * 0.01;
        const dc = sp ? off((sp.left + sp.right) / 2) : null, mc = map ? off(map.centre) : null, wide = sp ? (sp.right - sp.left + 1) / (2 * rr) - 1 : null;
        const ok = (dc === null || dc <= tol) && (mc === null || mc <= tol) && (wide === null || wide <= 0.02);
        return `one globe: the disc ${dc === null ? 'not seen' : `${dc.toFixed(0)} px`} and the map's ${mc === null ? 'not seen' : `${mc.toFixed(0)} px`} off the centre, the disc ${wide === null ? '-' : `${(wide * 100).toFixed(1)} %`} over the formula${ok ? ', PASS' : ', FAIL'}`;
      };
      if (mode !== 'fly' || checked || !end.sky) return null;
      const ho = handover(t);
      if (!ho || ho.card <= 0) return null;
      const cy = h * END_GLOBE_CY, y = h / 2 + (cy - h / 2) * ho.e;
      const fr = rowOf(frame, w, y), sk = rowOf(end.sky, w, y);
      const span = differingSpan(fr, sk);
      if (ho.map > 0) { if (span) lastMapSpan = { t, width: span.right - span.left + 1, centre: (span.left + span.right) / 2, r: ho.scale * (globePx / 2) }; return null; }
      checked = true;
      const r = ho.scale * (globePx / 2), disc = span ? span.right - span.left + 1 : 0;
      const stray = ringStray(fr, sk, w / 2, r * 1.05, r * 1.5);
      // The map's last width brought to this frame's scale (the disc's own model radius then and now) before the two
      // are compared.
      const was = lastMapSpan ? lastMapSpan.width * (lastMapSpan.r > 0 ? r / lastMapSpan.r : 1) : 0;
      const diff = lastMapSpan && disc ? (Math.abs(disc - was) / was) * 100 : null;
      return `export: hand-over check on the composed frame: the map's globe ${lastMapSpan ? `${lastMapSpan.width} px wide at ${lastMapSpan.t.toFixed(2)} s (${was.toFixed(0)} px at this frame's scale)` : 'not seen'}, the end card's disc ${disc} px at ${t.toFixed(2)} s (the formula ${(2 * r).toFixed(0)} px): ${diff === null ? 'no comparison' : `${diff.toFixed(1)} % apart${diff < 2 ? ', PASS' : ', FAIL (2 % allowed)'}`}; the ring 1.05 to 1.5 r strays ${stray} from the sky${stray <= 24 ? ' (continuous, PASS)' : ' (an edge or a halo, FAIL)'}; ${centred(span, lastMapSpan, r)}`;
    },
    /** The map's globe read off the map canvas on a frame of the fly-out where the map still shows, along the row of
     *  its padded centre (`pad`, map px), in frame px (`mapW` wide against the frame's `w`), for the log. Nothing when
     *  the globe runs off the canvas. */
    measure: (map: HTMLCanvasElement, t: number, mode: EndingMode, pad: { top: number; bottom: number } | undefined, mapW: number, mapH: number) => {
      if (mode !== 'fly' || !zooms) return;
      const ho = handover(t);
      if (!ho || ho.map <= 0) return;
      const y = ((pad?.top ?? 0) + (mapH - (pad?.bottom ?? 0))) / 2;
      const half = globeWidthOn(map, y);
      if (half === null) return;
      lastMeasured = half * (w / mapW);
    },
    /** How much of the map shows during the ending (1 whole). Whole under the end card's globe disc as that fades in
     *  over it (the same size and centre), gone once the disc is whole (handoverAt). */
    mapAlpha: (t: number, mode: EndingMode, zoom?: number) => { if (mode !== 'fly') return 1; const ho = handover(t, zoom); if (ho) return ho.map; return endingAt(t, hold, mode, flyS).card >= 1 ? 0 : 1; },
    /** The same, as a URL for a CSS background (Play), null without the still. */
    // The export's backdrop, the still with its globe, which the map's globe covers whole (the frame's place on the
    // page measured, ClipPreview); with the stars-only copy a halo showed round the map's globe.
    backdropUrl: () => (backdropUrl ??= end.sky ? (() => { const c = new OffscreenCanvas(w, h); c.getContext('2d')!.drawImage(end.sky as OffscreenCanvas, 0, 0, w, h); return c.convertToBlob({ type: 'image/png' }).then((b: Blob) => URL.createObjectURL(b)).catch(() => null); })() : Promise.resolve(null)),
    hold,
    seconds: (mode: EndingMode) => endingLength(hold, mode, flyS, fadeS),
    at: (t: number, mode: EndingMode) => endingAt(t, hold, mode, flyS, fadeS),
    /** The fly-out's seconds in a mode (none but in 'fly'). */
    flyFor: (mode: EndingMode) => (mode === 'fly' ? flyS : 0),
    /** The country's outline at `t` seconds into the ending (core/country-border.ts); 0 outside the fly-out or on a
     *  day that does not draw it. */
    border: (t: number, mode: EndingMode) => (mode === 'fly' && zooms && border ? borderAlpha(t / flyS, zooms.from, zooms.land, flyEase) : 0),
    /** When the clip's last short line has gone, with the step's cards, at the fly-out's start; none during the
     *  ending. */
    // A story's own ride, within the fly-out.
    lineOut: (mode: EndingMode) => (mode === 'fly' ? Math.min(flyS - ENDING.fade, lineOutOf(story)) : 0),
    /** The fly-out's camera and the map's padding at `t` seconds into the ending, from the last step's view `from`, on
     *  a map canvas `canvasH` px tall whose clip frame starts `frameY` px down it. It lands on the place, north up,
     *  straight down (the map's padding from `fromPad`, none by default), at the zoom that shows MapLibre's globe as wide as the end card's, centred where that one stands. */
    fly: (from: Cam, t: number, canvasH: number, frameY = 0, across?: { frameX: number; canvasW: number }, fromPad?: Parameters<typeof flyOutPadding>[3]) => {
      const k = t / flyS, pad = centreAt(frameY + h * END_GLOBE_CY, canvasH, across ? across.frameX + w / 2 : undefined, across?.canvasW), land = globeZoom(globePx / 2, canvasH, at[1]);
      zooms = { from: from[2], land, canvasH };
      return { cam: flyOutCam(from, [at[0], at[1], land], k, flyEase), pad: flyOutPadding(pad, k, flyEase, fromPad) };
    },
    /** The end card at `t` seconds into the ending, over what the canvas holds (the map's last frame): nothing during
     *  the fly-out, then faded in, then whole. `scale`: the canvas's pixels per frame pixel (the preview's ratio). */
    draw: (g: Ctx, t: number, mode: EndingMode, colors: CardColors, scale = 1, zoom?: number) => {
      const e = endingAt(t, hold, mode, flyS, fadeS);
      // In flight, the hand-over: the end card's globe over the map's, the same size, before the landing.
      const ho = mode === 'fly' ? handover(t, zoom) : null;
      const card = ho ? ho.card : e.card;
      if (card <= 0) return;
      if (e.ring > 0 || e.text > 0) weigh();
      const show = { ring: e.ring, text: e.text, thumb: e.thumb, labels: mode === 'fly' ? Math.min(1, Math.max(0, (t - flyS) / ENDING.fade)) : 1, ...(ho ? { globe: { scale: ho.scale, e: ho.e } } : {}) };
      if (card >= 1) {
        // The beat after the landing: the globe's disc stays whole while the rest of the still (its halo, the true
        // stars round it in place of the backdrop's mirrored ones) and the labels fade in together, no pop.
        if (mode === 'fly' && !ho && show.labels < 1) { drawEndCard(g, w, h, format, e.hold, end, colors, { ...show, globe: { scale: 1, e: 1 } }); viaLayer(g, show.labels, e.hold, colors, { ...show, labels: 1 }, scale); return; }
        drawEndCard(g, w, h, format, e.hold, end, colors, show); return;
      }
      // The cross-fade: the end card's globe disc (handoverAt's size) drawn whole on its own layer, laid over the map's
      // globe, whole underneath, at the disc's opacity.
      viaLayer(g, card, e.hold, colors, show, scale);
    },
  };
}
