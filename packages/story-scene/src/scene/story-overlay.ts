// SPDX-License-Identifier: Apache-2.0
// The story's reading (scrollytelling) draws the Video's frame, with the Video's own drawing code and from the same
// story file, at the scroll's moment: what belongs to the map over the map, each panel into its own canvas in the
// step's reading card, the frame's words as the card's text (ui/clip-overlay/story-dock.ts; where each element goes:
// core/step-elements.ts). The legend, the scale, the north, the sources and the brand are the page's own.
import type { Map as MLMap } from 'maplibre-gl';
import type { Story } from '@orizont3d/viewer/core/stories';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '@orizont3d/viewer/core/types';
import { defaultClipCards, type Format } from '@orizont3d/viewer/core/series-cards';
import { totalSeconds } from '@orizont3d/viewer/core/video-timeline';
import { readingClip, readingOnly } from '@orizont3d/viewer/core/reading-clip';
import { momentOf } from '@orizont3d/viewer/core/reading-moment';
import { renderStep } from '@orizont3d/viewer/core/render-step';
import { formatOfBox, withFormatCams } from '@orizont3d/viewer/core/format-cams';
import { STEP_ELEMENTS, homeOf, type ElementId } from '@orizont3d/viewer/core/step-elements';
import { HUD, wantsMiniGlobe, type HudLook } from '@orizont3d/viewer/core/hud';
import { nightVeilAt, type NightVeilLook } from '@orizont3d/viewer/core/night-veil';
import type { RevealLook } from '@orizont3d/viewer/core/reveal';
import { extractedLocalOf } from '@orizont3d/viewer/core/time';
import { places } from '@orizont3d/viewer/core/config';
import { prepareStepCards, type StepCards } from '@orizont3d/viewer/ui/clip-card';
import { clipColors } from '@orizont3d/viewer/ui/clip-theme';
import { clipImages } from '@orizont3d/viewer/ui/clip-images';
import { readCardColors, type CardColors, type CardsLook } from '@orizont3d/viewer/ui/draw-cards';
import { clipCards, drawClipFrame, loadBrand, prepareCharts, type ClipCharts } from '@orizont3d/viewer/ui/clip-overlay';
import { prepareArtGlobe } from '@orizont3d/viewer/ui/clip-overlay/art-globe-draw';
import { globeFor } from '@orizont3d/viewer/ui/clip-overlay/globe-for';
import type { FrameSurface } from '@orizont3d/viewer/ui/clip-overlay/record-cards';
import { ensureGlobeFonts } from '@orizont3d/viewer/ui/clip-overlay/snowglobe-card';
import { DOCK_FRAMES, DOCK_LAST, DOCK_SAMPLES, bestDock, dockScale, dockSurface, mapSurface, measureInto, type Dock } from '@orizont3d/viewer/ui/clip-overlay/story-dock';
import { loadWeatherSnapshot } from '@orizont3d/viewer/ui/use-weather';
import { featureProps } from '@orizont3d/viewer/map/feature-props';
import { projectPrism } from '@orizont3d/viewer/map/project-share';
import { panelShown } from '@orizont3d/maplibre-story/layout/story-settings.js';
import { PUBLIC } from '@orizont3d/viewer/core/public-build';
import { hasEnding } from '@orizont3d/viewer/core/story-ending';
import { opensOnGlobe } from '@orizont3d/viewer/core/globe-opening';
import { descentOf } from '@orizont3d/viewer/core/descent-fade';
import { dissolveAt, dissolves } from '@orizont3d/viewer/core/step-entry';
import { ClipEndView, endingModeOf, type ClipEnd, type EndFrame } from '@orizont3d/viewer/ui/clip-overlay/clip-end-view';
import { drawClipLine, EXPORT_FRAME_W, prepareClipEnd, speaksShort } from '@orizont3d/viewer/ui/clip-overlay';
import { prepareEndTitles, wantsEndTitles } from '@orizont3d/viewer/ui/clip-overlay/end-title-draw';
import { prepareSilhouetteCard } from '@orizont3d/viewer/ui/end-silhouette-draw';
import { closeBitmaps } from '@orizont3d/viewer/ui/close-bitmaps';
import { PlayDissolve } from '@orizont3d/viewer/ui/play-dissolve';
import { setNodeMarksShown } from '@orizont3d/viewer/map/node-click';
import { setFlyOutLabels } from '@orizont3d/viewer/map/fly-out-look';

