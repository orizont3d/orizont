import { sourceCenter, sourceCenterShare, sourceClearLogo } from './clip-layout';
// The series cards drawn into a video frame: the same layout as SeriesFrame (sizes on 1% of the frame height, smaller
// in 4:5 and 1:1, the safe zones), with Canvas 2D, so the clip carries them. Each card fades by its visibility.
import type { Cards, CardKind, Format } from '../core/series-cards';
import { legendTopNow } from './gap-legend';
import { basilSize, drawBasil } from './clip-overlay/bistro';
import { safeInsets } from '../core/series-cards';
import { scaleHolds } from '../core/scale';
import type { Lang } from '../core/types';
import type { FxValues } from '../core/fx';
import { countUpText, sparkRuns } from '../core/kpi';
import type { HudLook } from '../core/hud';
import { bigWordsFont, fitSourceLine, sourceRow, sourceRows, timecodeSize, weatherBox, type BigWordsFit, type Room } from './clip-layout';
import { bigWordColors } from './clip-theme';
import { BISTRO_SOFT, BISTRO_SOURCE_FONT, drawBistroSourceRule } from './clip-overlay/bistro';

export type CardsLook = FxValues['cards'];
/** What a frame brings to the cards: the clip's clock, whether it moved, the camera (scale, north) and the look. */
export interface FrameInfo { /** Story's surface (each card in its own place); none on the Video's frame. */ surface?: FrameSurface; brandW?: number; clock?: string; moving?: boolean; cam?: [number, number, number, number, number]; look?: CardsLook; /** Seconds since the big number card came in. */ numberAge?: number; /** The reveal's counter (M3): the year, its label and its size in % of the frame height. */ year?: { value: number; label: string; size: number; /** An epoch's range in place of the year ("1990-1995"). */ text?: string }; /** The viewfinder and the mini-globe (drawn once per clip). */ hud?: HudLook; globe?: OffscreenCanvas | null; /** The terrain's effective vertical exaggeration in the frame (none: no 3D terrain). */ exaggeration?: number; /** The relief recipe's three pictures and their names, for the cartouche. */ recipe?: { pics: CanvasImageSource[]; labels: string[] } | null; /** The step card's room (ui/clip-layout.ts): the cards keep to the right of it in 16:9, above it as a sheet. */ room?: Room; /** The canvas holds the map (the export): each card's glass blurs it. */ blur?: boolean; /** The clean YouTube variant: the platform's captions over the clip's foot, its bottom 20% kept free (the data lane moves up). */ captions?: boolean; /** 1 - the big words' fade (9:16): the year counter steps back while they show. */ quiet?: number; /** The rows the clip's source line takes (ui/clip-source.ts), the same for the whole clip. */ sourceRows?: number; /** The clip's verified compact credits (ui/clip-source.ts compactFor), where its story turns them on. */ compact?: (credit: string) => string | undefined; /** The source as a menu footer */ bistro?: boolean }

import type { WarmInk } from '@orizont3d/data/text-marks';
import type { FrameSurface } from './clip-overlay/record-cards';
import type { ElementId } from '../core/step-elements';
export interface CardColors { sheet?: boolean; panel: string; border: string; text: string; secondary: string; accent: string; ui: string; mono: string; /** The titles' face. */ display?: string; /** The theme's muted text and its map background (ui/clip-theme.ts keeps the cards' colours AA over both). */ muted?: string; bg?: string; /** The theme's warm accent and its tint (`ui.accent-warm`, `ui.accent-warm-tint`), only when the theme names its own. */ warm?: WarmInk; /** The one ornament (a basil leaf, one line) on the title card and the cover, in this ink (ui/clip-overlay/bistro.ts bistroColors). */ ornament?: { ink: string } }

/** The theme's tokens, read once from the page. */
export function readCardColors(): CardColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d;
  return {
    panel: v('--surface-panel', 'rgba(4, 14, 20, 0.82)'), border: v('--border-default', '#15323d'), text: v('--text-primary', '#d2ffff'),
    secondary: v('--text-secondary', '#9fd3d6'), accent: v('--clip-accent', '') || v('--accent-primary', '#00f6ff'), ui: v('--font-ui', 'Inter, sans-serif'), mono: v('--font-mono', 'monospace'), display: v('--font-display', '') || v('--font-ui', 'Inter, sans-serif'),
    muted: v('--text-muted', '#6f9ea3'), bg: v('--bg', '') || v('--surface-map', '#040e14'),
    ...(v('--accent-warm-tint', '') ? { warm: { ink: v('--accent-warm', ''), tint: v('--accent-warm-tint', '') } } : {}),
  };
}

const T = {
  ro: { day: 'Ziua', source: 'Sursa', panelTitle: 'Reglaj', panelTime: 'ora', panelDate: 'data', panelTheme: 'tema', panelLayers: 'straturi', drawn: 'desenat de', note: 'notă', relief: 'relief', orientation: 'orientare', area: 'suprafață', population: 'populație', elevation: 'altitudine', scale: 'scară', north: 'nord', projection: 'proiecție', sources: 'surse', when: 'data și ora', place: 'loc', approx: 'la centru, aprox.' },
  en: { day: 'Day', source: 'Source', panelTitle: 'Tune', panelTime: 'time', panelDate: 'date', panelTheme: 'theme', panelLayers: 'layers', drawn: 'drawn by', note: 'note', relief: 'relief', orientation: 'orientation', area: 'area', population: 'population', elevation: 'elevation', scale: 'scale', north: 'north', projection: 'projection', sources: 'sources', when: 'date and time', place: 'place', approx: 'at center, approx.' },
};

/** The glass behind a card, as the app's panels have it (`backdrop-filter: blur`): a blurred copy of the frame under
 *  the card, so its text keeps its contrast over bright map areas and a map label behind it is gone (as strong
 *  as the card's body size, 16 px at 1080p). Only where the canvas holds the map (the export; the Play preview draws
 *  over the live map and cannot read it) and where the browser can filter. */
export function blurUnder(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, px: number, radius = 0) {
  const canvas = (g as CanvasRenderingContext2D).canvas as CanvasImageSource | undefined;
  if (!canvas || !('filter' in g) || px <= 0 || r.w <= 0 || r.h <= 0) return;
  const m = Math.ceil(px * 3);
  g.save();
  g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, radius); g.clip();
  g.filter = `blur(${px}px)`;
  g.globalAlpha = 1;
  g.drawImage(canvas, r.x - m, r.y - m, r.w + 2 * m, r.h + 2 * m, r.x - m, r.y - m, r.w + 2 * m, r.h + 2 * m);
  g.restore();
}

