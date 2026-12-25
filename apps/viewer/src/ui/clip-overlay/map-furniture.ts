// The furniture of a printed tourist map on the clip's overlay canvas: a cartouche with the zone's name, the zone's
// card under it (four lines at most), a compass rose, an alternating scale bar, a very light vignette and a paper
// grain. Every function is pure drawing from its arguments (no clock, no random, no DOM state), so Play and the
// export paint the same pixels. Nothing here is saturated: the ink is one warm dark, the ground cream; the only
// colors are the swatches the caller passes (the trails' marks).
import { safeInsets, type Format } from '../../core/series-cards';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export const FURNITURE = { ink: '#4a3f35', soft: '#6b6258', cream: '#fbf6ea', paper: '#f4efe4', rule: '#b8a68f' } as const;
export const SERIF_SC = '"Cormorant SC", "EB Garamond", Georgia, serif';
export const SERIF_ITALIC = 'Cormorant, "EB Garamond", Georgia, serif';
export const SANS = 'Inter, "Noto Sans", sans-serif';

// ---- the paper grain ---------------------------------------------------------------------------------------------

/** A deterministic hash of two integers and a seed, 0..1 (no Math.random anywhere in the furniture). */
export function hash2(x: number, y: number, seed = 21): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
  return (n >>> 0) / 4294967295;
}

/** A seamless paper-grain tile, RGBA: black or white at a small alpha, so the ground under it moves by at most
 *  `amount` (0.025 = 2.5 %). Half fine grain (per pixel), half soft fibers (value noise, period `size / 8`). */
export function paperGrainTile(size = 128, amount = 0.025, seed = 21): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4), cell = Math.max(2, Math.round(size / 8)), n = Math.round(size / cell);
  const lattice = (ix: number, iy: number) => hash2(((ix % n) + n) % n, ((iy % n) + n) % n, seed + 7);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
    const soft = (lattice(ix, iy) * (1 - tx) + lattice(ix + 1, iy) * tx) * (1 - ty) + (lattice(ix, iy + 1) * (1 - tx) + lattice(ix + 1, iy + 1) * tx) * ty;
    const v = (hash2(x, y, seed) - 0.5) + (soft - 0.5); // -1 .. 1
    const i = (y * size + x) * 4, c = v < 0 ? 0 : 255;
    out[i] = c; out[i + 1] = c; out[i + 2] = c; out[i + 3] = Math.round(Math.min(1, Math.abs(v)) * amount * 255);
  }
  return out;
}

const grainCache = new Map<string, CanvasImageSource>();
/** The grain over the whole frame, fixed to the screen like the paper of a print (it never moves with the camera, so
 *  it cannot shimmer). `amount` 0.02-0.03. Skipped silently where no canvas can be made (tests, workers without one). */
export function drawPaperGrain(g: Ctx, w: number, h: number, amount = 0.025, seed = 21) {
  const size = 128, key = `${size}|${amount}|${seed}`;
  let tile = grainCache.get(key);
  if (!tile) {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: size, height: size }) : null;
    const cg = c?.getContext('2d') as CanvasRenderingContext2D | null;
    if (!c || !cg) return;
    const im = cg.createImageData(size, size); im.data.set(paperGrainTile(size, amount, seed)); cg.putImageData(im, 0, 0);
    tile = c as CanvasImageSource; grainCache.set(key, tile);
  }
  const p = g.createPattern(tile, 'repeat');
  if (!p) return;
  g.save(); g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
}

/** A very light vignette: the frame's corners a touch warmer and darker (`strength` 0.08-0.14), the center untouched. */
export function drawVignette(g: Ctx, w: number, h: number, strength = 0.1) {
  const r = Math.hypot(w, h) / 2, gr = g.createRadialGradient(w / 2, h / 2, r * 0.62, w / 2, h / 2, r);
  gr.addColorStop(0, 'rgba(74,63,53,0)'); gr.addColorStop(1, `rgba(74,63,53,${strength})`);
  g.save(); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore();
}

// ---- letter-spaced text (the canvas's own letterSpacing is not everywhere; this is the same in every engine) -------

