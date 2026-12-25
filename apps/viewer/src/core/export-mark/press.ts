// The static picture "for the press": the current map with a title above, the row of sources under it and the
// MapTheClouds logo, 1600 px wide. The map surface and the logo come from outside (the capture and the image loader
// are in dom.ts), so the layout is tested with a fake context. It is made only when the mark allows it: in the
// commercial profile a B / D / unconfirmed source in the map stops it, with the message, and no picture is drawn.
import { wrap } from '../share-image';
import type { ExportMark } from './types';

export const PRESS_WIDTH = 1600;

interface PressCtx {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(img: unknown, x: number, y: number, w: number, h: number): void;
  fillText(t: string, x: number, y: number): void;
  measureText(t: string): { width: number };
}
export interface PressSurface { width: number; height: number; getContext(kind: '2d'): PressCtx | null }
export interface Logo { image: unknown; width: number; height: number }

export interface PressOptions {
  /** The map as captured (any size; scaled to 1600 wide, never cropped). */
  map: PressSurface;
  /** The title: what the map says ("Green space per resident, Cluj-Napoca"). */
  title: string;
  /** An optional second line under the title (the date, the place, the time on the map). */
  subtitle?: string;
  mark: ExportMark;
  logo: Logo | null;
  width?: number;
}
export interface PressLayout { width: number; height: number; mapY: number; mapHeight: number; footY: number; titleRows: string[]; sourceRows: string[]; logo: { x: number; y: number; w: number; h: number } | null }
export type PressResult = { ok: true; surface: PressSurface; layout: PressLayout } | { ok: false; message: string };

const INK = '#14171a', MUTED = '#3d4650', PAPER = '#ffffff', WARN = '#8a3b00';

/** Draws the picture; `make` creates a surface of a size (a canvas in the app). */
export function renderPress(o: PressOptions, make: (w: number, h: number) => PressSurface): PressResult {
  if (o.mark.blocked) return { ok: false, message: o.mark.blocked.message };
  const W = o.width ?? PRESS_WIDTH;
  if (!o.map.width || !o.map.height) return { ok: false, message: o.mark.lang === 'ro' ? 'Harta nu a putut fi capturată.' : 'The map could not be captured.' };
  const scratch = make(W, 1).getContext('2d');
  if (!scratch) return { ok: false, message: o.mark.lang === 'ro' ? 'Imaginea nu poate fi desenată în acest browser.' : 'The picture cannot be drawn in this browser.' };
  const pad = Math.round(W / 40), titleSize = Math.round(W / 36), subSize = Math.round(W / 62), srcSize = Math.round(W / 85);
  const mapH = Math.round((o.map.height * W) / o.map.width);
  scratch.font = `600 ${titleSize}px sans-serif`;
  const titleRows = wrap(o.title, W - 2 * pad, (t) => scratch.measureText(t).width);
  const subLead = Math.round(subSize * 1.35), srcLead = Math.round(srcSize * 1.4), titleLead = Math.round(titleSize * 1.2);
  const headH = pad + titleRows.length * titleLead + (o.subtitle ? subLead : 0) + pad;
  // The logo is 2 source rows tall, at the right of the foot; the text wraps beside it.
  const logoH = srcLead * 2;
  const logoW = o.logo && o.logo.height ? Math.round((o.logo.width * logoH) / o.logo.height) : 0;
  scratch.font = `500 ${srcSize}px sans-serif`;
  const textW = W - 2 * pad - (logoW ? logoW + pad : 0);
  const sourceRows = o.mark.lines.flatMap((l) => wrap(l, textW, (t) => scratch.measureText(t).width));
  const footH = pad + Math.max(sourceRows.length * srcLead, logoH) + pad;
  const H = headH + mapH + footH;
  const out = make(W, H);
  const g = out.getContext('2d');
  if (!g) return { ok: false, message: o.mark.lang === 'ro' ? 'Imaginea nu poate fi desenată în acest browser.' : 'The picture cannot be drawn in this browser.' };
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.textBaseline = 'top';
  g.fillStyle = INK; g.font = `600 ${titleSize}px sans-serif`;
  titleRows.forEach((r, i) => g.fillText(r, pad, pad + i * titleLead));
  if (o.subtitle) { g.fillStyle = MUTED; g.font = `500 ${subSize}px sans-serif`; g.fillText(o.subtitle, pad, pad + titleRows.length * titleLead); }
  g.drawImage(o.map, 0, headH, W, mapH);
  const footY = headH + mapH;
  g.fillStyle = PAPER; g.fillRect(0, footY, W, footH);
  g.font = `500 ${srcSize}px sans-serif`;
  sourceRows.forEach((r, i) => { g.fillStyle = i === 0 ? INK : o.mark.stamp && i > 0 ? WARN : MUTED; g.fillText(r, pad, footY + pad + i * srcLead); });
  let logo: PressLayout['logo'] = null;
  if (o.logo && logoW) {
    logo = { x: W - pad - logoW, y: footY + pad, w: logoW, h: logoH };
    g.drawImage(o.logo.image, logo.x, logo.y, logo.w, logo.h);
  }
  return { ok: true, surface: out, layout: { width: W, height: H, mapY: headH, mapHeight: mapH, footY, titleRows, sourceRows, logo } };
}
