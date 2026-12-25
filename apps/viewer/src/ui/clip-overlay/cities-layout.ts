// The step's frame as FIXED blocks for its whole duration (they fade, never move): ONE compact legend block (left in
// 16:9, a two-column strip under the title in the tall formats), the ordered chart as its own panel in the RIGHT
// column (16:9 only, under the room kept for the sources' register), the labels of a few cities outside their circles
// with straight pins (ui/leader.ts), and the free zone of the map between them. Pure: sizes from the frame, texts
// measured by the caller's `measure`; ui/clip-overlay/cities-draw.ts draws it, ui/clip-overlay/cities-layout.test.ts
// and ui/day16-layout-report.test.ts check it.
import { safeInsets, type Format } from '../../core/series-cards';
import { sizeLegendLayout } from '../../core/step-legend';
import { perResidentRadius } from '../../core/budget-radius';

export type R = { x: number; y: number; w: number; h: number };
export type Measure = (text: string, px: number, bold?: boolean) => number;
export const meet = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const inside = (a: R, b: R) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/** The text sizes: the legend's own (ui/gap-legend.ts gapLegendBox) and never under 14 px at 1080p. */
export function citiesType(w: number, h: number, format: Format) {
  const k = format === '4x5' ? 0.78 : format === '9x16' ? 0.52 : 1, u = (h / 100) * k;
  const size = Math.max(1.5 * u, (14 * Math.min(w, h)) / 1080);
  return { size, small: Math.max(size * 0.95, 14 * Math.min(w, h) / 1080), pad: 0.9 * u, gap: Math.max(10, 1.2 * u) };
}

/** The room kept top right for the sources' register (another lot: a small table of the sources, ~5 rows), under the
 * title / info label. */
export const REGISTER = { w: 0.2, h: 0.19 };

// ---- the legend block -------------------------------------------------------------------------------------------------------
export interface BlockItem { kind: 'row'; items: { label: string; color: string }[] }
export interface BlockText { kind: 'text'; label: string }
export interface BlockArea { kind: 'area'; label: string; circles: { r: number; value: number; text: string }[]; unit: string }
export type BlockPart = BlockItem | BlockText | BlockArea;
export interface BlockLayout {
  rect: R; size: number; small: number; pad: number;
  title: { text: string; x: number; y: number };
  parts: ({ kind: 'row'; y: number; items: { label: string; color: string; x: number }[] } | { kind: 'text'; y: number; lines: string[] } | { kind: 'area'; y: number; label: string; cx: number; base: number; lineX: number; textX: number; kept: { r: number; top: number; text: string }[] })[];
}

const wrap = (text: string, px: number, max: number, measure: Measure) => {
  const out: string[] = []; let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) { const next = cur ? `${cur} ${word}` : word; if (cur && measure(next, px) > max) { out.push(cur); cur = word; } else cur = next; }
  if (cur) out.push(cur);
  return out;
};

/** The block: the title, the classes on ONE row (a dot and its values each), then the step's other items in their order (the median, the circle
 *  sizes as three nested circles on the map's own radius, the notes). 16:9: one column at the left, under the title / info label (`top`), as
 *  wide as its widest part (the notes wrap to it, up to 24 % of the width); the tall formats: a strip across the safe width without the circle
 *  sizes. `S` = frame pixels per 1080p pixel of the map's circles. */