export type Measure = (s: string) => number;
/** The width of `text` set with `tracking` px between its letters (none after the last). */
export function spacedWidth(measure: Measure, text: string, tracking: number): number {
  const chars = [...text];
  return chars.reduce((a, c) => a + measure(c), 0) + Math.max(0, chars.length - 1) * tracking;
}
/** Draws letter-spaced text from its left edge on the current baseline settings. */
export function drawSpaced(g: Ctx, text: string, x: number, y: number, tracking: number) {
  const align = g.textAlign; g.textAlign = 'left';
  let cx = x;
  for (const c of [...text]) { g.fillText(c, cx, y); cx += g.measureText(c).width + tracking; }
  g.textAlign = align;
}
/** `text` cut to `max` px with an ellipsis (whole text when it fits). */
export function fitText(measure: Measure, text: string, max: number): string {
  if (measure(text) <= max) return text;
  let s = text;
  while (s.length > 1 && measure(`${s}…`) > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

// ---- the cartouche and the zone's card ----------------------------------------------------------------------------

export interface ZoneCardItem { label: string; color?: string; shape?: 'line' | 'dot' | 'none' }
export interface ZoneCard { title: string; /** A small line over the title; it counts as one of the four lines. */ kicker?: string; items?: ZoneCardItem[] }
export const ZONE_CARD_MAX_LINES = 4;

/** The card's lines, four at most: the title always, the kicker if given, then as many items as still fit. */
export function zoneCardLines(card: ZoneCard): { kicker?: string; title: string; items: ZoneCardItem[] } {
  const room = ZONE_CARD_MAX_LINES - 1 - (card.kicker ? 1 : 0);
  return { kicker: card.kicker, title: card.title, items: (card.items ?? []).filter((i) => i.label.trim()).slice(0, room) };
}

/** The card's box for a frame: top left inside the safe area, at most `share` of the width. */
export function zoneCardBox(w: number, h: number, format: Format, lines: number, share = format === '16x9' ? 0.3 : format === '9x16' ? 0.5 : 0.56) {
  const s = safeInsets(format), u1 = Math.min(w, h) / 1080;
  const pad = 18 * u1, titleH = 44 * u1, lineH = 27 * u1, rest = Math.max(0, lines - 1);
  // 17:33: on 9:16 the cartouche on the frame's axis; 17:45: on 4:5 back at the top left, narrower, the legend beside
  // it 17:50: the title centered at the top, narrow; the legend under it at the left, the chart at the right 18:10:
  // the legend in the top left corner, level with the cartouche; the cartouche narrower and a little right of center
  // 18:14: exactly on the frame's axis, narrow enough to clear the corner legend
  const bw = Math.round(w * (format === '16x9' ? share : 0.38));
  return { x: format === '16x9' ? s.left * w : Math.round((w - bw) / 2), y: s.top * h, w: bw, h: Math.round(pad * 2 + titleH + (rest ? 14 * u1 + rest * lineH : 0)), u1, pad, titleH, lineH };
}

/** The frame of a cartouche: cream ground, a thin outer rule and a hairline inside it, a small diamond at each corner
 *  of the inner rule. */
export function drawCartoucheFrame(g: Ctx, x: number, y: number, w: number, h: number, u1: number) {
  g.save();
  g.fillStyle = 'rgba(251,246,234,0.94)'; g.fillRect(x, y, w, h);
  g.strokeStyle = FURNITURE.ink; g.lineWidth = Math.max(1, 1.4 * u1); g.strokeRect(x + g.lineWidth / 2, y + g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
  const in1 = 5 * u1; g.lineWidth = Math.max(0.6, 0.7 * u1); g.strokeStyle = FURNITURE.rule; g.strokeRect(x + in1, y + in1, w - 2 * in1, h - 2 * in1);
  g.fillStyle = FURNITURE.ink; const d = 2.6 * u1;
  for (const [cx, cy] of [[x + in1, y + in1], [x + w - in1, y + in1], [x + in1, y + h - in1], [x + w - in1, y + h - in1]]) {
    g.beginPath(); g.moveTo(cx, cy - d); g.lineTo(cx + d, cy); g.lineTo(cx, cy + d); g.lineTo(cx - d, cy); g.closePath(); g.fill();
  }
  g.restore();
}

/** The discreet ornament under a title: a rule with a small diamond in its middle. */
export function drawOrnamentRule(g: Ctx, x: number, y: number, w: number, u1: number) {
  const d = 3 * u1, mid = x + w / 2;
  g.save(); g.strokeStyle = FURNITURE.rule; g.fillStyle = FURNITURE.ink; g.lineWidth = Math.max(0.6, 0.8 * u1);
  g.beginPath(); g.moveTo(x, y); g.lineTo(mid - 2.4 * d, y); g.moveTo(mid + 2.4 * d, y); g.lineTo(x + w, y); g.stroke();
  g.beginPath(); g.moveTo(mid, y - d); g.lineTo(mid + d, y); g.lineTo(mid, y + d); g.lineTo(mid - d, y); g.closePath(); g.fill();
  g.restore();
}

/** The zone's card: the cartouche with the zone's name in spaced capitals and small capitals, the ornament, then the
 *  card's lines in a thin sans (four lines in all at most; a long line is cut with an ellipsis). Returns its box. */
export function drawZoneCard(g: Ctx, w: number, h: number, format: Format, card: ZoneCard, alpha = 1) {
  const L = zoneCardLines(card);
  // A long line wraps on two (never cut with "…"): the box counts the wrapped lines.
  const probe = zoneCardBox(w, h, format, 1);
  g.save(); g.font = `400 ${Math.round(19 * probe.u1)}px ${SANS}`;
  const wrapAt = (t: string, max: number): string[] => { const ws = t.split(' '), out: string[] = []; let cur = ''; for (const x of ws) { const tr = cur ? `${cur} ${x}` : x; if (g.measureText(tr).width > max && cur) { out.push(cur); cur = x; } else cur = tr; } if (cur) out.push(cur); return out.length > 2 ? [out[0], fitText((q) => g.measureText(q).width, out.slice(1).join(' '), max)] : out; };
  const wrapped = L.items.map((it) => wrapAt(it.label, probe.w - 2 * probe.pad - (it.shape === 'none' || !it.color ? 0 : 26 * probe.u1)));
  g.restore();
  const n = 1 + (L.kicker ? 1 : 0) + wrapped.reduce((a, l) => a + l.length, 0);
  const b = zoneCardBox(w, h, format, n), { u1, pad } = b;
  if (alpha <= 0.002) return b;
  g.save(); g.globalAlpha *= alpha;
  drawCartoucheFrame(g, b.x, b.y, b.w, b.h, u1);
  const inner = b.w - 2 * pad; let y = b.y + pad;
  g.textBaseline = 'alphabetic';
  if (L.kicker) {
    g.font = `400 ${Math.round(15 * u1)}px ${SANS}`; g.fillStyle = FURNITURE.soft;
    const k = L.kicker.toUpperCase(), tr = 1.6 * u1, kw = spacedWidth((s) => g.measureText(s).width, k, tr);
    drawSpaced(g, kw <= inner ? k : fitText((s) => spacedWidth((q) => g.measureText(q).width, s, tr), k, inner), b.x + pad + Math.max(0, (inner - kw) / 2), y + 17 * u1, tr);
    y += b.lineH;
  }
  // The title: shrunk in steps until it fits, never under 70 % of its size.
  let size = Math.round(34 * u1), tracking = 3 * u1;
  const m = (s: string) => g.measureText(s).width;
  g.font = `600 ${size}px ${SERIF_SC}`;
  while (spacedWidth(m, L.title, tracking) > inner && size > Math.round(24 * u1)) { size -= 1; g.font = `600 ${size}px ${SERIF_SC}`; }
  const title = spacedWidth(m, L.title, tracking) > inner ? fitText((s) => spacedWidth(m, s, tracking), L.title, inner) : L.title;
  g.fillStyle = FURNITURE.ink;
  drawSpaced(g, title, b.x + pad + Math.max(0, (inner - spacedWidth(m, title, tracking)) / 2), y + 32 * u1, tracking);
  y += b.titleH;
  if (L.items.length) {
    drawOrnamentRule(g, b.x + pad, y + 3 * u1, inner, u1); y += 14 * u1;
    g.font = `400 ${Math.round(19 * u1)}px ${SANS}`;
    for (const [ii, it] of L.items.entries()) {
      const sw = it.shape === 'none' || !it.color ? 0 : 26 * u1, cy = y + b.lineH / 2;
      if (sw && it.color) {
        g.fillStyle = it.color; g.strokeStyle = it.color; g.lineCap = 'round';
        if (it.shape === 'dot') { g.beginPath(); g.arc(b.x + pad + 8 * u1, cy, 5 * u1, 0, Math.PI * 2); g.fill(); }
        else { g.lineWidth = 4 * u1; g.beginPath(); g.moveTo(b.x + pad + 2 * u1, cy); g.lineTo(b.x + pad + 18 * u1, cy); g.stroke(); }
      }
      g.fillStyle = FURNITURE.ink; g.textBaseline = 'middle';
      for (const [k, line] of wrapped[ii].entries()) { g.fillText(line, b.x + pad + sw, cy + 1 * u1 + k * b.lineH); }
      y += b.lineH * wrapped[ii].length;
    }
  }
  g.restore();
  return b;
}

// ---- the compass rose -------------------------------------------------------------------------------------------------

/** The eight points of a simple rose around (0,0), north up: [tip, left base, right base] for each, the four
 *  cardinal points long (`r`), the four between short (`r * 0.5`). Pure geometry (tested). */
export function rosePoints(r: number): { tip: [number, number]; a: [number, number]; b: [number, number]; cardinal: boolean }[] {
  return Array.from({ length: 8 }, (_, i) => {
    const cardinal = i % 2 === 0, len = cardinal ? r : r * 0.5, half = cardinal ? r * 0.16 : r * 0.11, t = (i * Math.PI) / 4;
    const dir: [number, number] = [Math.sin(t), -Math.cos(t)], side: [number, number] = [Math.cos(t), Math.sin(t)];
    return { tip: [dir[0] * len, dir[1] * len], a: [-side[0] * half, -side[1] * half], b: [side[0] * half, side[1] * half], cardinal };
  });
}

/** A simple compass rose: a thin ring, four long points and four short, each point half dark and half cream as on an
 *  engraved rose, the north point marked N. `bearing` is the map's bearing in degrees (the rose turns against it, so N
 *  points at the map's north). */
export function drawCompassRose(g: Ctx, cx: number, cy: number, r: number, bearing = 0) {
  g.save(); g.translate(cx, cy);
  g.fillStyle = 'rgba(251,246,234,0.9)'; g.beginPath(); g.arc(0, 0, r * 1.5, 0, Math.PI * 2); g.fill();
  g.rotate((-bearing * Math.PI) / 180);
  g.strokeStyle = FURNITURE.ink; g.lineJoin = 'miter';
  g.lineWidth = Math.max(0.7, r * 0.03); g.beginPath(); g.arc(0, 0, r * 0.72, 0, Math.PI * 2); g.stroke();
  const pts = rosePoints(r);
  for (const pass of [false, true]) for (const p of pts) {
    if (p.cardinal !== pass) continue;
    g.beginPath(); g.moveTo(p.tip[0], p.tip[1]); g.lineTo(p.a[0], p.a[1]); g.lineTo(0, 0); g.closePath(); g.fillStyle = FURNITURE.ink; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(p.tip[0], p.tip[1]); g.lineTo(p.b[0], p.b[1]); g.lineTo(0, 0); g.closePath(); g.fillStyle = FURNITURE.cream; g.fill(); g.stroke();
  }
  g.fillStyle = FURNITURE.ink; g.font = `600 ${Math.round(r * 0.5)}px ${SERIF_SC}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText('N', 0, -r * 1.08);
  g.restore();
}

// ---- the scale bar ------------------------------------------------------------------------------------------------------

/** Ground meters per CSS pixel at a latitude and a MapLibre zoom (512 px tiles), on a flat, unpitched view. */
export const metersPerPixel = (lat: number, zoom: number) => (78271.51696402048 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

export interface ScaleBar { meters: number; px: number; segments: number; labels: string[]; unit: 'm' | 'km'; approx: boolean }
/** A round bar (1, 2 or 5 times a power of ten) no longer than `maxPx`, in four alternating segments (two for a bar
 *  whose quarter is not a round figure), with the figures at its start, middle and end. `pitch` over 40 degrees marks
 *  the bar approximate: on an oblique view the scale holds only near the center of the frame. Null when there is
 *  no honest bar (no scale given, or a bar shorter than 24 px). */
export function scaleBarFor(mPerPx: number, maxPx: number, pitch = 0): ScaleBar | null {
  if (!(mPerPx > 0) || !(maxPx > 0)) return null;
  const max = mPerPx * maxPx, pow = 10 ** Math.floor(Math.log10(max)), lead = max / pow;
  const meters = (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * pow, px = meters / mPerPx;
  if (px < 24) return null;
  const unit = meters >= 1000 ? 'km' : 'm', k = unit === 'km' ? 1000 : 1;
  const fmt = (v: number) => String(Math.round((v / k) * 100) / 100);
  return { meters, px, segments: 4, labels: ['0', fmt(meters / 2), fmt(meters)], unit, approx: pitch > 20 }; // 18:30: "≈" on every tilted frame
}

/** The bar: alternating dark and cream segments inside a thin frame, the figures above, the unit after the last
 *  (with "≈" before the unit's figure on an oblique view). (x, y) is the bar's lower left corner. */
export function drawScaleBar(g: Ctx, x: number, y: number, u1: number, bar: ScaleBar) {
  const bh = 7 * u1, seg = bar.px / bar.segments;
  g.save();
  g.fillStyle = 'rgba(251,246,234,0.9)'; g.fillRect(x - 10 * u1, y - bh - 26 * u1, bar.px + 58 * u1, bh + 34 * u1);
  for (let i = 0; i < bar.segments; i++) { g.fillStyle = i % 2 === 0 ? FURNITURE.ink : FURNITURE.cream; g.fillRect(x + i * seg, y - bh, seg, bh); }
  g.strokeStyle = FURNITURE.ink; g.lineWidth = Math.max(1, u1); g.strokeRect(x, y - bh, bar.px, bh);
  g.fillStyle = FURNITURE.ink; g.font = `400 ${Math.round(15 * u1)}px ${SANS}`; g.textBaseline = 'alphabetic';
  const ty = y - bh - 5 * u1;
  g.textAlign = 'center'; g.fillText(bar.labels[0], x, ty); g.fillText(bar.labels[1], x + bar.px / 2, ty);
  g.fillText(`${bar.approx ? '≈ ' : ''}${bar.labels[2]}`, x + bar.px, ty);
  g.textAlign = 'left'; g.fillText(bar.unit, x + bar.px + g.measureText(`${bar.approx ? '≈ ' : ''}${bar.labels[2]}`).width / 2 + 5 * u1, ty);
  g.restore();
}

// ---- all of it, laid out ---------------------------------------------------------------------------------------------------

export interface FurnitureFrame {
  /** The zone's card (cartouche + lines); none = no card on this frame. */
  card?: ZoneCard | null; cardAlpha?: number;
  /** The camera, for the rose and the scale: degrees, and the view's center latitude and zoom. */
  bearing?: number; pitch?: number; lat?: number; zoom?: number;
  mapScale?: number;
  /** The y the bottom furniture must stay above (the clip's line of text); default: the safe area's foot. */
  bottom?: number;
  compass?: boolean; scale?: boolean; vignette?: number; grain?: number;
}

/** Where the rose and the bar stand: the bar bottom left, the rose bottom right, both inside the safe area. */
export function furnitureLayout(w: number, h: number, format: Format, bottom?: number, under?: { x: number; y: number; w: number; h: number } | null) {
  const s = safeInsets(format), u1 = Math.min(w, h) / 1080, foot = Math.min(bottom ?? h * (1 - s.bottom), h * (1 - s.bottom));
  const r = 30 * u1;
  // 17:30: under the overview map, flush with its right edge; with none, the top right corner 18:26: on the overview
  // map's top right corner, inside its frame; with none, the frame's top right corner
  const cx = under ? under.x + under.w - 26 * u1 : w * (1 - s.right) - 26 * u1, cy = under ? under.y + 26 * u1 : s.top * h + 26 * u1;
  return { u1, scale: { x: s.left * w + 10 * u1, y: foot - 10 * u1, maxPx: 200 * u1 }, compass: { cx, cy, r } }; // 18:37: the bar at most 200 px at 1080
}

/** The whole furniture of one frame, in its order: vignette, grain, bar, rose, card. One call from the clip's frame. */
export function drawMapFurniture(g: Ctx, w: number, h: number, format: Format, f: FurnitureFrame) {
  if ((f.vignette ?? 0.1) > 0) drawVignette(g, w, h, f.vignette ?? 0.1);
  if ((f.grain ?? 0.025) > 0) drawPaperGrain(g, w, h, f.grain ?? 0.025);
  const L = furnitureLayout(w, h, format, f.bottom, (f as { under?: { x: number; y: number; w: number; h: number } | null }).under);
  if (f.scale !== false && f.lat !== undefined && f.zoom !== undefined) {
    const bar = scaleBarFor(metersPerPixel(f.lat, f.zoom) / (f.mapScale ?? 1), L.scale.maxPx, f.pitch ?? 0);
    // 18:18: the bar in the bottom left corner, its foot on the source row's foot
    const foot = (f as { scaleFoot?: number }).scaleFoot;
    if (bar) drawScaleBar(g, L.scale.x, foot !== undefined ? foot - 8 * L.u1 : L.scale.y, L.u1, bar); // 18:40: the block's foot on the source row's foot
  }
  if (f.compass !== false) drawCompassRose(g, L.compass.cx, L.compass.cy, L.compass.r, f.bearing ?? 0);
  if (f.card) drawZoneCard(g, w, h, format, f.card, f.cardAlpha ?? 1);
}
