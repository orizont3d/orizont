// The platforms' zones: the clean YouTube variant keeps its bottom 20% for the platform's captions, 9:16 its
// bottom 25% and right 14% (TikTok / Reels caption and buttons), 4:5 its bottom 14%. Nothing the clip draws stands in
// them: no card, no source line, no step card, no chart, no line of the end card; and the source line is the last row
// of the safe area, right-aligned, alone on its row (the data lane above it). Every format and variant.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { safeInsets, type CardKind, type Cards, type Format } from '../core/series-cards';
import type { Story } from '../core/stories';
import { cardTexts, rectOf, type ChartOf, type StepCards } from './clip-card';
import { bigWordsFit, chartRect, fitCards, sourceRow, type Measure, type Rect } from './clip-layout';
import { drawCards, drawSubtitle, drawTimecode, drawWeatherCard, type CardColors } from './draw-cards';
import { drawStyleLabel } from './style-transition';
import { drawEndCard, type EndAssets } from './end-card-draw';

const root = new URL('../../../../', import.meta.url);
const stories: Story[] = readdirSync(new URL('stories/', root)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`stories/${f}`, root), 'utf8')));
const colors: CardColors = { panel: 'rgba(4,14,20,.82)', border: '#15323d', text: '#d2ffff', secondary: '#9fd3d6', accent: '#00f6ff', ui: 'Inter, sans-serif', mono: 'monospace' };
const px = (font: string) => parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)![1]);
const measure: Measure = (text, font) => text.length * px(font) * 0.56;
const CHART: ChartOf = (st) => (st.chart ? { title: 'Trees mapped in OpenStreetMap, Cluj-Napoca, on 1 January of each year', note: 'Source: OpenStreetMap history (ohsome), the trees counted on 1 January' } : null);

/** The variants: the format, its size, the platform's captions over the foot (the clean variant), the zones they keep. */
interface Variant { name: string; format: Format; w: number; h: number; captions: boolean; zones: Rect[] }
const foot = (w: number, h: number, share: number): Rect => ({ x: 0, y: h * (1 - share), w, h: h * share });
const right = (w: number, h: number, share: number): Rect => ({ x: w * (1 - share), y: 0, w: w * share, h });
const VARIANTS: Variant[] = [
  { name: '16:9 clean (YouTube)', format: '16x9', w: 1920, h: 1080, captions: true, zones: [foot(1920, 1080, 0.2)] },
  { name: '16:9 clean 1440p', format: '16x9', w: 2560, h: 1440, captions: true, zones: [foot(2560, 1440, 0.2)] },
  { name: '16:9 with its card', format: '16x9', w: 1920, h: 1080, captions: false, zones: [foot(1920, 1080, 0.07)] },
  { name: '9:16', format: '9x16', w: 1080, h: 1920, captions: false, zones: [foot(1080, 1920, 0.25), right(1080, 1920, 0.14)] },
  { name: '9:16 clean', format: '9x16', w: 1080, h: 1920, captions: true, zones: [foot(1080, 1920, 0.25), right(1080, 1920, 0.14)] },
  { name: '9:16 1440', format: '9x16', w: 1440, h: 2560, captions: false, zones: [foot(1440, 2560, 0.25), right(1440, 2560, 0.14)] },
  { name: '4:5', format: '4x5', w: 1080, h: 1350, captions: false, zones: [foot(1080, 1350, 0.14)] },
  { name: '4:5 clean', format: '4x5', w: 1080, h: 1350, captions: true, zones: [foot(1080, 1350, 0.14)] },
  { name: '1:1', format: '1x1', w: 1080, h: 1080, captions: false, zones: [foot(1080, 1080, 0.08)] },
];

/** A canvas that records what it fills, strokes, draws and writes (text as the box its alignment and baseline give it),
 *  with its translations; a full-frame fill (the end card's ground) is left out. */