export function blockLayout(w: number, h: number, format: Format, top: number, title: string, parts: BlockPart[], measure: Measure, S = h / 1080): BlockLayout {
  const { size, small, pad } = citiesType(w, h, format), s = safeInsets(format), row = size * 1.45, dot = size * 0.8;
  const rowW = (it: BlockItem) => it.items.reduce((a, i) => a + dot + size * 0.35 + measure(i.label, size) + size * 0.9, -size * 0.9);
  const tall = format !== '16x9';
  // the tall formats have no room for the nested circles beside the map (Bucharest's alone is ~200 px): the strip keeps the classes, the median and the notes
  const area = tall ? undefined : parts.find((p): p is BlockArea => p.kind === 'area');
  const lay = area ? sizeLegendLayout(area.circles, S, size * 1.4) : null;
  const rMax = lay ? Math.max(...lay.kept.map((k) => k.r)) : 0;
  const areaTexts = area && lay ? lay.kept.map((k, i) => `${area.circles.find((c) => c.value === k.value)!.text}${i === 0 ? ` ${area.unit}` : ''}`) : [];
  const areaW = area ? 2 * rMax + Math.max(8, size * 0.6) + size * 0.3 + Math.max(...areaTexts.map((t) => measure(t, size))) : 0;
  const firstW = Math.max(measure(title, size, true), ...parts.map((p) => (p.kind === 'row' ? rowW(p) : 0)));
  // 16:9: the column as wide as its widest fixed part, the notes wrapped to it (but never narrower than a third of the longest note, nor wider than 30 %)
  const longest = Math.max(0, ...parts.map((p) => (p.kind === 'text' ? measure(p.label, small) : 0)));
  const cap = w * 0.24 - 2 * pad;
  const innerW = tall ? w * (1 - s.left - s.right) - 2 * pad : Math.min(cap, Math.max(firstW, areaW, Math.min(longest, cap)));
  const colW = innerW;
  const x0 = s.left * w, L = x0 + pad;
  let y = top + pad;
  const out: BlockLayout['parts'] = [];
  const titleAt = { text: title, x: L, y };
  y += row;
  for (const p of parts) {
    if (p.kind === 'row') { let x = L; out.push({ kind: 'row', y, items: p.items.map((i) => { const at = { ...i, x }; x += dot + size * 0.35 + measure(i.label, size) + size * 0.9; return at; }) }); y += row; }
    else if (p.kind === 'text') { const lines = wrap(p.label, small, colW, measure); out.push({ kind: 'text', y, lines }); y += lines.length * small * 1.3 + small * 0.3; }
  }
  let bottom = y;
  if (area && lay) {
    const ay = y + size * 0.2, ax = L;
    const cy0 = ay + row + size * 0.2, base = cy0 + 2 * rMax, cx = ax + rMax, lineX = cx + rMax + Math.max(8, size * 0.6);
    out.push({ kind: 'area', y: ay, label: area.label, cx, base, lineX, textX: lineX + size * 0.3, kept: lay.kept.map((k, i) => ({ r: k.r, top: base - 2 * k.r, text: areaTexts[i] })) });
    bottom = base + size * 0.4;
  }
  const wBox = innerW + 2 * pad;
  return { rect: { x: x0, y: top, w: wBox, h: bottom + pad - top }, size, small, pad, title: titleAt, parts: out };
}

// ---- the ordered chart, its own panel ----------------------------------------------------------------------------------------
export interface RankLayout { rect: R; fits: boolean; need: number; font: number; title: { lines: string[]; y: number }; rows: { i: number; y: number; h: number; x: number; w: number; accent: boolean; label?: { text: string; x: number; y: number } }[] }

/** The ranking as bars, largest first, one per city; only `labelOnly` carry their name and value (the first ABOVE its bar, so a long name
 *  never shortens the bars; the others right of their bar's end), at `font` px (14 px at 1080p or more). In `box` (x, y, w, the bottom). */
export function rankLayout(box: R, title: string, names: string[], values: number[], labelOnly: number[], current: number | undefined, fmt: (v: number) => string, measure: Measure, h: number): RankLayout {
  const font = Math.max(14 * (h / 1080), 14), pad = font * 0.6, rowH = font * 1.12;
  const inner = box.w - 2 * pad, L = box.x + pad;
  const tl = wrap(title, font, inner, (t, px) => measure(t, px, true));
  const titleY = box.y + pad, top = titleY + tl.length * font * 1.3 + font * 0.5 + rowH /* the first bar's own label row */;
  const max = Math.max(1e-9, ...values);
  const labelOf = (i: number) => `${names[i]} ${fmt(values[i])}`;
  // the bars as long as the right labels allow: each labelled bar's end plus its label stays inside the panel
  let barW = inner;
  for (const i of labelOnly) if (i !== 0) barW = Math.min(barW, ((inner - font * 0.4 - measure(labelOf(i), font)) * max) / Math.max(1e-9, values[i]));
  const rows = values.map((v, i) => {
    const y = top + i * rowH, wBar = Math.max(1, (v / max) * barW);
    const lab = labelOnly.includes(i) ? (i === 0 ? { text: labelOf(i), x: L, y: y - rowH * 0.95 } : { text: labelOf(i), x: L + wBar + font * 0.4, y }) : undefined;
    return { i, y, h: rowH * 0.72, x: L, w: wBar, accent: i === current, ...(lab ? { label: lab } : {}) };
  });
  const need = top + values.length * rowH + pad - box.y;
  return { rect: { x: box.x, y: box.y, w: box.w, h: need }, fits: need <= box.h + 0.5, need, font, title: { lines: tl, y: titleY }, rows };
}

// ---- the frame: the blocks and the free zone ---------------------------------------------------------------------------------
export interface CitiesFrame { block: R; register: R | null; rank: R | null; zone: R }
/** `top`: under the chapter title / info label; `cueTop`: the cue box's highest top over the step. The rank panel only in 16:9 (the tall
 *  formats keep the map: the ranking is in the cue and the labels). */