type Frame = Parameters<typeof drawClipFrame>[4];
type Ctx = Parameters<typeof drawClipFrame>[0];

/** The step's looks the frame is drawn with, as the Video takes them (the scene's theme on this step). */
export interface OverlayLooks { cards?: CardsLook; hud?: HudLook; reveal?: RevealLook; nightVeil: NightVeilLook; timecode: boolean; weather?: string | null }

export interface StoryOverlay {
  /** The moment to draw: `progress` in steps (2.5 = halfway through the third step's clip). */
  at(progress: number): void;
  /** The ending at `share` (0 its start, 1 its end), after the last step; null: the reader is on the steps. */
  end(share: number | null): void;
  /** Shown (reading) or hidden (Play, Video). */
  show(on: boolean): void;
  destroy(): void;
}

/** One frame format, ready to draw: the clip in it, its charts and its step cards. */
interface Sheet { format: Format; w: number; h: number; clip: Story; charts: ClipCharts | null; stepCards: StepCards | null }
/** A panel in a card. */
interface Panel { dock: Dock; canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; k: number }
interface CardDock { host: HTMLElement; list: HTMLElement; said: HTMLElement; panels: Map<ElementId, Panel>; words: Map<ElementId, HTMLElement>; said1: string; tries: number }

const sizeOf = (el: HTMLElement) => { const s = getComputedStyle(el); return Math.max(0, el.clientWidth - parseFloat(s.paddingLeft || '0') - parseFloat(s.paddingRight || '0')); };

