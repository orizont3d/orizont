// Vignette, grain, grade: off by default, deterministic grain, gentle warmth.
import { describe, expect, it } from 'vitest';
import { GRADE, gradeOn, grainNoise, warmthOverlay } from './grade';

describe('grade', () => {
  it('is off by default and on with any change', () => {
    expect(gradeOn(GRADE)).toBe(false);
    expect(gradeOn({ ...GRADE, grain: 0.1 })).toBe(true); expect(gradeOn({ ...GRADE, exposure: 1.1 })).toBe(true);
  });
  it('warms or cools with a capped overlay', () => {
    expect(warmthOverlay(0)).toBeNull();
    expect(warmthOverlay(0.5)?.colour).toBe('#ff9a3c'); expect(warmthOverlay(-2)?.alpha).toBe(0.35);
  });
  it('gives the same grain for the same pixel and frame, another for the next frame', () => {
    expect(grainNoise(1234, 7)).toBe(grainNoise(1234, 7));
    expect(grainNoise(1234, 7)).not.toBe(grainNoise(1234, 8));
    const v = Array.from({ length: 1000 }, (_, i) => grainNoise(i, 1));
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0); expect(Math.max(...v)).toBeLessThan(1);
    expect(v.reduce((a, b) => a + b, 0) / v.length).toBeGreaterThan(0.4); // roughly centred
  });
});

describe('the colour grade on the map', () => {
  it('builds a gentle CSS filter from the look, empty when nothing is set', async () => {
    const { GRADE, gradeFilter } = await import('./grade');
    expect(gradeFilter(GRADE)).toBe('');
    expect(gradeFilter({ ...GRADE, lut: 'warm-film' })).toBe('sepia(0.12) saturate(1.06) contrast(1.04)');
    expect(gradeFilter({ ...GRADE, exposure: 1.1, warmth: 0.4 })).toBe('brightness(1.100) sepia(0.100)');
  });
});

describe('the vignette on the live map', () => {
  it('is off by default: the vignette stays an export pass unless asked', async () => {
    const { GRADE, vignetteCss, vignetteStops } = await import('./grade');
    expect(GRADE.vignetteLive).toBe(false);
    expect(vignetteStops(GRADE)).toBeNull();
    expect(vignetteCss(GRADE)).toBe('');
    const { fxDefaults } = await import('./fx');
    expect(fxDefaults().grade.vignetteLive).toBe(false);
  });
  it('has one formula: white to the start, a straight line to the corner grey', async () => {
    const { GRADE, vignetteCss, vignetteFactor, vignetteStops } = await import('./grade');
    const look = { ...GRADE, vignette: 0.28, vignetteRadius: 0.55 };
    expect(vignetteStops(look)).toEqual({ inner: 0.55, edge: 184 });
    expect(vignetteCss(look)).toBe('radial-gradient(circle farthest-corner at 50% 50%, rgb(255,255,255) 55.00%, rgb(184,184,184) 100%)');
    expect(vignetteFactor(look, 0)).toBe(1);
    expect(vignetteFactor(look, 0.55)).toBe(1);
    expect(vignetteFactor(look, 1)).toBeCloseTo(184 / 255, 10);
    expect(vignetteFactor(look, 0.775)).toBeCloseTo((1 + 184 / 255) / 2, 10);
    expect(vignetteFactor(look, 3)).toBeCloseTo(184 / 255, 10);
    // out-of-range looks stay drawable: no reversed or degenerate gradient
    expect(vignetteStops({ vignette: 2, vignetteRadius: 1.4 })).toEqual({ inner: 0.999, edge: 0 });
    expect(vignetteStops({ vignette: 0.5, vignetteRadius: Number.NaN })).toEqual({ inner: 0.55, edge: 128 });
  });
  it('draws the export frame from the same two stops as the live layer, at any frame size and frame number', async () => {
    const { GRADE, vignetteStops } = await import('./grade');
    const { drawGrade } = await import('../ui/grade-draw');
    const look = { ...GRADE, vignette: 0.14, vignetteRadius: 0.6 };
    const seen = (w: number, h: number, frame: number) => {
      const calls: unknown[] = [];
      const grad = { addColorStop: (at: number, colour: string) => calls.push(['stop', at, colour]) };
      const g = { save() {}, restore() {}, fillRect: (...a: number[]) => calls.push(['fill', ...a]), createRadialGradient: (...a: number[]) => { calls.push(['radial', ...a]); return grad; }, globalCompositeOperation: '', fillStyle: '' as unknown, globalAlpha: 1 };
      drawGrade(g as never, w, h, look, frame, null as never);
      return { calls, mode: g.globalCompositeOperation };
    };
    const s = vignetteStops(look)!;
    for (const [w, h] of [[1920, 1080], [1080, 1350], [2560, 1440]]) {
      const { calls, mode } = seen(w, h, 0);
      const r = Math.hypot(w, h) / 2;
      expect(calls).toEqual([['radial', w / 2, h / 2, r * s.inner, w / 2, h / 2, r], ['stop', 0, 'rgb(255,255,255)'], ['stop', 1, `rgb(${s.edge},${s.edge},${s.edge})`], ['fill', 0, 0, w, h]]);
      expect(mode).toBe('multiply');
    }
    expect(seen(1920, 1080, 0).calls).toEqual(seen(1920, 1080, 977).calls); // still: the frame number changes nothing
  });
});
