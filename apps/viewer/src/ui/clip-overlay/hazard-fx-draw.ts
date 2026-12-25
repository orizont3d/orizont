// What the clip's frame writes for the hazard looks (Play and the export draw the same frame): the size legend of
// the pulses (the world's on the globe, the place's past on the map) and of the felt points, its circles from the
// same functions as the points on the map; the cities' "S minus P" seconds as the fronts arrive, and an optional
// clock of the real seconds. The points and rings themselves are in the map (map/hazard-fx.ts).
import { feltCitiesNow, feltLegend, feltLegendText, feltLegendColorNow, feltShadeWord, feltShadesNow, heartPoints, toWide, FELT_SPARKS, type FeltSparksLook } from '../../core/felt-sparks';
import { nameShown } from '../../core/art-globe';
import { stepClockAt } from '../../core/hazard-fx-clock';
import { QUAKE_HISTORY, QUAKE_PULSES, cardAt, cardIn, cardLines, todayFlash, timelineCaption, historyFit, marksShown, setTodayClock, flameWaves, waveRadius, FLAME_WAVES, type FlameWavesLook, sweepAt, todayMarkNow, historyDataNow, type QuakeHistoryLook, pulseDataNow, pulseLegend, pulseLegendText, todayLabel, type HistoryData, type QuakePulsesLook } from '../../core/quake-pulses';
import { safeInsets, type Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import { textStartIn, RING_KM, RING_LABEL_BEARING, bandShare, bandsLegend, bandsLegendText, destination, frontRadius, placeLabels, WAVE_FRONTS, cityAt, waveCityLabel, cityLabel, cityLabelBare, focusAt, focusLines, focusSchedule, clockLabel, spLabel, waveData, waveSeconds, type WaveFrontsLook } from '../../core/wave-fronts';
import type { CardColors } from '../draw-cards';
import { barBox, freePlace, type Box } from './hazard-layout';
import { labelPanel, labelText, softInks, softLabels } from './soft-text';
import { onClipClosed } from './art-globe-draw';
import { drawCornerTag } from './draw-frame-source';
import type { Ctx } from './step-at-time';

const lookOf = <T extends { enabled: boolean }>(fx: unknown, key: string, base: T): T | null => {
  const own = (fx as Record<string, Partial<T> | undefined> | undefined)?.[key];
  return own?.enabled ? { ...base, ...own } : null;
};

// ---- soft labels: the face, the weight, the inks and the text itself as the theme asks ----
const faceOf = (c: CardColors) => (softLabels() ? c.ui : c.mono);
const weightOf = () => (softLabels() ? 400 : 600);
const nameOf = (c: CardColors) => (softLabels() ? softInks().name : c.text);
const mutedOf = (c: CardColors) => (softLabels() ? softInks().detail : c.muted ?? c.secondary);
/** A text in the context's font: with the soft dark halo where the theme asks (the size read from the font). */
const txt = (g: Ctx, text: string, x: number, y: number) => labelText(g, text, x, y, parseFloat(/(\d+(?:\.\d+)?)px/.exec(g.font)?.[1] ?? '14'));

/** The kit's least text size: every text of the hazard looks is at this or over it, in every format; what cannot fit at
 *  it is left out, not shrunk. */
export const TEXT_FLOOR = 18;
export const textFloor = (w: number, h: number) => (TEXT_FLOOR * Math.min(w, h)) / 1080;
/** A label's second level: 16 px. */
export const DETAIL_FLOOR = 16;

/** The px of the 1080 px frame in this canvas (the frame's shorter side), the unit the map's points use too. */
export const frameUnit = (w: number, h: number) => Math.min(w, h) / 1080;

/** Nested circles standing on one line, the largest first, each with its label to the right; two lines of text under. */
export function drawSizeLegend(g: Ctx, w: number, h: number, format: Format, items: { label: string; r: number }[], lines: string[], c: CardColors, alpha: number, foot: number, keys: { color: string; label: string; ring?: boolean; big?: boolean; heart?: boolean; alpha?: number }[] = [], avoid: Box[] = [], hearts = false, topAt?: number): Box | null {
  // without circles (the flames: a glow, not a measure) the legend is its lines and its color key
  if (alpha <= 0 || (!items.length && !lines.length && !keys.length)) return null;
  const some = items.length > 0;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format), px = frameUnit(w, h);
  const size = Math.max(1.4 * u, textFloor(w, h)), pad = 0.8 * u, gap = 0.5 * u;
  g.save();
  g.font = `500 ${size}px ${faceOf(c)}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  // a heart with a circle's area is about a fifth wider than the circle and a little taller: the layout takes its real size
  const rs = items.map((it) => it.r * px), R0 = some ? Math.max(...rs) : 0, R = hearts ? 1.22 * R0 : R0;
  const labelW = some ? Math.max(...items.map((it) => g.measureText(it.label).width)) : 0;
  // the color key: a dot in each color with what it stands for, under the lines the hearts' shades (keys with `heart`)
  // stand on ONE row under the rest: the hearts side by side, each word under its heart; where the words do not fit
  // side by side, only the two ends are named (the ramp reads from one to the other)
  const row = keys.filter((k) => k.heart);
  keys = keys.filter((k) => !k.heart);
  const dot = 0.45 * size, keyW = Math.max(0, ...keys.map((k) => 2.6 * dot + gap + g.measureText(k.label).width));
  const small = Math.max(0.82 * size, textFloor(w, h)), hw = 3 * dot;
  g.font = `400 ${small}px ${faceOf(c)}`;
  // the hearts at equal spacing and no word under each: only the two ends are named, small and muted (and not
  // even those when the look turns the words off: their labels then come empty)
  const wordW = row.map((k) => g.measureText(k.label).width), named = false as boolean;
  const colW = row.map((_, i) => (named ? Math.max(hw, wordW[i]) + gap : hw + 0.2 * u));
  const rowW = row.length ? Math.max(colW.reduce((a, v) => a + v, 0), named ? 0 : wordW[0] + wordW[row.length - 1] + 2 * gap) : 0, rowH = row.length ? 2.9 * dot + gap + (row.some((k) => k.label) ? 0.3 * u + small : 0) : 0;
  g.font = `500 ${size}px ${faceOf(c)}`;
  const textW = Math.max(keyW, ...lines.map((l) => g.measureText(l).width));
  // the hearts' sizes stand side by side, the smallest first, each with its number under it; the circles of the
  // other looks stay nested
  const asc = hearts ? [...items].map((it, n) => ({ it, r: rs[n] })).sort((a, b) => a.r - b.r) : [];
  // the cells are a heart's real width or its number's, and a clear space apart (most of a letter's height)
  const cellGap = Math.max(gap, 0.9 * size);
  const cellW = asc.map((x) => Math.max(2.44 * x.r, g.measureText(x.it.label).width) + cellGap), rowHearts = cellW.reduce((a, v) => a + v, 0);
  const symH = some ? (hearts ? 2.3 * R0 + 0.2 * u + size * 1.2 : Math.max(2 * R, items.length * size * 1.3)) : 0, under = some ? gap : 0;
  const bw = Math.max(some ? (hearts ? rowHearts : 2 * R + gap + labelW) : 0, textW, rowW) + 2 * pad, bh = symH + (lines.length + keys.length ? under + (lines.length + keys.length) * (size + 0.3 * u) : 0) + rowH + 2 * pad;
  // bottom right, over the text line and the source row; moved clear of whatever stands there, never over it
  const floor = Math.min(foot, h - s.bottom * h) - 0.6 * u, bounds = { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: floor - s.top * h };
  // `topAt`: at the top LEFT, under the title's band (the hearts' legend: the foot and the right of the frame are where the hearts are)
  const at = freePlace([topAt !== undefined ? { x: s.left * w, y: Math.max(s.top * h, topAt), w: bw, h: bh } : { x: w - s.right * w - bw, y: floor - bh, w: bw, h: bh }], bounds, avoid, 0.8 * u);
  if (!at) { g.restore(); return null; }
  const x = at.x, y = at.y;
  labelPanel(g, x, y, bw, bh, c.panel, 0.85 * alpha);
  g.globalAlpha = alpha; g.strokeStyle = c.text; g.fillStyle = nameOf(c); g.lineWidth = Math.max(1, 0.12 * u);
  const base = y + pad + symH, cx = x + pad + R;
  if (hearts) {
    // side by side on one line: each heart standing on it, its number centered under it
    const foot0 = y + pad + 2.3 * R0;
    let hx = x + pad;
    asc.forEach(({ it, r }, n) => {
      const cxh = hx + cellW[n] / 2 - cellGap / 2, pts = heartPoints(cxh, 0, Math.max(0.5, r), -1), low = Math.max(...pts.map((p) => p[1])), col = feltLegendColorNow() ?? c.text;
      g.beginPath(); pts.forEach(([hx2, hy2], m) => (m ? g.lineTo(hx2, hy2 - low + foot0) : g.moveTo(hx2, hy2 - low + foot0))); g.closePath();
      g.save(); g.fillStyle = col; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 0.5 * u; g.globalAlpha = alpha * 0.28; g.fill(); g.globalAlpha = alpha * 0.55; g.lineWidth = Math.max(1, 0.22 * u); g.stroke(); g.restore();
      g.textAlign = 'center'; txt(g, it.label, cxh, foot0 + 0.2 * u + size * 0.6); g.textAlign = 'left';
      hx += cellW[n];
    });
  } else
  // the labels in a column, the largest at the top, each beside the top of its own circle where there is room
  [...items].map((it, i) => ({ it, r: rs[i] })).sort((a, b) => b.r - a.r).forEach(({ it, r }, i) => {
    g.beginPath(); g.arc(cx, base - r, Math.max(0.5, r), 0, Math.PI * 2); g.stroke();
    txt(g, it.label, cx + R + gap, y + pad + (i + 0.5) * (symH / items.length));
  });
  lines.forEach((l, i) => txt(g, l, x + pad, base + under + (i + 0.5) * (size + 0.3 * u)));
  keys.forEach((k, i) => {
    const ky = base + under + (lines.length + i + 0.5) * (size + 0.3 * u), kx = x + pad + 1.3 * dot;
    // a key comes with its marks on the map (its own share), never before them
    g.globalAlpha = alpha * (k.alpha ?? 1);
    // the intense flame of last night's event: a larger dot with a soft glow, no outline
    g.shadowColor = k.color; g.shadowBlur = k.big ? 1.4 * dot : 0;
    g.fillStyle = k.color; g.beginPath(); g.arc(kx, ky, dot * (k.ring ? 0.6 : k.big ? 1.25 : 1), 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    if (k.ring) { g.strokeStyle = k.color; g.beginPath(); g.arc(kx, ky, 1.2 * dot, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = nameOf(c); txt(g, k.label, x + pad + 2.6 * dot + gap, ky);
  });
  if (row.length) {
    const top = base + under + (lines.length + keys.length) * (size + 0.3 * u) + gap, per = rowW / (named ? 1 : 1);
    let hx = x + pad + (named ? 0 : (per - colW.reduce((a, v) => a + v, 0)) / 2);
    g.globalAlpha = alpha; g.textBaseline = 'middle';
    row.forEach((k, i) => {
      const cxh = hx + colW[i] / 2, cyh = top + 1.45 * dot, pts = heartPoints(cxh, cyh, 1.25 * dot, -1);
      g.save(); g.fillStyle = k.color; g.shadowColor = k.color; g.shadowBlur = 0.8 * dot; g.beginPath(); pts.forEach(([px2, py2], n) => (n ? g.lineTo(px2, py2) : g.moveTo(px2, py2))); g.closePath(); g.fill(); g.restore();
      g.font = `400 ${small}px ${faceOf(c)}`; g.fillStyle = mutedOf(c);
      const wy = top + 2.9 * dot + 0.3 * u + small / 2;
      if (named) { g.textAlign = 'center'; txt(g, k.label, cxh, wy); }
      else if (i === 0 && k.label) { g.textAlign = 'left'; txt(g, k.label, x + pad, wy); }
      else if (i === row.length - 1 && k.label) { g.textAlign = 'right'; txt(g, k.label, x + pad + rowW, wy); }
      hx += colW[i];
    });
    g.textAlign = 'left';
  }
  g.restore();
  return at;
}

/** The cities' labels (the name and distance, the seconds between the two waves from the S arrival), placed so that
 *  none overlaps another, a city's mark, the epicenter's marks or a ring's "N km" (core/wave-fronts.ts placeLabels):
 *  over its point where there is room, else beside or under it, else at the end of a short leader; where even that
 *  fails with the full text, the shorter one (without the seconds). */
/** an expanded label never stands over another label: the labels it opens over step back FIRST (gone by 40 % of its
 *  opening), and only then it opens; closing, the same in reverse. */
export const focusAway = (a: number) => Math.min(1, Math.max(0, a / 0.4));
export const focusOpen = (a: number) => Math.min(1, Math.max(0, (a - 0.4) / 0.6));
function drawWaveLabels(g: Ctx, w: number, h: number, format: Format, labels: { at: [number, number]; text: string; short?: string; name?: string; shown?: number; bright?: number; /** The longest text the label will have on this step: what it is placed for, once. */ final?: string; /** The size of its expanded form (the focus), which grows inside the same place. */ block?: { w: number; h: number }; id?: string }[], c: CardColors, alpha: number, scale = 1, avoid: [number, number][] = [], boxes: Box[] = [], foot = h, dz = 0, focus: { id: string; alpha: number } | null = null): (Box | null)[] {
  if (alpha <= 0 || !labels.length) return [];
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const soft = softLabels();
  // soft labels: never under 18 px on the 1080 px frame
  const u = (h / 100) * k, px = frameUnit(w, h), size = soft ? Math.max(TEXT_FLOOR * px, 1.2 * u * scale) : Math.max(1.6 * u * scale, textFloor(w, h)), s = safeInsets(format);
  g.save();
  g.font = `${weightOf()} ${size}px ${faceOf(c)}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.globalAlpha = alpha;
  const pad = 0.25 * size, th = size + 2 * pad;
  // a city whose own point lies under one of the frame's boxes (the chart card) carries no label
  const under = (l: { at: [number, number] }) => boxes.some((b) => l.at[0] * w >= b.x && l.at[0] * w <= b.x + b.w && l.at[1] * h >= b.y && l.at[1] * h <= b.y + b.h);
  if (!labels.some((l) => l.final !== undefined)) labels = labels.filter((l) => !under(l));
  // a label is placed ONCE and stays: for its final text where it has one (the longest it will carry on the step)
  // and for its expanded form's size, so it never moves when its text changes or the focus opens
  const stable = labels.some((l) => l.final !== undefined);
  const asks = labels.map((l) => (l.final !== undefined
    ? { px: l.at[0] * w, py: l.at[1] * h, h: l.block ? Math.max(th, l.block.h) : undefined, texts: [{ text: l.final, w: Math.max(g.measureText(l.final).width + 2 * pad, l.block?.w ?? 0) }] }
    : { px: l.at[0] * w, py: l.at[1] * h, h: undefined, texts: [l.text, ...(l.short && l.short !== l.text ? [l.short] : [])].map((text) => ({ text, w: g.measureText(text).width + 2 * pad })) }));
  // the epicenter's marks and the rings' labels: boxes no label may cover
  const obstacles = [...avoid.map(([ax, ay]) => ({ x: ax * w - 26 * px, y: ay * h - 12 * px, w: 52 * px, h: 24 * px })), ...boxes.map((b) => ({ x: b.x - 6 * px, y: b.y - 6 * px, w: b.w + 12 * px, h: b.h + 12 * px }))];
  // what is kept is each label's SIDE AND OFFSET from its city's own point, per format, language and texts; the
  // point itself is projected again on every frame, so a label is always by its city whatever the camera does.
  // The placement is made once, in the step's wide view (toWide: the points brought to where they stand at the
  // step's own zoom), the most crowded the step gets.
  const frame = { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: Math.min(foot, h - s.bottom * h) - s.top * h };
  let placed: ReturnType<typeof placeLabels>;
  if (!stable) placed = placeLabels(asks, obstacles, th, 11 * px, 34 * px, frame);
  else {
    const key = JSON.stringify([format, w, h, asks.map((a) => [Math.round(a.h ?? 0), a.texts[0].text, Math.round(a.texts[0].w)]), labels.map((l) => l.id ?? '')]);
    if (placedOnce?.key !== key) {
      const mid: [number, number] = [w / 2, h / 2], wideAsks = asks.map((a) => { const p = toWide([a.px, a.py], mid, dz); return { ...a, px: p[0], py: p[1] }; });
      const wideObstacles = [...avoid.map(([ax, ay]) => { const p = toWide([ax * w, ay * h], mid, dz); return { x: p[0] - 26 * px, y: p[1] - 12 * px, w: 52 * px, h: 24 * px }; }), ...boxes.map((b) => ({ x: b.x - 6 * px, y: b.y - 6 * px, w: b.w + 12 * px, h: b.h + 12 * px }))];
      const first = placeLabels(wideAsks, wideObstacles, th, 11 * px, 34 * px, frame);
      placedOnce = { key, offsets: first.map((p, n) => (p ? { dx: p.box.x - wideAsks[n].px, dy: p.box.y - wideAsks[n].py, w: p.box.w, h: p.box.h, leader: p.leader } : null)) };
    }
    placed = placedOnce.offsets.map((o, n) => (o ? { text: asks[n].texts[0].text, leader: o.leader, box: { x: asks[n].px + o.dx, y: asks[n].py + o.dy, w: o.w, h: o.h } } : null));
  }
  // while a city's expanded label is open, the labels it opens over step back
  const fi = focus ? labels.findIndex((l) => l.id === focus.id) : -1, open = fi >= 0 ? placed[fi]?.box : undefined;
  const all = alpha;
  placed.forEach((p, i) => {
    if (!p || !labels[i].text || under(labels[i])) return;
    const line0 = labels[i].block ? { ...p.box, h: th } : p.box;
    alpha = all * (open && i !== fi && focus && line0.x < open.x + open.w && open.x < line0.x + line0.w && line0.y < open.y + open.h && open.y < line0.y + line0.h ? 1 - focusAway(focus.alpha) : 1);
    g.globalAlpha = alpha;
    // in a block's place the compact label is the block's first line
    if (stable) p = { ...p, text: labels[i].text };
    // the text at the side of its place that faces its city (the place is as wide as the label's longest form)
    g.font = `${weightOf()} ${size}px ${faceOf(c)}`;
    const a = asks[i], x = stable ? textStartIn(p.box, a.px, g.measureText(p.text).width + 2 * pad, 0) + pad : p.box.x + pad, y = labels[i].block ? p.box.y + th / 2 : p.box.y + p.box.h / 2;
    if (p.leader) {
      // from the point's mark to the nearest point of the label's box
      const nx = Math.min(p.box.x + p.box.w, Math.max(p.box.x, a.px)), ny = Math.min(p.box.y + p.box.h, Math.max(p.box.y, a.py));
      g.globalAlpha = 0.6 * alpha; g.strokeStyle = c.text; g.lineWidth = Math.max(1, 0.1 * u);
      g.beginPath(); g.moveTo(a.px + (nx - a.px) * 0.25, a.py + (ny - a.py) * 0.25); g.lineTo(nx, ny); g.stroke();
      g.globalAlpha = alpha;
    }
    if (!soft) { g.lineWidth = Math.max(3, 0.45 * u); g.strokeStyle = c.bg ?? c.panel; g.strokeText(p.text, x, y); g.fillStyle = nameOf(c); txt(g, p.text, x, y); return; }
    // two levels: the name in the near white, its details (distance, the wave's time) muted and a little smaller
    const name = labels[i].name && p.text.startsWith(labels[i].name!) ? labels[i].name! : p.text, rest = p.text.slice(name.length);
    // the whole label comes in softly as the front reaches the city
    g.globalAlpha = alpha * (labels[i].shown ?? 1); g.font = `400 ${size}px ${faceOf(c)}`; g.fillStyle = nameOf(c); txt(g, name, x, y); g.globalAlpha = alpha;
    if (rest) {
      // the time comes in softly when its front reaches the city, and brightens for a moment at the S arrival
      const nw = g.measureText(name).width, li = labels[i];
      g.font = `400 ${size * 0.9}px ${faceOf(c)}`; g.globalAlpha = alpha * (li.shown ?? 1); g.fillStyle = mutedOf(c); txt(g, rest, x + nw, y);
      if ((li.bright ?? 0) > 0) { g.globalAlpha = alpha * li.bright!; g.fillStyle = nameOf(c); g.fillText(rest, x + nw, y); }
      g.globalAlpha = alpha; g.font = `400 ${size}px ${faceOf(c)}`;
    }
  });
  g.restore();
  return placed.map((p) => (p ? p.box : null));
}
/** The last stable placement (one step's labels at a time): each label's offset from its point, its size, its leader. */
let placedOnce: { key: string; offsets: ({ dx: number; dy: number; w: number; h: number; leader: boolean } | null)[] } | null = null;
/** The placements forgotten (another clip: a story, a format or a language may have changed). */
export function forgetPlacements() { placedOnce = null; feltPlaced = null; }

