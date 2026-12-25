// 13:46: the painter, played with a canvas that records what it draws:
// behind the tear's edge the lines alone (the ink frame) stand on the whole sheet, the finished drawing (colour) only
// inside the lagging wash front, the old frame last outside the edge; the edge in ink and paper tones, nothing orange
// (no burnt band) unless the look asks for it.
import { describe, expect, it } from 'vitest';
import { DRAWN } from '../core/drawn-reveal';
import { drawDrawnPaper } from './drawn-paper-draw';

function recorder() {
  const out: { kind: string; img?: unknown; style?: string }[] = [];
  const t: Record<string, unknown> = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, shadowColor: '' }; const stack: Record<string, unknown>[] = [];
  const g = new Proxy(t, {
    get: (_, k: string) => {
      if (k === 'drawImage') return (img: unknown) => out.push({ kind: 'image', img });
      if (k === 'stroke') return () => out.push({ kind: 'stroke', style: String(t.strokeStyle) + '|' + String(t.shadowColor) });
      if (k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop: () => undefined });
      if (k === 'save') return () => stack.push({ ...t });
      if (k === 'restore') return () => { const s = stack.pop(); if (s) Object.assign(t, s); };
      return k in t ? t[k] : () => undefined;
    },
    set: (_, k: string, v) => { t[k] = v; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, out };
}
const ART = { full: true } as unknown as CanvasImageSource, INK = { ink: true } as unknown as CanvasImageSource, OLD = { old: true } as unknown as CanvasImageSource, FIB = {} as OffscreenCanvas;
const orange = (s: string) => /rgba?\((2[0-9]{2}|1[5-9][0-9]), ?([0-9]{1,3}), ?([0-9]{1,2})[,)]/.test(s) && !/246, 238, 220|250, 240, 220/.test(s);

describe('the tear between story 6 maps, painted', () => {
  it('lines behind the edge, colour only inside the wash front, the old frame outside the edge; no orange', () => {
    const r = recorder();
    drawDrawnPaper(r.g, 1920, 1080, { ...DRAWN, wipe: 7.5 }, '#cbc8bd', FIB, ART, null, undefined, null, { x: 960, y: 594, r: 0, frame: OLD, open: 0.5, ink: INK, wash: 0.2 }, null);
    const imgs = r.out.filter((d) => d.kind === 'image').map((d) => d.img);
    expect(imgs[0]).toBe(INK); expect(imgs.indexOf(ART)).toBeGreaterThan(imgs.indexOf(INK)); expect(imgs.at(-1)).toBe(OLD);
    const strokes = r.out.filter((d) => d.kind === 'stroke');
    expect(strokes.length).toBeGreaterThan(100); // the lit thickness, segment by segment
    expect(strokes.some((s) => orange(s.style!))).toBe(false);
  });
  it('before the wash front opens, the colour is not drawn at all; with the burnt switch the band comes back', () => {
    const r = recorder();
    drawDrawnPaper(r.g, 1920, 1080, { ...DRAWN, wipe: 7.5 }, '#cbc8bd', FIB, ART, null, undefined, null, { x: 960, y: 594, r: 0, frame: OLD, open: 0.2, ink: INK, wash: 0 }, null);
    expect(r.out.filter((d) => d.kind === 'image').map((d) => d.img)).toEqual([INK, OLD]);
    const b = recorder();
    drawDrawnPaper(b.g, 1920, 1080, { ...DRAWN, wipe: 7.5, tearEdge: 'burn' }, '#cbc8bd', FIB, ART, null, undefined, null, { x: 960, y: 594, r: 0, frame: OLD, open: 0.5, ink: INK, wash: 0.2 }, null);
    expect(b.out.filter((d) => d.kind === 'stroke').some((s) => /78, 44, 16/.test(s.style!))).toBe(true);
  });
});
