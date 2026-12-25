// The boxed labels and the canal's flat profile as the clip's frame draws them: in the cards' own colours (the
// text over the panel, kept AA by ui/clip-theme.ts), inside the safe area, nothing for a hidden point.
import { describe, expect, it } from 'vitest';
import { drawCanalProfile, drawLeaderLabels } from './clip-overlay/draw-frame-source';
import { safeInsets, type Format } from '../core/series-cards';
import { canalProfile } from '../core/section-block';
import type { CardColors } from './draw-cards';

const C: CardColors = { panel: 'rgba(4, 14, 20, 0.82)', border: '#15323d', text: '#d2ffff', secondary: '#9fd3d6', accent: '#00f6ff', ui: 'Inter, sans-serif', mono: 'monospace' };

/** A context that remembers its boxes, texts, strokes and dash patterns with the colours they were drawn in. */
function fake() {
  const rects: { x: number; y: number; w: number; h: number; fill: string; alpha: number }[] = [], texts: { text: string; x: number; y: number; fill: string; alpha: number }[] = [];
  const dashes: number[][] = [], strokes: string[] = [];
  let saved = 0;
  const g = {
    fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1, font: '', textBaseline: '', textAlign: '', lineCap: '',
    save: () => { saved++; }, restore: () => { saved--; }, beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, arc: () => {}, fill: () => {},
    stroke() { strokes.push(this.strokeStyle); }, setLineDash: (d: number[]) => { dashes.push(d); },
    measureText: (t: string) => ({ width: t.length * 10 }),
    fillRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, fill: this.fillStyle, alpha: this.globalAlpha }); },
    fillText(text: string, x: number, y: number) { texts.push({ text, x, y, fill: this.fillStyle, alpha: this.globalAlpha }); },
  };
  return { g: g as unknown as CanvasRenderingContext2D, rects, texts, dashes, strokes, balanced: () => saved === 0 };
}

const SIZES: [Format, number, number][] = [['16x9', 1920, 1080], ['9x16', 1080, 1920], ['1x1', 1080, 1080], ['4x5', 1080, 1350]];

describe('the leader labels, drawn', () => {
  it('draws a panel box, the text in the cards\' text colour, a dotted leader, in every format inside the safe area', () => {
    for (const [format, w, h] of SIZES) {
      const f = fake(), s = safeInsets(format), foot = h - s.bottom * h - 60;
      drawLeaderLabels(f.g, w, h, format, [
        { at: [0.3, 0.4], text: 'Intake 350 m', dx: 6, dy: -10 },
        { at: [0.31, 0.41], text: 'Outfall 325 m', dx: 6, dy: -10 },
        { at: [0.99, 0.02], text: 'Covered stretch 278.5 m', dx: 8, dy: -8 },
        { at: null, text: 'not on the map now', dx: 0, dy: 0 },
      ], C, 1, foot);
      expect(f.texts.map((t) => t.text).sort()).toEqual(['Covered stretch 278.5 m', 'Intake 350 m', 'Outfall 325 m']);
      expect(f.rects).toHaveLength(3);
      for (const r of f.rects) {
        expect(r.fill).toBe(C.panel);
        expect(r.x).toBeGreaterThanOrEqual(s.left * w - 1e-6);
        expect(r.x + r.w).toBeLessThanOrEqual(w - s.right * w + 1e-6);
        expect(r.y).toBeGreaterThanOrEqual(s.top * h - 1e-6);
        expect(r.y + r.h).toBeLessThanOrEqual(foot + 1e-6);
        for (const q of f.rects) if (q !== r) expect(r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h).toBe(false);
      }
      for (const t of f.texts) { expect(t.fill).toBe(C.text); expect(t.alpha).toBe(1); }
      // dotted: a zero-length dash with a gap (round caps), dark under light
      expect(f.dashes.some((d) => d.length === 2 && d[0] === 0 && d[1] > 0)).toBe(true);
      expect(f.strokes).toContain(C.panel);
      expect(f.strokes).toContain(C.text);
      expect(f.balanced()).toBe(true);
    }
  });
  it('draws nothing when there is no label, none is on the map, or the frame is quiet', () => {
    const f = fake();
    drawLeaderLabels(f.g, 1920, 1080, '16x9', [], C, 1, 900);
    drawLeaderLabels(f.g, 1920, 1080, '16x9', [{ at: null, text: 'a', dx: 0, dy: 0 }], C, 1, 900);
    drawLeaderLabels(f.g, 1920, 1080, '16x9', [{ at: [0.5, 0.5], text: 'a', dx: 0, dy: -5 }], C, 0, 900);
    expect(f.rects).toEqual([]);
    expect(f.texts).toEqual([]);
  });
  it('fades a label by its own share (the block\'s labels go with the block)', () => {
    const f = fake();
    drawLeaderLabels(f.g, 1920, 1080, '16x9', [{ at: [0.5, 0.5], text: 'a', dx: 0, dy: -10, alpha: 0.5 }], C, 0.8, 900);
    expect(f.texts[0].alpha).toBeCloseTo(0.4, 9);
  });
  it('draws the flat profile on a panel, bottom left over the foot, with the manifest\'s figures and the note', () => {
    const stats = { z_in_m: 350, z_out_m: 325, drop_m: 25, total_km: 7.2 };
    for (const [format, w, h] of SIZES) {
      const f = fake(), s = safeInsets(format), foot = h - s.bottom * h - 60;
      drawCanalProfile(f.g, w, h, format, canalProfile(stats, 'en')!, C, 1, foot);
      expect(f.rects).toHaveLength(1);
      expect(f.rects[0].fill).toBe(C.panel);
      expect(f.rects[0].x).toBeCloseTo(s.left * w, 6);
      expect(f.rects[0].y + f.rects[0].h).toBeCloseTo(foot, 6);
      expect(f.rects[0].x + f.rects[0].w).toBeLessThanOrEqual(w - s.right * w + 1e-6);
      expect(f.texts.map((t) => t.text)).toEqual(['Intake 350 m', 'Outfall 325 m', 'drop 25 m · 7.2 km', 'schematic, not to scale']);
      for (const t of f.texts) { expect([C.text, C.secondary]).toContain(t.fill); expect(t.y).toBeGreaterThanOrEqual(f.rects[0].y); expect(t.y).toBeLessThan(foot); }
      expect(f.balanced()).toBe(true);
    }
    const f = fake();
    drawCanalProfile(f.g, 1920, 1080, '16x9', canalProfile({ z_in_m: 350, z_out_m: 325 }, 'ro')!, C, 1, 900);
    expect(f.texts.map((t) => t.text)).toEqual(['Priză 350 m', 'Vărsare 325 m', 'schematic, nu la scară']);
    drawCanalProfile(f.g, 1920, 1080, '16x9', canalProfile(stats, 'en')!, C, 0, 900);
    expect(f.rects).toHaveLength(1);
  });
});
