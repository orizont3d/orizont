// This is the pure part of the menu card (three/menu-card.ts draws it): the page, the blocks' rectangles, the strings
// in both languages, the wrapping and the reveal order on the clip clock. No prices, no ranking, no restaurant names,
// no figure typed: the dishes are photographs and a line that says what may be claimed (SIDE_DISHES), never data.
import { SIDE_DISHES } from './side-dishes';

export type MenuLang = 'en' | 'ro';
export interface Rect { x: number; y: number; w: number; h: number }

export const MENU_PAGE = { w: 1024, h: 1448 } as const;
/** The double rule: the outer inset and the inner inset from the page's edge (px), and the content's left / right margin. */
export const MENU_FRAME = { outer: 36, inner: 46, margin: 84 } as const;
/** Type sizes in px (Fraunces 600 titles, Cormorant Garamond 600 small capitals, EB Garamond italic for the small lines). */
export const MENU_TYPE = { title: 66, header: 40, dish: 30, hu: 22, limit: 20, limitLead: 22, recipeHead: 24, recipe: 21, recipeLead: 25, lead: 27, label: 22, footer: 20 } as const;
export const MENU_FONTS = {
  title: 'Fraunces, Georgia, serif',
  caps: "'Cormorant Garamond', Georgia, serif",
  italic: "'EB Garamond', Georgia, serif",
} as const;
/** The card's colors (core/taste-palette.ts: paper, ink, the wine accent, the rule). */
export const MENU_COLORS = { paper: '#FBF6EA', ink: '#2B3A42', accent: '#6E1E3F', rule: '#D9CDB6', soft: '#6B5A48' } as const;

export interface MenuText {
  header: string; dayLabel: string; dayTitle: string; dayLine: string; sidesLabel: string; footer: string;
  limit: Record<string, string>;
  /** "Two recipes, one name": a label, two columns (head + ingredients, no quantity) and the sources footnote. Years are history. */
  recipes: { label: string; cols: Array<{ head: string; list: string }>; note: string };
}

const LIMIT_RO: Record<string, string> = {
  sarmale: 'Deja în cartea de bucate de la Kolozsvár din anii 1690; nu e exclusiv al orașului.',
  papanasi: 'Pe aproape orice meniu românesc; nu pretindem că e al Clujului.',
  goulash: 'Apare pe meniuri românești din Cluj-Napoca; originea nu a fost studiată.',
  kurtoskalacs: 'Mâncare de stradă de influență maghiară, prezentă în oraș; niciun vânzător verificat.',
  langos: 'Mâncare de stradă de influență maghiară, prezentă în oraș; niciun vânzător verificat.',
  mici: 'Un clasic de la grătar în toată România; afirmația nu e locală.',
  broscuta: 'O specialitate de patiserie întâlnită în brutăriile clujene; originea nu a fost cercetată.',
  galuste: 'Un desert frecvent în Transilvania; fotografia e din Cluj-Napoca, afirmația nu e locală.',
};

export function menuText(lang: MenuLang): MenuText {
  const limit: Record<string, string> = {};
  for (const d of SIDE_DISHES) limit[d.id] = lang === 'ro' ? LIMIT_RO[d.id] ?? d.limit : d.limit;
  return lang === 'ro'
    ? { header: 'Cluj-Napoca · la masă', dayLabel: 'Felul zilei', dayTitle: 'Varză à la Cluj', dayLine: 'Harta zilei, pe farfurie: cu cât frunza e mai sus, cu atât mai multe mese în jur.', sidesLabel: 'Și pe meniurile orașului', footer: 'Fotografii · Wikimedia Commons', limit,
      recipes: { label: 'Două rețete, un nume', cols: [{ head: 'Anii 1690 · felul Kolozsvár', list: 'varză murată, găină sau gâscă, slănină, piper, vin' }, { head: '1931 · cu orez', list: 'orez, carne tocată de porc, cârnați, smântână' }], note: 'Surse: Füreder Balázs (OSZK); Telex 2025' } }
    : { header: 'Cluj-Napoca · at the table', dayLabel: "Today's dish", dayTitle: 'Varză à la Cluj', dayLine: "The day's map, on a plate: the higher the leaf, the more tables nearby.", sidesLabel: "Also on the city's menus", footer: 'Photos · Wikimedia Commons', limit,
      recipes: { label: 'Two recipes, one name', cols: [{ head: '1690s · the Kolozsvár way', list: 'sauerkraut, hen or goose, bacon, pepper, wine' }, { head: '1931 · with rice', list: 'rice, minced pork, sausage, sour cream' }], note: 'Sources: Füreder Balázs (OSZK); Telex 2025' } };
}

export interface MenuRow {
  id: string; index: number; rect: Rect;
  /** The round photo frame (page px). */
  photo: { cx: number; cy: number; r: number };
  /** Dish name (left, then the dot leader) and the Hungarian name (right, italic); the limit line under both. */
  name: Rect; hu: Rect; limit: Rect; limitMaxLines: number;
}
export interface MenuLayout {
  page: { w: number; h: number }; outer: Rect; inner: Rect; content: Rect;
  mark: Rect; header: Rect; day: Rect; dayLabel: Rect; dayTitle: Rect; dayLine: Rect; dayLineMaxLines: number;
  recipes: Rect; recipesLabel: Rect; recipeCols: Array<{ head: Rect; list: Rect }>; recipeListMaxLines: number; recipesNote: Rect;
  sidesHead: Rect; rows: MenuRow[]; footerRule: number; footer: Rect;
}

