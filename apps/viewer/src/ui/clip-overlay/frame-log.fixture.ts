// A 2D context that writes down what is drawn on it, for the tests of the clip's frame: every call that puts ink on
// the canvas, with the state it is drawn in. The same frame gives the same lines.
type Mat = [number, number, number, number, number, number];
const STATE = ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'font', 'textAlign', 'textBaseline', 'globalCompositeOperation', 'filter', 'shadowBlur', 'shadowColor', 'lineCap', 'lineJoin'] as const;
const DEFAULTS: Record<string, unknown> = { fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over', filter: 'none', shadowBlur: 0, shadowColor: 'transparent', lineCap: 'butt', lineJoin: 'miter' };
const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 100) / 100 : typeof v === 'string' || typeof v === 'boolean' || v == null ? v : Array.isArray(v) ? v.map(round) : tagOf(v));
/** The name a drawn picture or gradient goes by in the log. */
const tagOf = (v: unknown) => { const o = v as { tag?: string; width?: number; height?: number }; return o.tag ?? (o.width !== undefined ? `picture ${Math.round(o.width)}x${Math.round(o.height ?? 0)}` : 'object'); };
const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const matrix = (m: Mat) => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5], inverse: () => { const k = m[0] * m[3] - m[1] * m[2] || 1; return matrix([m[3] / k, -m[1] / k, -m[2] / k, m[0] / k, (m[2] * m[5] - m[3] * m[4]) / k, (m[1] * m[4] - m[0] * m[5]) / k]); }, multiply: (o: { a: number; b: number; c: number; d: number; e: number; f: number }) => matrix(mul(m, [o.a, o.b, o.c, o.d, o.e, o.f])), transformPoint: (p: { x: number; y: number }) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }) });

export interface LogContext { g: CanvasRenderingContext2D; log: string[] }
export function logContext(width = 1920, height = 1080): LogContext {
  const log: string[] = [];
  let state: Record<string, unknown> = { ...DEFAULTS }, m: Mat = [1, 0, 0, 1, 0, 0], dash: number[] = [], path: string[] = [];
  const stack: { state: Record<string, unknown>; m: Mat; dash: number[] }[] = [];
  const said = () => STATE.filter((k) => state[k] !== DEFAULTS[k]).map((k) => `${k}=${String(round(state[k]))}`).join(';') + (dash.length ? `;dash=${round(dash)}` : '') + (m.some((v, i) => v !== [1, 0, 0, 1, 0, 0][i]) ? `;m=${m.map((v) => Math.round(v * 1000) / 1000)}` : '');
  const ink = (name: string, args: unknown[], withPath = false) => { log.push(`${name}(${args.map(round).join(',')})${withPath ? `[${path.join(' ')}]` : ''}{${said()}}`); };
  const gradient = (kind: string) => (...a: number[]) => { const g = { tag: `${kind}(${a.map(round)})`, addColorStop(at: number, c: string) { g.tag += `${round(at)}:${c}`; } }; return g; };
  const step = (name: string) => (...a: unknown[]) => { path.push(`${name}(${a.map(round)})`); };
  const own: Record<string, unknown> = {
    canvas: { width, height },
    save: () => { stack.push({ state: { ...state }, m, dash }); },
    restore: () => { const s = stack.pop(); if (s) { state = s.state; m = s.m; dash = s.dash; } },
    beginPath: () => { path = []; },
    translate: (x: number, y: number) => { m = mul(m, [1, 0, 0, 1, x, y]); },
    scale: (x: number, y: number) => { m = mul(m, [x, 0, 0, y, 0, 0]); },
    rotate: (a: number) => { m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
    transform: (...a: Mat) => { m = mul(m, a); },
    setTransform: (...a: [Mat[0] | { a: number; b: number; c: number; d: number; e: number; f: number }, ...number[]]) => { const o = a[0]; m = typeof o === 'object' ? [o.a, o.b, o.c, o.d, o.e, o.f] : (a as Mat); },
    resetTransform: () => { m = [1, 0, 0, 1, 0, 0]; },
    getTransform: () => matrix(m),
    setLineDash: (d: number[]) => { dash = [...d]; }, getLineDash: () => dash,
    // a letter half as wide as the type is high, so the layouts wrap as they would with a font
    measureText: (t: string) => { const px = Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 10); return { width: String(t).length * px * 0.5, actualBoundingBoxAscent: px * 0.8, actualBoundingBoxDescent: px * 0.2, fontBoundingBoxAscent: px * 0.9, fontBoundingBoxDescent: px * 0.25 }; },
    createLinearGradient: gradient('linear'), createRadialGradient: gradient('radial'), createConicGradient: gradient('conic'), createPattern: (p: unknown) => ({ tag: `pattern ${tagOf(p)}`, setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }), createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }), putImageData: (d: { width: number }, ...a: number[]) => ink('putImageData', [d.width, ...a]),
    isPointInPath: () => false,
    fillRect: (...a: number[]) => ink('fillRect', a), strokeRect: (...a: number[]) => ink('strokeRect', a), clearRect: (...a: number[]) => ink('clearRect', a),
    fillText: (...a: unknown[]) => ink('fillText', a), strokeText: (...a: unknown[]) => ink('strokeText', a), drawImage: (...a: unknown[]) => ink('drawImage', a),
    fill: (...a: unknown[]) => ink('fill', a, true), stroke: (...a: unknown[]) => ink('stroke', a, true), clip: (...a: unknown[]) => ink('clip', a, true),
  };
  for (const k of ['moveTo', 'lineTo', 'arc', 'arcTo', 'rect', 'roundRect', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo', 'closePath']) own[k] = step(k);
  const g = new Proxy(own, { get: (t, k) => (k in t ? t[k as string] : state[k as string]), set: (_t, k, v) => { state[k as string] = v; return true; }, has: (t, k) => k in t || k in state });
  return { g: g as unknown as CanvasRenderingContext2D, log };
}

/** The canvases the drawing makes for itself (a paper's grain, a blurred card), as log contexts too. */
export function fakeCanvases(): void {
  class Off { width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; } getContext() { return logContext(this.width, this.height).g; } transferToImageBitmap() { return { tag: 'bitmap', width: this.width, height: this.height }; } }
  (globalThis as Record<string, unknown>).OffscreenCanvas = Off;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) { return logContext(this.width, this.height).g; } as never;
  if (!('Path2D' in globalThis)) (globalThis as Record<string, unknown>).Path2D = class { tag = 'path'; constructor(d?: string) { if (d) this.tag = `path ${d.slice(0, 40)}`; } moveTo() {} lineTo() {} closePath() {} arc() {} rect() {} addPath() {} };
}