/** The size of a city's expanded label (the fonts of drawCityFocus), for the place kept for it. */
export function cityFocusSize(g: Ctx, w: number, h: number, format: Format, lines: string[], c: CardColors): { w: number; h: number } {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, px = frameUnit(w, h), size = Math.max(TEXT_FLOOR * px, 1.2 * u), small = Math.max(DETAIL_FLOOR * px, size * 0.89), lh = size * 1.32;
  g.save();
  const bw = Math.max(...lines.map((l, i) => { g.font = `${i === 0 ? weightOf() : 400} ${i === 0 ? size : small}px ${faceOf(c)}`; return g.measureText(l).width; }));
  g.restore();
  return { w: bw + 0.5 * size, h: lh * lines.length };
}

/** A city's expanded label while it is in focus: its name and under it its facts, each line a little smaller and
 *  muted, the same soft halo and no box; beside its point where there is room, clear of the frame's other boxes.
 *  Returns its box (the compact labels then avoid it). */
function drawCityFocus(g: Ctx, w: number, h: number, format: Format, at: [number, number], lines: string[], c: CardColors, alpha: number, foot: number, avoid: Box[], fixed?: Box | null): Box | null {
  if (!lines.length || (alpha <= 0 && fixed !== undefined)) return null;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, px = frameUnit(w, h), s = safeInsets(format), size = Math.max(TEXT_FLOOR * px, 1.2 * u), small = Math.max(DETAIL_FLOOR * px, size * 0.89), lh = size * 1.32, gap = 12 * px;
  g.save();
  g.textAlign = 'left'; g.textBaseline = 'middle';
  const fontOf = (i: number) => `${i === 0 ? weightOf() : 400} ${i === 0 ? size : small}px ${faceOf(c)}`;
  const bw = Math.max(...lines.map((l, i) => { g.font = fontOf(i); return g.measureText(l).width; })), bh = lh * lines.length;
  const x0 = at[0] * w, y0 = at[1] * h, floor = Math.min(foot, h - s.bottom * h) - 0.6 * u;
  // in its city's own place where one was kept for it (it grows there and nothing moves); else beside its point
  const box = fixed !== undefined ? (fixed ? { x: textStartIn(fixed, at[0] * w, bw + 0.5 * size, 0) + 0.25 * size, y: fixed.y, w: bw, h: bh } : null) : freePlace([{ x: x0 + gap, y: y0 - bh / 2, w: bw, h: bh }, { x: x0 - gap - bw, y: y0 - bh / 2, w: bw, h: bh }, { x: x0 - bw / 2, y: y0 + gap, w: bw, h: bh }, { x: x0 - bw / 2, y: y0 - gap - bh, w: bw, h: bh }],
    { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: floor - s.top * h }, avoid, 0.6 * u);
  if (!box) { g.restore(); return null; }
  g.globalAlpha = alpha;
  // left of its city: the lines end at the city's side
  const rightSide = fixed ? fixed.x + fixed.w <= at[0] * w : false;
  if (alpha > 0) lines.forEach((l, i) => { g.font = fontOf(i); g.fillStyle = i === 0 ? nameOf(c) : mutedOf(c); txt(g, l, rightSide ? box.x + bw - g.measureText(l).width : box.x, box.y + lh * (i + 0.5)); });
  g.restore();
  return box;
}