export function drawCards(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, cards: Cards, vis: Record<CardKind | 'source', number>, c: CardColors, lang: Lang, frame?: FrameInfo) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k;
  const s = safeInsets(format, frame?.captions);
  const room = frame?.room;
  // Every card above the source row (the last line of the safe area), and above the step card's sheet.
  const foot = sourceRow(w, h, format, frame?.captions, frame?.sourceRows);
  const L = Math.max(s.left * w, room?.left ?? 0), R = w - s.right * w, Tp = s.top * h, B = Math.min(foot.above, room?.bottom ?? h);
  const pad = 1.8 * u;
  const font = (size: number, family: string, weight = 400) => `${weight} ${size}px ${family}`;
  let pen: typeof g = g;
  const box = (x: number, y: number, bw: number, bh: number, alpha: number) => {
    const g = pen;
    // The export: the map under the card blurred first (the glass), once the card is more than half in.
    if (frame?.blur && alpha > 0.5) blurUnder(g, { x, y, w: bw, h: bh }, 1.5 * u);
    g.globalAlpha = alpha;
    g.fillStyle = c.panel; g.fillRect(x, y, bw, bh);
    g.strokeStyle = c.border; g.lineWidth = Math.max(1, u * 0.1); g.strokeRect(x, y, bw, bh);
  };
  const width = (text: string, f: string) => { pen.font = f; return pen.measureText(text).width; };
  const p: Pen = { g, w, h, u, pad, L, R, Tp, B, bottom: B, foot, format, c, lang, cards, vis, frame, font, box, width };
  g.save();
  g.textBaseline = 'top';
  // each card by its name (core/step-elements.ts), on the frame or where Story's surface keeps it
  const part = (id: ElementId, draw: (p: Pen) => void) => {
    if (!frame?.surface) { draw(p); return; }
    frame.surface.draw(id, g, (on) => { on.save(); on.textBaseline = 'top'; const was = pen; pen = on; try { draw({ ...p, g: on }); } finally { pen = was; on.restore(); } });
  };
  if (frame?.hud) { const hud = frame.hud; part('miniGlobe', (q) => drawHud(q.g, w, h, hud, frame.globe ?? null, c, { L, R, Tp, B })); }
  part('title', drawTitle);
  part('sources', drawSource);
  part('number', drawNumber);
  part('compare', drawCompare);
  part('fact', drawFact);
  part('layersPanel', drawPanel);
  part('year', drawYear);
  part('hook', drawHook);
  part('hour', drawClock);
  part('credit', drawCredit);
  part('cartouche', drawCartouche);
  part('legendCard', drawLegend);
  part('stamp', drawStamp);
  part('conclusion', drawConclusion);
  g.restore();
}

/** Words onto lines no wider than `max` in the context's current font; a single word too wide keeps its own line. */
export function wrapWords(g: Pen['g'], text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const wd of text.split(' ')) { const next = line ? `${line} ${wd}` : wd; if (g.measureText(next).width > max && line) { lines.push(line); line = wd; } else line = next; }
  if (line) lines.push(line);
  return lines;
}

/** What every card is drawn with: the context, the frame's unit (1% of its height, scaled by format), the padding, the
 *  safe area (left, right, top, bottom), the line above which the lower-left cards stack, and the card helpers. */
interface Pen {
  g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D; w: number; h: number; u: number; pad: number;
  L: number; R: number; Tp: number; B: number; bottom: number; foot: ReturnType<typeof sourceRow>;
  format: Format; c: CardColors; lang: Lang; cards: Cards; vis: Record<CardKind | 'source', number>; frame?: FrameInfo;
  font: (size: number, family: string, weight?: number) => string;
  box: (x: number, y: number, bw: number, bh: number, alpha: number) => void;
  width: (text: string, f: string) => number;
}

/** Every word on the clip in sentence case, no capitals for show;
 *  the clip sets it per frame (ui/clip-overlay.ts). Off: the cards' small labels in capitals as before. */
let sentence = false;
export const setSentenceCase = (on: boolean) => { sentence = on; };
const up = (t: string) => (sentence ? t : t.toUpperCase());

// Title, top left.
function drawTitle(p: Pen) {
  const { g, u, pad, L, R, Tp, format, c, lang, cards, vis, frame, font, box, width } = p;
  if (vis.title > 0) {
    const tag = sentence ? '#30DayMapChallenge' : '#30DAYMAPCHALLENGE';
    // a story outside the challenge has no theme of the day: the line says only what the story has
    const theme = cards.title.challenge, day = cards.title.day > 0 ? `${up(T[lang].day)} ${cards.title.day}` : '';
    const eyebrow = [theme || day ? tag : '', day, theme ? up(theme) : ''].filter(Boolean).join(' · ');
    // On a tall phone frame (TikTok) the title is the hook of the first second: much bigger.
    const big = format === '9x16' ? 1.9 : 1;
    const fE = font(1.5 * u * (big > 1 ? 1.3 : 1), c.mono, 600), fT = font(4.4 * u * big, c.display ?? c.ui, 600), fP = font(1.6 * u * (big > 1 ? 1.3 : 1), c.mono);
    // The title wraps onto more lines rather than being squeezed when it is wider than the frame. The basil leaf in
    // the box's top right corner, the text kept clear of it (ui/clip-overlay/bistro.ts)
    const orn = c.ornament ? basilSize(p.w, p.h) : 0, ornGap = orn ? 0.6 * pad : 0;
    const maxText = R - L - 2 * pad - (orn ? orn + ornGap : 0);
    g.font = fT;
    const lines = wrapWords(g, cards.title.title, maxText);
    const lineH = 5.4 * u * big;
    const bw = Math.min(R - L, Math.max(width(eyebrow, fE), ...lines.map((l) => width(l, fT)), width(cards.title.place, fP)) + 2 * pad + (orn ? orn + ornGap : 0));
    const bh = 1.5 * u * (big > 1 ? 1.3 : 1) + 0.8 * u + lineH * lines.length - 0.6 * u * big + 0.6 * u + 1.6 * u * (big > 1 ? 1.3 : 1) + 2 * pad;
    if (frame?.look?.titleStyle === 'bar') {
      // The bar title: no box, a vertical accent bar at the left of the text.
      g.globalAlpha = vis.title; g.fillStyle = c.accent; g.fillRect(L, Tp, Math.max(2, frame.look.titleBar * u), bh);
    } else {
      // The print look: a hard shadow offset down and right, in the text's colour, under the box.
      if (frame?.look?.titleStyle === 'print') { g.globalAlpha = vis.title; g.fillStyle = c.text; g.fillRect(L + 0.7 * u, Tp + 0.7 * u, bw, bh); }
      box(L, Tp, bw, bh, vis.title);
    }
    if (c.ornament) drawBasil(g, L + bw - pad - orn, Tp + 0.8 * pad, orn, c.ornament.ink);   // the box has set the alpha
    let y = Tp + pad;
    g.fillStyle = c.accent; g.font = fE; g.fillText(eyebrow, L + pad, y); y += 2.3 * u * (big > 1 ? 1.3 : 1);
    g.fillStyle = c.text; g.font = fT;
    for (const l of lines) { g.fillText(l, L + pad, y, maxText); y += lineH; }
    g.fillStyle = c.secondary; g.font = fP; g.fillText(cards.title.place, L + pad, y);
  }
}

