// The clip's cards in the theme's colours: the step card and the other glass cards (number, comparison, stamp, legend,
// the chart's panel) take the theme's panel, text and accent tokens, as the app's panels do, at one alpha, so the frame
// reads as one system. Pure (no canvas); every colour is checked against the worst case behind the card (white, black and
// the theme's map background) and moved toward the contrasting end until it keeps WCAG AA (4.5:1).
import { contrast, parseHex, type RGB } from '../core/color';
import type { CardColors } from './draw-cards';

/** How much of the card is glass over the map (the app's panels are .82; the step card was .97). (
 *  "HIGHBRIDGE PARK" and "WASHINGTON HEIGHTS" read through the title card): .9, and in the export a stronger blur of the
 *  map under every card (ui/draw-cards.ts blurUnder), so a map label behind a card is gone, not ghosted. */
export const GLASS_ALPHA = 0.9;
/** The glass of every
 *  card that carries a chart stays inside this band on every day, so the chart reads on an old sheet, on satellite
 *  imagery and at night alike; the bare chart (no step text) takes `bare`, never under `min`. A test holds it. */
export const CHART_GLASS = { min: 0.84, max: 0.95, bare: 0.88 } as const;
/** The text size's AA contrast. */
const AA = 4.5;

/** The tokens a card is made from (the theme's, as the page carries them). */
export interface CardTokens { panel: string; text: string; secondary: string; muted: string; accent: string; bg: string }
/** The card's own colours: its glass (with its alpha), its text, the key colour (the "01 / 05" counter, the sub bar and line), the muted and secondary text. */
export interface CardLook { cardBg: string; text: string; secondary: string; key: string; muted: string }

const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** '#rgb', '#rrggbb', 'rgb()' or 'rgba()' to channels and alpha; null for anything else. */
export function parseColor(css: string): { rgb: RGB; a: number } | null {
  const h = parseHex(css);
  if (h) return { rgb: h, a: 1 };
  const m = css.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { rgb: [+m[1], +m[2], +m[3]], a };
}

/** The card's glass over a backdrop: what the eye sees. */
export const over = (glass: RGB, backdrop: RGB, alpha = GLASS_ALPHA): RGB => mix(backdrop, glass, alpha);

/** The backdrops a card must hold its text against: bright map, dark map, the theme's own background. */
export function backdrops(bg: string): RGB[] {
  return [[255, 255, 255], [0, 0, 0], parseColor(bg)?.rgb ?? [4, 14, 20]];
}

/** The lowest contrast of `fg` over the glass on any of the backdrops. */
export function worstContrast(fg: string, glass: RGB, bg: string): number {
  return Math.min(...backdrops(bg).map((b) => contrast(fg, hex(over(glass, b)))));
}

/** `fg`, moved toward black or white (whichever holds more contrast) until it keeps AA over the glass on every backdrop. */
function holdAA(fg: string, glass: RGB, bg: string): string {
  const c = parseColor(fg)?.rgb;
  if (!c) return fg;
  if (worstContrast(fg, glass, bg) >= AA) return fg;
  const ends: RGB[] = [[255, 255, 255], [0, 0, 0]];
  const end = ends.sort((a, b) => worstContrast(hex(b), glass, bg) - worstContrast(hex(a), glass, bg))[0];
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const x = hex(mix(c, end, Math.min(1, t)));
    if (worstContrast(x, glass, bg) >= AA) return x;
  }
  return hex(end);
}

/** The card's colours for a theme's tokens: the panel colour at `GLASS_ALPHA`, the text, the secondary, the muted and the
 *  key (the theme's accent) each kept at 4.5:1 or more over the glass on a white, a black and the theme's own map. */
export function cardLook(t: CardTokens): CardLook {
  const panel = parseColor(t.panel) ?? { rgb: [4, 14, 20] as RGB, a: 1 };
  const [r, g, b] = panel.rgb.map(Math.round);
  return {
    cardBg: `rgba(${r}, ${g}, ${b}, ${GLASS_ALPHA})`,
    text: holdAA(t.text, panel.rgb, t.bg), secondary: holdAA(t.secondary, panel.rgb, t.bg), muted: holdAA(t.muted, panel.rgb, t.bg), key: holdAA(t.accent, panel.rgb, t.bg),
  };
}

/** The clip's colours: the page's, with the glass cards' panel, text, secondary and accent from `cardLook`. */
export function clipColors(c: CardColors): CardColors {
  const look = cardLook({ panel: c.panel, text: c.text, secondary: c.secondary, muted: c.muted ?? c.secondary, accent: c.accent, bg: c.bg ?? '#040e14' });
  return { ...c, panel: look.cardBg, text: look.text, secondary: look.secondary, muted: look.muted, accent: look.key };
}

/** The Play card's CSS variables (index.css `.play-card-inner`) from the clip's colours, so the card in the app is the
 *  clip's card: the same glass, text, muted text and key colour. */
export function cardVars(c: CardColors): Record<string, string> {
  return { '--card-bg': c.panel, '--card-text': c.text, '--card-muted': c.muted ?? c.secondary, '--card-key': c.accent };
}

/** The video's card as CSS variables for a page that draws its own cards in the video's look (the Map Stories page,
 *  @orizont3d/maplibre-story/layout/story.css): its glass, text, muted text, key and line. */
export function clipCardVars(c: CardColors): Record<string, string> {
  return { '--clip-card-bg': c.panel, '--clip-card-text': c.text, '--clip-card-muted': c.muted ?? c.secondary, '--clip-card-key': c.accent, '--clip-card-line': c.border };
}

/** The big words' colours (9:16): the theme's key colour on a halo of the card's glass, so they keep the key's AA
 *  contrast (cardLook holds it over that glass) on a white, a black or the theme's own map. */
export function bigWordColors(c: CardColors): { fill: string; halo: string } {
  return { fill: c.accent, halo: c.panel };
}
