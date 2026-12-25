// The big words of the 9:16 clip: 2 to 4 words, the numbers only through the story's own placeholders, centred
// in the upper third, never under 7% of the frame's height, clear of TikTok's and Reels' interface (top 12%, bottom
// 20%, the safe sides), in the theme's key colour; none in 16:9, 4:5 or 1:1.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { safeInsets, type Format } from '../core/series-cards';
import type { Story } from '../core/stories';
import { bigSeconds } from '../core/video-timeline';
import type { Lang } from '../core/types';
import { BIG, bigWordCount, bigWordsFit, TOP_BAND, type Measure } from './clip-layout';
import { bigTextOf } from './clip-overlay';
import { bigWordColors, clipColors, worstContrast, parseColor } from './clip-theme';

const root = new URL('../../../../', import.meta.url);
const stories: Story[] = readdirSync(new URL('stories/', root)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(`stories/${f}`, root), 'utf8')));
const PH = /\{([\w-]+)\.([\w-]+)\}/g;
// Bold capitals a little wider than Inter Bold's (W and M about 0.9 em, I, 1 and the punctuation about 0.3, the rest 0.6 to
// 0.68): 0.95, 0.35 and 0.7 em, so a fit here fits there.
const px = (font: string) => parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)![1]);
const em = (ch: string) => (/[WM]/.test(ch) ? 0.95 : /[I1.,:' ]/.test(ch) ? 0.35 : 0.7);
const measure: Measure = (text, font) => [...text].reduce((a, ch) => a + em(ch), 0) * px(font);
const LANGS: Lang[] = ['ro', 'en'];

describe('the big words in the stories', () => {
  const days = stories.filter((s) => s.day >= 1 && s.day <= 5);
  it('every story 1-5 story has big words; each 2 to 4 words in both languages', () => {
    for (const s of days) {
      expect(s.steps.some((st) => st.big), s.id).toBe(true);
      s.steps.forEach((st, i) => { for (const l of LANGS) if (st.big) { const n = bigWordCount(st.big[l]); expect(n >= 2 && n <= 4, `${s.id} step ${i + 1} ${l}: ${n} words`).toBe(true); } });
    }
  });
  it('the numbers come only from the story\'s own placeholders, never typed', () => {
    for (const s of stories) {
      const known = new Set(s.steps.flatMap((st) => [...`${st.text.ro} ${st.text.en}`.matchAll(PH)].map((m) => m[0])));
      s.steps.forEach((st, i) => {
        for (const l of LANGS) {
          if (!st.big) continue;
          expect(st.big[l].replace(PH, ''), `${s.id} step ${i + 1} ${l}: a typed number`).not.toMatch(/\d/);
          for (const m of st.big[l].matchAll(PH)) expect(known.has(m[0]), `${s.id} step ${i + 1}: ${m[0]} is not in the story's texts`).toBe(true);
        }
      });
    }
  });
  it('filled from the manifest in capitals; a number that cannot be read leaves them out', () => {
    const st = { big: { ro: '{trees.count} copaci', en: '{trees.count} trees' } } as Story['steps'][number];
    const manifest = { trees: { count: 5541, stats: {} } } as never;
    expect(bigTextOf(st, manifest, 'ro')).toBe('5\u202f541 COPACI');
    expect(bigTextOf(st, manifest, 'en')).toBe('5,541 TREES');
    expect(bigTextOf(st, null, 'en')).toBeNull();
    expect(bigTextOf(st, { trees: { stats: {} } } as never, 'en')).toBeNull();
    expect(bigTextOf({ big: { ro: 'pusi de oameni', en: 'mapped by people' } } as never, null, 'ro')).toBe('PUSI DE OAMENI');
  });
});

describe('the layout rule', () => {
  const SIZES: [number, number][] = [[1080, 1920], [1440, 2560], [540, 960]];
  for (const [w, h] of SIZES) {
    it(`9:16 ${w}x${h}: every story's big words, upper third, at least 7% of the height, in the safe area`, () => {
      const s = safeInsets('9x16'), L = s.left * w, R = w - s.right * w;
      for (const story of stories) story.steps.forEach((st, i) => {
        for (const l of LANGS) {
          if (!st.big) continue;
          // The longest a number could read: six digits and a separator.
          const text = st.big[l].replace(PH, '999.999').toLocaleUpperCase(l);
          const fit = bigWordsFit(text, w, h, '9x16', 'Inter', measure)!;
          const where = `${story.id} step ${i + 1} ${l} "${text}"`;
          expect(fit, where).not.toBeNull();
          expect(fit.overflow, where).toBe(false);
          expect(fit.size, where).toBeGreaterThanOrEqual(BIG.min * h - 1e-6);
          expect(fit.lines.length, where).toBeLessThanOrEqual(3);
          expect(fit.y, `${where}: in the top 12%`).toBeGreaterThanOrEqual(0.12 * h - 1e-6);
          expect(fit.y + fit.h, `${where}: in the bottom 20%`).toBeLessThanOrEqual(0.8 * h + 1e-6);
          expect(fit.y + fit.h / 2, `${where}: below the upper third`).toBeLessThanOrEqual(h / 3);
          expect(fit.x, where).toBeGreaterThanOrEqual(L - 1e-6);
          expect(fit.x + fit.w, `${where}: under the buttons`).toBeLessThanOrEqual(R + 1e-6);
          expect(fit.cx).toBeCloseTo((L + R) / 2, 6);
          for (const ln of fit.lines) expect(measure(ln, `700 ${fit.size}px Inter`), where).toBeLessThanOrEqual(R - L + 1e-6);
        }
      });
    });
  }
  it('short words keep the largest size, centred on the upper third', () => {
    const fit = bigWordsFit('UP TOP', 1080, 1920, '9x16', 'Inter', measure)!;
    expect(fit.size).toBeCloseTo(BIG.max * 1920, 6);
    expect(fit.lines).toEqual(['UP TOP']);
    expect(fit.y + fit.h / 2).toBeCloseTo((0.12 * 1920 + 1920 / 3) / 2, 6);
  });
  // They take the step card's place in its top zone, never past the free band (35% of the height); in a clip in
  // short lines under the line's room (`from`), the line staying.
  it('in the top card\'s zone, above the free band, under a short line when asked', () => {
    for (const [w, h] of SIZES) for (const story of stories) story.steps.forEach((st) => {
      for (const l of LANGS) {
        if (!st.big) continue;
        // A share reads at most "99,9"; a count six digits.
        const text = st.big[l].replace(/\{[\w-]+\.[\w-]+\}%/g, '99,9%').replace(PH, '999.999').toLocaleUpperCase(l);
        // Under a two-row short line: the clips in short lines (the others' big words take the card's place).
        // Big words held until after every line of their step (`bigAt`) never share the frame with one.
        // A line starting once the big words' window is over shares no frame.
        const words = st.big[l].trim().split(/\s+/).length, gone = st.bigAt !== undefined ? st.bigAt + 0.4 + bigSeconds(words) + 1 + 0.4 : Infinity;
        const alone = st.bigAt !== undefined && (st.short ?? []).every((x) => (x.to !== undefined && x.to <= st.bigAt!) || (x.at !== undefined && x.at >= gone));
        for (const from of [0, ...(story.clip?.text === 'short' && !alone ? [0.08 * h + 0.032 * w * 1.3 * 2 + 0.032 * w * 0.9 + 12] : [])]) {
          const fit = bigWordsFit(text, w, h, '9x16', 'Inter', measure, from)!;
          expect(fit.overflow, `${story.id} "${text}" from ${from}`).toBe(false);
          expect(fit.y).toBeGreaterThanOrEqual(Math.max(0.12 * h, from) - 1e-6);
          expect(fit.y + fit.h, `${story.id} "${text}"`).toBeLessThanOrEqual(TOP_BAND.top * h + 1e-6);
          expect(fit.size).toBeGreaterThanOrEqual(BIG.min * h - 1e-6);
        }
      }
    });
  });
  it('none in 16:9, 4:5 or 1:1', () => {
    for (const [f, w, h] of [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['1x1', 1080, 1080]] as [Format, number, number][]) expect(bigWordsFit('5 TREES', w, h, f, 'Inter', measure)).toBeNull();
  });
});

describe('the big words\' colours', () => {
  it('the theme\'s key colour on the glass halo, AA over white, black and the map', () => {
    for (const t of [
      { panel: 'rgba(4, 14, 20, 0.82)', text: '#d2ffff', secondary: '#9fd3d6', accent: '#00f6ff', muted: '#6f9ea3', bg: '#040e14' },
      { panel: 'rgba(250, 248, 242, 0.9)', text: '#1d2328', secondary: '#4a545c', accent: '#e8a33a', muted: '#6b747c', bg: '#f3efe6' },
    ]) {
      const c = clipColors({ ...t, border: '#000', ui: 'Inter', mono: 'monospace' });
      const { fill, halo } = bigWordColors(c);
      expect(fill).toBe(c.accent);
      expect(worstContrast(fill, parseColor(halo)!.rgb, t.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
