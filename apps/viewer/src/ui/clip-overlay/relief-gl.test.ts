import { afterEach, describe, expect, it } from 'vitest';
import { ease, transitionOf } from '@orizont3d/core/projection-morph';
import { drawProjectionMorph, morphLayout, projectionMorphAt, screenOf, PROJECTION_MORPH } from './projection-morph-draw';
import { drawRelief, preloadRelief, reliefNotDrawn, reliefPicture, ReliefMissingError, setReliefBackendForTest, setReliefPolicy } from './relief-gl';
import type { Ctx } from './step-at-time';

const SRC = 'data/world/relief-topo-4096.webp';
const COLORS = { bg: '#f4efe4', text: '#2b2420', secondary: '#4a3f35', muted: '#8a7d6b', accent: '#a0522d', ui: 'Inter, sans-serif' };
const BURST = 'vanDerGrinten,eckert3,eckert5,sinusoidal,mollweide,cassini,conicEquidistant,polyconic,robinson';
const FX = { enabled: true, lead: 4.3, tail: 1.2, moving: 0.55, burst: BURST, ocean: '#c9d6dc', land: '#ebe1cb', relief: { src: SRC, opacity: 1 } };
const CAM = [23.5899, 46.7697, 1.95, 0, 0];

/** A 2D context that keeps every call and every value set, in order. */
function recorder() {
  const calls: unknown[][] = [];
  const state: Record<string, unknown> = { font: '10px sans-serif' };
  const g = new Proxy({}, {
    get: (_t, k: string) => (k === 'measureText' ? (t: string) => ({ width: t.length * 5 }) : k === 'getTransform' ? () => ({ a: 1, b: 0 }) : k in state ? state[k] : (...args: unknown[]) => { calls.push([k, ...args.map((x) => (typeof x === 'object' && x ? '[object]' : x))]); }),
    set: (_t, k: string, v) => { state[k] = v; calls.push(['set', k, v]); return true; },
  });
  return { g: g as unknown as Ctx, calls };
}
/** A stand-in for the WebGL canvas: every call kept, in order. */
function fakeSurface(log: unknown[][], webgl = true) {
  const gl = new Proxy({}, {
    get: (_t, k: string) => {
      if (k === 'then') return undefined;
      if (/^[A-Z0-9_]+$/.test(k)) return k; // a constant, by its name
      return (...args: unknown[]) => {
        log.push([k, ...args.map((x) => (ArrayBuffer.isView(x) ? `[${(x as Float32Array).length}]` : typeof x === 'object' && x ? JSON.stringify(x) : x))]);
        if (k === 'getShaderParameter' || k === 'getProgramParameter') return true;
        if (k === 'getParameter') return 8192;
        if (k === 'getAttribLocation') return ['aA', 'aB', 'aUv'].indexOf(String(args[1]));
        if (k === 'getUniformLocation') return { u: args[1] };
        if (/^create/.test(k)) return { made: k };
        return null;
      };
    },
  });
  return (w: number, h: number) => ({ width: w, height: h, getContext: () => (webgl ? gl : null) }) as never;
}
const names = (calls: unknown[][]) => calls.map((c) => c[0]);
const uniforms = (log: unknown[][], u: string) => log.filter((c) => /^uniform/.test(String(c[0])) && String(c[1]).includes(u)).map((c) => c.slice(2));

afterEach(() => { setReliefBackendForTest(null, { src: SRC, picture: null }); setReliefPolicy('play'); });

