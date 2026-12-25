// The source line at the foot in four small rows, its box against the
// MapTheClouds block, and the north indicator over the short line's right corner. In every format (16:9, 4:5, 9:16 and
// the X cut), with the fog step's long source line and a long line: the source at the floor or larger (rule R4), clear
// of the brand block, and the indicator's slot clear of the line, the source, the step's key and the brand. Measured on
// the real drawing code (draw-cards.ts drawSource, clip-short.ts shortLineLayout, clip-key.ts drawStepKey) through a
// context that records what it fills.
import { describe, expect, it } from 'vitest';
import type { Format } from '../core/series-cards';
import { brandBox, compassBox, fitSourceLine, setSourceScale, sourceRow, sourceRows, sourcePx, unitOf } from './clip-layout';
import { drawCards, type CardColors } from './draw-cards';
import { lineFont, setLineScale, shortLineLayout } from './clip-short';
import { drawStepKey, type StepKey } from './clip-key';

type R = { x: number; y: number; w: number; h: number };
const meet = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const pxOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
// the mono face at 0.6 em a character, the sans at 0.52 em
const widthIn = (t: string, font: string) => t.length * (/mono/.test(font) ? 0.6 : 0.52) * pxOf(font);

/** A context that measures and records its filled rectangles, round rectangles and texts. */
function recorder() {
  const rects: R[] = [], texts: { text: string; size: number }[] = [];
  const st: Record<string | symbol, unknown> = { font: '16px sans' };
  let path: R | null = null;
  const g = new Proxy(st, {
    get: (t, k) => {
      if (k === 'measureText') return (x: string) => ({ width: widthIn(x, String(t.font)) });
      if (k === 'fillRect') return (x: number, y: number, w: number, h: number) => rects.push({ x, y, w, h });
      if (k === 'roundRect') return (x: number, y: number, w: number, h: number) => { path = { x, y, w, h }; };
      if (k === 'fill') return () => { if (path) rects.push(path); };
      if (k === 'beginPath') return () => { path = null; };
      if (k === 'fillText') return (x: string) => texts.push({ text: x, size: pxOf(String(t.font)) });
      return k in t ? t[k] : () => undefined;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, rects, texts };
}

const COLORS: CardColors = { panel: '#ffffff', border: '#dddddd', text: '#111111', secondary: '#555555', accent: '#333333', ui: 'sans', mono: 'mono' };
const FOG = 'Terrain: Copernicus, USGS, NOAA; Overture Maps Foundation; Copernicus Urban Atlas Building Block Height 2021; © OpenStreetMap contributors, ODbL; Weather data by Open-Meteo.com; Fog observations: Iowa Environmental Mesonet, ASOS archive (Cluj airport)';
const LINE = 'Fog settles on the valley like a lid. Under it, the modeled air held about a third more fine particles. And some winter days, the wind simply stops.';
const KEY: StepKey = {
  title: { en: 'When the wind stops', ro: 'Când vântul se oprește' }, note: { en: 'fog observed at one station · air modeled', ro: 'ceață observată la o stație · aer modelat' },
  items: [
    { color: '#C2BFB9', shape: 'ring', label: { en: 'Fog, drawn; top modeled, 380 m', ro: 'Ceață, desenată; vârf modelat, 380 m' } },
    { color: '#161616', shape: 'line', label: { en: 'Line: the fog top on the hills', ro: 'Linie: vârful ceții pe dealuri' } },
    { color: '#453C33', shape: 'ring', label: { en: 'Low air, drawn: not measured here', ro: 'Aerul de jos, desenat: nemăsurat aici' } },
  ],
};

// the X cut is a 16:9 frame at the cut's own scales (the line x1.6, the credit bigger); the others at 1
const FORMATS: [string, Format, number, number, { line?: number; credit?: number }][] = [
  ['16:9', '16x9', 1920, 1080, {}],
  ['4:5', '4x5', 1080, 1350, {}],
  ['9:16', '9x16', 1080, 1920, {}],
  ['x (16:9, a cut with a larger line and credit)', '16x9', 1920, 1080, { line: 1.6, credit: 1.3 }],
];

describe('the source line, the brand and the north indicator keep apart', () => {
  for (const [name, f, w, h, k] of FORMATS) {
    it(`${name}: the source at the floor or larger, clear of the brand; the indicator clear of the line, the source, the key and the brand`, () => {
      setSourceScale(k.credit); setLineScale(k.line);
      try {
        const u = unitOf(h, f), brand = brandBox(w, h, f), brandW = brand.w + brand.gap;
        // the rows the clip keeps (as clip-source.ts clipSourceRows measures them)
        const f1 = sourceRow(w, h, f), max = f1.R - f1.L - 2.4 * u - brandW;
        const mono = (t: string) => widthIn(t, `400 ${f1.size}px mono`);
        const rows = sourceRows(fitSourceLine('Source', FOG, max, mono), max, mono).length;
        const foot = sourceRow(w, h, f, false, rows);
        expect(foot.size).toBeGreaterThanOrEqual(sourcePx(w, h) - 1e-9);
        // the real source drawing
        const rec = recorder();
        const vis = new Proxy({}, { get: (_t, key) => (key === 'source' ? 1 : 0) }) as never;
        drawCards(rec.g, w, h, f, { source: FOG } as never, vis, COLORS, 'en', { brandW, sourceRows: rows });
        const src = rec.rects[0];
        expect(src).toBeDefined();
        for (const t of rec.texts) expect(t.size).toBeGreaterThanOrEqual(sourcePx(w, h) - 1e-9);
        const b2 = brandBox(w, h, f, false, rows);
        // the brand block as drawn: its mark and its address (right-aligned), measured
        const urlW = widthIn('maptheclouds.com', `400 ${b2.urlSize}px mono`), brandR: R = { x: Math.min(b2.x, b2.x + b2.w - urlW), y: b2.y, w: Math.max(b2.w, urlW), h: b2.h };
        expect(meet(src, brandR)).toBe(false);
        expect(brandR.x - (src.x + src.w)).toBeGreaterThanOrEqual(16 * (Math.min(w, h) / 1080));
        // the line, the key, the indicator
        const lineR = shortLineLayout(w, h, f, LINE, 'sans', widthIn, rows).r;
        const kr = recorder();
        drawStepKey(kr.g, w, h, f, KEY, 'en', COLORS, 1, rows);
        const keyR = kr.rects[0];
        expect(keyR).toBeDefined();
        const cb = compassBox(w, h, f, foot.above);
        for (const [what, r] of [['line', lineR], ['source', src], ['key', keyR], ['brand', brandR]] as [string, R][]) expect(meet(cb, r), `${name}: the indicator meets the ${what}`).toBe(false);
        // the line still reads: not narrowed under half its room
        expect(lineR.w).toBeGreaterThan(0.5 * lineFont(w, h, f).max);
      } finally { setSourceScale(undefined); setLineScale(undefined); }
    });
  }
});

describe('the source line shortened by a fixed order, every name kept', () => {
  const chars = (t: string) => t.length * 10;
  it('the full line where it fits two rows', () => {
    expect(fitSourceLine('Source', 'A (x); B, ODbL', 1000, chars)).toBe('Source: A (x); B, ODbL');
  });
  it('first the parentheses, then the licence after a comma, then the lead labels; the © credit stays whole', () => {
    const steps = [2000, 1240, 1200, 1100].map((m) => fitSourceLine('Source', FOG, m, chars));
    // The first credit's own label without its colon, "Sources" for more than one
    expect(steps[0]).toBe(`Sources: ${FOG.replace('Terrain: ', 'terrain ')}`);
    for (const s of steps.slice(1)) {
      expect(s).not.toContain('(Cluj airport)');
      for (const name of ['Copernicus', 'USGS', 'NOAA', 'Overture Maps Foundation', 'Copernicus Urban Atlas Building Block Height 2021', '© OpenStreetMap contributors', 'Open-Meteo.com', 'Iowa Environmental Mesonet', 'ASOS archive']) expect(s).toContain(name);
      expect(s).not.toContain('…');
    }
    const last = fitSourceLine('Source', FOG, 400, chars);
    expect(last).toBe('Sources: Copernicus, USGS, NOAA; Overture Maps Foundation; Copernicus Urban Atlas Building Block Height 2021; © OpenStreetMap contributors; Weather data by Open-Meteo.com; Iowa Environmental Mesonet, ASOS archive');
  });
  it('a licence that is part of a name is kept; "(c)" credits keep their lead', () => {
    expect(fitSourceLine('Source', 'Canopy: Meta & WRI, CC BY 4.0; (c) OpenStreetMap contributors; Grid: OpenStreetMap', 10, chars)).toBe('Sources: Meta & WRI; (c) OpenStreetMap contributors; OpenStreetMap');
    expect(fitSourceLine('Source', 'Data: A, CC-BY-SA 4.0 licence; B; C', 10, chars)).toBe('Source: A, CC-BY-SA 4.0 licence; B; C');
  });
});