const ins = (n: number): Rect => ({ x: n, y: n, w: MENU_PAGE.w - 2 * n, h: MENU_PAGE.h - 2 * n });

export function menuLayout(n: number = SIDE_DISHES.length): MenuLayout {
  const M = MENU_FRAME.margin, cw = MENU_PAGE.w - 2 * M, T = MENU_TYPE;
  const rowY0 = 662, pitch = 84, photoR = 36, textX = M + 2 * photoR + 26, textW = M + cw - textX, huW = 260;
  const rows: MenuRow[] = [];
  for (let i = 0; i < n; i++) {
    const y = rowY0 + i * pitch;
    rows.push({
      id: SIDE_DISHES[i]?.id ?? `dish${i}`, index: i, rect: { x: M, y, w: cw, h: 80 },
      photo: { cx: M + photoR, cy: y + 40, r: photoR },
      name: { x: textX, y, w: textW - huW - 20, h: 34 }, hu: { x: textX + textW - huW, y, w: huW, h: 34 },
      limit: { x: textX, y: y + 34, w: textW, h: 2 * T.limitLead }, limitMaxLines: 2,
    });
  }
  return {
    page: { ...MENU_PAGE }, outer: ins(MENU_FRAME.outer), inner: ins(MENU_FRAME.inner), content: { x: M, y: 70, w: cw, h: 1280 },
    mark: { x: MENU_PAGE.w / 2 - 25, y: 74, w: 50, h: 50 }, header: { x: M, y: 132, w: cw, h: 56 },
    day: { x: M, y: 214, w: cw, h: 226 },
    dayLabel: { x: M, y: 226, w: cw, h: 30 }, dayTitle: { x: M, y: 262, w: cw, h: 84 },
    dayLine: { x: M + 100, y: 356, w: cw - 200, h: 2 * 32 }, dayLineMaxLines: 2,
    recipes: { x: M, y: 448, w: cw, h: 158 }, recipesLabel: { x: M, y: 450, w: cw, h: 28 },
    recipeCols: [0, 1].map((c) => { const x = M + c * (cw / 2 + 10), w = cw / 2 - 10; return { head: { x, y: 486, w, h: 30 }, list: { x, y: 522, w, h: 2 * MENU_TYPE.recipeLead } }; }),
    recipeListMaxLines: 2, recipesNote: { x: M, y: 580, w: cw, h: 24 },
    sidesHead: { x: M, y: 614, w: cw, h: 40 }, rows,
    footerRule: 1340, footer: { x: M, y: 1348, w: cw, h: 34 },
  };
}

/** Greedy word wrap with a measure of text width in px; the default estimate is a conservative Garamond-ish 0.47 em per
 *  character at `px`. Never returns an empty line; a word wider than the line stays alone on it. */
export function wrapText(text: string, maxW: number, px: number, measure?: (s: string) => number): string[] {
  const m = measure ?? ((s: string) => s.length * px * 0.47), out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && m(next) > maxW) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

export interface MenuTiming {
  /** When the card appears (clip seconds). */
  revealAt: number;
  /** When the first side dish appears (default: 1.2 s after the card). */
  dishesAt: number;
  /** Seconds between two dishes. */
  stagger: number;
  /** Fade duration of the card and of each block, s. */
  fade: number;
}
export const MENU_TIMING: MenuTiming = { revealAt: 0, dishesAt: 1.2, stagger: 0.45, fade: 0.5 };

/** `fx.menuCard: { revealAt, dishesAt, stagger, fade, lang }` -> timing + language; unknown / bad values keep the defaults.
 *  If only `revealAt` is given, `dishesAt` follows it (revealAt + 1.2). */
export function menuCardFx(fx: unknown): { timing: MenuTiming; lang: MenuLang } {
  const o = (fx && typeof fx === 'object' ? fx : {}) as Record<string, unknown>;
  const num = (k: string): number | undefined => (typeof o[k] === 'number' && Number.isFinite(o[k] as number) ? (o[k] as number) : undefined);
  const revealAt = num('revealAt') ?? MENU_TIMING.revealAt;
  return {
    timing: { revealAt, dishesAt: num('dishesAt') ?? revealAt + (MENU_TIMING.dishesAt - MENU_TIMING.revealAt), stagger: Math.max(0, num('stagger') ?? MENU_TIMING.stagger), fade: Math.max(0.01, num('fade') ?? MENU_TIMING.fade) },
    lang: o.lang === 'ro' ? 'ro' : 'en',
  };
}

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

export interface MenuState { card: number; day: number; rows: number[] }
/** Alphas on the clip clock (pure): the card, the day's dish block (with the card), then the dishes one by one. */
export function menuState(t: number, timing: MenuTiming = MENU_TIMING, n: number = SIDE_DISHES.length): MenuState {
  const f = timing.fade, card = smooth((t - timing.revealAt) / f);
  return { card, day: smooth((t - timing.revealAt - 0.15) / f), rows: Array.from({ length: n }, (_, i) => smooth((t - timing.dishesAt - i * timing.stagger) / f)) };
}
/** Seconds from `revealAt` until the last dish is fully in (a story can size a step by it). */
export function menuDone(timing: MenuTiming = MENU_TIMING, n: number = SIDE_DISHES.length): number { return timing.dishesAt - timing.revealAt + (n - 1) * timing.stagger + timing.fade; }
