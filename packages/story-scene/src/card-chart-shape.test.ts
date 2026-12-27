// Every panel of the Video drawn into a card keeps its own shape, at a size its text reads at; nothing is stretched.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { READ_PX, bestDock, dockScale, type Dock } from '@orizont3d/viewer/ui/clip-overlay/story-dock';
import { chartText } from '@orizont3d/viewer/ui/clip-overlay/prepare-charts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(join(here, p), 'utf8');

describe('a panel in a card keeps its shape', () => {
  const dock = (w: number, h: number, px: number): Dock => ({ format: '16x9', box: { x: 100, y: 50, w, h }, px, words: ['a'] });
  it('one scale both ways: never wider than the card, never over the height kept for it, its text not blown up', () => {
    for (const card of [294, 486, 526, 866]) for (const [w, h, px] of [[1200, 800, 30], [160, 36, 20], [860, 1050, 14], [486, 180, 18]] as const) {
      const { scale, px: read } = dockScale(dock(w, h, px), card, 400);
      expect(w * scale).toBeLessThanOrEqual(card + 1e-6); expect(h * scale).toBeLessThanOrEqual(400 + 1e-6);
      expect(read).toBeCloseTo(px * scale); expect(read).toBeLessThanOrEqual(READ_PX + 1e-6);
    }
  });
  it('of two frames, the one whose text reads larger; the window\'s own on a tie; none without either', () => {
    const wide = dock(1100, 400, 16), tall = { ...dock(700, 500, 22), format: '9x16' as const };
    expect(bestDock([wide, tall], 526, 500)).toBe(tall);
    expect(bestDock([wide, { ...wide, format: '9x16' }], 526, 500)).toBe(wide);
    expect(bestDock([undefined, undefined], 526, 500)).toBeNull();
  });
  it('nothing in the page is stretched', () => {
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
