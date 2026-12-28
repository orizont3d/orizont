// What a drawing puts on its canvas, without painting it: the box its ink takes and its words, each with the size it is
// drawn at. Story measures an element of the frame this way before it docks it in the reading card
// (ui/clip-overlay/story-surface.ts). `real` measures the text (its fonts); nothing is drawn on it.
import type { Ctx } from './step-at-time';

type Mat = [number, number, number, number, number, number];
export interface InkBox { x: number; y: number; w: number; h: number }
export interface Ink { box: InkBox | null; /** The words drawn, in order, each once, with their size in px. */ words: { text: string; px: number }[] }
interface Edges { x0: number; y0: number; x1: number; y1: number }

const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const joined = (a: Edges | null, b: Edges): Edges => (a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : b);
const met = (a: Edges, b: Edges | null): Edges => (b ? { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) } : a);
/** The two boxes as one; null with neither. */
export const boxUnion = (a: InkBox | null, b: InkBox | null): InkBox | null => {
  if (!a || !b) return a ?? b;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

export function inkOf(real: Ctx, draw: (g: Ctx) => void): Ink {
  let st: Record<string, unknown> = { font: real.font, globalAlpha: 1, lineWidth: 1, textAlign: 'start', textBaseline: 'alphabetic', fillStyle: '#000000', strokeStyle: '#000000' };
  let m: Mat = [1, 0, 0, 1, 0, 0], held: Edges | null = null, path: Edges | null = null, ink: Edges | null = null, dash: number[] = [];
  const stack: { st: typeof st; m: Mat; held: Edges | null; dash: number[] }[] = [], words = new Map<string, number>();
  const box = (pts: [number, number][], grow = 0): Edges => {
    const xs = pts.map(([x, y]) => m[0] * x + m[2] * y + m[4]), ys = pts.map(([x, y]) => m[1] * x + m[3] * y + m[5]);
    return { x0: Math.min(...xs) - grow, y0: Math.min(...ys) - grow, x1: Math.max(...xs) + grow, y1: Math.max(...ys) + grow };
  };
  const rect = (x: number, y: number, w: number, h: number, grow = 0) => box([[x, y], [x + w, y], [x, y + h], [x + w, y + h]], grow);
  const scaleNow = () => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const seen = (style: unknown) => Number(st.globalAlpha) > 0.01 && style !== 'transparent' && !/^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(String(style));
  const put = (e: Edges | null, style: unknown) => {
    if (!e || !seen(style)) return;
    const c = met(e, held);
    if (c.x1 > c.x0 && c.y1 > c.y0 && Number.isFinite(c.x0 + c.x1 + c.y0 + c.y1)) ink = joined(ink, c);
  };
  const add = (e: Edges) => { path = joined(path, e); };
  const measured = (t: string) => { const was = real.font; real.font = String(st.font); const r = real.measureText(t); real.font = was; return r; };
  const words_ = (style: string) => (t: unknown, x: number, y: number, max?: number) => {
    const txt = String(t), w0 = measured(txt).width, w = max !== undefined ? Math.min(max, w0) : w0, px = Number(/([\d.]+)px/.exec(String(st.font))?.[1] ?? 10);
    const left = st.textAlign === 'center' ? x - w / 2 : st.textAlign === 'right' || st.textAlign === 'end' ? x - w : x;
    const top = st.textBaseline === 'top' || st.textBaseline === 'hanging' ? y : st.textBaseline === 'middle' ? y - px / 2 : st.textBaseline === 'bottom' ? y - px : y - px * 0.8;
    put(rect(left, top, w, px * 1.1), st[style]);
    if (txt.trim() && seen(st[style])) words.set(txt.trim(), Math.min(words.get(txt.trim()) ?? Infinity, px * scaleNow() * (w0 > 0 ? w / w0 : 1)));
  };
  const line = () => (Number(st.lineWidth) / 2) * scaleNow();
  const gradient = () => ({ addColorStop: () => undefined });
  const own: Record<string, unknown> = {
    canvas: real.canvas,
    save: () => { stack.push({ st: { ...st }, m, held, dash }); }, restore: () => { const s = stack.pop(); if (s) ({ st, m, held, dash } = s); },
    translate: (x: number, y: number) => { m = mul(m, [1, 0, 0, 1, x, y]); }, scale: (x: number, y: number) => { m = mul(m, [x, 0, 0, y, 0, 0]); },
    rotate: (a: number) => { m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }, transform: (...n: Mat) => { m = mul(m, n); },
    beginPath: () => { path = null; }, closePath: () => undefined,
    moveTo: (x: number, y: number) => add(box([[x, y]])), lineTo: (x: number, y: number) => add(box([[x, y]])),
    bezierCurveTo: (...n: number[]) => add(box([[n[0], n[1]], [n[2], n[3]], [n[4], n[5]]])), quadraticCurveTo: (...n: number[]) => add(box([[n[0], n[1]], [n[2], n[3]]])),
    arcTo: (...n: number[]) => add(box([[n[0], n[1]], [n[2], n[3]]])), arc: (x: number, y: number, r: number) => add(rect(x - r, y - r, 2 * r, 2 * r)),
    ellipse: (x: number, y: number, a: number, b: number) => add(rect(x - Math.max(a, b), y - Math.max(a, b), 2 * Math.max(a, b), 2 * Math.max(a, b))),
    rect: (x: number, y: number, w: number, h: number) => add(rect(x, y, w, h)), roundRect: (x: number, y: number, w: number, h: number) => add(rect(x, y, w, h)),
    fill: (p?: unknown) => { if (typeof p !== 'object') put(path, st.fillStyle); }, clip: (p?: unknown) => { if (typeof p !== 'object' && path) held = met(path, held); },
    stroke: (p?: unknown) => { if (typeof p === 'object' || !path) return; const l = line(), e: Edges = path; put({ x0: e.x0 - l, y0: e.y0 - l, x1: e.x1 + l, y1: e.y1 + l }, st.strokeStyle); },
    fillRect: (x: number, y: number, w: number, h: number) => put(rect(x, y, w, h), st.fillStyle), strokeRect: (x: number, y: number, w: number, h: number) => put(rect(x, y, w, h, line()), st.strokeStyle),
    clearRect: () => undefined, putImageData: () => undefined,
    fillText: words_('fillStyle'), strokeText: words_('strokeStyle'),
    drawImage: (pic: { width: number; height: number }, ...n: number[]) => { const [x, y, w, h] = n.length >= 8 ? n.slice(4) : [n[0], n[1], n[2] ?? pic.width, n[3] ?? pic.height]; put(rect(x, y, w, h), 'picture'); },
    measureText: measured, setLineDash: (d: number[]) => { dash = d; }, getLineDash: () => dash, isPointInPath: () => false,
    createLinearGradient: gradient, createRadialGradient: gradient, createConicGradient: gradient, createPattern: () => null,
    getTransform: () => new DOMMatrix(m), setTransform: (...n: unknown[]) => { m = n.length >= 6 ? (n as Mat) : [1, 0, 0, 1, 0, 0]; }, resetTransform: () => { m = [1, 0, 0, 1, 0, 0]; },
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }), getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }),
  };
  const g = new Proxy(own, { get: (t, k) => (k in t ? t[k as string] : st[k as string]), set: (_t, k, v) => { st[k as string] = v; return true; } });
  draw(g as unknown as Ctx);
  const e = ink as Edges | null;
  return { box: e ? { x: e.x0, y: e.y0, w: e.x1 - e.x0, h: e.y1 - e.y0 } : null, words: [...words].map(([text, px]) => ({ text, px })) };
}
