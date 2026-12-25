import type { Manifest } from '@orizont3d/data/manifest';
import { fmtNum } from '@orizont3d/data/manifest';
import { safeInsets, type Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type L10n = Record<Lang, string>;
export interface Rect { x: number; y: number; w: number; h: number }

export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 0..1 over [a, b] seconds, smoothed; 1 with reduced motion (the end state, no motion). */
export const ramp = (u: number, a: number, b: number, reduced = false) => (reduced ? 1 : smooth((u - a) / Math.max(0.01, b - a)));
/** A piece's fade in after `at` and out before `to` (0.4 s each); reduced motion keeps the window, without the fades. */
export function windowAlpha(u: number, at: number, to: number, reduced = false): number {
  if (u < at || u > to) return 0;
  return reduced ? 1 : smooth((u - at) / 0.4) * smooth((to - u) / 0.4);
}

/** A number of the manifest, `layer.key`; null when the layer, the stat or a finite number is missing. */
export function stat(m: Manifest | null | undefined, ref: string): number | null {
  const [layer, key] = ref.split('.');
  const v = key === 'count' ? m?.[layer]?.count : m?.[layer]?.stats?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
/** Several stats at once; null when any is missing. */
export function stats<K extends string>(m: Manifest | null | undefined, refs: Record<K, string>): Record<K, number> | null {
  const out = {} as Record<K, number>;
  for (const k of Object.keys(refs) as K[]) { const v = stat(m, refs[k]); if (v === null) return null; out[k] = v; }
  return out;
}
/** A number in the reader's language, at most `digits` decimals ("2,93" in RO, "2.93" in EN). */
export const fmt = (v: number, lang: Lang, digits = 1) => fmtNum(v, lang, { maximumFractionDigits: digits });

/** The text ink and its shadow / the card under it, from the map's background (the hero figure's rule): white on a
 *  dark map, near-black on a light one. */
export function inkFor(bg?: string): { text: string; muted: string; card: string; shadow: string; dark: boolean } {
  const L = luminance(bg ?? '#10141a');
  return L > 0.35
    ? { text: '#14181c', muted: '#3d4650', card: 'rgba(250,248,244,0.88)', shadow: 'rgba(255,255,255,0.85)', dark: false }
    : { text: '#ffffff', muted: '#d5dbe2', card: 'rgba(16,20,26,0.80)', shadow: 'rgba(0,0,0,0.55)', dark: true };
}

/** sRGB relative luminance (WCAG 2.x) of a #rgb / #rrggbb colour; 0 for anything else. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = parseInt(h, 16), lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** The frame's safe area for a format, in px. */
export function safeArea(w: number, h: number, format: Format): Rect {
  const s = safeInsets(format);
  return { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: h - (s.top + s.bottom) * h };
}
/** The text size of the layer: 2.2 % of the frame's short side, never under 14 px at 1080p. */
export const textPx = (w: number, h: number) => Math.max(Math.round(Math.min(w, h) * 0.022), Math.round((14 * Math.min(w, h)) / 1080));

/** A rounded rectangle path (no roundRect in every OffscreenCanvas). */
export function roundRect(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + q, y); g.lineTo(x + w - q, y); g.quadraticCurveTo(x + w, y, x + w, y + q);
  g.lineTo(x + w, y + h - q); g.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  g.lineTo(x + q, y + h); g.quadraticCurveTo(x, y + h, x, y + h - q);
  g.lineTo(x, y + q); g.quadraticCurveTo(x, y, x + q, y);
  g.closePath();
}

/** A text broken into lines no wider than `maxW` (the canvas's current font), by words. */
export function wrapText(g: Pick<Ctx, 'measureText'>, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxW) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}
