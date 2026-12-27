// Every chart copied from the Video into a card keeps its own shape (the card's width, the height that follows),
// the second chart in a canvas of its own under the first, the first kept whole; nothing in a card is stretched.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { chartCopySize } from './scene/story-overlay';
import { chartText } from '@orizont3d/viewer/ui/clip-overlay/prepare-charts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(join(here, p), 'utf8');

describe('a chart in a card keeps its shape', () => {
  // card widths at 360, 768, 1280 and 2560 wide windows; chart rectangles of the Video (frame pixels), wide and tall
  const cards = [{ win: 360, card: 328 }, { win: 768, card: 520 }, { win: 1280, card: 560 }, { win: 2560, card: 900 }];
  // (a copy is whole pixels: a strip under ~50 px tall rounds by more than 1 %, none of the Video's charts is one)
  const charts = [[720, 300], [900, 160], [640, 640], [300, 520], [1600, 260]];
  for (const { win, card } of cards) it(`${win} px: the copy's shape is the chart's, within 1 %`, () => {
    for (const dpr of [1, 2]) for (const [w, h] of charts) {
      const c = chartCopySize(card, dpr, w!, h!);
      expect(c.width).toBe(card * dpr);
      expect(Math.abs(c.width / c.height - w! / h!) / (w! / h!)).toBeLessThan(0.01);
    }
  });
  it('the second chart has its own canvas and its own shape; the first is kept whole beside it', () => {
    const src = read('scene/story-overlay.ts');
    expect(src).toMatch(/className = 'ex-chart-clip ex-chart-second'/);
    expect(src).toMatch(/chartCopySize\(el\.clientWidth, window\.devicePixelRatio \|\| 1, b\.w, b\.h\)/);
    expect(src).not.toMatch(/drawImage\(off, b\.x, b\.y, b\.w, b\.h, 0, 0, cw, ch\)/);
    expect(src).toMatch(/cg\.globalAlpha = both \? 1 :/);
  });
  it('the card\'s charts are scaled whole to the card\'s width, their height their own; no stretching SVG in the page', () => {
    const css = read('../vendor/maplibre-story/layout/story.css');
    expect(css).toMatch(/\.ex-low \.ex-chart svg, \.ex-low \.ex-chart canvas\.ex-chart-clip \{ width: 100% !important; height: auto !important; max-height: none !important; \}/);
    expect(css).not.toMatch(/\d+vh !important; max-height: \d+vh !important/);
    expect(css).toMatch(/\.ex-chart-clip \{ display: none; width: 100%; height: auto; \}/);
    expect(css).toMatch(/\.ex-chart\[data-seen\] > \.ex-chart-clip:not\(\[data-on\]\), \.ex-chart\[data-seen\] > \.ex-chart-head:not\(\[data-on\]\) \{ display: block; visibility: hidden; \}/);
    expect(read('scene/story-overlay.ts')).toMatch(/el\.append\(c\); el\.dataset\.seen = ''; \}/);
    for (const f of ['page/card-panels.js', '../vendor/maplibre-story/layout/story-page.js', '../vendor/maplibre-story/layout/legend.js', 'page/day-drawings.js']) expect(read(f), f).not.toMatch(/preserveAspectRatio:\s*"none"|preserveAspectRatio="none"/);
  });
});

// The boxes the cards scroll under are opaque
describe('the cards pass under whole boxes', () => {
  it('the story box and the legend are opaque on the low layout, in the card\'s colour', () => {
    const css = read('../vendor/maplibre-story/layout/story.css');
    expect(css).toMatch(/:root\.ex-low \.play-story \.play-head, :root\.ex-low \.ex-legend \{ background: var\(--sp-bg\) !important; \}/);
    expect(css).toMatch(/--sp-bg: rgb\(from var\(--sp-panel\) r g b \/ 1\);/);
  });
});

// The 12 px floor of a card's text. The card's inside per window, as page/examples.css lays it (16:9: the list
// min(620px, 38vw); 4:5: min(1000px, 100vw - 192px); a phone: the sheet's width less its margins), less the card's
// padding and border (34 px). A chart's labels: the page's own drawing (300 wide, its least 9) at the card's width;
// the Video's copy at least * card / width of the Video's chart; the profile panels (320 by 90, 12.5, at most 130 px
// high).
const fmt = (w: number, h: number) => (w >= h ? '16x9' : w / h >= 0.7 ? '4x5' : '9x16') as never;
const inside = (w: number, h: number) => (w < 600 ? w - 16 : w >= h ? Math.min(620, 0.38 * w) : Math.min(1000, w - 192)) - 34;
const WINDOWS: [number, number][] = [[360, 740], [768, 1024], [1280, 720], [2560, 1440]];
/** The windows where a form's labels cannot reach 12 px even at the card's full width: the Video's copy on a tall window
 *  (its labels are sized for the Video's wide card), the page's own drawing on a phone. They wait for the charts drawn
 *  with d3 for the card's size (after publishing). */
export const UNDER_FLOOR: Record<string, string[]> = { 'video copy': ['360x740', '768x1024'], 'page drawing': ['360x740'] };
describe('the smallest text in a card is 12 px or more (the rest waits for the d3 charts)', () => {
  for (const [w, h] of WINDOWS) it(`${w}x${h}`, () => {
    const D = inside(w, h), v = chartText(w, h, fmt(w, h));
    const sizes = { 'video copy': (v.least * D) / v.width, 'page drawing': (9 * D) / 300, 'profile panel': 12.5 * Math.min(D / 320, 130 / 90) };
    for (const [form, px] of Object.entries(sizes)) {
      const noted = UNDER_FLOOR[form]?.includes(`${w}x${h}`) ?? false;
      expect(px >= 12, `${form} at ${w}x${h}: ${px.toFixed(1)} px${noted ? ' (noted for the d3 charts, yet it reaches 12: take it off the list)' : ''}`).toBe(!noted);
    }
  });
  it('the page\'s other card texts are 12 px or more', () => {
    const css = read('../vendor/maplibre-story/layout/story.css');
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) expect(Number(m[1]) * (m[2] === 'rem' ? 16 : 1), m[0]).toBeGreaterThanOrEqual(12);
  });
});
