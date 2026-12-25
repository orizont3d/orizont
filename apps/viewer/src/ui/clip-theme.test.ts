import { describe, expect, it } from 'vitest';
import { contrast } from '../core/color';
import { themeAsShown, themeIds } from '../core/config';
import type { CardColors } from './draw-cards';
import { backdrops, cardLook, cardVars, clipColors, GLASS_ALPHA, over, parseColor, worstContrast, type CardTokens } from './clip-theme';

// index.css's fallbacks, for a theme that names no token of its own.
const FALLBACK = { 'surface-panel': 'rgba(4, 14, 20, 0.82)', 'text-primary': '#d2ffff', 'text-secondary': '#9fd3d6', 'text-muted': '#6f9ea3', 'accent-primary': '#43d9cd' };

/** The tokens a theme gives the page (core/theme-vars.ts: its `ui` over the stylesheet's own) and its map background. */
function tokensOf(id: string): CardTokens {
  const t = themeAsShown(id), ui = { ...FALLBACK, ...(t.ui ?? {}) };
  return { panel: ui['surface-panel'], text: ui['text-primary'], secondary: ui['text-secondary'], muted: ui['text-muted'], accent: ui['accent-primary'], bg: t.palette.bg };
}
const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** The colour as seen over a backdrop: the glass composited on it. */
const seen = (cardBg: string, backdrop: number[]) => hex(over(parseColor(cardBg)!.rgb, backdrop as [number, number, number]));

describe('the card in each theme\'s colours', () => {
  it('there are themes to check', () => expect(themeIds.length).toBeGreaterThan(20));
  for (const id of themeIds) {
    it(`${id}: the glass is the theme's panel at ${GLASS_ALPHA}; text, secondary, muted and key keep 4.5:1 over white and over the map`, () => {
      const tk = tokensOf(id), look = cardLook(tk);
      const panel = parseColor(tk.panel)!.rgb.map(Math.round);
      expect(look.cardBg).toBe(`rgba(${panel.join(', ')}, ${GLASS_ALPHA})`);
      for (const back of [[255, 255, 255], parseColor(tk.bg)!.rgb, [0, 0, 0]]) {
        const glass = seen(look.cardBg, back);
        for (const k of ['text', 'secondary', 'muted', 'key'] as const) expect(contrast(look[k], glass), `${k} over ${hex(back)}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
  it('noapte: dark glass, its own light text, muted text and cyan key, untouched (at .9 the muted text holds 4.5:1 even with white behind)', () => {
    const l = cardLook(tokensOf('noapte'));
    expect(l).toMatchObject({ cardBg: `rgba(4, 14, 20, ${GLASS_ALPHA})`, text: '#d2ffff', secondary: '#9fd3d6', key: '#43d9cd' });
    expect(l.muted).toBe('#6f9ea3');
  });
  it('civic: light glass, its dark ink and teal key (the card is no longer dark on the light theme)', () => {
    const l = cardLook(tokensOf('civic'));
    expect(l.cardBg).toBe(`rgba(247, 250, 251, ${GLASS_ALPHA})`);
    expect(l.text).toBe('#06141b');
    // The teal accent, a little darker where a black map behind would drop it under 4.5:1.
    expect(l.key).toBe('#0a697f');
  });
  it('a white map label behind the glass is all but gone (under 1.3:1 against the glass beside it), in both themes', () => {
    for (const id of ['noapte', 'civic']) {
      const glass = parseColor(cardLook(tokensOf(id)).cardBg)!.rgb;
      for (const back of [[0, 0, 0], [40, 60, 70]] as [number, number, number][]) {
        const label = over(glass, [255, 255, 255]), beside = over(glass, back);
        const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
        expect(contrast(hex(label), hex(beside)), `${id}`).toBeLessThan(1.3);
      }
    }
  });
  it('a colour that fails over the glass is moved toward the contrasting end until it holds', () => {
    const tk = { ...tokensOf('noapte'), accent: '#1a3a40' };
    const glass = parseColor(cardLook(tk).cardBg)!.rgb;
    expect(worstContrast(tk.accent, glass, tk.bg)).toBeLessThan(4.5);
    expect(worstContrast(cardLook(tk).key, glass, tk.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('the worst case is checked on white, black and the theme\'s map', () => {
    expect(backdrops('#123a6b')).toEqual([[255, 255, 255], [0, 0, 0], [18, 58, 107]]);
  });
});

describe('the clip\'s colours', () => {
  const page: CardColors = { panel: 'rgba(247, 250, 251, 0.97)', border: '#cfdce1', text: '#06141b', secondary: '#3f5661', accent: '#0b6f86', ui: 'Inter', mono: 'monospace', muted: '#55707b', bg: '#f3f6f7' };
  it('the glass cards take one panel (the step card, the number, the chart panel...) at the same alpha', () => {
    const c = clipColors(page);
    expect(c.panel).toBe(`rgba(247, 250, 251, ${GLASS_ALPHA})`);
    expect(c.text).toBe('#06141b');
    expect(c.border).toBe(page.border);
    expect(c.ui).toBe(page.ui);
  });
  it('rgba() and hex panels parse', () => {
    expect(parseColor('rgba(10, 12, 18, 0.82)')).toEqual({ rgb: [10, 12, 18], a: 0.82 });
    expect(parseColor('#fff')).toEqual({ rgb: [255, 255, 255], a: 1 });
    expect(parseColor('var(--x)')).toBeNull();
  });
});

describe('the Play card in the app', () => {
  const page: CardColors = { panel: 'rgba(247, 250, 251, 0.97)', border: '#cfdce1', text: '#06141b', secondary: '#3f5661', accent: '#0b6f86', ui: 'Inter', mono: 'monospace', muted: '#55707b', bg: '#f3f6f7' };
  it('takes the clip card\'s glass, text, muted and key colours', () => {
    const c = clipColors(page);
    expect(cardVars(c)).toEqual({ '--card-bg': c.panel, '--card-text': c.text, '--card-muted': c.muted, '--card-key': c.accent });
  });
  it('keeps AA in every theme over a white and a black map', () => {
    for (const id of themeIds) {
      const t = tokensOf(id);
      const v = cardVars(clipColors({ ...page, panel: t.panel, text: t.text, secondary: t.secondary, muted: t.muted, accent: t.accent, bg: t.bg }));
      for (const b of [[255, 255, 255], [0, 0, 0]]) {
        for (const fg of [v['--card-text'], v['--card-muted'], v['--card-key']]) expect(contrast(fg, seen(v['--card-bg'], b)), `${id} ${fg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
