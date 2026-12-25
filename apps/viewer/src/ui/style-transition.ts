// Style transitions in the export: when a step changes the look, the last frame of the old look stays over the new
// one and leaves through a mask, so the change itself reads as a drawn effect, not a cut: a diagonal wipe with a lit
// edge, a scan line, ink blots eating the old frame, or the old frame torn away. Every frame a function of k (0..1)
// and a seed. And the step's label in a corner: the style's name and its technique in a few words, the same on every
// look.
import { TEAR } from '../core/torn-paper';
import { drawTear, fibreTile } from './torn-paper-draw';
import { safeInsets, type Format } from '../core/series-cards';
import { sourceRow } from './clip-layout';

export type TransitionKind = 'cut' | 'wipe' | 'scan' | 'ink' | 'tear';
/** Seconds a transition lasts, from the start of its step. */
export const TRANSITION_S = 0.8;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const ease = (k: number) => k * k * (3 - 2 * k);
const rnd = (seed: number) => { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

let blank: OffscreenCanvas | null = null;
let scratch: OffscreenCanvas | null = null;

/** The old frame `prev` over the new one already in `g`, leaving by `kind` at k (0 = all old, 1 = all new). */
export function drawTransition(g: Ctx, w: number, h: number, prev: CanvasImageSource, kind: TransitionKind, k: number, seed: number, accent = '#ffffff') {
  if (kind === 'cut' || k >= 1) return;
  const e = ease(Math.max(0, Math.min(1, k)));
  g.save();
  if (kind === 'wipe') {
    // A diagonal edge from the left to past the right; the old frame on its right; a thin lit line on the edge.
    const slope = h * 0.35, x = -slope + (w + 2 * slope) * e;
    g.beginPath(); g.moveTo(x + slope, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(x - slope, h); g.closePath();
    g.save(); g.clip(); g.drawImage(prev, 0, 0, w, h); g.restore();
    g.strokeStyle = accent; g.globalAlpha = 0.9; g.lineWidth = Math.max(2, h / 360); g.shadowColor = accent; g.shadowBlur = h / 60;
    g.beginPath(); g.moveTo(x + slope, 0); g.lineTo(x - slope, h); g.stroke();
  } else if (kind === 'scan') {
    // A scan line from the top down; the old frame below it; a glow and faint scan rows just above the line.
    const y = h * e;
    g.save(); g.beginPath(); g.rect(0, y, w, h - y); g.clip(); g.drawImage(prev, 0, 0, w, h); g.restore();
    const band = h * 0.06;
    const grad = g.createLinearGradient(0, y - band, 0, y);
    grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(255,255,255,0.35)');
    g.fillStyle = grad; g.fillRect(0, y - band, w, band);
    g.globalAlpha = 0.18; g.fillStyle = '#000';
    for (let r = y - band; r < y; r += Math.max(2, h / 270)) g.fillRect(0, r, w, 1);
    g.globalAlpha = 1; g.fillStyle = accent; g.shadowColor = accent; g.shadowBlur = h / 50; g.fillRect(0, y - 1, w, Math.max(2, h / 400));
  } else if (kind === 'ink') {
    // Ink blots growing at seeded places, each a ragged round, eating the old frame; a dark rim at their edge.
    if (!scratch || scratch.width !== w || scratch.height !== h) scratch = new OffscreenCanvas(w, h);
    const sg = scratch.getContext('2d')!;
    sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, w, h); sg.drawImage(prev, 0, 0, w, h);
    sg.globalCompositeOperation = 'destination-out';
    const r = rnd(seed), big = Math.hypot(w, h) * 0.3, blots: [number, number, number][] = [];
    for (let i = 0; i < 26; i++) {
      const bx = r() * w, by = r() * h, start = r() * 0.5, rr = Math.max(0, (e - start) / (1 - start)) * big * (0.6 + 0.8 * r());
      if (rr > 0) blots.push([bx, by, rr]);
    }
    const blot = (c: Ctx, [bx, by, rr]: [number, number, number], grow = 0) => {
      c.beginPath();
      for (let a = 0; a <= 24; a++) { const t = (a / 24) * Math.PI * 2; const q = rr * (1 + 0.18 * Math.sin(t * 5 + bx) + 0.08 * Math.sin(t * 11 + by)) + grow; c.lineTo(bx + Math.cos(t) * q, by + Math.sin(t) * q); }
      c.closePath();
    };
    for (const b of blots) { blot(sg, b); sg.fill(); }
    g.drawImage(scratch, 0, 0);
    g.globalAlpha = 0.35; g.strokeStyle = '#1a140e'; g.lineWidth = Math.max(1.5, h / 500);
    for (const b of blots) { blot(g, b); g.stroke(); }
  } else if (kind === 'tear') {
    // The old frame as a sheet, torn open from the middle until it is gone.
    const p = g.createPattern(prev as CanvasImageSource, 'no-repeat');
    if (p) {
      if (!blank) blank = fibreTile(8, 1);
      drawTear(g, w, h, { ...TEAR, fibres: 0, widest: 1.7, cx: 0.5, cy: 0.5, seed: 3 + (seed % 20) }, Math.max(0.001, e), p, blank);
    }
  }
  g.restore();
}

/** The step's label: the style's name and its technique, in a corner, the same panel on every look; fades in. */
export function drawStyleLabel(g: Ctx, w: number, h: number, format: Format, name: string, technique: string, age: number, mono: string, ui: string, grow = 1, room?: { left: number; bottom: number }) {
  const alpha = Math.max(0, Math.min(1, (age - 0.3) / 0.4));
  if (alpha <= 0) return;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k * grow, s = safeInsets(format);
  const big = 2.2 * u, small = 1.5 * u, pad = 1 * u;
  g.save();
  g.globalAlpha = alpha;
  g.textBaseline = 'top';
  g.font = `600 ${big}px ${ui}`; const nw = g.measureText(name).width;
  // No technique line when it only repeats the name.
  const same = technique.trim().toLowerCase() === name.trim().toLowerCase(), tech = same ? '' : technique.toUpperCase();
  g.font = `500 ${small}px ${mono}`; const tw = tech ? g.measureText(tech).width : 0;
  const bw = Math.max(nw, tw) + 2 * pad, bh = tech ? big + small + 2.6 * pad : big + 2 * pad;
  // Above the source row (the last line of the safe area) and the step card's room.
  const x = Math.max(s.left * w, room?.left ?? 0), y = Math.min(sourceRow(w, h, format).above, room?.bottom ?? h) - bh;
  g.fillStyle = 'rgba(10, 12, 16, 0.72)'; g.fillRect(x, y, bw, bh);
  g.fillStyle = '#ffffff'; g.font = `600 ${big}px ${ui}`; g.fillText(name, x + pad, y + pad);
  if (tech) { g.fillStyle = 'rgba(255, 255, 255, 0.72)'; g.font = `500 ${small}px ${mono}`; g.fillText(tech, x + pad, y + pad + big + 0.6 * pad); }
  g.restore();
}