describe('the shaded relief inside the projection morph', () => {
  it('draws nothing on missing data: no path, a picture not read, a picture that is not there', async () => {
    const L = morphLayout(1920, 1080, '16x9', PROJECTION_MORPH, undefined, undefined, CAM), s = screenOf('mercator', L), { g, calls } = recorder();
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log));
    expect(drawRelief(g, 1920, 1080, undefined, 'mercator', 'mercator', L.globe.view, s, s, 0, 1, 1)).toBe(false);
    expect(drawRelief(g, 1920, 1080, '', 'mercator', 'mercator', L.globe.view, s, s, 0, 1, 1)).toBe(false);
    expect(drawRelief(g, 1920, 1080, 'data/world/not-read.webp', 'mercator', 'mercator', L.globe.view, s, s, 0, 1, 1)).toBe(false);
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: null });
    expect(drawRelief(g, 1920, 1080, SRC, 'mercator', 'mercator', L.globe.view, s, s, 0, 1, 1)).toBe(false);
    expect(calls).toEqual([]); expect(log).toEqual([]);
    // here (no browser) nothing is read either
    await preloadRelief('data/world/not-read.webp'); expect(reliefPicture('data/world/not-read.webp')).toBeNull();
    // and at no opacity nothing is drawn
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    expect(drawRelief(g, 1920, 1080, SRC, 'mercator', 'mercator', L.globe.view, s, s, 0, 1, 0)).toBe(false);
    expect(calls).toEqual([]); expect(log).toEqual([]);
  });

  it('without the picture, or without WebGL, the morph fills the land flat, as before', () => {
    const now = projectionMorphAt(FX, 2, 24, false)!, plain = projectionMorphAt({ ...FX, relief: undefined }, 2, 24, false)!;
    const a = recorder(), b = recorder(), c = recorder();
    drawProjectionMorph(a.g, 1920, 1080, '16x9', plain, COLORS, 'en', { cam: CAM });
    drawProjectionMorph(b.g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM }); // the picture is not there
    expect(b.calls).toEqual(a.calls);
    expect(names(a.calls)).toContain('fill'); expect(names(a.calls)).not.toContain('drawImage');
    setReliefBackendForTest(fakeSurface([], false), { src: SRC, picture: { width: 4096, height: 2048 } as never }); // no WebGL
    drawProjectionMorph(c.g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM });
    expect(c.calls).toEqual(a.calls);
  });

  it('with it, the relief goes over the paper and the ocean, under the graticule, in the flat land\'s place', () => {
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    const now = projectionMorphAt(FX, 2, 24, false)!, { g, calls } = recorder();
    expect(now.state).toMatchObject({ a: 'mercator', t: 0 });
    drawProjectionMorph(g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM });
    const order = names(calls), image = order.indexOf('drawImage');
    expect(order.filter((n) => n === 'drawImage')).toHaveLength(1);
    expect(order.indexOf('fillRect')).toBeLessThan(image);                    // the paper
    expect(order.indexOf('fill')).toBeLessThan(image);                        // the ocean
    expect(order.indexOf('stroke')).toBeGreaterThan(image);                   // the graticule and the edge
    expect(calls.filter((c) => c[0] === 'fill' && c[1] === 'evenodd')).toHaveLength(0); // no flat land
    expect(calls[image].slice(2)).toEqual([0, 0, 1920, 1080]);
    // the mesh once, every triangle, the whole frame; the map's own place on the frame in the uniforms
    const draws = log.filter((c) => c[0] === 'drawElements');
    expect(draws).toHaveLength(1); expect(draws[0][2]).toBe(144000 * 3);
    expect(log.filter((c) => c[0] === 'viewport')[0].slice(1)).toEqual([0, 0, 1920, 1080]);
    const L = morphLayout(1920, 1080, '16x9', now.look, undefined, undefined, CAM), s = screenOf('mercator', L);
    expect(uniforms(log, 'uSa')[0]).toEqual([s.cx, s.cy, s.s]); expect(uniforms(log, 'uSize')[0]).toEqual([1920, 1080]); expect(uniforms(log, 'uPass')).toEqual([[2]]);
  });

  it('is pure of time: the same second twice gives the same GL calls and the same strokes; the buffers are made once', () => {
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    const frame = (u: number) => { const { g, calls } = recorder(), from = log.length; drawProjectionMorph(g, 1920, 1080, '16x9', projectionMorphAt(FX, u, 24, false)!, COLORS, 'en', { cam: CAM }); return { calls, gl: log.slice(from) }; };
    frame(12.1); // (the first frame makes the program, the texture and the buffers)
    const one = frame(12.1), other = frame(5), two = frame(12.1);
    expect(two.calls).toEqual(one.calls); expect(two.gl).toEqual(one.gl);
    expect(other.gl).not.toEqual(one.gl);
    expect(names(two.gl)).not.toContain('texImage2D'); expect(names(two.gl)).not.toContain('bufferData'); expect(names(two.gl)).not.toContain('createProgram');
    expect(log.filter((c) => c[0] === 'texImage2D')).toHaveLength(1);
  });

  it('follows the burst: a dissolve draws the two maps\' reliefs, each whole, the second by its share', () => {
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    let dissolves = 0, morphs = 0;
    for (let u = 4.3; u < 4.3 + 9 * 0.7; u += 0.07) {
      const now = projectionMorphAt(FX, u, 24, false)!, { a, b, t } = now.state, { g, calls } = recorder(), from = log.length;
      if (t > 0 && ease(t) < 0.01) continue; // a drawing under a hundredth of its way in: too faint to be drawn at all
      drawProjectionMorph(g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM });
      const images = calls.filter((c) => c[0] === 'drawImage').length, ks = uniforms(log.slice(from), 'uK').map((x) => x[0]);
      if (transitionOf(a, b) === 'dissolve' && t > 0 && t < 1) { dissolves++; expect(images).toBe(2); expect(ks).toEqual([0, 0]); }
      else { if (t > 0 && t < 1) { morphs++; expect(ks[0]).toBeGreaterThan(0); expect(ks[0]).toBeLessThan(1); } expect(images).toBe(1); }
      expect(calls.filter((c) => c[0] === 'fill' && c[1] === 'evenodd')).toHaveLength(0);
    }
    expect(dissolves).toBeGreaterThan(3); expect(dissolves + morphs).toBeGreaterThan(20);
  });

  it('on the globe: the far side by the flat map\'s share under the near side, and not at all on the finished globe', () => {
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    const frame = (u: number) => { const now = projectionMorphAt(FX, u, 24, false)!, { g, calls } = recorder(), from = log.length; drawProjectionMorph(g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM }); return { now, calls, gl: log.slice(from) }; };
    let mid: ReturnType<typeof frame> | null = null;
    for (let u = 16; u < 22.8 && !mid; u += 0.05) { const f = frame(u); if (f.now.state.b === 'perspective' && f.now.state.t > 0.3 && f.now.state.t < 0.7) mid = f; }
    expect(mid).not.toBeNull();
    expect(uniforms(mid!.gl, 'uPass')).toEqual([[0], [1]]);
    const share = uniforms(mid!.gl, 'uFar')[0][0] as number; expect(share).toBeGreaterThan(0); expect(share).toBeLessThan(1);
    const done = frame(22.7);
    expect(done.now.state).toMatchObject({ b: 'perspective', t: 1 }); expect(done.now.alpha).toBe(1);
    expect(uniforms(done.gl, 'uPass')).toEqual([[1]]);
    expect(names(done.calls).filter((n) => n === 'drawImage')).toHaveLength(1);
    // the handover: the relief leaves with the panel, by the panel's own alpha
    const leaving = frame(23.4), at = leaving.calls.findIndex((c) => c[0] === 'drawImage');
    const alpha = [...leaving.calls.slice(0, at)].reverse().find((c) => c[0] === 'set' && c[1] === 'globalAlpha')![2];
    expect(alpha).toBeCloseTo(leaving.now.alpha, 9); expect(leaving.now.alpha).toBeGreaterThan(0); expect(leaving.now.alpha).toBeLessThan(1);
  });

  it('under full opacity the relief goes over the flat land; the canvas takes the context\'s scale', () => {
    const log: unknown[][] = [];
    setReliefBackendForTest(fakeSurface(log), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    const now = projectionMorphAt({ ...FX, relief: { src: SRC, opacity: 0.6 } }, 2, 24, false)!, { g, calls } = recorder();
    drawProjectionMorph(g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM });
    const order = calls.map((c) => (c[0] === 'fill' && c[1] === 'evenodd' ? 'land' : c[0]));
    expect(order.indexOf('land')).toBeGreaterThan(-1); expect(order.indexOf('drawImage')).toBeGreaterThan(order.indexOf('land'));
    const at = calls.findIndex((c) => c[0] === 'drawImage');
    expect([...calls.slice(0, at)].reverse().find((c) => c[0] === 'set' && c[1] === 'globalAlpha')![2]).toBeCloseTo(0.6, 9);
  });
});