// The source line, always: right-aligned at the bottom right of the safe area, its last line (in
// every format and variant, above the platform's captions and buttons; ui/clip-layout.ts sourceRow).: a line
// that names several datasets wraps between them onto the rows the clip keeps for it, the box as tall as its rows.
function drawSource(p: Pen) {
  const { g, u, c, lang, cards, vis, font, box, width, foot } = p;
  if (!cards.source) return;
  const bis = !!p.frame?.bistro, fS = bis ? BISTRO_SOURCE_FONT(foot.size) : font(foot.size, c.mono);
  const R = foot.R - (p.frame?.brandW ?? 0);
  const max = sourceCenter ? Math.min(R - foot.L, (foot.R - foot.L) * sourceCenterShare) - 2.4 * u : R - foot.L - 2.4 * u; // 18:52: centered, at most half the frame
  // Shortened to two rows where it can be, every source's name kept (clip-layout.ts fitSourceLine)
  const text = fitSourceLine(T[lang].source, cards.source, max, (t) => width(t, fS), 2, p.frame?.compact);
  const all = sourceRows(text, max, (t) => width(t, fS));
  // More than the rows kept: the last one carries the rest, drawn narrower (as the single row always was).
  const rows = all.length > foot.rows ? [...all.slice(0, foot.rows - 1), all.slice(foot.rows - 1).join(' ')] : all;
  const bw = Math.min(R - foot.L, Math.max(...rows.map((r) => width(r, fS))) + 2.4 * u), x = sourceCenter ? (sourceClearLogo ? Math.min((foot.L + foot.R) / 2 - bw / 2, R - bw) : (foot.L + foot.R) / 2 - bw / 2) : R - bw;
  const bh = foot.size + 1 * u + (rows.length - 1) * foot.lh, y = foot.B - bh;
  if (bis) { g.globalAlpha = vis.source; drawBistroSourceRule(g, x, y - 0.3 * u, bw, foot.size, vis.source); } else box(x, y, bw, bh, vis.source);
  g.fillStyle = bis ? BISTRO_SOFT : c.secondary; g.font = fS;
  // A row wider than the box (the last one, which carries the rest) starts at the box's padding and is drawn
  // narrower (maxWidth), never centered out of it
  rows.forEach((r, i) => g.fillText(r, sourceCenter ? x + Math.max(1.2 * u, (bw - width(r, fS)) / 2) : x + 1.2 * u, y + 0.5 * u + i * foot.lh, bw - 2.4 * u)); // each row centered when the row is
}

// The number and the comparison share the lower left (one at a time in the clip).
function drawNumber(p: Pen) {
  const { g, u, pad, L, bottom, c, cards, vis, frame, font, box, width } = p;
  if (vis.number > 0 && cards.number) {
    const look = frame?.look;
    const fN = font(8 * u, c.mono, 600), fL = font(2.2 * u, c.ui);
    // The number counts up to its value in its own format (the box is sized on the final value, so it holds still).
    const k = look?.countUp && frame?.numberAge !== undefined ? frame.numberAge / look.countUp : 1;
    const shown = countUpText(cards.number.value, k);
    const series = cards.fact?.series && cards.fact.series.kind !== 'categories' ? cards.fact.series : null;
    const sparkH = look?.sparkHeight && series ? look.sparkHeight * u : 0;
    const bar = look?.accentBar ? 0.7 * u : 0;
    const bw = Math.max(width(cards.number.value, fN), width(cards.number.label, fL)) + 2 * pad + bar, bh = 8 * u + 0.4 * u + 2.6 * u + 2 * pad + (sparkH ? sparkH + 1 * u : 0);
    box(L, bottom - bh, bw, bh, vis.number);
    const x0 = L + pad + bar;
    if (bar) { g.fillStyle = c.accent; g.fillRect(L, bottom - bh, bar, bh); }
    g.fillStyle = c.accent; g.font = fN; g.fillText(shown, x0, bottom - bh + pad);
    g.fillStyle = c.secondary; g.font = fL; g.fillText(cards.number.label, x0, bottom - bh + pad + 8.4 * u);
    if (sparkH && series) {
      const sx = x0, sy = bottom - pad - sparkH, sw = bw - 2 * pad - bar;
      g.strokeStyle = c.accent; g.lineWidth = Math.max(1, u * 0.22); g.lineJoin = 'round'; g.lineCap = 'round';
      for (const run of sparkRuns(series.values, sw, sparkH)) {
        g.beginPath();
        run.forEach(([px, py], i) => (i ? g.lineTo(sx + px, sy + py) : g.moveTo(sx + px, sy + py)));
        g.stroke();
      }
    }
  }
}


function drawCompare(p: Pen) {
  const { g, u, pad, L, bottom, c, cards, vis, font, box, width } = p;
  if (vis.compare > 0 && cards.compare) {
    const cmp = cards.compare;
    const fE = font(1.5 * u, c.mono, 600), fV = font(4.6 * u, c.mono, 600), fP = font(1.8 * u, c.ui), fSrc = font(1.3 * u, c.mono);
    const col = (x: typeof cmp.a) => Math.max(width(x.value, fV), width(x.place, fP), x.source ? width(x.source, fSrc) : 0);
    const gap = 3 * u;
    const bw = col(cmp.a) + gap + col(cmp.b) + 2 * pad;
    const bh = 1.5 * u + 0.8 * u + 4.8 * u + 2 * u + (cmp.a.source || cmp.b.source ? 1.7 * u : 0) + 2 * pad;
    box(L, bottom - bh, bw, bh, vis.compare);
    let y = bottom - bh + pad;
    g.fillStyle = c.accent; g.font = fE; g.fillText(up(cmp.label), L + pad, y); y += 2.3 * u;
    [cmp.a, cmp.b].forEach((x, i) => {
      const xx = L + pad + (i ? col(cmp.a) + gap : 0);
      g.fillStyle = i ? c.text : c.accent; g.font = fV; g.fillText(x.value, xx, y);
      g.fillStyle = c.secondary; g.font = fP; g.fillText(x.place, xx, y + 4.9 * u);
      if (x.source) { g.font = fSrc; g.fillText(x.source, xx, y + 7 * u); }
    });
  }
}

