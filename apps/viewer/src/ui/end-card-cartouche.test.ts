import { describe, expect, it } from 'vitest';
import { endLayout, wrapRows } from './end-card-draw';
import { safeInsets, type Format } from '../core/series-cards';
import { finalCartouche, finalCartoucheOn } from '../core/final-cartouche';
import { stories } from '../core/stories';
import { places } from '../core/config';
import { clipStory } from '../core/video-timeline';

// The full cartouche on the final frame, inside the safe area of every format, readable, on nothing else.
const sizeOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10);
function pen() {
  let font = '10px sans-serif';
  return { get font() { return font; }, set font(v: string) { font = v; }, measureText: (s: string) => ({ width: s.length * sizeOf(font) * 0.55 }) } as never;
}
const c = { ui: 'sans-serif', mono: 'monospace', display: 'serif' };
const FORMATS: [Format, number, number][] = [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]];
const logo = {} as ImageBitmap;
const longSource = 'Sources: OpenStreetMap contributors (ODbL), Copernicus Sentinel-2 (2026), GHSL R2023A (CC BY 4.0), Terrain Tiles, INS census 2021';

describe('the full cartouche on the final frame', () => {
  for (const s of stories.filter((x) => x.day >= 1 && x.day <= 16 && (x.place === 'cluj-napoca' || x.place === 'floresti'))) for (const lang of ['en', 'ro'] as const) for (const [format, w, h] of FORMATS) {
    it(`${s.id} ${lang} ${format}: inside the safe area, 18 px or more, clear of the other lines`, () => {
      const cartouche = finalCartouche(s, clipStory(s).steps, places[s.place].name[lang], lang);
      const base = { day: s.day, lang, source: longSource, logo, captions: false };
      const g = pen();
      const lay = endLayout(g, w, h, format, { ...base, cartouche }, c);
      const mine = lay.lines.filter((l) => l.align === 'left');
      const texts = mine.map((l) => l.text).join(' ');
      // every word of the cartouche is on the frame: the area, the subject, the date, the scale or north, the projection
      for (const word of [...cartouche.title.split(/\s+/), ...cartouche.lines.join(' ').split(/\s+/)]) expect(texts, word).toContain(word);
      const ins = safeInsets(format, false), L = ins.left * w, R = w - ins.right * w, T = ins.top * h, B = h - ins.bottom * h;
      const short = Math.min(w, h);
      const boxes = mine.map((l) => { const size = sizeOf(l.font), tw = l.text.length * size * 0.55; return { x: l.x, y: l.y - size, w: tw, h: size, size, l }; });
      for (const b of boxes) {
        expect(b.size * (1080 / short), `type ${b.l.text}`).toBeGreaterThanOrEqual(18);
        expect(b.x, 'left edge').toBeGreaterThanOrEqual(L - 0.5);
        expect(b.x + b.w, `right edge of "${b.l.text}"`).toBeLessThanOrEqual(R + 0.5);
        expect(b.y, 'top edge').toBeGreaterThanOrEqual(T);
        expect(b.y + b.h, 'foot').toBeLessThanOrEqual(B + 0.5);
      }
      const ys = boxes.map((b) => b.y).sort((a, b2) => a - b2);
      ys.slice(1).forEach((y, i) => expect(y - ys[i], 'rows apart').toBeGreaterThanOrEqual(boxes[0].size * 0.95));
      if (lay.logo) for (const b of boxes) expect(b.y + b.h).toBeLessThanOrEqual(lay.logo.y);
      // the day's signature stands above the cartouche, the ring above them
      const centred = lay.lines.filter((l) => l.align === 'center');
      const blockTop = Math.min(...boxes.map((b) => b.y));
      for (const l of centred) expect(l.y, `"${l.text}" above the cartouche`).toBeLessThanOrEqual(blockTop);
      expect(lay.ringBottom).toBeGreaterThan(0.3);
      // restrained: at most five short rows
      expect(mine.length).toBeLessThanOrEqual(6);
    });
  }
  for (const [format, w, h] of FORMATS) it(`${format}: without a cartouche the card is laid out as before (never higher than with it)`, () => {
    const a = { day: 3, lang: 'en' as const, source: 'OpenStreetMap', logo, captions: false };
    const withIt = endLayout(pen(), w, h, format, { ...a, cartouche: { title: 'Cluj-Napoca · Subject · 3 November 2026', lines: ['Scale 1:5,000'] } }, c);
    const without = endLayout(pen(), w, h, format, a, c);
    const nulled = endLayout(pen(), w, h, format, { ...a, cartouche: null }, c);
    expect(without.lines.some((l) => /Subject/.test(l.text))).toBe(false);
    expect(withIt.ringBottom).toBeLessThanOrEqual(without.ringBottom);
    // the signature stands clear above the cartouche's first row, moved up only where it has to be
    const first = withIt.lines.find((l) => /Subject/.test(l.text))!, sig = withIt.lines.find((l) => /^Day/.test(l.text))!;
    expect(sig.y).toBeLessThan(first.y - sizeOf(first.font));
    expect(nulled).toEqual(without);
  });
  it('the final cartouche is off unless a story asks for it', () => {
    expect(finalCartoucheOn({})).toBe(false);
    expect(finalCartoucheOn({ clip: {} })).toBe(false);
    expect(finalCartoucheOn({ clip: { finalCartouche: false } })).toBe(false);
    expect(finalCartoucheOn({ clip: { finalCartouche: true } })).toBe(true);
    const asking = stories.filter((s) => finalCartoucheOn(s)).map((s) => s.id);
    expect(asking, 'no story asks for it today').toEqual([]);
  });
  it('a long line wraps by words, on two rows at most', () => {
    const m = (s: string) => s.length * 10;
    expect(wrapRows('one two three four', 90, m)).toEqual(['one two', 'three four']);
    expect(wrapRows('one two three four five six', 90, m, 2)).toHaveLength(2);
    expect(wrapRows('short', 90, m)).toEqual(['short']);
  });
});