/** The region step's timeline: a thin bar over the source row with the year the sweep stands at, a tick per
 *  earthquake on the axis of the years (taller with the magnitude; muted until its flame is lit on the map, then in
 *  the map's own color; the place's event last, in the "today" color), the cursor, the first and last year, and the
 *  one line that says what the flames' size is. It is the step's legend. */
export function drawTimeline(g: Ctx, w: number, h: number, format: Format, t: { t0: number; t1: number; now: number; ticks: { ms: number; mag: number; lit: number; color: string; strong?: boolean; label?: string }[]; caption: string }, c: CardColors, alpha: number, foot: number, avoid: Box[] = []): Box | null {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const bottom = Math.min(foot, h - s.bottom * h) - 0.6 * u;
  if (alpha <= 0 || !(t.t1 > t.t0)) return null;
  const small = Math.max(1.25 * u, textFloor(w, h)), big = Math.max(2 * u, 1.3 * textFloor(w, h)), pad = 0.8 * u;
  const tickMax = 2 * u, bh = pad + tickMax + 0.5 * u + small + pad;
  // in the free band: beside the chart card where it stands at the foot (the bar shrinks, it never overlaps), else
  // under the card, else over it; without a free row a third of the frame wide it is not drawn
  const box = barBox({ x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: bottom - s.top * h }, bh, 0.3 * w, avoid, 1.2 * u);
  if (!box) return null;
  const x0 = box.x, x1 = box.x + box.w, y = box.y;
  const yearOf = (ms: number) => String(new Date(ms).getUTCFullYear());
  g.save();
  labelPanel(g, x0, y, x1 - x0, bh, c.panel, 0.85 * alpha);
  g.globalAlpha = alpha; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = `${weightOf()} ${big}px ${faceOf(c)}`; g.fillStyle = nameOf(c);
  const yw = g.measureText('0000').width;
  txt(g, yearOf(t.now), x0 + pad, y + pad + tickMax / 2);
  const a0 = x0 + pad + yw + 1.4 * u, a1 = x1 - pad - 0.4 * u, base = y + pad + tickMax, at = (ms: number) => a0 + ((ms - t.t0) / (t.t1 - t.t0)) * (a1 - a0);
  g.strokeStyle = mutedOf(c); g.lineWidth = Math.max(1, 0.1 * u);
  g.globalAlpha = 0.6 * alpha; g.beginPath(); g.moveTo(a0, base); g.lineTo(a1, base); g.stroke();
  g.lineWidth = Math.max(1.5, 0.16 * u);
  for (const tk of t.ticks) {
    const x = at(tk.ms), len = tickMax * Math.min(1, Math.max(0.3, (tk.mag - 4.5) / 3));
    // not lit yet: a muted tick (no color before its mark is on the map)
    if (tk.lit < 1) { g.globalAlpha = 0.45 * alpha; g.strokeStyle = mutedOf(c); g.beginPath(); g.moveTo(x, base); g.lineTo(x, base - len); g.stroke(); }
    // lit with its flame on the map: the map's own color, with a soft glow (as the quakes), stronger with the magnitude
    if (tk.lit > 0) { g.globalAlpha = alpha * tk.lit * (tk.strong ? 0.8 : 0.55); g.strokeStyle = tk.color; g.shadowColor = tk.color; g.shadowBlur = (tk.strong ? 1.0 : 0.3 + 0.22 * Math.max(0, tk.mag - 5)) * u; g.lineWidth = Math.max(1.5, (tk.strong ? 0.3 : 0.16) * u); g.beginPath(); g.moveTo(x, base); g.lineTo(x, base - (tk.strong ? tickMax : len)); g.stroke(); g.lineWidth = Math.max(1.5, 0.16 * u); g.shadowBlur = 0; }
  }
  g.globalAlpha = alpha; g.strokeStyle = c.text; g.lineWidth = Math.max(1, 0.1 * u);
  const cx = at(t.now); g.beginPath(); g.moveTo(cx, y + 0.4 * pad); g.lineTo(cx, base + 0.3 * u); g.stroke();
  g.font = `500 ${small}px ${faceOf(c)}`; g.fillStyle = mutedOf(c);
  const ty = base + 0.5 * u + small / 2;
  txt(g, yearOf(t.t0), a0, ty);
  // the last year; once last night's tick is lit, its date and magnitude in its place (the same label as the chart's)
  const named = t.ticks.find((tk) => tk.label && tk.lit > 0);
  g.textAlign = 'right';
  // neutral ink with a faint red glow behind it (tied to the quake without shouting)
  if (named) { g.globalAlpha = alpha * (1 - named.lit); txt(g, yearOf(t.t1), a1, ty); g.globalAlpha = alpha * named.lit; g.fillStyle = nameOf(c); g.save(); g.shadowColor = 'rgba(255, 0, 0, 0.32)'; g.shadowBlur = 0.6 * u; g.fillText(named.label!, a1, ty); g.restore(); txt(g, named.label!, a1, ty); g.globalAlpha = alpha; g.fillStyle = mutedOf(c); }
  else txt(g, yearOf(t.t1), a1, ty);
  const room = a1 - a0 - 2 * (Math.max(g.measureText('0000').width, named ? g.measureText(named.label!).width : 0) + pad);
  if (t.caption && g.measureText(t.caption).width <= room) { g.textAlign = 'center'; txt(g, t.caption, (a0 + a1) / 2, ty); }
  g.restore();
  return box;
}

