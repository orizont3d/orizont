import { describe, expect, it } from 'vitest';
import { drawProjectionMorph, morphLayout, projectionMorphAt, PROJECTION_MORPH } from './projection-morph-draw';
import type { Format } from '../../core/series-cards';
import type { Ctx } from './step-at-time';

const FX = { enabled: true };
const COLORS = { bg: '#04121a', text: '#e6f2f5', secondary: '#9fd3d6', muted: '#6f9ea3', accent: '#00f6ff', ui: 'Inter, sans-serif' };
const FRAMES: [Format, number, number][] = [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]];

/** A 2D context that keeps every call and every value set, in order. */
function recorder() {
  const calls: unknown[][] = [];
  const state: Record<string, unknown> = { font: '10px sans-serif' };
  const g = new Proxy({}, {
    get: (_t, k: string) => (k === 'measureText' ? (t: string) => ({ width: t.length * 0.55 * Number(/(\d+(?:\.\d+)?)px/.exec(String(state.font))?.[1] ?? 10) }) : k in state ? state[k] : (...args: unknown[]) => { calls.push([k, ...args]); }),
    set: (_t, k: string, v) => { state[k] = v; calls.push(['set', k, v]); return true; },
  });
  return { g: g as unknown as Ctx, calls };
}

describe('the projection morph on the clip frame', () => {
  it('is off unless the step asks, and outside the step', () => {
    expect(projectionMorphAt(undefined, 1, 15, false)).toBeNull();
    expect(projectionMorphAt({ enabled: false }, 1, 15, false)).toBeNull();
    expect(projectionMorphAt(FX, -0.1, 15, false)).toBeNull();
    expect(projectionMorphAt(FX, 15.1, 15, false)).toBeNull();
    expect(projectionMorphAt(FX, NaN, 15, false)).toBeNull();
  });
  it('starts on the first map, ends on the globe, and the panel leaves over the tail', () => {
    expect(projectionMorphAt(FX, 0, 15, false)).toMatchObject({ alpha: 1, state: { a: 'mercator', t: 0, stage: 0 } });
    const last = projectionMorphAt(FX, 15 - PROJECTION_MORPH.tail, 15, false)!;
    expect(last).toMatchObject({ alpha: 1, state: { b: 'perspective', t: 1 } });
    const mid = projectionMorphAt(FX, 15 - PROJECTION_MORPH.tail / 2, 15, false)!;
    expect(mid.alpha).toBeCloseTo(0.5, 9); expect(mid.state.b).toBe('perspective'); expect(mid.state.t).toBe(1);
    expect(projectionMorphAt(FX, 15, 15, false)).toBeNull();
  });
  it('under reduced motion shows stills only: no half-way map, no fade', () => {
    for (let u = 0; u <= 15; u += 0.1) { const now = projectionMorphAt(FX, u, 15, true); if (now) { expect([0, 1]).toContain(now.state.t); expect(now.alpha).toBe(1); } }
  });
  it('the same frame twice gives the same strokes, every number finite and inside the frame, in every format', { timeout: 60000 }, () => {
    for (const [format, w, h] of FRAMES) for (const [u, reduced] of [[0, false], [2.1, false], [3.3, true], [6.2, false], [9.9, false], [11.4, false], [12.6, false], [14.5, false]] as const) {
      const draw = () => { const r = recorder(), now = projectionMorphAt(FX, u, 15, reduced); if (now) drawProjectionMorph(r.g, w, h, format, now, COLORS, 'en'); return r.calls; };
      const one = draw(), two = draw();
      expect(two).toEqual(one);
      let bad = '';
      for (const c of one) {
        for (const v of c) if (typeof v === 'number' && !Number.isFinite(v)) bad ||= `${String(c[0])} not finite`;
        if ((c[0] === 'moveTo' || c[0] === 'lineTo') && !((c[1] as number) >= -1 && (c[1] as number) <= w + 1 && (c[2] as number) >= -1 && (c[2] as number) <= h + 1)) bad ||= `${String(c[0])} outside the frame: ${c[1]}, ${c[2]}`;
      }
      expect(bad, `${format} u=${u}`).toBe('');
      if (u < 13) expect(one.length).toBeGreaterThan(5000); // the land and the graticule are there
    }
  });
  it('sets the names once in one row: the places do not move, a name comes in with its map', { timeout: 60000 }, () => {
    for (const [format, w, h] of FRAMES) for (const lang of ['en', 'ro'] as const) {
      const at = new Map<string, string>();
      for (let u = 0; u <= 13.5; u += 0.75) {
        const r = recorder(), now = projectionMorphAt(FX, u, 15, false)!;
        drawProjectionMorph(r.g, w, h, format, now, COLORS, lang);
        const texts = r.calls.filter((c) => c[0] === 'fillText');
        for (const c of texts) { const key = `${c[2]},${c[3]}`; if (at.has(c[1] as string)) expect(at.get(c[1] as string), `${format} ${c[1]} at ${u}`).toBe(key); else at.set(c[1] as string, key); }
        expect(texts.length).toBeGreaterThanOrEqual(1); expect(texts.length).toBeLessThanOrEqual(4);
        // inside the frame's safe width
        const size = Number(/(\d+(?:\.\d+)?)px/.exec(String(r.calls.filter((c) => c[0] === 'set' && c[1] === 'font').pop()?.[2]))?.[1]);
        expect(size).toBeGreaterThanOrEqual(18 * (w / 1080) - 1e-9);
        for (const c of texts) { expect(c[2] as number).toBeGreaterThanOrEqual(0.04 * w); expect((c[2] as number) + (c[1] as string).length * 0.55 * size).toBeLessThanOrEqual(0.96 * w); }
      }
      expect([...at.keys()]).toEqual(lang === 'ro' ? ['Mercator', 'Natural Earth', 'Equal Earth', 'Glob'] : ['Mercator', 'Natural Earth', 'Equal Earth', 'Globe']);
    }
  });
  it('stands the globe on the frame centre at the end card globe size, the flat maps between the title and the text box', () => {
    for (const [format, w, h] of FRAMES) {
      const L = morphLayout(w, h, format, PROJECTION_MORPH, 0.12 * h, 0.72 * h);
      expect(L.globe.cx).toBe(w / 2); expect(L.globe.cy).toBe(h / 2);
      expect(L.globe.r).toBeCloseTo(format === '16x9' ? 0.34 * h : 0.42 * w, 9);
      expect(L.box.y).toBeGreaterThan(L.names.y + L.names.size);
      expect(L.box.y + L.box.h).toBeLessThanOrEqual(0.72 * h + 1e-9);
      expect(L.box.x).toBeGreaterThanOrEqual(0.04 * w); expect(L.box.x + L.box.w).toBeLessThanOrEqual(0.96 * w);
    }
  });
});