// The fact, lower right in 16:9, above the number elsewhere.
function drawFact(p: Pen) {
  const { g, u, pad, L, R, bottom, format, c, cards, vis, font, box } = p;
  if (vis.fact > 0 && cards.fact) {
    const fF = font(2.2 * u, c.ui);
    const maxW = format === '16x9' ? Math.min((R - L) * 0.34, 46 * u) : R - L;
    g.font = fF;
    const lines = wrapWords(g, cards.fact.text, maxW - 2 * pad);
    const bh = lines.length * 2.9 * u + 2 * pad;
    const x = format === '16x9' ? R - maxW : L;
    box(x, bottom - bh, maxW, bh, vis.fact);
    g.fillStyle = c.text;
    lines.forEach((ln, i) => g.fillText(ln, x + pad, bottom - bh + pad + i * 2.9 * u));
  }
}

// The tune panel left in the frame (N13, after the dev panels left in published city clips): the clip's levers in
// mono, the time of day as a slider whose knob the clock drags, with a cursor on it while the clock moves. Right
// side, under the timecode; it says "this is a tool", not only a film.
function drawPanel(p: Pen) {
  const { g, u, pad, L, R, Tp, format, c, lang, cards, vis, frame, font, box, width } = p;
  if (vis.panel > 0 && cards.panel) {
    const fK = font(1.35 * u, c.mono), fV = font(1.35 * u, c.mono, 600), fE = font(1.2 * u, c.mono, 600);
    const hhmm = frame?.clock?.slice(11, 16) ?? '--:--';
    const rows: [string, string][] = [[T[lang].panelDate, frame?.clock?.slice(0, 10) ?? '-'], [T[lang].panelTheme, cards.panel.theme], [T[lang].panelLayers, cards.panel.layers.join(', ')]];
    const bw = Math.min((R - L) * (format === '16x9' ? 0.3 : 0.9), Math.max(30 * u, ...rows.map(([k, v]) => width(k, fK) + 1.5 * u + width(v, fV))) + 2 * pad);
    const rowH = 2.3 * u;
    const bh = 2.2 * u + 3.4 * u + rows.length * rowH + 2 * pad;
    const x = R - bw, y0 = Tp + 3.6 * u + (vis.clock > 0 && frame?.clock ? ((frame.look?.clockSize ?? 8) * u) * 1.28 + 0.6 * u + 2 * pad + 1 * u : 0);
    box(x, y0, bw, bh, vis.panel);
    g.globalAlpha = vis.panel;
    let y = y0 + pad;
    g.fillStyle = c.accent; g.font = fE; g.fillText(up(T[lang].panelTitle), x + pad, y); y += 2.2 * u;
    // The time-of-day slider: track, knob at the hour, the value at the right.
    const valueW = width('00:00', fV);
    const trackX = x + pad + width(T[lang].panelTime, fK) + 1.5 * u, trackW = bw - 2 * pad - (trackX - x - pad) - valueW - 1.2 * u;
    g.fillStyle = c.secondary; g.font = fK; g.fillText(T[lang].panelTime, x + pad, y + 0.4 * u);
    const hours = frame?.clock ? Number(hhmm.slice(0, 2)) + Number(hhmm.slice(3, 5)) / 60 : 12;
    const kx = trackX + (trackW * Math.min(24, Math.max(0, hours))) / 24, ky = y + 1.1 * u;
    g.strokeStyle = c.border; g.lineWidth = Math.max(1, u * 0.18); g.beginPath(); g.moveTo(trackX, ky); g.lineTo(trackX + trackW, ky); g.stroke();
    g.strokeStyle = c.accent; g.beginPath(); g.moveTo(trackX, ky); g.lineTo(kx, ky); g.stroke();
    g.fillStyle = c.accent; g.beginPath(); g.arc(kx, ky, 0.7 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = c.text; g.font = fV; g.fillText(hhmm, x + bw - pad - valueW, y + 0.4 * u);
    if (frame?.moving) {
      // A cursor on the knob: the hand that drags the hour.
      const cx = kx + 0.4 * u, cy = ky + 0.3 * u, sz = 1.6 * u;
      g.fillStyle = '#ffffff'; g.strokeStyle = '#000000'; g.lineWidth = Math.max(1, u * 0.12);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy + sz); g.lineTo(cx + sz * 0.28, cy + sz * 0.75); g.lineTo(cx + sz * 0.62, cy + sz * 0.62); g.closePath(); g.fill(); g.stroke();
    }
    y += 3.4 * u;
    for (const [k, v] of rows) {
      g.fillStyle = c.secondary; g.font = fK; g.fillText(k, x + pad, y);
      g.fillStyle = c.text; g.font = fV; g.fillText(v, x + pad + width(k, fK) + 1.5 * u, y, bw - 2 * pad - width(k, fK) - 1.5 * u);
      y += rowH;
    }
  }
}

// The year counter of a reveal (M3): big, top centre, with the module's label under it; always on while a year runs.
function drawYear(p: Pen) {
  const { g, u, pad, L, R, Tp, c, frame, font, box, width } = p;
  if (frame?.year && frame.year.size > 0) {
    const size = frame.year.size * u;
    // An epoch's range is longer than a year: drawn smaller, its note as large as a year's label.
    const big = frame.year.text ? size * 0.62 : size;
    const fY = font(big, c.mono, 700), fL = font(size * 0.22, c.ui);
    const text = frame.year.text ?? String(Math.floor(frame.year.value));
    const bw = Math.max(width(text, fY), width(frame.year.label, fL)) + 2 * pad, bh = big + size * 0.22 + 0.4 * u + 2 * pad;
    // Under the chapter title when one shows (its slot is fixed, top center)
    const x = (L + R) / 2 - bw / 2, y = Math.max(Tp, legendTopNow());
    const q = frame.quiet ?? 1;
    if (q <= 0) return;
    box(x, y, bw, bh, 0.9 * q);
    g.globalAlpha = q; g.textAlign = 'center';
    g.fillStyle = c.text; g.font = fY; g.fillText(text, (L + R) / 2, y + pad);
    g.fillStyle = c.secondary; g.font = fL; g.fillText(frame.year.label, (L + R) / 2, y + pad + big + 0.4 * u);
    g.textAlign = 'left';
  }
}

