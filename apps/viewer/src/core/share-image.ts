// "Save the image": the map as it is on screen, with a strip under it that carries the sources and the licence line.
// A picture that leaves the page carries its credits (ODbL asks for them), so the strip is part of the file, not an
// option. The drawing is split from the capture so it can be tested with a fake context.
import { MAP_CREDIT } from './clip-credits';
import type { Lang } from './types';

/** The least credit line, used when the map's own attribution control cannot be read (it is never empty in the app). */
export const FALLBACK_CREDIT = '© OpenStreetMap contributors (ODbL)';

/** What the map's attribution control says now, as plain text (the credits of the layers drawn); the fallback when none. */
export function attributionText(root: Pick<Document, 'querySelector'> = document): string {
  const el = root.querySelector('.maplibregl-ctrl-attrib');
  const text = (el?.textContent ?? '').replace(/\s+/g, ' ').replace(/^\s*i\s+(?=©|\()/i, '').trim();
  return text || FALLBACK_CREDIT;
}

/** The strip's lines: the place and the app, then the credits, then the map credit. Plain text. */
export function creditLines(place: string, credit: string, lang: Lang, href = ''): string[] {
  const app = 'MapTheClouds Map Stories · OpenCity';   // The product's name, both languages
  return [`${place} · ${app}${href ? ` · ${href}` : ''}`, credit, MAP_CREDIT[lang]];
}

interface Ctx2D {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(img: unknown, x: number, y: number): void;
  fillText(t: string, x: number, y: number): void;
  measureText(t: string): { width: number };
}
export interface Surface { width: number; height: number; getContext(kind: '2d'): Ctx2D | null }

/** Greedy word wrap to `max` pixels with the given measure. */
export function wrap(text: string, max: number, measure: (t: string) => number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** The source drawn over a new surface with the credit strip under it; null when no 2D context is available. */
export function withCreditStrip(source: Surface, lines: string[], make: (w: number, h: number) => Surface): Surface | null {
  const w = source.width, h = source.height;
  if (!w || !h) return null;
  const size = Math.max(12, Math.round(w / 90)), lead = Math.round(size * 1.35), pad = Math.round(size * 0.7);
  // The wrap needs a context to measure with: a scratch surface of the final width.
  const scratch = make(w, 1).getContext('2d');
  if (!scratch) return null;
  scratch.font = `500 ${size}px sans-serif`;
  const rows = lines.flatMap((l) => wrap(l, w - 2 * pad, (t) => scratch.measureText(t).width));
  const strip = rows.length * lead + 2 * pad;
  const out = make(w, h + strip);
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, h, w, strip);
  ctx.fillStyle = '#1d2329'; // 14:1 on white
  ctx.font = `500 ${size}px sans-serif`;
  ctx.textBaseline = 'top';
  rows.forEach((r, i) => ctx.fillText(r, pad, h + pad + i * lead));
  return out;
}

/** The structural part of a MapLibre map the capture needs. */
export interface CapturableMap {
  getCanvas(): HTMLCanvasElement;
  once(type: 'render', listener: () => void): unknown;
  triggerRepaint(): void;
}

/** A copy of the map's canvas taken inside a render, when its drawing buffer still holds the frame (the map does not
 *  preserve it). Rejects after `timeoutMs` if the map does not draw. */
export function captureMap(map: CapturableMap, timeoutMs = 4000): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('no frame')), timeoutMs);
    map.once('render', () => {
      const src = map.getCanvas();
      const copy = document.createElement('canvas');
      copy.width = src.width; copy.height = src.height;
      const ctx = copy.getContext('2d');
      if (!ctx) { window.clearTimeout(timer); reject(new Error('no 2d context')); return; }
      ctx.drawImage(src, 0, 0);
      window.clearTimeout(timer);
      resolve(copy);
    });
    map.triggerRepaint();
  });
}

/** The file name: the place and the date, plain ASCII. */
export function imageFileName(place: string, date: Date): string {
  const slug = place.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map';
  return `${slug}-${date.toISOString().slice(0, 10)}.png`;
}