/** A labeled event's card as it lights: its lines in a small panel where its label stands on the map, on the side
 *  the label is anchored (so it grows away from its point and from the other labels), kept inside the safe area,
 *  off the story's panel and over the timeline. */
function drawQuakeCard(g: Ctx, w: number, h: number, format: Format, at: [number, number], anchor: 'left' | 'right' | 'top' | 'bottom', lines: string[], c: CardColors, alpha: number, foot: number, avoid: Box[]): Box | null {
  if (alpha <= 0 || !lines.length) return null;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.5 * u, textFloor(w, h)), pad = 0.7 * u, lh = size * 1.3;
  g.save();
  g.font = `${weightOf()} ${size}px ${faceOf(c)}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + 2 * pad, bh = lines.length * lh + 2 * pad - (lh - size);
  const px = at[0] * w, py = at[1] * h;
  const spot = (a: typeof anchor): Box => ({ x: a === 'left' ? px : a === 'right' ? px - bw : px - bw / 2, y: a === 'top' ? py : a === 'bottom' ? py - bh : py - bh / 2, w: bw, h: bh });
  // its label's own side first (it grows away from its point), then the other three; clear of the chart card, the
  // timeline and the other cards, inside the safe area and over the text line: else it is not drawn
  const floor = Math.min(foot, h - s.bottom * h) - 0.6 * u;
  const box = freePlace([anchor, 'left', 'right', 'top', 'bottom'].map((a) => spot(a as typeof anchor)), { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: floor - s.top * h }, avoid, 0.6 * u);
  if (!box) { g.restore(); return null; }
  labelPanel(g, box.x, box.y, bw, bh, c.panel, 0.92 * alpha);
  if (!softLabels()) { g.globalAlpha = alpha; g.strokeStyle = c.border; g.lineWidth = Math.max(1, 0.1 * u); g.strokeRect(box.x, box.y, bw, bh); }
  g.globalAlpha = alpha;
  lines.forEach((l, i) => { g.font = `${i === 0 ? weightOf() : 400} ${size}px ${faceOf(c)}`; g.fillStyle = i === 0 ? nameOf(c) : mutedOf(c); txt(g, l, box.x + pad, box.y + pad + size / 2 + i * lh); });
  g.restore();
  return box;
}

/** The distance bands' legend: the title and one swatch per band in the map's order and with the map's own tint (the
 *  S color at the band's opacity, on the ground's color), labeled with the band's edges. The box comes with the first
 *  band; each row comes with its own. Bottom right, clear of the other boxes. */
function drawBandLegend(g: Ctx, w: number, h: number, format: Format, title: string, rows: { label: string; tint: number; shown: number }[], color: string, c: CardColors, alpha: number, foot: number, avoid: Box[]): Box | null {
  const on = rows.length ? rows[0].shown : 0;
  if (alpha <= 0 || on <= 0) return null;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format), size = Math.max(1.4 * u, textFloor(w, h)), pad = 0.8 * u, lh = size + 0.5 * u, sw = 2.4 * size;
  g.save();
  g.font = `500 ${size}px ${faceOf(c)}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const bw = Math.max(g.measureText(title).width, sw + 0.6 * u + Math.max(...rows.map((r) => g.measureText(r.label).width))) + 2 * pad, bh = (rows.length + 1) * lh + 2 * pad;
  const floor = Math.min(foot, h - s.bottom * h) - 0.6 * u;
  const at = freePlace([{ x: w - s.right * w - bw, y: floor - bh, w: bw, h: bh }], { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: floor - s.top * h }, avoid, 0.8 * u);
  if (!at) { g.restore(); return null; }
  labelPanel(g, at.x, at.y, bw, bh, c.panel, 0.85 * alpha * on);
  g.globalAlpha = alpha * on; g.fillStyle = nameOf(c); txt(g, title, at.x + pad, at.y + pad + lh / 2);
  rows.forEach((r, i) => {
    const y = at.y + pad + (i + 1) * lh;
    if (r.shown <= 0) return;
    // the swatch as the map shows the band: the ground, then the S color at the band's own opacity
    g.globalAlpha = alpha * r.shown; g.fillStyle = c.bg ?? '#000000'; g.fillRect(at.x + pad, y + 0.15 * lh, sw, 0.7 * lh);
    g.globalAlpha = alpha * r.shown * r.tint; g.fillStyle = color; g.fillRect(at.x + pad, y + 0.15 * lh, sw, 0.7 * lh);
    g.globalAlpha = 0.5 * alpha * r.shown; g.strokeStyle = mutedOf(c); g.lineWidth = 1; g.strokeRect(at.x + pad, y + 0.15 * lh, sw, 0.7 * lh);
    g.globalAlpha = alpha * r.shown; g.fillStyle = nameOf(c); txt(g, r.label, at.x + pad + sw + 0.6 * u, y + lh / 2);
  });
  g.restore();
  return at;
}