// The hook (E13): one big line in the middle of the frame for the first seconds; a second line outlined.
function drawHook(p: Pen) {
  const { g, u, L, R, Tp, B, c, cards, vis, frame, font } = p;
  if (vis.hook > 0 && cards.hook) {
    const look = frame?.look;
    const size = (look?.hookSize ?? 6) * u;
    const fH = font(size, c.display ?? c.ui, 700);
    g.font = fH;
    const maxW = (R - L) * 0.86;
    const lines = wrapWords(g, cards.hook, maxW);
    const shown = lines.slice(0, 3);
    const lineH = size * 1.15;
    const y0 = (Tp + B) / 2 - (shown.length * lineH) / 2;
    g.globalAlpha = vis.hook;
    g.textAlign = 'center';
    shown.forEach((ln, i) => {
      const y = y0 + i * lineH;
      g.lineWidth = Math.max(2, size * 0.08); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineJoin = 'round';
      g.strokeText(ln, (L + R) / 2, y);
      if (i === 1 && look?.hookOutline) { g.lineWidth = Math.max(1.5, size * 0.05); g.strokeStyle = c.text; g.strokeText(ln, (L + R) / 2, y); }
      else { g.fillStyle = c.text; g.fillText(ln, (L + R) / 2, y); }
    });
    g.textAlign = 'left';
  }
}

// The big clock (E3): the hour of the clip, large, with its date; top right under the timecode (the panel moves down
// when both are on).
function drawClock(p: Pen) {
  const { g, u, pad, R, Tp, c, cards, vis, frame, font, box, width } = p;
  if (vis.clock > 0 && frame?.clock) {
    const look = frame.look;
    const size = (look?.clockSize ?? 8) * u;
    const fC = font(size, c.mono, 600), fD = font(size * 0.28, c.mono);
    const hhmm = frame.clock.slice(11, 16), date = frame.clock.slice(0, 10);
    const bw = Math.max(width(hhmm, fC), width(date, fD)) + 2 * pad;
    const bh = size + (look?.clockDate !== false ? size * 0.28 + 0.6 * u : 0) + 2 * pad;
    const x = R - bw, y = Tp + 3.6 * u + (vis.panel > 0 && cards.panel ? 0 : 0);
    box(x, y, bw, bh, vis.clock);
    g.globalAlpha = vis.clock;
    g.fillStyle = c.text; g.font = fC; g.fillText(hhmm, x + pad, y + pad);
    if (look?.clockDate !== false) { g.fillStyle = c.secondary; g.font = fD; g.fillText(date, x + pad, y + pad + size + 0.6 * u); }
  }
}

// The two-line credit of the first seconds (E10): every source with its licence, larger than the standing band.
function drawCredit(p: Pen) {
  const { g, u, pad, L, R, bottom, c, cards, vis, font, box, width } = p;
  if (vis.credit > 0 && cards.sources.length) {
    const fA = font(1.9 * u, c.mono, 600), fB = font(1.6 * u, c.mono);
    const a = cards.sources.map((x) => x.source).join(' · ');
    const b = cards.sources.map((x) => `${x.layer}: ${x.license}${x.tier ? ` [${x.tier}]` : ''}, ${x.extracted}`).join(' · ');
    const bw = Math.min(R - L, Math.max(width(a, fA), width(b, fB)) + 2 * pad), bh = 1.9 * u + 0.7 * u + 1.6 * u + 2 * pad;
    const y = bottom - bh - (cards.source ? 0 : 0);
    box(L, y, bw, bh, vis.credit);
    g.globalAlpha = vis.credit;
    g.fillStyle = c.text; g.font = fA; g.fillText(a, L + pad, y + pad, bw - 2 * pad);
    g.fillStyle = c.secondary; g.font = fB; g.fillText(b, L + pad, y + pad + 2.6 * u, bw - 2 * pad);
  }
}

// The cartouche: a technical-drawing title block with ruled cells: title, place,
// date and time, drawn by, scale (a bar, at the frame's centre), north (an arrow turned by the bearing), projection,
// sources. Bottom right by default; on a tall frame it takes the safe width.
/** The main layer's legend on the right edge, vertically centred: the layer's name, then each swatch (a square,
 *  a line, a dashed line or a dot) with its label, units and all. */
function drawLegend(p: Pen) {
  const { g, u, pad, R, h, c, cards, vis, frame, font, box, width } = p;
  const lg = cards.legend;
  if (!(vis.legend > 0) || !lg) return;
  const fT = font(1.3 * u, c.mono, 600), fL = font(1.5 * u, c.ui), row = 2.4 * u, sw = 1.6 * u;
  const bw = Math.min(28 * u, Math.max(width(up(lg.title), fT), ...lg.items.map((i) => width(i.label, fL) + sw + 1.2 * u)) + 2 * pad);
  const bh = 2 * pad + 2.2 * u + lg.items.length * row;
  // Beside a bottom sheet (or under the top card) the legend stands on the right above the source band (and the 4:5
  // weather card), not in the middle of the frame.
  const x = R - bw, y0 = frame?.room?.sheet ? (frame.room.right ?? p.bottom) - bh : (h - bh) / 2;
  box(x, y0, bw, bh, vis.legend);
  g.fillStyle = c.secondary; g.font = fT; g.fillText(up(lg.title), x + pad, y0 + pad, bw - 2 * pad);
  lg.items.forEach((it, i) => {
    const y = y0 + pad + 2.2 * u + i * row, cy = y + row / 2 - 0.3 * u;
    g.fillStyle = it.color; g.strokeStyle = it.color; g.lineWidth = Math.max(1, 0.35 * u);
    if (it.kind === 'line' || it.kind === 'dashed' || it.kind === 'dotted') { const cap = g.lineCap; if (it.kind === 'dotted') g.lineCap = 'round'; g.setLineDash(it.kind === 'dashed' ? [0.5 * u, 0.4 * u] : it.kind === 'dotted' ? [0.01, 0.45 * u] : []); g.beginPath(); g.moveTo(x + pad, cy); g.lineTo(x + pad + sw, cy); g.stroke(); g.setLineDash([]); g.lineCap = cap; }
    else if (it.kind === 'point' && it.rings?.length) {
      // The swatch as the map draws the point: its rings (glow, halo, core) from the layers' live paint.
      const a = g.globalAlpha, n = it.rings.length;
      it.rings.forEach((rg, k) => { g.globalAlpha = a * rg.opacity; g.fillStyle = rg.color; g.beginPath(); g.arc(x + pad + sw / 2, cy, (sw / 2) * (n === 1 ? 0.7 : 1 - (0.72 * k) / (n - 1)), 0, Math.PI * 2); g.fill(); });
      g.globalAlpha = a;
    }
    else if (it.kind === 'point') { g.beginPath(); g.arc(x + pad + sw / 2, cy, sw / 3, 0, Math.PI * 2); g.fill(); }
    else g.fillRect(x + pad, cy - sw / 2, sw, sw);
    g.fillStyle = c.text; g.font = fL; g.fillText(it.label, x + pad + sw + 1.2 * u, y, bw - 2 * pad - sw - 1.2 * u);
  });
  g.globalAlpha = 1;
}