export function citiesFrame(w: number, h: number, format: Format, top: number, cueTop: number, block: R, gap = Math.max(12, 0.012 * h)): CitiesFrame {
  const s = safeInsets(format), right = w * (1 - s.right);
  if (format === '16x9') {
    const register = { x: right - REGISTER.w * w, y: top, w: REGISTER.w * w, h: REGISTER.h * h };
    const rank = { x: register.x, y: register.y + register.h + gap, w: register.w, h: cueTop - gap - (register.y + register.h + gap) };
    return { block, register, rank, zone: { x: block.x + block.w + gap, y: top, w: register.x - gap - (block.x + block.w + gap), h: cueTop - gap - top } };
  }
  // the tall formats: the block across the top, the map under it down to the cue box
  return { block, register: null, rank: null, zone: { x: s.left * w, y: block.y + block.h + gap, w: right - s.left * w, h: cueTop - gap - (block.y + block.h + gap) } };
}

// ---- the labels on the map, outside the circles, with straight pins ----------------------------------------------------------
export interface CityLabelIn { slug: string; text: string; at: [number, number]; r: number; reference: boolean; /** the sides tried, in order */ prefer?: ('right' | 'left' | 'top' | 'bottom')[]; /** the circle the label must leave (Florești's dot sits in Cluj-Napoca's) */ host?: { at: [number, number]; r: number } }
export interface CityLabelOut { slug: string; text: string; box: R; from: [number, number]; to: [number, number]; side: 'right' | 'left' | 'top' | 'bottom'; /** the pin's first leg (ui/leader.ts) */ first: 'v' | 'h' }

/** Each label beside its circle on the first side (right, left, above, below; Florești left first) where its box touches no circle, no
 *  other label and no obstacle, inside `zone`; the pin from the circle's edge (or the reference dot) straight to the box. A label with no
 *  room is left out (returned in `missing`). */
export type LabelMemo = Map<string, { side: CityLabelOut['side']; k: number; dx: number }>;
/** `memo`: each label tries first the place it had on the frame before (a plain place beside its circle), right after
 *  its first side, as long as that place is still clear. */