function recorder(w: number, h: number) {
  const boxes: (Rect & { what: string })[] = [];
  const stack: [number, number][] = [];
  let ox = 0, oy = 0;
  const t: Record<string, unknown> = { font: '10px x', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1 };
  const push = (r: Rect, what: string) => { if (t.globalAlpha !== 0 && r.w > 0 && r.h > 0 && !(r.w >= w && r.h >= h)) boxes.push({ x: r.x + ox, y: r.y + oy, w: r.w, h: r.h, what }); };
  const g = new Proxy(t, {
    get: (_, k: string) => {
      if (k === 'measureText') return (s: string) => ({ width: measure(s, t.font as string) });
      if (k === 'fillRect' || k === 'strokeRect') return (x: number, y: number, bw: number, bh: number) => push({ x, y, w: bw, h: bh }, k);
      if (k === 'drawImage') return (_i: unknown, x: number, y: number, bw: number, bh: number) => push({ x, y, w: bw, h: bh }, 'image');
      if (k === 'fillText' || k === 'strokeText') return (s: string, x: number, y: number, max?: number) => {
        const size = px(t.font as string), tw = Math.min(measure(s, t.font as string), max ?? Infinity);
        const x0 = t.textAlign === 'center' ? x - tw / 2 : t.textAlign === 'right' || t.textAlign === 'end' ? x - tw : x;
        const y0 = t.textBaseline === 'top' ? y : t.textBaseline === 'bottom' ? y - size : t.textBaseline === 'middle' ? y - size / 2 : y - 0.8 * size;
        push({ x: x0, y: y0, w: tw, h: size }, `text "${s}"`);
      };
      if (k === 'save') return () => stack.push([ox, oy]);
      if (k === 'restore') return () => { [ox, oy] = stack.pop() ?? [0, 0]; };
      if (k === 'translate') return (x: number, y: number) => { ox += x; oy += y; };
      return k in t ? t[k] : () => undefined;
    },
    set: (_, k: string, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  const union = (): Rect | null => {
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
  };
  return { g, boxes, union };
}

// Half a pixel of give: the rounding of the frame.
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const cards: Cards = {
  title: { day: 1, challenge: 'Points', title: 'Trees put on the map by people', place: 'Cluj-Napoca' },
  number: { value: '98,685', label: 'trees mapped by people' },
  compare: { label: 'trees', a: { place: 'Cluj-Napoca', value: '98,685', source: 'OSM' }, b: { place: 'Manhattan', value: '230,000', source: 'NYC Open Data' } },
  fact: { text: 'A tree can be right outside your window and still be missing from the map.', series: null },
  source: 'OpenStreetMap contributors (ODbL), Meta / WRI canopy height (CC BY 4.0), NYC Parks street trees',
  panel: { theme: 'noapte', layers: ['copaci', 'relief'], place: 'Cluj-Napoca' },
  sources: [{ layer: 'trees', source: 'OpenStreetMap contributors', license: 'ODbL', extracted: '2026-10-13' }],
  cartouche: { title: 'Trees put on the map by people', place: 'Cluj-Napoca', projection: 'Web Mercator', drawnBy: 'Alexa Cristina', facts: { area: '179.5 km²' } },
  hook: 'Find the trees of Cluj', stamp: '1 NOV 2026 · 21:00 / CLUJ-NAPOCA',
  conclusion: { text: 'The difference is the trees still waiting to be mapped.', source: 'OpenStreetMap, Meta / WRI' },
  legend: { title: 'Trees', items: Array.from({ length: 6 }, (_, i) => ({ label: `a legend entry number ${i}`, color: '#fff' })) },
};
const KINDS: (CardKind | 'source')[] = ['source', 'title', 'number', 'compare', 'fact', 'panel', 'cartouche', 'clock', 'hook', 'credit', 'stamp', 'conclusion', 'legend'];
const LANE: CardKind[] = ['number', 'compare', 'fact', 'conclusion', 'legend', 'stamp', 'credit', 'cartouche'];
const vis = (k: CardKind | 'source'): Record<CardKind | 'source', number> => ({ title: 0, number: 0, compare: 0, fact: 0, panel: 0, cartouche: 0, clock: 0, hook: 0, credit: 0, stamp: 0, conclusion: 0, legend: 0, source: 0, [k]: 1 });
const outOfZones = (v: Variant, r: Rect, what: string) => { for (const z of v.zones) expect(hit(r, z), `${v.name}: ${what} ${JSON.stringify(r)} in the zone ${JSON.stringify(z)}`).toBe(false); };

describe('nothing in the platforms\' zones', () => {
  for (const v of VARIANTS) {
    const { format, w, h, captions } = v;
    it(`${v.name}: every card, the source line, the timecode, the weather, the label, the chart`, () => {
      // The step card's room where the variant has one (the clean variant has no step text).
      const sc = captions ? null : ({ ...fitCards(cardTexts(stories[0], null, 'en'), w, h, format, colors, measure), w, h, format } as StepCards);
      const src = recorder(w, h); drawCards(src.g, w, h, format, cards, vis('source'), colors, 'en', { captions, room: sc?.room });
      const source = src.union()!;
      const row = sourceRow(w, h, format, captions);
      expect(source.x + source.w, `${v.name}: the source at the safe area's right edge`).toBeCloseTo(row.R, 6);
      expect(source.y + source.h, `${v.name}: the source the last row`).toBeCloseTo(row.B, 6);
      for (const k of KINDS) {
        const r = recorder(w, h); drawCards(r.g, w, h, format, cards, vis(k), colors, 'en', { captions, room: sc?.room, clock: '2026-11-01T21:00', cam: [23.59, 46.77, 13, 0, 0] });
        for (const b of r.boxes) outOfZones(v, b, `${k}: ${b.what}`);
        // The data lane never shares the source's row.
        if (k !== 'source' && LANE.includes(k as CardKind)) { const u = r.union(); if (u) expect(u.y + u.h, `${v.name}: ${k} on the source's row`).toBeLessThanOrEqual(source.y + 1e-6); }
      }
      const tc = recorder(w, h); drawTimecode(tc.g, w, h, format, 'SUN 2026-11-01 21:00', colors); outOfZones(v, tc.union()!, 'timecode');
      const wx = recorder(w, h); drawWeatherCard(wx.g, w, h, format, ['8 °C · wind 11 km/h from W', 'Partly cloudy', '21:00, 1 Nov', 'Source: Open-Meteo'], colors, true); outOfZones(v, wx.union()!, 'weather');
      const lb = recorder(w, h); drawStyleLabel(lb.g, w, h, format, 'Imhof relief', 'hillshade', 5, colors.mono, colors.ui, 1, sc?.room ?? { left: 0, bottom: row.above });
      outOfZones(v, lb.union()!, 'style label'); expect(lb.union()!.y + lb.union()!.h).toBeLessThanOrEqual(source.y + 1e-6);
      // The steps' charts, in their cards (the clean variant: the chart's card alone).
      for (const s of stories.filter((x) => x.steps.some((st) => st.chart))) {
        const cs = { ...fitCards(cardTexts(s, null, 'en', CHART, captions), w, h, format, colors, measure, captions), w, h, format } as StepCards;
        s.steps.forEach((st, i) => { if (!st.chart) return; const r = rectOf(cs, i); outOfZones(v, r, `${s.id} step ${i + 1} chart card`); outOfZones(v, chartRect(cs.fits[i], r)!, `${s.id} step ${i + 1} chart`); expect(r.y + r.h).toBeLessThanOrEqual(row.y + 1e-6); });
      }
      if (format === '16x9' && !captions) { const st = recorder(w, h); drawSubtitle(st.g, w, h, format, 'A tree can be right outside your window\nand still be missing from the map.', colors); outOfZones(v, st.union()!, 'burned subtitle'); expect(st.union()!.y + st.union()!.h).toBeLessThanOrEqual(source.y + 1e-6); }
      if (format === '9x16') { const fit = bigWordsFit('999.999 COPACI REALI', w, h, format, 'Inter', measure)!; outOfZones(v, fit, 'big words'); }
    });
    if (!captions) {
      it(`${v.name}: every step card of every story, above the source's row`, () => {
        for (const s of stories) {
          for (const lang of ['en', 'ro'] as const) {
            const sc = { ...fitCards(cardTexts(s, null, lang, CHART), w, h, format, colors, measure), w, h, format } as StepCards;
            s.steps.forEach((_, i) => { const r = rectOf(sc, i); outOfZones(v, r, `${s.id} step ${i + 1} card`); expect(r.y + r.h, `${s.id} step ${i + 1}`).toBeLessThanOrEqual(sourceRow(w, h, format).y + 1e-6); });
          }
        }
      });
    }
    it(`${v.name}: every line of the end card, and the signature`, () => {
      {
        for (const lang of ['en', 'ro'] as const) {
          const a: EndAssets = { day: 1, lang, globe: null, thumbs: [], themes: Array.from({ length: 30 }, () => 'Points'), weight: '98,685 trees · 41 MB of open data', source: 'OpenStreetMap contributors (ODbL)', constellation: null, logo: { width: 600, height: 140 } as ImageBitmap, captions };
          const r = recorder(w, h); drawEndCard(r.g, w, h, format, 3, a, colors);
          const text = r.boxes.filter((b) => b.what !== 'image' || b.h < h * 0.1);
          expect(text.length).toBeGreaterThanOrEqual(5);
          for (const b of text) outOfZones(v, b, `end card ${b.what}`);
          const s = safeInsets(format, captions);
          for (const b of text) { expect(b.x, `${v.name}: ${b.what}`).toBeGreaterThanOrEqual(s.left * w - 0.5); expect(b.x + b.w, `${v.name}: ${b.what}`).toBeLessThanOrEqual(w - s.right * w + 0.5); }
          // No line over another (the ring's boxes and the globe aside).
          const own = r.boxes.filter((b) => b.what.startsWith('text') && !/^text "\d+"$|Points/.test(b.what) || b.what === 'image' && b.h < h * 0.1);
          for (const x of own) for (const y of own) if (x !== y) expect(hit(x, y), `${v.name}: ${x.what} over ${y.what}`).toBe(false);
          // The day's source right-aligned at the safe area's right edge, on the last row.
          const src = r.boxes.find((b) => b.what.includes('OpenStreetMap'))!;
          expect(src.x + src.w).toBeCloseTo(w - s.right * w, 6);
          expect(src.y + src.h).toBeCloseTo(h - s.bottom * h, 6);
        }
      }
    });
  }
});