function drawCartouche(p: Pen) {
  const { g, w, u, pad, L, R, Tp, B, bottom, format, c, lang, cards, vis, frame, font, width } = p;
  if (vis.cartouche > 0 && cards.cartouche) {
    const look = frame?.look;
    const ct = cards.cartouche;
    const alpha = (look?.cartoucheOpacity ?? 0.92) * vis.cartouche;
    const fK = font(1.15 * u, c.mono, 600), fV = font(1.5 * u, c.ui), fT = font(2.3 * u, c.display ?? c.ui, 600), fS = font(1.2 * u, c.mono);
    const cw = format === '16x9' ? Math.min(R - L, ((look?.cartoucheWidth ?? 28) / 100) * w) : R - L;
    const rowH = 3.3 * u, head = 4.6 * u;
    const rows: [string, string][] = [[T[lang].place, ct.place], [T[lang].when, frame?.clock ? `${frame.clock.slice(0, 10)}  ${frame.clock.slice(11, 16)}` : '-']];
    if (ct.drawnBy) rows.push([T[lang].drawn, ct.drawnBy]);
    // The place's card, each value with its source; what is missing is left out.
    for (const k of ['area', 'population', 'elevation'] as const) { const v = ct.facts?.[k]; if (v) rows.push([T[lang][k], v]); }
    rows.push([T[lang].projection, ct.projection]);
    for (const n of ct.notes ?? []) rows.push([T[lang].note, n]);
    // A 3D relief says its vertical exaggeration: a turned map says by how much north is turned.
    const ex = frame?.exaggeration;
    if (ex && Math.abs(ex - 1) >= 0.05) rows.push([T[lang].relief, lang === 'ro' ? `înălțimi exagerate x${ex.toFixed(1).replace('.', ',')}, nu la scară` : `heights exaggerated x${ex.toFixed(1)}, not to scale`]);
    const turn = frame?.cam ? Math.round(((frame.cam[3] % 360) + 540) % 360 - 180) : 0;
    if (Math.abs(turn) >= 1) rows.push([T[lang].orientation, lang === 'ro' ? `nordul rotit cu ${Math.abs(turn)} grade ${turn > 0 ? 'spre stânga' : 'spre dreapta'}` : `north turned ${Math.abs(turn)} degrees ${turn > 0 ? 'to the left' : 'to the right'}`]);
    const srcLines = look?.cartoucheSources !== false ? cards.sources.map((x) => `${x.source} (${x.license}${x.tier ? `, ${x.tier}` : ''})`) : [];
    const instruments = (look?.cartoucheScale !== false || look?.cartoucheNorth !== false) && frame?.cam ? 1 : 0;
    // The relief recipe as three small pictures (heights, + colour, + hillshade) under the instruments.
    const rc = frame?.recipe && frame.recipe.pics.length === 3 ? frame.recipe : null;
    const thumb = rc ? (cw - 4 * pad) / 3 : 0, recipeH = rc ? thumb + 3 * u : 0;
    const bh = head + rows.length * rowH + (instruments ? 4.2 * u : 0) + recipeH + (srcLines.length ? 1.6 * u + srcLines.length * 1.7 * u + 0.8 * u : 0);
    const pos = look?.cartouchePosition ?? 'bottom-right';
    const x = pos === 'bottom-left' ? L : R - cw;
    const y0 = pos === 'top-right' ? Tp + 3.6 * u : (pos === 'bottom-left' ? bottom : B) - bh;
    g.globalAlpha = alpha;
    g.fillStyle = c.panel; g.fillRect(x, y0, cw, bh);
    g.strokeStyle = c.text; g.lineWidth = Math.max(1, u * 0.12); g.strokeRect(x, y0, cw, bh);
    g.lineWidth = Math.max(1, u * 0.06);
    // The head: the title (the print look: white on a black band).
    let y = y0;
    const band = look?.titleStyle === 'print';
    if (band) { g.fillStyle = c.text; g.fillRect(x, y0, cw, head); }
    g.fillStyle = band ? c.panel : c.text; g.font = fT; g.fillText(ct.title, x + pad, y + 1.1 * u, cw - 2 * pad);
    y += head; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cw, y); g.stroke();
    // The ruled rows: key cell, value cell.
    const keyW = Math.max(...rows.map(([k]) => width(up(k), fK))) + 2 * pad;
    for (const [k, v] of rows) {
      g.fillStyle = c.secondary; g.font = fK; g.fillText(up(k), x + pad, y + 1 * u);
      g.fillStyle = c.text; g.font = fV; g.fillText(v, x + keyW + pad, y + 0.85 * u, cw - keyW - 2 * pad);
      y += rowH; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cw, y); g.stroke();
    }
    g.beginPath(); g.moveTo(x + keyW, y0 + head); g.lineTo(x + keyW, y); g.stroke();
    // The instruments: a scale bar read at the frame's centre, and the north arrow turned by the bearing.
    if (instruments && frame?.cam) {
      const [, lat, zoom, bearing, pitch] = frame.cam;
      const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
      const target = (cw - keyW - 2 * pad) * 0.5 * mpp;
      const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
      const barPx = nice / mpp;
      const cy = y + 2.1 * u;
      // No bar on a tilted view: the scale changes across the frame (the course audit, G3).
      if (look?.cartoucheScale !== false && scaleHolds(pitch ?? 0)) {
        g.fillStyle = c.secondary; g.font = fK; g.fillText(up(T[lang].scale), x + pad, y + 0.7 * u);
        const bx = x + keyW + pad;
        g.strokeStyle = c.text; g.lineWidth = Math.max(1, u * 0.14);
        g.beginPath(); g.moveTo(bx, cy); g.lineTo(bx + barPx, cy); g.moveTo(bx, cy - 0.6 * u); g.lineTo(bx, cy + 0.6 * u); g.moveTo(bx + barPx, cy - 0.6 * u); g.lineTo(bx + barPx, cy + 0.6 * u); g.stroke();
        g.fillStyle = c.text; g.font = fS; g.fillText(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, bx + barPx + 0.8 * u, cy - 0.7 * u);
        g.fillStyle = c.secondary; g.font = font(0.95 * u, c.mono); g.fillText(T[lang].approx, bx, cy + 0.9 * u);
      }
      if (look?.cartoucheNorth !== false) {
        const nx = x + cw - pad - 1.8 * u, ny = cy, r = 1.6 * u;
        g.save(); g.translate(nx, ny); g.rotate((-bearing * Math.PI) / 180);
        g.strokeStyle = c.text; g.lineWidth = Math.max(1, u * 0.1); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
        g.fillStyle = c.accent; g.beginPath(); g.moveTo(0, -r * 0.95); g.lineTo(-r * 0.3, r * 0.25); g.lineTo(0, 0); g.lineTo(r * 0.3, r * 0.25); g.closePath(); g.fill();
        g.fillStyle = c.text; g.font = font(1 * u, c.mono, 600); g.textAlign = 'center'; g.fillText('N', 0, -r - 1.3 * u); g.textAlign = 'left';
        g.restore();
      }
      y += 4.2 * u; g.strokeStyle = c.text; g.lineWidth = Math.max(1, u * 0.06); g.beginPath(); g.moveTo(x, y); g.lineTo(x + cw, y); g.stroke();
    }
    if (rc) {
      rc.pics.forEach((pic, i) => {
        const tx = x + pad + i * (thumb + pad);
        g.drawImage(pic, tx, y + 0.8 * u, thumb, thumb);
        g.fillStyle = c.secondary; g.font = fS; g.fillText(rc.labels[i], tx, y + 1.2 * u + thumb, thumb);
      });
      y += recipeH; g.strokeStyle = c.text; g.lineWidth = Math.max(1, u * 0.06); g.beginPath(); g.moveTo(x, y); g.lineTo(x + cw, y); g.stroke();
    }
    if (srcLines.length) {
      g.fillStyle = c.secondary; g.font = fK; g.fillText(up(T[lang].sources), x + pad, y + 0.5 * u);
      g.fillStyle = c.text; g.font = fS;
      srcLines.forEach((ln, i) => g.fillText(ln, x + pad, y + 1.9 * u + i * 1.7 * u, cw - 2 * pad));
    }
  }
}