/** The felt step's city labels: the name and, muted and smaller under it, what was reported there. Each is placed
 *  ONCE, in the step's wide view (the most crowded the step gets: the camera starts closer and eases out), clear of
 *  the other labels, the cities' points, the larger hearts, the epicenter and the frame's boxes; its side and offset
 *  from its point are then kept on every frame, whatever the camera does. */
let feltPlaced: { key: string; offsets: ({ dx: number; dy: number; leader: boolean; w: number } | null)[] } | null = null;
function drawFeltCities(g: Ctx, w: number, h: number, format: Format, f: HazardFxFrame, lang: Lang, c: CardColors, alpha: number, foot: number, avoid: Box[]) {
  const data = feltCitiesNow();
  if (alpha <= 0 || !data?.cities.length || !f.project) return;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, px = frameUnit(w, h), s = safeInsets(format), size = Math.max(TEXT_FLOOR * px, 1.2 * u), small = Math.max(DETAIL_FLOOR * px, size * 0.89), lh = size * 1.25;
  const at = data.cities.map((city) => f.project!([city.lng, city.lat]));
  g.save();
  g.textAlign = 'left'; g.textBaseline = 'middle';
  const nameFont = `${weightOf()} ${size}px ${faceOf(c)}`, detailFont = `400 ${small}px ${faceOf(c)}`;
  const key = JSON.stringify([format, w, h, lang, data.cities.map((x) => [x.name[lang], x.detail[lang], x.lng, x.lat])]);
  if (feltPlaced?.key !== key) {
    // the wide view: the step's own camera (the frame's `wideZoom`), every point brought to where it stands there
    const dz = f.zoom !== undefined && f.wideZoom !== undefined ? f.zoom - f.wideZoom : 0, mid: [number, number] = [w / 2, h / 2];
    const wide = (p: [number, number] | null) => (p ? toWide([p[0] * w, p[1] * h], mid, dz) : null);
    const pts = at.map(wide);
    const sizes = data.cities.map((city) => { g.font = nameFont; const a = g.measureText(city.name[lang]).width; g.font = detailFont; return { w: Math.max(a, g.measureText(city.detail[lang]).width) + 0.5 * size, h: 2 * lh }; });
    const order = pts.map((_, i) => i).filter((i) => pts[i]);
    const asks = order.map((i) => ({ px: pts[i]![0], py: pts[i]![1], h: sizes[i].h, texts: [{ text: data.cities[i].name[lang], w: sizes[i].w }] }));
    const hearts = data.hearts.map((ht) => { const p = wide(f.project!([ht.lng, ht.lat])); return p ? { x: p[0] - ht.r * px, y: p[1] - ht.r * px, w: 2 * ht.r * px, h: 2 * ht.r * px } : null; }).filter((b): b is Box => !!b);
    const mark = todayMarkNow(), ep = mark ? wide(f.project(mark.at)) : null;
    const obstacles = [...hearts, ...(ep ? [{ x: ep[0] - 26 * px, y: ep[1] - 26 * px, w: 52 * px, h: 52 * px }] : []), ...avoid.map((b) => ({ x: b.x - 6 * px, y: b.y - 6 * px, w: b.w + 12 * px, h: b.h + 12 * px }))];
    // A felt label is two lines of fixed size, placed as ONE box on a side of its point (over, under, right, left):
    // close by (8 to 12 px on the 1080 px frame, no leader) or, where that side is taken, farther out at the end of a
    // thin leader (up to 150 px), so every city that has a label gets it. The side is chosen ONCE so the box stays
    // inside the labels' band (under the title, over the text box, inside the frame) on EVERY frame of the step: at
    // the step's own view and at the peak of its push-in (`peakZoom`), where the points stand farther from the middle.
    // Only a city with no such place takes one that holds in the wide view alone (it then steps back softly near the
    // band's edge, below).
    const room = { x: s.left * w, y: Math.max(s.top * h, f.top ?? 0), w: w - (s.left + s.right) * w, h: Math.min(foot, h - s.bottom * h) - Math.max(s.top * h, f.top ?? 0) };
    const grow = 2 ** Math.max(0, (f.peakZoom ?? f.wideZoom ?? 0) - (f.wideZoom ?? 0)) - 1;
    const both = (pt: [number, number]): Box => {
      const sx = (pt[0] - mid[0]) * grow, sy = (pt[1] - mid[1]) * grow, x0 = Math.max(room.x, room.x - sx), y0 = Math.max(room.y, room.y - sy), x1 = Math.min(room.x + room.w, room.x + room.w - sx), y1 = Math.min(room.y + room.h, room.y + room.h - sy);
      return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
    };
    const offsets: ({ dx: number; dy: number; leader: boolean; w: number } | null)[] = data.cities.map(() => null);
    const kept: Box[] = [];
    const reaches: [number, number][] = [[8, 12], [36, 60], [60, 100], [100, 150]];
    for (const frames of ['both', 'wide'] as const) order.forEach((i, n) => {
      if (offsets[i]) return;
      // the other cities' points are not to be covered either
      const others = order.filter((j) => j !== i).map((j) => ({ x: pts[j]![0] - 6 * px, y: pts[j]![1] - 6 * px, w: 12 * px, h: 12 * px }));
      const frame = frames === 'both' ? both(pts[i]!) : room;
      for (const [near, far] of reaches) {
        // a city in the lower third of the band (București, Constanța: the text box is under them) takes a side first
        const ask = pts[i]![1] > room.y + 0.66 * room.h ? { ...asks[n], sideFirst: true } : asks[n];
        const p = placeLabels([ask], [...obstacles, ...kept, ...others], 2 * lh, near * px, far * px, frame)[0];
        if (p) { offsets[i] = { dx: p.box.x - pts[i]![0], dy: p.box.y - pts[i]![1], leader: near > 8, w: p.box.w }; kept.push(p.box); break; }
      }
    });
    feltPlaced = { key, offsets };
  }
  g.globalAlpha = alpha;
  // a label whose box would enter the title's band or leave the band of the labels steps back softly (over 14 px)
  // instead of being cut
  const bandTop = Math.max(s.top * h, f.top ?? 0), bandFoot = Math.min(foot, h - s.bottom * h), soft = 14 * px;
  const all = alpha;
  data.cities.forEach((city, i) => {
    const o = feltPlaced!.offsets[i], p = at[i];
    if (!o || !p) return;
    const x0 = p[0] * w, y0 = p[1] * h, x = x0 + o.dx + 0.25 * size, y = y0 + o.dy;
    if (x0 < 0 || x0 > w || y0 < 0 || y0 > h) return;
    const inside = Math.min(1, Math.max(0, Math.min(y - bandTop, bandFoot - (y + 2 * lh), x0 + o.dx - s.left * w * 0.5, w - (x0 + o.dx + o.w)) / soft + 1));
    alpha = all * inside;
    if (alpha <= 0.01) return;
    g.globalAlpha = alpha;
    if (o.leader) { const bx = Math.min(x0 + o.dx + 9999, Math.max(x0 + o.dx, x0)), by = y0 + o.dy > y0 ? y0 + o.dy : y0 + o.dy + 2 * lh; g.save(); g.globalAlpha = 0.45 * alpha; g.strokeStyle = mutedOf(c); g.lineWidth = Math.max(1, 0.08 * u); g.beginPath(); g.moveTo(x0 + (bx - x0) * 0.2, y0 + (by - y0) * 0.2); g.lineTo(Math.abs(o.dx) > 1 && x0 + o.dx > x0 ? x0 + o.dx : x0 + o.dx < x0 - 1 && x0 + o.dx + 1 < x0 ? Math.min(x0, x) : x0, by); g.stroke(); g.restore(); }
    // a label left of its heart ends at the heart's side (its two lines right-aligned), so the short line is not left hanging away from it
    const leftOf = o.dx + o.w <= 0, tx = leftOf ? x0 + o.dx + o.w - 0.25 * size : x;
    g.textAlign = leftOf ? 'right' : 'left';
    g.font = nameFont; g.fillStyle = nameOf(c); txt(g, city.name[lang], tx, y + lh * 0.5);
    g.font = detailFont; g.fillStyle = mutedOf(c); if (city.detail[lang]) txt(g, city.detail[lang], tx, y + lh * 1.5);
    g.textAlign = 'left';
  });
  g.restore();
}