describe('a relief asked for and not drawn: the export stops, Play falls back to flat land', () => {
  it('the decision: export throws with the reason, Play returns false (flat land)', () => {
    expect(() => reliefNotDrawn('export', SRC, 'the picture is missing')).toThrow(ReliefMissingError);
    expect(() => reliefNotDrawn('export', SRC, 'the picture is missing')).toThrow(/relief-topo-4096\.webp.*the picture is missing.*export stops/);
    expect(reliefNotDrawn('play', SRC, 'the picture is missing')).toBe(false);
  });

  it('in the export: a missing picture, no WebGL, a lost context each stop the frame; nothing asked (no src, no opacity) does not', () => {
    const L = morphLayout(1920, 1080, '16x9', PROJECTION_MORPH, undefined, undefined, CAM), s = screenOf('mercator', L), { g } = recorder();
    const draw = (src: string | undefined, alpha = 1) => drawRelief(g, 1920, 1080, src, 'mercator', 'mercator', L.globe.view, s, s, 0, 1, alpha);
    setReliefPolicy('export');
    setReliefBackendForTest(fakeSurface([]), { src: SRC, picture: null });
    expect(() => draw(SRC)).toThrow(/missing/);
    expect(() => draw('data/world/never-read.webp')).toThrow(/not read before the frame/);
    expect(draw(undefined)).toBe(false); expect(draw('')).toBe(false); expect(draw(SRC, 0)).toBe(false);
    setReliefBackendForTest(fakeSurface([], false), { src: SRC, picture: { width: 4096, height: 2048 } as never });
    expect(() => draw(SRC)).toThrow(/no WebGL/);
    // a context lost while drawing: the stand-in says so through isContextLost
    const lost = fakeSurface([]), surface = (w: number, h: number) => { const c = lost(w, h) as { getContext: () => Record<string, unknown> }; const gl = c.getContext(); return { ...c, getContext: () => new Proxy(gl, { get: (t, k: string) => (k === 'isContextLost' ? () => true : (t as Record<string, unknown>)[k]) }) } as never; };
    setReliefBackendForTest(surface, { src: SRC, picture: { width: 4096, height: 2048 } as never });
    expect(() => draw(SRC)).toThrow(/context was lost/);
    // Flat land, no exception
    setReliefPolicy('play');
    expect(draw(SRC)).toBe(false);
    setReliefBackendForTest(fakeSurface([]), { src: SRC, picture: null });
    expect(draw(SRC)).toBe(false);
  });

  it('through the morph: the export\'s frame throws, Play\'s draws the flat land', () => {
    const now = projectionMorphAt(FX, 2, 24, false)!;
    setReliefBackendForTest(fakeSurface([]), { src: SRC, picture: null });
    setReliefPolicy('export');
    expect(() => drawProjectionMorph(recorder().g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM })).toThrow(ReliefMissingError);
    setReliefPolicy('play');
    const a = recorder();
    drawProjectionMorph(a.g, 1920, 1080, '16x9', now, COLORS, 'en', { cam: CAM });
    expect(names(a.calls)).toContain('fill'); expect(names(a.calls)).not.toContain('drawImage');
  });
});