/** The timecode in the top-right corner of a clip frame (N4): mono, small, on a thin panel, inside the safe zone. */
/** Finish F3: the date, hour and place stamped on a slip of paper (mono, ink on paper, a soft shadow, a slight tilt),
 *  bottom-left in the first seconds; the same text is the step's own (nothing only in the picture). */
function drawStamp(p: Pen) {
  const { g, u, L, cards, vis, font, width } = p;
  if (!(vis.stamp > 0) || !cards.stamp) return;
  const size = 1.9 * u, padX = 1.2 * u, padY = 0.8 * u;
  const f = font(size, p.c.mono, 600);
  const tw = width(cards.stamp, f), bw = tw + 2 * padX, bh = size + 2 * padY;
  const x = L, y = p.bottom - bh - 2.5 * u;
  g.save();
  g.globalAlpha = vis.stamp;
  g.translate(x + bw / 2, y + bh / 2); g.rotate(-0.025); g.translate(-bw / 2, -bh / 2);
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 1.2 * u; g.shadowOffsetY = 0.3 * u;
  g.fillStyle = '#f2ede1'; g.fillRect(0, 0, bw, bh);
  g.shadowColor = 'transparent';
  g.strokeStyle = '#8a7f6a'; g.lineWidth = Math.max(1, 0.12 * u); g.strokeRect(0.4 * u, 0.4 * u, bw - 0.8 * u, bh - 0.8 * u);
  g.font = f; g.fillStyle = '#1f1d1a'; g.fillText(cards.stamp, padX, padY);
  g.restore();
}

/** Finish F3: the story's conclusion on a band at the end, its source small under it (the source line is the same
 *  as the step's; tiers and licences stay in the cartouche). */
function drawConclusion(p: Pen) {
  const { g, u, L, R, cards, vis, font, c } = p;
  if (!(vis.conclusion > 0) || !cards.conclusion) return;
  const size = 3 * u, small = 1.5 * u, pad = 1.4 * u, max = R - L - 2 * pad;
  g.save();
  g.globalAlpha = vis.conclusion;
  g.font = font(size, c.display ?? c.ui, 600);
  const lines = wrapWords(g, cards.conclusion.text, max);
  const bh = lines.length * size * 1.2 + pad * 2 + (cards.conclusion.source ? small * 1.6 : 0);
  const y = p.bottom - bh - 1.5 * u;
  g.fillStyle = c.panel; g.globalAlpha = 0.92 * vis.conclusion; g.fillRect(L, y, R - L, bh);
  g.fillStyle = c.accent; g.globalAlpha = vis.conclusion; g.fillRect(L, y, 0.5 * u, bh);
  g.fillStyle = c.text;
  lines.forEach((ln, i) => g.fillText(ln, L + pad, y + pad + i * size * 1.2));
  if (cards.conclusion.source) { g.font = font(small, c.mono, 400); g.fillStyle = c.secondary; g.fillText(cards.conclusion.source, L + pad, y + pad + lines.length * size * 1.2 + 0.3 * u, max); }
  g.restore();
}

/** The timecode's text size (ui/clip-layout.ts, where the top card's zone reads it). */
export { timecodeSize };

export function drawTimecode(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, text: string, c: CardColors, alpha = 1) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k;
  const s = safeInsets(format);
  const size = timecodeSize(w, h, format), pad = 0.8 * u;
  g.save();
  g.textBaseline = 'top';
  g.font = `500 ${size}px ${c.mono}`;
  const tw = g.measureText(text).width;
  const x = w - s.right * w - tw - 2 * pad, y = s.top * h;
  g.globalAlpha = 0.85 * alpha;
  g.fillStyle = c.panel; g.fillRect(x, y, tw + 2 * pad, size + 2 * pad);
  g.globalAlpha = alpha;
  g.fillStyle = c.text; g.fillText(text, x + pad, y + pad);
  g.restore();
}

/** The burned subtitle of the 16:9 clip (the clips play muted): the cue's one or two lines centred above the
 *  source row, each on its own dark band (the broadcast look, readable on any map). */
export function drawSubtitle(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, text: string, c: CardColors) {
  const u = h / 100;
  const size = 3.1 * u, pad = 0.7 * u, lineH = size + 2 * pad;
  const lines = text.split('\n');
  g.save();
  g.textBaseline = 'top'; g.textAlign = 'center';
  g.font = `500 ${size}px ${c.ui}`;
  let y = sourceRow(w, h, format).above - lineH * lines.length;
  for (const ln of lines) {
    const tw = g.measureText(ln).width;
    g.fillStyle = 'rgba(0, 0, 0, 0.78)'; g.fillRect(w / 2 - tw / 2 - 1.4 * pad, y, tw + 2.8 * pad, lineH);
    g.fillStyle = '#ffffff'; g.fillText(ln, w / 2, y + pad);
    y += lineH;
  }
  g.restore();
}