export function placeCityLabels(labels: CityLabelIn[], circles: { at: [number, number]; r: number }[], zone: R, obstacles: R[], font: number, measure: Measure, memo?: LabelMemo): { placed: CityLabelOut[]; missing: string[] } {
  const placed: CityLabelOut[] = [], missing: string[] = [], gap = font * 0.9, pad = font * 0.3;
  // a pin may cross its own circle (and the reference's host), never another one
  const pinCrosses = (a: [number, number], b: [number, number], first: 'v' | 'h', own: [number, number][]) => {
    const bend: [number, number] = first === 'v' ? [a[0], b[1]] : [b[0], a[1]];
    const segs: [[number, number], [number, number]][] = [[a, bend], [bend, b]];
    return circles.some((c) => !own.some((o) => o[0] === c.at[0] && o[1] === c.at[1]) && segs.some(([p, q]) => { const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1]); const nx = Math.max(x0, Math.min(c.at[0], x1)), ny = Math.max(y0, Math.min(c.at[1], y1)); return Math.hypot(nx - c.at[0], ny - c.at[1]) < c.r - 0.5; }));
  };
  const clear = 1, hostClear = font * 0.5;
  const hitsCircle = (b: R, skip: [number, number] | null = null) => circles.some((c) => { if (skip && c.at[0] === skip[0] && c.at[1] === skip[1]) return false; const nx = Math.max(b.x, Math.min(c.at[0], b.x + b.w)), ny = Math.max(b.y, Math.min(c.at[1], b.y + b.h)); return Math.hypot(nx - c.at[0], ny - c.at[1]) < c.r + clear; });
  const pinOut = (a: [number, number], b: [number, number], first: 'v' | 'h') => {
    const bend: [number, number] = first === 'v' ? [a[0], b[1]] : [b[0], a[1]];
    const pts = [a, bend, b];
    if (pts.some((p) => p[0] < zone.x - 0.5 || p[0] > zone.x + zone.w + 0.5 || p[1] < zone.y - 0.5 || p[1] > zone.y + zone.h + 0.5)) return true;
    return [[a, bend], [bend, b]].some(([p, q]) => obstacles.some((o) => meet({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]) || 0.01, h: Math.abs(p[1] - q[1]) || 0.01 }, o)));
  };
  const underBlock = (at: [number, number]) => obstacles.some((o) => at[0] >= o.x && at[0] <= o.x + o.w && at[1] >= o.y && at[1] <= o.y + o.h);
  for (const l of labels) {
    if (underBlock(l.at)) { missing.push(l.slug); memo?.delete(l.slug); continue; }
    // a label may hold two lines (Bucharest's name, then what it sums)
    const lines = l.text.split('\n'), bw = Math.max(...lines.map((t) => measure(t, font, true))) + 2 * pad, bh = lines.length * font * 1.25 + font * 0.2, out = l.host ?? { at: l.at, r: l.r };
    const sides: CityLabelOut['side'][] = l.prefer ?? (l.reference ? ['left', 'bottom', 'top', 'right'] : ['right', 'left', 'top', 'bottom']);
    let done: CityLabelOut | null = null;
    // first beside the circle (a straight pin); then, where the neighbors crowd it, higher or lower on that side, the pin leaving the circle's top
    // or bottom vertically and turning once to the box (one right angle, ui/leader.ts)
    // last, farther out on its side (a longer straight pin), never across another circle
    const lr = sides.filter((sd) => sd === 'left' || sd === 'right');
    const tries: { side: CityLabelOut['side']; k: number; dx: number }[] = [...sides.map((side) => ({ side, k: 0, dx: 0 })), ...[1, 2, 3, 4].flatMap((k) => lr.flatMap((side) => [{ side, k, dx: 0 }, { side, k: -k, dx: 0 }])), ...[1, 2, 3, 4, 5, 6].flatMap((d) => lr.map((side) => ({ side, k: 0, dx: d * font * 2 })))];
    // only a plain place beside the circle is kept (a bent or farther pin is recomputed, so the label returns beside its circle when it can)
    const prev = memo?.get(l.slug);
    // (after the label's first side: a label always returns to its first side when that is clear)
    if (prev && prev.k === 0 && prev.dx === 0) tries.splice(1, 0, prev);
    for (const { side, k, dx } of tries) {
      const [cx, cy] = l.at, [ox, oy] = out.at, gapH = l.host ? gap + hostClear : gap;
      let box: R, from: [number, number], to: [number, number], first: 'v' | 'h' = 'h';
      if (k === 0) {
        box = side === 'right' ? { x: ox + out.r + gapH + dx, y: cy - bh / 2, w: bw, h: bh } : side === 'left' ? { x: ox - out.r - gapH - bw - dx, y: cy - bh / 2, w: bw, h: bh }
          : side === 'top' ? { x: cx - bw / 2, y: oy - out.r - gapH - bh, w: bw, h: bh } : { x: cx - bw / 2, y: oy + out.r + gapH, w: bw, h: bh };
        from = side === 'right' ? [cx + (l.host ? 0 : l.r), cy] : side === 'left' ? [cx - (l.host ? 0 : l.r), cy] : side === 'top' ? [cx, cy - (l.host ? 0 : l.r)] : [cx, cy + (l.host ? 0 : l.r)];
        to = side === 'right' ? [box.x, cy] : side === 'left' ? [box.x + box.w, cy] : side === 'top' ? [cx, box.y + box.h] : [cx, box.y];
        first = side === 'top' || side === 'bottom' ? 'v' : 'h';
      } else {
        const up = k < 0, step = Math.abs(k) - 1, my = up ? oy - out.r - gap - bh / 2 - step * bh * 1.3 : oy + out.r + gap + bh / 2 + step * bh * 1.3;
        box = side === 'right' ? { x: cx + gap, y: my - bh / 2, w: bw, h: bh } : { x: cx - gap - bw, y: my - bh / 2, w: bw, h: bh };
        from = [cx, up ? cy - (l.host ? 0 : l.r) : cy + (l.host ? 0 : l.r)];
        to = [side === 'right' ? box.x : box.x + box.w, my];
        first = 'v';
      }
      if (!inside(box, zone) || hitsCircle(box, l.host ? l.at : null) || obstacles.some((o) => meet(o, box)) || placed.some((p) => meet(p.box, box))) continue;
      if (pinCrosses(from, to, first, [l.at, out.at]) || pinOut(from, to, first)) continue;
      done = { slug: l.slug, text: l.text, box, from, to, side, first };
      memo?.set(l.slug, { side, k, dx });
      break;
    }
    if (done) placed.push(done); else { missing.push(l.slug); memo?.delete(l.slug); }
  }
  return { placed, missing };
}

/** A city's circle radius in frame pixels (the map layer's own scale, core/budget-radius.ts), `S` frame px per 1080p map px. */
// The circle's area is the lei per resident a year
export const cityRadius = (perResident: number, S: number) => perResidentRadius(perResident) * S;
