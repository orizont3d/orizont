// The step's key is drawn on the same half see-through panel in every format, its texts inside the panel and at the
// floor or larger (rule R4: 18 px at 1080 wide); in 4:5 and 9:16 at the top, above the free band (rule R2). And the
// 9:16 foot (rule R3): the inset the layout keeps for the platform's own interface, pinned.
import { describe, expect, it } from 'vitest';
import { safeInsets, type Format } from '../core/series-cards';
import { drawStepKey, PANEL_ALPHA, type StepKey } from './clip-key';
import { TOP_BAND, type Rect } from './clip-layout';

const pxOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
type Op = { op: 'panel'; r: Rect; alpha: number } | { op: 'text'; text: string; x: number; y: number; size: number; alpha: number };
function recorder() {
  const ops: Op[] = [];
  const st: Record<string | symbol, unknown> = { font: '16px sans', globalAlpha: 1 };
  let path: Rect | null = null;
  const g = new Proxy(st, {
    get: (t, k) => {
      if (k === 'measureText') return (x: string) => ({ width: x.length * 0.55 * pxOf(String(t.font)) });
      if (k === 'roundRect') return (x: number, y: number, w: number, h: number) => { path = { x, y, w, h }; };
      if (k === 'beginPath') return () => { path = null; };
      if (k === 'fill') return () => { if (path) ops.push({ op: 'panel', r: path, alpha: Number(t.globalAlpha) }); };
      if (k === 'fillText') return (text: string, x: number, y: number) => ops.push({ op: 'text', text, x, y, size: pxOf(String(t.font)), alpha: Number(t.globalAlpha) });
      if (k === 'save' || k === 'restore') return () => undefined;
      return k in t ? t[k] : () => undefined;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, ops };
}

const COLORS = { panel: 'rgba(250, 250, 248, 0.6)', border: '#ddd', text: '#111', secondary: '#555', accent: '#333', ui: 'sans', mono: 'mono' };
const KEY: StepKey = {
  title: { en: 'When the wind stops', ro: 'Când vântul se oprește' }, note: { en: 'fog observed at one station · air modeled', ro: 'ceață observată la o stație · aer modelat' },
  items: [
    { color: '#C2BFB9', shape: 'ring', label: { en: 'Fog, drawn; top modeled, 380 m', ro: 'Ceață, desenată; vârf modelat, 380 m' } },
    { color: '#161616', shape: 'line', label: { en: 'Line: the fog top on the hills', ro: 'Linie: vârful ceții pe dealuri' } },
    { color: '#453C33', shape: 'ring', label: { en: 'Low air, drawn: not measured here', ro: 'Aerul de jos, desenat: nemăsurat aici' } },
  ],
};
const FORMATS: [Format, number, number][] = [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920], ['1x1', 1080, 1080]];

describe("the step's key on its panel in every format", () => {
  for (const [f, w, h] of FORMATS) for (const lang of ['en', 'ro'] as const) {
    it(`${f} ${lang}: one panel first, at the panel's opacity, every text inside it and at 18 px at 1080 or larger`, () => {
      const { g, ops } = recorder();
      drawStepKey(g, w, h, f, KEY, lang, COLORS as never, 1, 1);
      const panels = ops.filter((o): o is Extract<Op, { op: 'panel' }> => o.op === 'panel');
      const texts = ops.filter((o): o is Extract<Op, { op: 'text' }> => o.op === 'text');
      expect(ops[0]?.op).toBe('panel');
      const p = panels[0].r;
      expect(panels[0].alpha).toBeCloseTo(PANEL_ALPHA);
      expect(texts.length).toBeGreaterThanOrEqual(5);
      for (const t of texts) {
        expect(t.size).toBeGreaterThanOrEqual((18 * Math.min(w, h)) / 1080 - 0.5);
        expect(t.x).toBeGreaterThanOrEqual(p.x); expect(t.y).toBeGreaterThanOrEqual(p.y);
        expect(t.x + t.text.length * 0.55 * t.size).toBeLessThanOrEqual(p.x + p.w + 1);
        expect(t.y + t.size).toBeLessThanOrEqual(p.y + p.h + 1);
        expect(t.alpha).toBe(1);
      }
      // rule R2: in 4:5 and 9:16 the key stands at the top, the map's free band below it kept
      if (f === '4x5' || f === '9x16') { expect(p.y).toBeCloseTo(safeInsets(f).top * h); expect(p.y + p.h).toBeLessThanOrEqual(TOP_BAND.top * h + 1); }
    });
  }
  it("rule R3, 9:16: the foot kept for the platform's interface is the pinned 25 % (series-cards.test.ts, reserved-zones.test.ts)", () => {
    expect(safeInsets('9x16').bottom).toBe(0.25);
  });
});