/** The travel chip of a drive clip (F18): street, neighbourhood, speed, height, centred at the top of the frame. */
export function drawTravelChip(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, text: string, c: CardColors) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k;
  const s = safeInsets(format);
  const size = 1.9 * u, pad = 0.9 * u;
  g.save();
  g.textBaseline = 'top';
  g.font = `500 ${size}px ${c.mono}`;
  let line = text;
  const room = w * (1 - s.left - s.right) - 2 * pad;
  while (line.length > 4 && g.measureText(line).width > room) line = `${line.slice(0, -2)}…`;
  const tw = g.measureText(line).width;
  const x = (w - tw) / 2 - pad, y = s.top * h + 6 * u;
  g.globalAlpha = 0.85;
  g.fillStyle = c.panel;
  g.beginPath(); g.roundRect(x, y, tw + 2 * pad, size + 2 * pad, (size + 2 * pad) / 2); g.fill();
  g.globalAlpha = 1;
  g.fillStyle = c.text; g.fillText(line, x + pad, y + pad);
  g.restore();
}

/** The clip's minimap (F19): a round inset, north up, the recorded track around the vehicle (`span` metres from the
 *  centre to the rim) and the vehicle's arrow; the track only, no base map (the clip cannot render a second map). */
export function drawMiniTrack(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, track: { x: number; y: number }[], at: { x: number; y: number; heading: number }, span: number, c: CardColors) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k;
  const s = safeInsets(format);
  const r = 9 * u, cx = w - s.right * w - r - u, cy = sourceRow(w, h, format).above - r - u;
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
  g.globalAlpha = 0.85; g.fillStyle = c.panel; g.fill();
  g.globalAlpha = 1; g.clip();
  const px = (p: { x: number; y: number }) => [cx + ((p.x - at.x) / span) * r, cy - ((p.y - at.y) / span) * r] as const;
  g.strokeStyle = c.text; g.globalAlpha = 0.7; g.lineWidth = Math.max(1.5, 0.25 * u); g.lineJoin = 'round';
  g.beginPath();
  track.forEach((p, i) => { const [x, y] = px(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.stroke();
  g.globalAlpha = 1;
  g.translate(cx, cy); g.rotate((at.heading * Math.PI) / 180);
  g.fillStyle = c.accent; g.beginPath(); g.moveTo(0, -1.4 * u); g.lineTo(0.9 * u, 1 * u); g.lineTo(0, 0.5 * u); g.lineTo(-0.9 * u, 1 * u); g.closePath(); g.fill();
  g.restore();
  g.save();
  g.font = `700 ${1.5 * u}px ${c.mono}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = c.text;
  g.fillText('N', cx, cy - r + 0.4 * u);
  g.restore();
}

/** The real weather card in a clip: under the timecode in the top-right corner (in 4:5 at the foot's right,
 *  ui/clip-layout.ts weatherAtFoot), the hour from the clip's clock, "no data" when the snapshot has nothing for it.
 *  `below` says whether the timecode is drawn above it. */
export function drawWeatherCard(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, lines: string[], c: CardColors, below: boolean, alpha = 1, foot = sourceRow(w, h, format).above) {
  const s = safeInsets(format);
  // Its place and size from ui/clip-layout.ts (the top card's zone starts under it; in 4:5 it stands on `foot`, the
  // source row's top).
  const { size, pad, lh, y, h: bh } = weatherBox(w, h, format, below, lines.length, foot);
  g.save();
  g.textBaseline = 'top';
  g.font = `500 ${size}px ${c.ui}`;
  const tw = Math.max(...lines.map((l) => g.measureText(l).width));
  const bw = tw + 2 * pad;
  const x = w - s.right * w - bw;
  g.globalAlpha = 0.85 * alpha;
  g.fillStyle = c.panel; g.fillRect(x, y, bw, bh);
  g.globalAlpha = alpha;
  lines.forEach((l, i) => { g.fillStyle = i === 0 ? c.text : c.secondary; g.fillText(l, x + pad, y + pad + i * lh); });
  g.restore();
}

/** Viewfinder corners (and a centre cross) on the frame's edges, the mini-globe in its corner inside the safe
 *  zone; under the cards. */
function drawHud(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, hud: HudLook, globe: OffscreenCanvas | null, c: CardColors, safe: { L: number; R: number; Tp: number; B: number }) {
  const short = Math.min(w, h);
  if (hud.viewfinder) {
    const arm = (short * hud.viewfinderSize) / 100, ins = (short * hud.viewfinderInset) / 100;
    g.save();
    g.strokeStyle = c.text; g.globalAlpha = 0.85; g.lineWidth = Math.max(1.5, short * 0.0028); g.lineCap = 'square';
    for (const [x, y, sx, sy] of [[ins, ins, 1, 1], [w - ins, ins, -1, 1], [w - ins, h - ins, -1, -1], [ins, h - ins, 1, -1]]) {
      g.beginPath(); g.moveTo(x + sx * arm, y); g.lineTo(x, y); g.lineTo(x, y + sy * arm); g.stroke();
    }
    if (hud.viewfinderCross) {
      const k = arm * 0.35;
      g.beginPath(); g.moveTo(w / 2 - k, h / 2); g.lineTo(w / 2 + k, h / 2); g.moveTo(w / 2, h / 2 - k); g.lineTo(w / 2, h / 2 + k); g.stroke();
    }
    g.restore();
  }
  if (hud.miniGlobe && globe) {
    const d = (h * hud.miniGlobeSize) / 100;
    const x = hud.miniGlobePosition === 'top-right' ? safe.R - d : safe.L;
    const y = hud.miniGlobePosition === 'bottom-left' ? safe.B - d : safe.Tp + (hud.miniGlobePosition === 'top-left' ? h * 0.2 : 0);
    g.save();
    g.globalAlpha = 1;
    g.drawImage(globe, x, y, d, d);
    g.beginPath(); g.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2);
    g.strokeStyle = c.accent; g.lineWidth = Math.max(1, d * 0.012); g.stroke();
    g.restore();
  }
}


/** The step's big words (9:16, ui/clip-layout.ts bigWordsFit): centred in the upper third, the key colour on a halo of
 *  the glass, `alpha` their fade. */
export function drawBigWords(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, fit: BigWordsFit, c: CardColors, alpha: number) {
  if (alpha <= 0) return;
  const { fill, halo } = bigWordColors(c);
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  g.textBaseline = 'top'; g.textAlign = 'center'; g.lineJoin = 'round';
  g.font = bigWordsFont(fit.size, c.display ?? c.ui);
  fit.lines.forEach((ln, i) => {
    const y = fit.y + i * fit.lh + (fit.lh - fit.size) / 2;
    g.lineWidth = fit.size * 0.16; g.strokeStyle = halo; g.strokeText(ln, fit.cx, y);
    g.fillStyle = fill; g.fillText(ln, fit.cx, y);
  });
  g.restore();
}