export interface HazardFxFrame {
  fx: unknown; clip: { steps: { duration: number; fx?: unknown }[] }; time: number; lang: Lang; colors: CardColors;
  /** The step's own come-and-go (0-1), the top of the source row (px), reduced motion. */
  alpha: number; foot: number; still: boolean;
  project?: (p: [number, number]) => [number, number] | null;
  /** The place's time zone, for the date of its event in the legend (UTC without one). */
  timeZone?: string;
  /** The boxes already in the frame that nothing of the looks may overlap (the chart card). */
  avoid?: Box[];
  /** The camera's zoom on this frame (the country's name over the Art globe comes in with it). */
  zoom?: number;
  /** The y under the chapter's title (px): what stands at the top of the frame starts there. */
  top?: number;
  /** The step's own (widest) zoom: its camera without the step's keys, for labels placed once for that view. */
  wideZoom?: number;
  /** The step's camera zoom at the peak of its own zoom track (its push-in): the labels placed once must hold there too. */
  peakZoom?: number;
}

/** Everything the hazard looks of a step write in the frame. Nothing when the step has none of them, or while the
 *  data has not come (a legend without its points would explain nothing). */
export function drawHazardFx(g: Ctx, w: number, h: number, format: Format, f: HazardFxFrame) {
  const { fx, lang, colors: c } = f, avoid = f.avoid ?? [];
  // the step's small note (fx.frameNote,./draw-frame-source.ts drawIllustrativeLabel) stands on the same foot, at
  // the right: with one, the looks' boxes stand over its line
  const ku = (h / 100) * (format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1);
  const foot = (fx as { frameNote?: unknown } | undefined)?.frameNote ? f.foot - (Math.max(1.5 * ku, 13) + 2 * 0.8 * ku) : f.foot;
  // last night's flame flickers on the clip's own seconds (map/hazard-fx.ts todayFlame); steady under reduced motion
  setTodayClock(f.still ? null : f.time);
  // round that flame, soft concentric waves: for as long as the event is on the map in the clip; one still faint halo
  // under reduced motion. The app outside a clip draws none of this (nothing moves there on its own).
  {
    const hLook = lookOf<QuakeHistoryLook>(fx, 'quakeHistory', QUAKE_HISTORY), hData = historyDataNow(), mark = todayMarkNow();
    const onHistoryData = !!hLook && hData?.timeline?.todayAt != null && !!hData.today;
    const marked = !!(fx as { hazardMarks?: { enabled?: boolean; today?: boolean; epicenters?: boolean } } | undefined)?.hazardMarks?.today;
    // a step that marks the event from its first frame (the opening globe, the region step after it) has it all along
    const onHistory = onHistoryData && !marked;
    const hClock = onHistory ? historyFit(stepClockAt(f.clip, 'quakeHistory', f.time)) : null;
    // seconds since the event is on the map: its own second on the region step, the start of the steps that mark it
    const since = onHistory ? (hClock === null ? null : hClock - hData!.timeline!.todayAt!) : marked ? stepClockAt(f.clip, 'hazardMarks', f.time) : null;
    const where = onHistory ? hData!.today!.at : marked ? mark?.at : undefined, color = onHistory ? hData!.today!.color : mark?.color;
    const at = where && f.project && (since !== null || (f.still && (onHistory || marked))) ? f.project(where) : null;
    if (at && color) {
      const px = frameUnit(w, h);
      g.save();
      // hairlines, well blurred: the glow is most of what is seen
      g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 22 * px; g.globalCompositeOperation = 'lighter';
      const wl = { ...FLAME_WAVES, ...((fx as { hazardMarks?: Partial<FlameWavesLook> } | undefined)?.hazardMarks ?? {}) };
      g.shadowBlur = Math.max(10, 12 * wl.waveWidth) * px;
      for (const wv of flameWaves(f.still ? null : since, wl)) {
        g.globalAlpha = f.alpha * wv.alpha; g.lineWidth = Math.max(1, wl.waveWidth * px);
        g.beginPath(); g.arc(at[0] * w, at[1] * h, waveRadius(wv.s, wl) * px, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
    }
  }
  // the country's name over the Art globe during the zoom (fx.hazardMarks.country): discreet, in the map's own label
  // style (capitals, spaced, muted, a halo in the ground's color); only while the Art scene is on screen (the map's
  // own country label carries it after the hand-over); clear of the frame's other boxes, else not drawn
  {
    const hm = (fx as { hazardMarks?: { enabled?: boolean; country?: { ro: string; en: string }; countryAt?: [number, number]; countryZoom?: number } } | undefined)?.hazardMarks;
    // the one label of the country on these steps: over the Art globe and over the map after it, at the intermediate zooms
    const a = hm?.enabled && hm.country && hm.countryAt && f.zoom !== undefined ? nameShown(f.zoom, hm.countryZoom ?? 3) : 0;
    const at = a > 0 && f.project ? f.project(hm!.countryAt!) : null;
    if (at) {
      // 1.3 x the kit's least text, as the map's own label of the country after the hand-over (map/hazard-fx.ts COUNTRY_NAME_PX)
      const size = 1.3 * textFloor(w, h), text = hm!.country![lang], s = safeInsets(format);
      g.save();
      g.font = `500 ${size}px ${c.ui}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      try { (g as unknown as { letterSpacing: string }).letterSpacing = `${0.12 * size}px`; } catch { /* an older canvas: no spacing */ }
      const tw = g.measureText(text).width, box = { x: at[0] * w - tw / 2, y: at[1] * h - size * 0.7, w: tw, h: size * 1.4 };
      const free = freePlace([box], { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: Math.min(foot, h - s.bottom * h) - s.top * h }, avoid, 4);
      if (free && free.x === box.x && free.y === box.y) {
        g.globalAlpha = f.alpha * a; g.lineJoin = 'round'; g.lineWidth = Math.max(2, 0.2 * size); g.strokeStyle = c.bg ?? '#000000'; g.strokeText(text, at[0] * w, at[1] * h);
        g.fillStyle = mutedOf(c); txt(g, text, at[0] * w, at[1] * h);
      }
      g.restore();
    }
  }
  const pulses = lookOf<QuakePulsesLook>(fx, 'quakePulses', QUAKE_PULSES), history = lookOf<QuakePulsesLook>(fx, 'quakeHistory', QUAKE_HISTORY);
  for (const [look, data, key] of [[pulses, pulseDataNow(), 'quakePulses'], [history, historyDataNow(), 'quakeHistory']] as [QuakePulsesLook | null, HistoryData | null, string][]) {
    if (!look?.legend || !data) continue;
    // the region step's time animation: the timeline is the legend (its ticks are the color key), the cards come and go
    const hl = key === 'quakeHistory' ? look as QuakeHistoryLook : null;
    if (hl?.timeline && data.timeline && data.ticks) {
      const tl = data.timeline, clock = f.still ? null : historyFit(stepClockAt(f.clip, key, f.time));
      const up = (at: number) => (clock === null ? 1 : Math.min(1, Math.max(0, (clock - at) / Math.max(0.001, look.rise))));
      const now = sweepAt(tl, clock, hl);
      const ticks: { ms: number; mag: number; color: string; lit: number; strong?: boolean; label?: string }[] = data.ticks.map((tk) => ({ ms: tk.ms, mag: tk.mag, color: data.chartColor ?? data.color ?? c.text, lit: look.present ? 1 : up(tk.at) }));
      if (data.today && tl.todayAt !== null) ticks.push({ ms: Date.parse(data.today.timeUtc), mag: 5.3, color: data.chartToday ?? data.chartColor ?? data.today.color, lit: up(tl.todayAt), strong: true, label: `${todayLabel(data.today.timeUtc, lang, f.timeZone)}${data.today.mag !== undefined ? `, M${lang === 'ro' ? data.today.mag.toFixed(1).replace('.', ',') : data.today.mag.toFixed(1)}` : ''}` });
      // with the first flame, not before (the bar holds no color until then, but it is the step's legend)
      // as the sweep reaches last night's event the flame on the map brightens for that moment (a soft additive glow
      // over it, no edge), with its dot in the chart and its tick here
      const flash = todayFlash(clock, tl.todayAt, hl), fat = flash > 0 && data.today?.at && f.project ? f.project(data.today.at) : null;
      if (fat && data.today) {
        const px = frameUnit(w, h), r = 46 * px, grad = g.createRadialGradient(fat[0] * w, fat[1] * h, 0, fat[0] * w, fat[1] * h, r);
        grad.addColorStop(0, 'rgba(255, 230, 215, 0.55)'); grad.addColorStop(0.35, data.today.color); grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = f.alpha * 0.6 * flash; g.fillStyle = grad; g.beginPath(); g.arc(fat[0] * w, fat[1] * h, r, 0, Math.PI * 2); g.fill(); g.restore();
      }
      // the highlight's border on the map, the same as round the dot in the chart: a thin neutral ring with the red
      // glow, a little larger than the flame, in over 0.3 s as the sweep reaches last night's event, then there for
      // the rest of the step (reduced motion: there)
      const ringA = tl.todayAt === null ? 0 : clock === null ? 1 : Math.min(1, Math.max(0, (clock - tl.todayAt) / 0.3)), rat = ringA > 0 && data.today?.at && f.project ? f.project(data.today.at) : null;
      if (rat && data.today) {
        const px = frameUnit(w, h), e = ringA * ringA * (3 - 2 * ringA);
        // thin, a soft white at 0.7, with a faint red glow
        g.save(); g.strokeStyle = nameOf(c); g.shadowColor = 'rgba(255, 0, 0, 0.35)'; g.shadowBlur = 7 * px; g.lineWidth = Math.max(0.75, 0.8 * px); g.globalAlpha = f.alpha * 0.7 * e;
        g.beginPath(); g.arc(rat[0] * w, rat[1] * h, (30 - 4 * (1 - e)) * px, 0, Math.PI * 2); g.stroke(); g.restore();
      }
      const bar = drawTimeline(g, w, h, format, { t0: tl.t0, t1: tl.t1, now, ticks, caption: look.flames ? '' : pulseLegendText(data, look, lang).law }, c, f.alpha * cardIn(clock), foot, avoid);
      const taken = bar ? [...avoid, bar] : [...avoid];
      if (hl.cards && f.project) for (const card of data.cards ?? []) {
        const a = cardAt(clock, card.at, hl), at = a > 0 ? f.project(card.place) : null;
        const box = at ? drawQuakeCard(g, w, h, format, at, card.anchor, cardLines(card.event, lang), c, f.alpha * a, foot, taken) : null;
        if (box) taken.push(box);
      }
      continue;
    }
    const t = pulseLegendText(data, look, lang);
    // the legend and each of its colors come with their marks on the map, never before: the box with the
    // first events, "today" with the place's own event
    const raw = f.still ? null : stepClockAt(f.clip, key, f.time), shown = marksShown(key === 'quakeHistory' ? historyFit(raw) : raw, look);
    // one meaning per color: the earlier earthquakes in the Art red, last night's under its date in the theme's "today" color
    const keys = data.today && data.color ? [{ color: data.color, label: lang === 'ro' ? 'cutremure anterioare' : 'earlier earthquakes' }, { color: data.today.color, label: todayLabel(data.today.timeUtc, lang, f.timeZone), big: true, alpha: shown.today }] : [];
    // flames: a glow by magnitude, not the area law, so no measured circles
    const items = look.flames ? [] : pulseLegend(look).map((x) => ({ label: `M${x.mag}`, r: x.r }));
    // (the annotation pass) under flames the one line says what the brightness means, as on the timeline
    const lines = look.flames ? (f.still || look.present ? [timelineCaption(lang)] : [timelineCaption(lang), t.time]) : f.still ? [t.law] : [t.law, t.time];
    drawSizeLegend(g, w, h, format, items, lines, c, f.alpha * shown.run, foot, keys, avoid);
  }
  const felt = lookOf<FeltSparksLook>(fx, 'feltSparks', FELT_SPARKS);
  if (felt?.legend) {
    const t = feltLegendText(lang, felt.circles, felt.hearts);
    // with the first circles on the map (the nearest place appears at the look's `lead`), not before them
    const fc = f.still ? null : stepClockAt(f.clip, 'feltSparks', f.time), on = fc === null ? 1 : Math.min(1, Math.max(0, (fc - felt.lead) / Math.max(0.001, felt.circles ? felt.appear : felt.rise)));
    // one compact legend: the size (reports) and, for the hearts, the shades with their words, only those on the map
    const shades = felt.circles && felt.hearts ? feltShadesNow().map((sh, n, all) => ({ color: sh.color, label: felt.shadeWords && (n === 0 || n === all.length - 1) ? feltShadeWord(sh.i, lang) : '', heart: true })) : [];
    // a step may let the legend go (fx.legendOut: seconds; the card after the felt step): it fades out softly from the
    // step's start, and nothing else of the look changes (the hearts, their labels and the ground stay as they are)
    const outS = Number((fx as { legendOut?: number } | undefined)?.legendOut ?? 0);
    let out = 1;
    if (outS > 0 && !f.still) { let start = 0; for (const st of f.clip.steps) { if (f.time < start + st.duration || st === f.clip.steps[f.clip.steps.length - 1]) break; start += st.duration; } const x = Math.min(1, Math.max(0, (f.time - start) / outS)); out = 1 - x * x * (3 - 2 * x); }
    else if (outS > 0) out = 0;
    const legendBox = drawSizeLegend(g, w, h, format, feltLegend(felt).map((x) => ({ label: String(x.n), r: x.r })), [t.law, t.few, t.caveat], c, f.alpha * on * out, foot, shades, avoid, felt.circles && felt.hearts, felt.circles && felt.hearts ? f.top ?? safeInsets(format).top * h : undefined);
    if (felt.cityLabels && !felt.frozen && f.project) drawFeltCities(g, w, h, format, f, lang, c, f.alpha * on, foot, legendBox ? [...avoid, legendBox] : avoid);
  } else if (felt?.cityLabels && !felt.frozen && f.project) drawFeltCities(g, w, h, format, f, lang, c, f.alpha, foot, avoid);
  const waves = lookOf<WaveFrontsLook>(fx, 'waveFronts', WAVE_FRONTS), data = waveData();
  if (waves && data && f.project) {
    const clock = stepClockAt(f.clip, 'waveFronts', f.time), rest = f.still || clock === null;
    const seconds = rest ? waves.stillAt : waveSeconds(clock, waves);
    const taken: Box[] = [...avoid];
    // the distance bands' legend: a stepped key, each row with its band on the map (never before it)
    if (waves.bands && waves.bandLegend && (data.bandColor ?? data.sColor)) {
      const km = rest ? null : frontRadius(data.curve, 's', seconds);
      const key = drawBandLegend(g, w, h, format, bandsLegendText(lang), bandsLegend(waves).map((b) => ({ ...b, shown: bandShare(km, b.from, b.to, rest) })), (data.bandColor ?? data.sColor)!, c, f.alpha, foot, avoid);
      if (key) taken.push(key);
    }
    if (waves.labels) {
      const marks = [data.center, ...(waves.rings ? RING_KM.map((km) => destination(data.center[0], data.center[1], RING_LABEL_BEARING, km)) : [])].map((p) => f.project!(p)).filter((p): p is [number, number] => !!p);
      // one city at a time (fx.waveFronts.focus): the city the front has just reached carries all its facts for a moment
      const seq = waves.focus && !waves.cityKm ? focusSchedule(data.cities, waves) : [], focus = rest ? null : focusAt(seq, clock);
      // every label is placed once, for what it will be at the END of the fronts' run (its longest text) and, for a
      // city of the focus sequence, for its expanded form: nothing moves or is dropped afterwards
      const endSeconds = waves.run > 0 ? waves.start + waves.run * waves.speed : waves.stillAt;
      const labels: { id: string; at: [number, number]; text: string; short?: string; name?: string; km: number; shown?: number; bright?: number; final?: string; block?: { w: number; h: number } }[] = [];
      for (const city of data.cities) {
        const at = f.project([city.lng, city.lat]);
        if (!at || at[0] < 0 || at[0] > 1 || at[1] < 0 || at[1] > 1) continue;
        if (waves.cityKm && city.pClock && city.sClock) {
          // a city's label comes ONLY when the strong shaking reaches it (the S front), in over 0.3 s, with its final
          // text from the first frame: the name and the S wave's clock time (the model's); nothing before, no change
          // after, no expanded form. A city the S front does not reach on this step has no label.
          if (city.s_s > endSeconds + 1e-6) continue;
          const text = waveCityLabel(city.name[lang], city.sClock);
          labels.push({ id: city.id, at, text, name: city.name[lang], km: city.epi_km, shown: rest ? 1 : Math.min(1, Math.max(0, (seconds - city.s_s) / Math.max(0.001, waves.speed) / 0.3)), final: text });
          continue;
        }
        const st = cityAt(city, seconds, waves, rest);
        if (st.label || waves.cityKm) labels.push({ id: city.id, at, text: waves.cityKm ? cityLabel(city, st, lang) : spLabel(st.sp), short: waves.cityKm ? cityLabelBare(city, lang) : undefined, name: waves.cityKm ? city.name[lang] : undefined, km: city.epi_km });
      }
      // the cities of the focus first (their places are the largest), then the farthest: a fixed order, so a fixed result
      labels.sort((a, b) => Number(!!b.block) - Number(!!a.block) || b.km - a.km);
      const places = drawWaveLabels(g, w, h, format, labels, c, f.alpha, waves.cityKm ? 0.82 : 1, marks, taken, foot, f.zoom !== undefined && f.wideZoom !== undefined ? f.zoom - f.wideZoom : 0, focus);
      const fi = focus ? labels.findIndex((l) => l.id === focus.id) : -1, fc = fi >= 0 ? data.cities.find((x) => x.id === focus!.id) : undefined;
      if (fc && focus) drawCityFocus(g, w, h, format, labels[fi].at, focusLines(fc, lang), c, f.alpha * focusOpen(focus.alpha), foot, taken, places[fi] ?? null);
    }
    if (waves.clock && !rest) drawCornerTag(g, w, h, format, clockLabel(seconds, lang), c, f.alpha);

  }
}

onClipClosed(forgetPlacements);
