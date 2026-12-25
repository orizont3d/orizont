import { describe, expect, it } from 'vitest';
import { SIDE_DISHES } from './side-dishes';
import { MENU_PAGE, menuCardFx, menuDone, menuLayout, menuState, menuText, wrapText, MENU_TYPE, type Rect } from './menu-page';

const inside = (r: Rect, o: Rect) => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h;
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('menu page layout', () => {
  const L = menuLayout();
  it('is A-ratio and nothing overflows the inner rule', () => {
    expect(MENU_PAGE.h / MENU_PAGE.w).toBeCloseTo(Math.SQRT2, 1);
    const all: Rect[] = [L.recipes, L.recipesLabel, L.recipesNote, ...L.recipeCols.flatMap((c) => [c.head, c.list]), L.mark, L.header, L.day, L.dayLabel, L.dayTitle, L.dayLine, L.sidesHead, L.footer, { x: L.content.x, y: L.footerRule, w: L.content.w, h: 1 }];
    for (const r of L.rows) all.push(r.rect, r.name, r.hu, r.limit, { x: r.photo.cx - r.photo.r, y: r.photo.cy - r.photo.r, w: 2 * r.photo.r, h: 2 * r.photo.r });
    for (const r of all) expect(inside(r, L.inner)).toBe(true);
    for (const r of L.rows) { expect(inside(r.name, r.rect)).toBe(true); expect(inside(r.limit, r.rect)).toBe(true); expect(hit(r.name, r.hu)).toBe(false); expect(hit(r.name, r.limit)).toBe(false); }
  });
  it('blocks stack without overlap, rows in order', () => {
    const stack = [L.mark, L.header, L.day, L.recipes, L.sidesHead, ...L.rows.map((r) => r.rect), L.footer];
    for (let i = 1; i < stack.length; i++) expect(stack[i].y).toBeGreaterThanOrEqual(stack[i - 1].y + stack[i - 1].h);
    expect(L.footerRule).toBeGreaterThanOrEqual(L.rows[L.rows.length - 1].rect.y + L.rows[L.rows.length - 1].rect.h);
    expect(L.footerRule).toBeLessThan(L.footer.y);
    for (const k of [L.recipesLabel, L.recipesNote, ...L.recipeCols.flatMap((c) => [c.head, c.list])]) expect(inside(k, L.recipes)).toBe(true);
    for (const k of [L.dayLabel, L.dayTitle, L.dayLine]) expect(inside(k, L.day)).toBe(true);
  });
  it('every dish present, in the side dishes order, and its limit fits its lines', () => {
    expect(L.rows.map((r) => r.id)).toEqual(SIDE_DISHES.map((d) => d.id));
    for (const lang of ['en', 'ro'] as const) {
      const t = menuText(lang);
      for (const r of L.rows) expect(wrapText(t.limit[r.id], r.limit.w, MENU_TYPE.limit).length).toBeLessThanOrEqual(r.limitMaxLines);
      for (let c = 0; c < 2; c++) expect(wrapText(t.recipes.cols[c].list, L.recipeCols[c].list.w - 14, MENU_TYPE.recipe).length).toBeLessThanOrEqual(L.recipeListMaxLines);
      expect(wrapText(t.dayLine, L.dayLine.w, MENU_TYPE.lead).length).toBeLessThanOrEqual(L.dayLineMaxLines);
    }
  });
});

describe('menu text', () => {
  const strings = (lang: 'en' | 'ro') => { const t = menuText(lang); return { fixed: [t.header, t.dayLabel, t.dayTitle, t.dayLine, t.sidesLabel, t.footer], limits: Object.values(t.limit) }; };
  it('has the header, the footer and the dish names in both languages; no figure, price or ranking typed', () => {
    expect(menuText('en').header).toBe('Cluj-Napoca · at the table');
    expect(menuText('ro').header).toBe('Cluj-Napoca · la masă');
    expect(menuText('en').footer).toBe('Photos · Wikimedia Commons');
    expect(menuText('ro').footer).toBe('Fotografii · Wikimedia Commons');
    for (const lang of ['en', 'ro'] as const) {
      const rc = menuText(lang).recipes, rtxt = [rc.label, rc.note, ...rc.cols.flatMap((c) => [c.head, c.list])].join(' ');
      const { fixed, limits } = strings(lang), all = [...fixed, ...limits, rtxt, ...SIDE_DISHES.flatMap((d) => [d.ro, d.hu ?? ''])].join(' | ');
      expect(fixed.join(' ')).not.toMatch(/\d/);
      expect(rtxt.replace(/\b(1[0-9]{3}|2025)s?\b/g, '')).not.toMatch(/\d|tomat|roșii|rosii/i); // years only: no quantity, no tomato
      expect(rc.note).toContain('Füreder Balázs (OSZK); Telex 2025');
      for (const l of limits) expect(l.replace(/\b1\d{3}s?\b/g, '')).not.toMatch(/\d/); // a year in a limit is history, not a figure
      expect(all).not.toMatch(/[€$£%]|\b(lei|ron|eur|price|preț|pret|best|top|rank|ranking|cel mai|locul)\b/i);
      expect(all).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('wrapText', () => {
  it('never exceeds the width except for a single long word, and keeps every word', () => {
    const s = 'one two three four five six seven eight nine ten', m = (x: string) => x.length * 10;
    const lines = wrapText(s, 100, 10, m);
    expect(lines.join(' ')).toBe(s);
    for (const l of lines) expect(m(l)).toBeLessThanOrEqual(100);
    expect(wrapText('extraordinarily', 20, 10, m)).toEqual(['extraordinarily']);
  });
});

describe('reveal on the clip clock', () => {
  it('is pure, monotone, and the dishes come one by one in order', () => {
    const tm = menuCardFx({ revealAt: 5, stagger: 0.5 }).timing;
    expect(tm.dishesAt).toBeCloseTo(6.2);
    expect(menuState(4.9, tm).card).toBe(0);
    expect(menuState(4.9, tm).rows.every((a) => a === 0)).toBe(true);
    expect(menuState(5.7, tm).day).toBeGreaterThan(0.9);
    expect(menuState(5.7, tm).rows.every((a) => a === 0)).toBe(true);
    let prev = menuState(0, tm);
    for (let t = 0; t <= 14; t += 0.05) {
      const s = menuState(t, tm);
      expect(s.card).toBeGreaterThanOrEqual(prev.card);
      s.rows.forEach((a, i) => { expect(a).toBeGreaterThanOrEqual(prev.rows[i]); if (i) expect(a).toBeLessThanOrEqual(s.rows[i - 1] + 1e-9); });
      prev = s;
    }
    const end = menuState(5 + menuDone(tm) + 0.01, tm);
    expect(end.rows.every((a) => a === 1)).toBe(true);
    expect(menuState(7, tm)).toEqual(menuState(7, tm));
  });
  it('parses fx with defaults and ignores bad values', () => {
    expect(menuCardFx(undefined)).toEqual({ timing: { revealAt: 0, dishesAt: 1.2, stagger: 0.45, fade: 0.5 }, lang: 'en' });
    expect(menuCardFx({ lang: 'ro', stagger: 'x', fade: -1 }).lang).toBe('ro');
    expect(menuCardFx({ fade: -1 }).timing.fade).toBeGreaterThan(0);
  });
});