export async function createStoryOverlay(o: { map: MLMap; story: Story; manifest: Manifest | null; lang: Lang; reduced: boolean; all?: boolean; looks: () => OverlayLooks; card: (i: number) => HTMLElement | null }): Promise<StoryOverlay> {
  const { map, lang, manifest, story, reduced } = o;
  const box = map.getContainer();
  const canvas = document.createElement('canvas');
  canvas.className = 'story-overlay'; canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', top: '0', bottom: '0', right: '0', left: '0', pointerEvents: 'none', zIndex: '2' });
  box.append(canvas);
  // the ending has the whole page, its globe in the middle, not the part right of the panel
  const endCanvas = document.createElement('canvas');
  endCanvas.className = 'story-overlay is-ending'; endCanvas.setAttribute('aria-hidden', 'true');
  Object.assign(endCanvas.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '2', display: 'none' });
  box.append(endCanvas);
  const g = canvas.getContext('2d')!, eg = endCanvas.getContext('2d')!;
  const blank = document.createElement('canvas').getContext('2d')!;   // measures text, never drawn on
  // the cards' colors as the video takes them: the page's theme tokens as they are now (the step's theme, set on the
  // root by the scene), read again on each frame
  const colorsNow = () => clipColors(readCardColors());
  let colors: CardColors = colorsNow(), colorsKey = JSON.stringify(colors);
  // a piece that only adds to the frame is left out when it fails, as in the Video's own preview
  const opt = <T,>(p: Promise<T> | T, none: T): Promise<T> => Promise.resolve(p).catch((e) => { console.warn(e); return none; });
  await loadBrand();
  await opt(ensureGlobeFonts(story), undefined);
  await document.fonts?.ready;
  const whole = readingClip(story), first = o.looks(), at0 = places[story.place]?.center, asked = defaultClipCards(story);
  const [cards, images, globe, snap] = await Promise.all([
    clipCards(story, manifest, lang, asked, { drawnBy: first.cards?.drawnBy }),
    opt(clipImages(whole), undefined),
    opt((first.hud?.miniGlobe || wantsMiniGlobe(story)) && at0 ? globeFor(story, first.hud, at0, (1080 * (first.hud?.miniGlobeSize ?? HUD.miniGlobeSize)) / 100, lang) : null, null),
    opt(first.weather ? loadWeatherSnapshot(story.place) : null, null),
    opt(prepareArtGlobe(whole), undefined),
    opt(prepareEndTitles(whole), undefined),
  ]);
  const local = first.weather ? extractedLocalOf(first.weather, places[story.place]?.timezone ?? 'UTC') : undefined;
  let win: Sheet | null = null, sheets: Sheet[] = [], docks: (CardDock | null)[] = [], size = '';
  let progress = 0, on = true, gone = false, raf = 0, timer = 0, lastStep = -1, painted = '';

  // ---- the opening and the ending: the Video's own code, its seconds given by the scroll
  const view = new ClipEndView(), mode = endingModeOf(story, reduced), endsHere = hasEnding(story) && !wantsEndTitles(story);
  const opens = opensOnGlobe(story) || !!descentOf(story);
  const silhouette = prepareSilhouetteCard(story, whole, manifest, lang);
  const dz = dissolves(whole, reduced) ? new PlayDissolve() : null;
  dz?.attach(map);
  let clipEnd: ClipEnd | null = null, endOf: 'opening' | 'ending' | null = null, endSize = '', ending: number | null = null, shownEnd = NaN, openT: number | null = null, dk = 0, dzStep = 0, dzOn = false;
  const frameBox = (): EndFrame => { const r = canvas.getBoundingClientRect(); return { el: canvas, x: 0, y: 0, w: r.width, h: r.height, own: false, offset: 0, format: win?.format ?? '16x9', wide: true }; };
  /** The ending's frame: the page's whole map. */
  const pageBox = (): EndFrame => { const r = box.getBoundingClientRect(); return { el: box, x: 0, y: 0, w: r.width, h: r.height, own: false, offset: 0, format: formatOfBox(r.width, r.height) }; };
  /** The page's panel over that frame's top left corner, as it stands at the ending (its head alone). */
  const panelCorner = () => { const p = document.querySelector('.play-story:not(.is-sheet) .play-head')?.getBoundingClientRect(), r = box.getBoundingClientRect(); return p && p.width && p.width < r.width * 0.6 ? { w: Math.max(0, p.right - r.left + 16), h: Math.max(0, p.bottom - r.top + 16) } : undefined; };
  const leaveEnd = () => { endCanvas.style.display = 'none'; view.restore(map); setFlyOutLabels(false); if (ending !== null) setNodeMarksShown(map, true); shownEnd = NaN; };
  /** Its scene is heavy on the GPU: made when the reader nears it (at once for an opening), again for another window. */
  const prepareEnd = () => {
    const part = endsHere && (ending !== null || !opens || progress >= Math.max(1, story.steps.length - 2)) ? 'ending' as const : 'opening' as const, want = `${part} ${size}`;
    if (!win || gone || !on || endSize === want || !(endsHere || opens) || !(opens || ending !== null || progress >= story.steps.length - 2)) return;
    const key = endSize = want, f = part === 'ending' ? pageBox() : frameBox();
    if (f.w < 2 || f.h < 2) { endSize = ''; return; }
    void prepareClipEnd(story, manifest, f.w, f.h, f.format, lang, Math.min(window.devicePixelRatio || 1, Math.max(1, EXPORT_FRAME_W / f.w)), false, PUBLIC, part === 'ending' ? panelCorner() : undefined)
      .then((e) => { if (gone || endSize !== key) { closeBitmaps(e); return; } closeBitmaps(clipEnd); clipEnd = e; endOf = part; shownEnd = NaN; openView(); ask(); }, (e) => console.warn(e));
  };
  /** The opening's map at the reader's moment, after the step's own camera is set. */
  const openView = () => {
    if (!win || !on || !opens || ending !== null) return;
    const m = momentOf(progress), i = Math.min(win.clip.steps.length - 1, m.i);
    openT = view.opening(map, endOf === 'opening' ? clipEnd : null, renderStep(win.clip, i, m.p, { mode: 'story', still: reduced }).time, win.clip, story, i, frameBox(), { still: reduced }, () => undefined);
  };

  // the page's card writes the step's number, title and text itself: of the Video's card only its chart is drawn
  const stepCardsOf = (clip: Story, w: number, h: number, format: Format) => (manifest ? prepareStepCards(blank, clip, manifest, lang, w, h, format, colors, { bare: true }) : null);
  const sheetOf = async (format: Format, w: number, h: number, charts: boolean): Promise<Sheet> => {
    const clip = readingClip(withFormatCams(story, format));
    return { format, w, h, clip, stepCards: stepCardsOf(clip, w, h, format), charts: charts ? await prepareCharts(clip, manifest, lang, w, h, format) : null };
  };
  /** The Video's frame at p of step i, on one of its formats; `over`: what the map gives it. */
  const frameOf = (s: Sheet, i: number, p: number, surface: FrameSurface, over: Partial<Frame> = {}): Frame => {
    const f = renderStep(s.clip, i, p, { mode: 'story', still: reduced }), look = o.looks();
    return { story, clip: s.clip, time: f.time, total: totalSeconds(s.clip), lang, colors, manifest, cards, asked, look: look.cards, hud: look.hud, revealLook: look.reveal, globe, images: images ?? undefined, cam: f.camera, clock: f.clock, moving: false, showTimecode: look.timecode, platform: 'full',
      weather: first.weather ? { snap, local } : null, stepCards: s.stepCards, charts: s.charts, fade: !reduced, countUp: !reduced, grow: !reduced, scales: false, feature: (layer: string, id: string) => featureProps(map, layer, id), surface, ...over } as Frame;
  };
  const draw = (on2: Ctx, s: Sheet, f: Frame) => { try { drawClipFrame(on2, s.w, s.h, s.format, f); } catch (e) { console.warn(e); } };
  const fields = (id: ElementId) => (STEP_ELEMENTS[id].fields as readonly string[]).map((f) => f.slice(f.indexOf('.') + 1));

  // ---- the panels of a step's card
  const paintCard = (i: number, p: number) => {
    const d = docks[i]; if (!d) return;
    const share = reduced ? DOCK_LAST : Math.min(DOCK_LAST, p);
    for (const s of sheets) {
      const mine = [...d.panels].filter(([, x]) => x.dock.format === s.format);
      if (!mine.length && s !== sheets[0]) continue;
      for (const [, x] of mine) { x.g.setTransform(1, 0, 0, 1, 0, 0); x.g.clearRect(0, 0, x.canvas.width, x.canvas.height); }
      const into = (id: ElementId) => { const x = d.panels.get(id); if (!x || x.dock.format !== s.format) return null; x.g.setTransform(x.k, 0, 0, x.k, -x.dock.box.x * x.k, -x.dock.box.y * x.k); return x.g; };
      draw(blank, s, frameOf(s, i, share, dockSurface(into, (id, w) => { const el = d.words.get(id), t = w.join(' '); if (s === sheets[0] && el && t && el.textContent !== t) el.textContent = t; })));
    }
  };
  const layCard = (i: number) => {
    const host = o.card(i), st = whole.steps[i];
    if (!host || !st || !sheets.length || readingOnly(st)) return;
    const seen = sheets.map(() => new Map<ElementId, Dock>());
    const shown = (id: ElementId) => fields(id).every((k) => panelShown(story.id, story.steps[i], k, { all: !!o.all }));
    sheets.forEach((s, n) => { for (const p of reduced ? [DOCK_LAST] : DOCK_SAMPLES) draw(blank, s, frameOf(s, i, p, measureInto(seen[n]!, s.format, shown))); });
    let d = docks[i] ?? null;
    if (!d) {
      const list = document.createElement('div'), said = document.createElement('p');
      list.className = 'ex-dock'; said.className = 'visually-hidden';
      Object.assign(list.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-start', marginTop: '.75rem' });
      d = docks[i] = { host, list, said, panels: new Map(), words: new Map(), said1: '', tries: 0 };
    }
    d.tries++;
    const width = sizeOf(host), maxH = Math.max(160, window.innerHeight * 0.42), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width < 40) return;
    const spoken: string[] = [];
    for (const id of Object.keys(STEP_ELEMENTS) as ElementId[]) {
      const own = seen[0]!.get(id); if (!own) continue;   // an element of the window's own format, as its Video
      if (homeOf(id) === 'text') {
        if (id === 'line' || d.words.has(id)) continue;   // the lines are the card's lead
        const el = document.createElement('p'); el.className = id === 'chapter' ? 'ex-chapter step-no' : 'ex-source-note'; el.textContent = own.words.join(' ');
        const h = id === 'chapter' ? host.querySelector('h2, h3') : null;
        if (h) h.before(el); else host.append(el);
        d.words.set(id, el); continue;
      }
      const best = bestDock(seen.map((m) => m.get(id)), width, maxH); if (!best) continue;
      const { scale } = dockScale(best, width, maxH), css = [Math.ceil(best.box.w * scale), Math.ceil(best.box.h * scale)] as const;
      let x = d.panels.get(id);
      if (!x) { const c = document.createElement('canvas'); c.className = `ex-dock-panel is-${id}`; c.setAttribute('aria-hidden', 'true'); d.list.append(c); x = { dock: best, canvas: c, g: c.getContext('2d')!, k: 1 }; d.panels.set(id, x); }
      x.dock = best; x.k = scale * dpr;
      const cw = Math.max(1, Math.round(css[0] * dpr)), ch = Math.max(1, Math.round(css[1] * dpr));
      if (x.canvas.width !== cw || x.canvas.height !== ch) { x.canvas.width = cw; x.canvas.height = ch; x.canvas.style.width = `${css[0]}px`; x.canvas.style.height = `${css[1]}px`; }
      spoken.push(...best.words);
    }
    if (d.panels.size && !d.list.isConnected) host.append(d.list, d.said);
    const text = [...new Set(spoken)].join('. '); if (text !== d.said1) { d.said1 = text; d.said.textContent = text; }
    paintCard(i, progress >= i + 1 ? 1 : Math.max(0, progress - i));
  };
  // every card once, one at a time between the page's frames, then again the ones whose data was not in yet (an outline,
  // a profile, a feature's tile)
  const wants = (i: number) => { const n = renderStep(whole, i, 0, { mode: 'story' }).elements.filter((e) => e.home === 'card'); const d = docks[i]; return n.some((e) => !d?.panels.has(e.id)); };
  const layAll = (list: number[]) => {
    clearTimeout(timer);
    const next = () => {
      if (gone) return;
      const i = list.shift();
      if (i !== undefined) { layCard(i); timer = window.setTimeout(next, 0); return; }
      const left = whole.steps.map((_, k) => k).filter((k) => (docks[k]?.tries ?? 0) < 12 && wants(k));
      if (left.length) timer = window.setTimeout(() => layAll(left), 1500);
    };
    next();
  };

  const layout = async () => {
    // the video's frame is the map's part the reader sees: right of the story's panel on a wide screen
    const b = box.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return;
    const panel = document.querySelector('.play-story:not(.is-sheet)')?.getBoundingClientRect();
    const left = panel && panel.width < b.width * 0.6 ? Math.max(0, Math.round(panel.right - b.left + 8)) : 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = b.width - left;
    const w = Math.round(cw * dpr), h = Math.round(b.height * dpr), key = `${w}x${h}+${left}`;
    if (key === size) return;
    size = key; shownEnd = NaN;
    canvas.style.left = `${left}px`; canvas.width = w; canvas.height = h;
    const format = formatOfBox(cw, b.height), again = win?.format !== format;
    win = await sheetOf(format, w, h, false);
    if (gone) return;
    if (again) {
      const formats: Format[] = [format, ...(['9x16'] as Format[]).filter((x) => x !== format)];
      sheets = await Promise.all(formats.map((x) => sheetOf(x, ...DOCK_FRAMES[x], true)));
    }
    if (gone) return;
    const now = momentOf(progress).i;
    layAll(whole.steps.map((_, k) => k).sort((x, y) => Math.abs(x - now) - Math.abs(y - now)));
    prepareEnd();
    paint();
  };
  /** The ending as the Video draws it: the map flown out, the last step's cards leaving, the end card. */
  const paintEnd = (end: ClipEnd, share: number) => {
    const s = win!, f = pageBox(), dpr = Math.min(2, window.devicePixelRatio || 1), t = Math.min(share * end.seconds(mode), end.seconds(mode) - 0.001), total = totalSeconds(s.clip), ph = end.at(t, mode);
    const lastCam = renderStep(s.clip, s.clip.steps.length - 1, 1, { mode: 'story', still: reduced }).camera;
    // only when the moment moved: the map's own frame asks for this drawing again
    if (t !== shownEnd) { shownEnd = t; if (mode === 'fly') { map.getContainer().style.backgroundColor = '#03060c'; setFlyOutLabels(story.flyOutLabels === false); setNodeMarksShown(map, false); view.flat(map); } view.ending(map, end, t, mode, lastCam, f, story, lang); }
    if (ph.cards > 0) {
      draw(g, s, frameOf(s, s.clip.steps.length - 1, 1, mapSurface, { ending: true }));
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0, 0, 0, ${1 - ph.cards})`; g.fillRect(0, 0, s.w, s.h); g.globalCompositeOperation = 'source-over';
    }
    if (mode === 'fly' && speaksShort({ story, stepCards: s.stepCards })) drawClipLine(g, s.w, s.h, s.format, { clip: s.clip, time: total - 0.001, lang, manifest, colors, fade: true, stepCards: s.stepCards }, { t, leaveBy: end.lineOut(mode) });
    const w = Math.round(f.w * dpr), h = Math.round(f.h * dpr);
    if (endCanvas.width !== w || endCanvas.height !== h) { endCanvas.width = w; endCanvas.height = h; endCanvas.style.width = `${f.w}px`; endCanvas.style.height = `${f.h}px`; }
    endCanvas.style.display = 'block'; eg.clearRect(0, 0, w, h);
    eg.save(); eg.scale(dpr, dpr); try { mapSurface.draw('ending', eg, (x) => end.draw(x, t, mode, colors, dpr, map.getZoom())); } finally { eg.restore(); }
  };
  const paint = () => {
    raf = 0;
    if (gone || !win) return;
    g.clearRect(0, 0, win.w, win.h);
    if (!on) return;
    if (ending !== null && clipEnd && endOf === 'ending') { paintEnd(clipEnd, ending); return; }
    const m = momentOf(progress), i = Math.min(win.clip.steps.length - 1, m.i), p = reduced ? 1 : m.p, st = win.clip.steps[i];
    if (!st || readingOnly(st)) return;
    { const c = colorsNow(), k = JSON.stringify(c); if (k !== colorsKey) { colors = c; colorsKey = k; for (const s of [win, ...sheets]) s.stepCards = stepCardsOf(s.clip, s.w, s.h, s.format); } }
    // the marks are placed for the view the reader sees: its center is the window's
    const r = canvas.getBoundingClientRect(), mb = box.getBoundingClientRect();
    const c = map.unproject([r.left - mb.left + r.width / 2, r.top - mb.top + r.height / 2]);
    const cam = [c.lng, c.lat, map.getZoom(), map.getBearing(), map.getPitch()] as Frame['cam'];
    const share = (q: { x: number; y: number }): [number, number] | null => (Number.isFinite(q.x) && Number.isFinite(q.y) && r.width >= 1 && r.height >= 1 ? [(q.x + mb.left - r.left) / r.width, (q.y + mb.top - r.top) / r.height] : null);
    const clock = renderStep(win.clip, i, p, { mode: 'story', still: reduced }).clock;
    draw(g, win, frameOf(win, i, p, mapSurface, {
      cam, mapSize: [r.width, r.height], night: nightVeilAt(o.looks().nightVeil, places[story.place], clock), project: (q) => share(map.project(q)),
      projectPrism: (q, hm) => { const a = projectPrism(map, q, hm), s = (z: [number, number]) => share({ x: z[0] * mb.width, y: z[1] * mb.height }); if (!a) return null; const x = s(a.base), y = s(a.top); return x && y ? { base: x, top: y } : null; },
    }));
    if (openT !== null && clipEnd && endOf === 'opening') { const end = clipEnd, t = openT, dpr = win.w / Math.max(1, r.width); g.save(); g.scale(dpr, dpr); try { mapSurface.draw('opening', g, (x) => end.draw(x, t, 'fly', colors, dpr, map.getZoom())); } finally { g.restore(); } }
    if (silhouette) { const s = win, time = renderStep(s.clip, i, p, { mode: 'story', still: reduced }).time; mapSurface.draw('silhouette', g, (x) => silhouette.draw(x, s.w, s.h, s.format, time, totalSeconds(s.clip), colors, { reduced, captions: false, rows: s.stepCards?.rows })); }
    dz?.end(g, canvas, box, dk);
    // the card the reader left stands at its end
    if (lastStep !== i && lastStep >= 0) paintCard(lastStep, lastStep < i ? 1 : 0);
    lastStep = i;
    const key = `${i} ${p} ${colorsKey}`; if (key !== painted) { painted = key; paintCard(i, p); }
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
  map.on('render', ask);
  // a theme set for the ending brings new layers: its look is put on them
  const restyled = () => { if (ending !== null) { shownEnd = NaN; ask(); } };
  map.on('styledata', restyled);
  const ro = new ResizeObserver(() => { void layout(); });
  ro.observe(box);
  await layout();
  return {
    at(p) {
      progress = p;
      if (dz) {
        // a step that dissolves in does so from the step before it: the frame as last shown, over the new one
        const m = momentOf(p), i = Math.min(whole.steps.length - 1, m.i);
        if (i !== dzStep) { dzOn = i === dzStep + 1; dzStep = i; }
        dk = dzOn && !reduced ? dissolveAt(whole, renderStep(whole, i, m.p, { mode: 'story' }).time) : 0;
        dz.begin(dk, i);
      }
      openView(); prepareEnd(); ask();
    },
    end(share) {
      if (share === null && ending !== null) leaveEnd();
      ending = endsHere ? share : null;
      prepareEnd(); ask();
    },
    show(v) { on = v; canvas.style.display = v ? 'block' : 'none'; if (!v) { leaveEnd(); ending = null; openT = null; } else { openView(); prepareEnd(); } ask(); },
    destroy() { gone = true; leaveEnd(); dz?.detach(); closeBitmaps(clipEnd); clipEnd = null; clearTimeout(timer); map.off('styledata', restyled); map.off('render', ask); ro.disconnect(); cancelAnimationFrame(raf); canvas.remove(); endCanvas.remove(); for (const d of docks) { d?.list.remove(); d?.said.remove(); for (const el of d?.words.values() ?? []) el.remove(); } docks = []; },
  };
}

