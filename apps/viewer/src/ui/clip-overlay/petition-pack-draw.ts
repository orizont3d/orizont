// The petitions' circles in the clip frame (core/petition-pack.ts has the layout and the clock). On the map, held
// there: all 55 local petitions as proportional circles, the environment ones in their subtheme's green over the
// others in one translucent gray; the ones with a clear place at their places, the ones without gathered in one group
// near the city with a dashed outline and its label. Then the gray ones fade and the environment ones fly into ONE
// hierarchical pack: the outer circle ("13 environment petitions · 33,943 signatures" above it), in it one circle per
// subtheme, in each its petitions. Each subtheme's label sits beside the pack with a pin to its circle; each named
// petition carries its short name and signatures inside its circle when they fit (18 down to the 14 px floor at
// 1080p), else beside the pack with a pin too. Every pin goes through ui/leader.ts (horizontal, or one right-angle
// bend). Numbers, sizes and the short names written by hand in the data; no petition text. Under reduced motion
// nothing flies: the final state.
import { KIT_OTHER, KIT_OTHER_DARK, KIT_SUBTHEME } from '../../core/kit-colors';
import { leaderPath, strokeLeader, type Pt } from '../leader';
import { isEnv, petitionGroupsOf, petitionLayoutOf, petitionPhaseAt, petitionRowsOf, petitionTotalsOf, petitionUnitR, SUBTHEME_LABELS, SUBTHEMES, type PetitionGroup, type PetitionRow } from '../../core/petition-pack';
import { petitionRadius } from '../../core/petition-radius';
import { enclosing, packCircles, type Circle } from '../../core/green-districts';
import { gapLegendBox, legendTopNow } from '../gap-legend';
import type { Format } from '../../core/series-cards';
import type { StoryStep } from '../../core/stories';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';

export interface PetitionFrame { manifest: unknown; project?: (p: [number, number]) => [number, number] | null; grow?: boolean }
export const PACK_LABELS: Record<Lang, { offTitle: string; offWhat: string; note: string; signatures: string; title: (n: string, s: string) => string; small: (n: string, under: string) => string; other: string }> = {
  // Tarnița names a place, but outside the Cluj-Napoca and Florești boundaries: "beyond the boundaries" says so (null over wrong)
  en: { offTitle: 'No clear place on the map:', offWhat: 'whole city, routes, institutions, beyond the boundaries', note: 'Chart, not to scale on the map', signatures: 'signatures',
    title: (n, s) => `${n} environment petitions · ${s} signatures`, small: (n, u) => `+${n} small petitions under ${u} signatures`, other: 'Other petitions (not environment)' },
  ro: { offTitle: 'Fără un loc clar pe hartă:', offWhat: 'tot orașul, trasee, instituții, în afara limitelor', note: 'Grafic, nu la scara hărții', signatures: 'semnături',
    title: (n, s) => `${n} petiții de mediu · ${s} de semnături`, small: (n, u) => `+${n} petiții mici, sub ${u} de semnături`, other: 'Alte petiții (nu de mediu)' },
};
const fmtOf = (lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US');
/** The gray of the petitions not about the environment (translucent, under the green ones). */
export const GRAY_ALPHA = 0.45;
/** The map phase draws the map's own radius function (core/petition-radius.ts), larger by this factor; the step legend
 * on the map uses the same (ui/clip-overlay/petition-size-legend.ts). */
export const MAP_SCALE = 1.6;
export const mapRadius = (sig: number, h: number) => petitionRadius(sig) * (h / 1080) * MAP_SCALE;

export const isPortrait = (w: number, h: number) => h > w * 1.05;
/** The labels' font size (px). */
export const packLabelSize = (h: number) => Math.max(18 * (h / 1080), h * 0.0167);
/** The bottom of the pack's header line (the small petitions and the scale note), px. */
// The header line stands under the chapter title when one shows (gap-legend.ts legendTopNow: the title's bottom and a
// gap)
export const packHeaderTop = (h: number) => Math.max(h * 0.075, legendTopNow());
export const packHeaderBottom = (h: number) => packHeaderTop(h) + packLabelSize(h) * 0.8 * 1.3;
type Box = { x0: number; y0: number; x1: number; y1: number };
/** The box of the step's top-left swatch legend (four subthemes, the gray, the dashed note), estimated as ui/gap-legend.ts drawSwatchLegend draws it:
 * no pack label may meet it. `top` overrides its top (a frame whose legend moves under a chapter title). */
export function topLegendBox(w: number, h: number, format: Format, lang: Lang, top?: number): Box {
  const b = gapLegendBox(w, h, format), labels = [...SUBTHEMES.map((id) => SUBTHEME_LABELS[id][lang]), PACK_LABELS[lang].other], longest = Math.max(...labels.map((t) => t.length));
  const bw = 2 * b.pad + b.size * 1.4 + longest * 0.55 * b.size, y0 = top ?? b.y;
  return { x0: b.x, x1: b.x + Math.max(bw, 24 * 0.55 * b.size), y0, y1: y0 + 2 * b.pad + b.row * (1 + labels.length) + b.size * 1.3 * 2 };
}

/** A box at the top right the pack keeps clear of (its circle lower, else smaller; its labels beside it), set per frame
 *  by draw-clip-frame.ts while the register shows; null = none. */
let packAvoid: Box | null = null;
let packTopMin = 0;
export function setPackTopMin(px: number) { packTopMin = Number.isFinite(px) && px > 0 ? px : 0; }
let packBottomMax = 0;
export function setPackBottomMax(px: number) { packBottomMax = Number.isFinite(px) && px > 0 ? px : 0; }
let headerBeside: { x: number; y: number } | null = null;
const below = (w: number, h: number) => isPortrait(w, h) && packTopMin > 0 && !headerBeside;
export const packHeaderTopNow = (w: number, h: number) => (below(w, h) ? Math.max(packHeaderTop(h), packTopMin) : packHeaderTop(h));
export const packHeaderBottomNow = (w: number, h: number) => (below(w, h) ? packHeaderTopNow(w, h) + packLabelSize(h) * 0.8 * 1.3 : Math.max(packHeaderBottom(h), isPortrait(w, h) ? packTopMin : 0));
/** The header's text: the small petitions' count (if any) and the scale note */
function headerParts(lang: Lang, manifest: unknown): string[] {
  const tot = petitionTotalsOf(manifest as never), fmt = fmtOf(lang);
  return [...(tot?.smallN && tot.smallUnder ? [PACK_LABELS[lang].small(fmt.format(tot.smallN), fmt.format(tot.smallUnder))] : []), PACK_LABELS[lang].note];
}
/** Decides, per frame, whether the header goes beside the top-left legend (the legends measured in setPackLegendAvoid; call after it) */
export function setPackHeader(g: Ctx, w: number, h: number, lang: Lang, manifest: unknown, ui: string) {
  headerBeside = null;
  const top = legendAvoid.filter((b) => b.y0 < h * 0.4);
  if (!isPortrait(w, h) || packTopMin <= 0 || !top.length) return;
  const size = packLabelSize(h) * 0.8, gap = 14 * (h / 1080), x = Math.max(...top.map((b) => b.x1)) + gap, y0 = Math.min(...top.map((b) => b.y0));
  g.font = `500 ${size}px ${ui}`;
  const parts = headerParts(lang, manifest), wide = Math.max(...parts.map((t) => g.measureText(t).width));
  if (x + wide <= w * 0.97 && y0 + parts.length * size * 1.3 <= packTopMin) headerBeside = { x, y: y0 + size * 0.3 };
}
let legendAvoid: Box[] = [];
export function setPackLegendAvoid(rs: { x: number; y: number; w: number; h: number }[]) { legendAvoid = rs.map((r) => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h })); }
/** The center x of the map-phase label (half width `hw`, rows y0..y1): from `x`, moved right (else left) of every legend it meets, inside the frame */
export function mapLabelX(w: number, x: number, hw: number, y0: number, y1: number, gap: number): number {
  const m = 0.03 * w, clamp = (v: number) => Math.min(Math.max(v, m + hw), w - m - hw);
  const meets = (cx: number) => legendAvoid.some((b) => cx - hw - gap < b.x1 && b.x0 < cx + hw + gap && y0 < b.y1 && b.y0 < y1);
  let cx = clamp(x);
  if (!meets(cx)) return cx;
  const right = clamp(Math.max(...legendAvoid.map((b) => b.x1)) + gap + hw);
  if (!meets(right)) return right;
  const left = clamp(Math.min(...legendAvoid.map((b) => b.x0)) - gap - hw);
  return meets(left) ? cx : left;
}
export function setPackAvoid(r: { x: number; y: number; w: number; h: number } | null) { packAvoid = r ? { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h } : null; }
const circleMeets = (cx: number, cy: number, r: number, b: Box, gap: number) => Math.hypot(Math.max(b.x0, Math.min(cx, b.x1)) - cx, Math.max(b.y0, Math.min(cy, b.y1)) - cy) < r + gap;

/** The pack in the frame: the outer circle between the header (with the title line) and the band's bottom, clear of a label column on each side. */
export function packFrame(w: number, h: number, rows: PetitionRow[]) {
  const L = petitionLayoutOf(rows), p = isPortrait(w, h), size = packLabelSize(h), S = h / 1080;
  const top = packHeaderBottomNow(w, h) + size * 1.9, bottom = h * (p ? 0.66 : 0.72), colW = w * (p ? 0.22 : 0.2), gap = 12 * S;
  let R = Math.max(1, Math.min((bottom - top) / 2, w / 2 - 0.03 * w - gap - colW));
  const ox = w / 2;
  let oy = top + Math.min((bottom - top) / 2, R + (bottom - top - 2 * R) / 2);
  // clear of the register: lower in the band first, then smaller (its bottom kept on the band's)
  if (packAvoid && circleMeets(ox, oy, R, packAvoid, gap)) {
    oy = Math.max(oy, bottom - R);
    while (R > 1 && circleMeets(ox, oy, R, packAvoid, gap)) { R -= 2 * S; oy = bottom - R; }
  }
  const k = L.outer.r ? R / L.outer.r : 1;
  return { L, k, ox, oy, outer: { x: ox, y: oy, r: R } as Circle, colW, gap, portrait: p, size, titleY: oy - R - size * 0.5 };
}
const toPx = (f: ReturnType<typeof packFrame>, c: Circle): Circle => ({ x: f.ox + c.x * f.k, y: f.oy + c.y * f.k, r: c.r * f.k });
/** The subthemes' circles in px. */
export function outlinesOf(w: number, h: number, rows: PetitionRow[]): { group: number; c: Circle }[] {
  const f = packFrame(w, h, rows);
  return f.L.groups.map((g) => ({ group: g.group, c: toPx(f, g.c) }));
}
/** The petitions with no clear place, on the map: packed at the map's radii, beside the placed ones (right of them, else left, else below), inside the frame. */
export function mapClusterOf(w: number, h: number, rows: PetitionRow[], placed: ([number, number] | null)[]): { cs: Circle[]; outline: Circle } {
  const S = h / 1080, idx = rows.map((_, i) => i).filter((i) => placed[i] === null).sort((a, b) => rows[b].sig - rows[a].sig || a - b);
  const cs0 = packCircles(idx.map((i) => mapRadius(rows[i].sig, h)), 1.5 * S), e = cs0.length ? enclosing(cs0) : { x: 0, y: 0, r: 0 }, R = e.r + 6 * S;
  const pts = placed.filter((p): p is [number, number] => p !== null), m = 0.06 * Math.min(w, h), gap = 0.04 * w;
  let ax = w * 0.7, ay = h * 0.42;
  if (pts.length) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const right = Math.max(...xs) + gap + R, left = Math.min(...xs) - gap - R;
    if (right + R <= w - m) [ax, ay] = [right, my];
    else if (left - R >= m) [ax, ay] = [left, my];
    else [ax, ay] = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...ys) + gap + R];
  }
  ax = Math.min(Math.max(ax, m + R), w - m - R); ay = Math.min(Math.max(ay, h * 0.24 + R), h * 0.68 - R);
  const cs = new Array<Circle>(rows.length);
  idx.forEach((i, k) => { cs[i] = { x: cs0[k].x - e.x + ax, y: cs0[k].y - e.y + ay, r: cs0[k].r }; });
  return { cs, outline: { x: ax, y: ay, r: R } };
}
export interface PlacedPetition { x: number; y: number; r: number; group: number; hasPlace: boolean; sig: number }
/** Where each petition is at morph `m` (0 on the map, 1 in the pack): an environment one flies from its place (or its group near the city) to the pack;
 * a gray one stays on the map (it fades). */
export function placedPetitions(w: number, h: number, rows: PetitionRow[], project: PetitionFrame['project'], m: number): PlacedPetition[] {
  const f = packFrame(w, h, rows);
  const geo = rows.map((row): [number, number] | null => { const g = project && row.lng !== null && row.lat !== null ? project([row.lng, row.lat]) : null; return g ? [g[0] * w, g[1] * h] : null; });
  const cl = mapClusterOf(w, h, rows, geo);
  return rows.map((row, i) => {
    const g = geo[i], a: Circle = g ? { x: g[0], y: g[1], r: mapRadius(row.sig, h) } : cl.cs[i], pc = f.L.pack[i], pk = pc ? toPx(f, pc) : a;
    return { x: a.x + (pk.x - a.x) * m, y: a.y + (pk.y - a.y) * m, r: a.r + (pk.r - a.r) * m, group: row.group, hasPlace: g !== null, sig: row.sig };
  });
}
export const unitRadius = petitionUnitR;
/** Dark or white text on a fill, whichever has the higher contrast (WCAG relative luminance). */
export function textOn(fill: string): string {
  const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(fill.slice(i, i + 2), 16))), Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (1.05 / (Y + 0.05)) > ((Y + 0.05) / (0.0109 + 0.05)) ? '#ffffff' : '#0d1117';
}

export const LABEL_MAX = 18, LABEL_FLOOR = 14;
type Measure = (t: string, size: number) => number;
/** The name as one line, or split in two or three at spaces; the narrowest first (fewer lines first on a tie). */
function nameLines(name: string, size: number, measure: Measure): string[][] {
  const words = name.split(' '), out: string[][] = [[name]];
  for (let a = 1; a < words.length; a++) {
    out.push([words.slice(0, a).join(' '), words.slice(a).join(' ')]);
    for (let b = a + 1; b < words.length; b++) out.push([words.slice(0, a).join(' '), words.slice(a, b).join(' '), words.slice(b).join(' ')]);
  }
  const wide = (ls: string[]) => Math.max(...ls.map((t) => measure(t, size)));
  return out.sort((x, y) => wide(x) - wide(y) || x.length - y.length);
}
/** The fewest lines whose widest is within `maxW`, else the narrowest split. */
const wrapTo = (name: string, size: number, maxW: number, measure: Measure) => { const all = nameLines(name, size, measure); return [...all].sort((a, b) => a.length - b.length).find((ls) => ls.every((t) => measure(t, size) <= maxW)) ?? all[0]; };
/** Whether `lines` centered on a circle of radius r fit inside it (each line within the chord at its top or bottom edge, 8 % margin). */
export function linesFit(lines: string[], size: number, r: number, measure: Measure): boolean {
  const lh = size * 1.15, total = lines.length * lh;
  return lines.every((t, j) => { const dy = Math.abs(-total / 2 + lh * (j + 0.5)) + lh / 2; return dy < r && measure(t, size) <= 2 * Math.sqrt(r * r - dy * dy) * 0.92; });
}
export interface InsideLabel { i: number; lines: string[]; size: number; x: number; y: number }
/** A label beside the pack: its lines, its box, its pin (from the target circle's edge to the label; horizontal, or one right-angle bend). */
export interface Callout { kind: 'group' | 'name'; i: number; lines: string[]; size: number; side: 'left' | 'right'; x: number; y: number; width: number; height: number; pin: Pt[]; target: Circle; clear: boolean }
export const calloutBox = (c: Callout): Box => (c.side === 'right' ? { x0: c.x, x1: c.x + c.width, y0: c.y - c.height / 2, y1: c.y + c.height / 2 } : { x0: c.x - c.width, x1: c.x, y0: c.y - c.height / 2, y1: c.y + c.height / 2 });
const boxesMeet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Every label of the pack: the names inside their circles where they fit; the subthemes' labels and the names that do not fit, beside the pack in a
 * column on the side of their circle, stacked without overlap below the header and clear of `avoid` (the top-left legend), with their pins. */
export function packLabelsOf(w: number, h: number, rows: PetitionRow[], groups: PetitionGroup[], lang: Lang, measure: Measure, avoid: Box[] = []): { inside: InsideLabel[]; callouts: Callout[] } {
  if (packAvoid) avoid = [...avoid, packAvoid];
  const f = packFrame(w, h, rows), S = h / 1080, fmt = fmtOf(lang), inside: InsideLabel[] = [], pending: Omit<Callout, 'side' | 'x' | 'y' | 'pin' | 'clear'>[] = [];
  const colMax = f.colW - 4 * S;
  for (const g of f.L.groups) {
    const gr = groups.find((x) => x.id === SUBTHEMES[g.group]);
    if (!gr) continue;
    const size = f.size, lines = [...wrapTo(SUBTHEME_LABELS[gr.id][lang], size, colMax, measure), `${gr.n} · ${fmt.format(gr.sig)}`];
    pending.push({ kind: 'group', i: g.group, lines, size, width: Math.max(...lines.map((t) => measure(t, size))), height: lines.length * size * 1.15, target: toPx(f, g.c) });
  }
  rows.forEach((row, i) => {
    const pc = f.L.pack[i];
    if (!row.name || !pc) return;
    const c = toPx(f, pc), sig = fmt.format(row.sig);
    for (let px = LABEL_MAX; px >= LABEL_FLOOR; px--) {
      const size = px * S, hit = nameLines(row.name[lang], size, measure).sort((a, b) => a.length - b.length).map((nl) => [...nl, sig]).find((ls) => linesFit(ls, size, c.r, measure));
      if (hit) { inside.push({ i, lines: hit, size, x: c.x, y: c.y }); return; }
    }
    const size = LABEL_FLOOR * S, lines = [...wrapTo(row.name[lang], size, colMax, measure), sig];
    pending.push({ kind: 'name', i, lines, size, width: Math.max(...lines.map((t) => measure(t, size))), height: lines.length * size * 1.15, target: c });
  });
  const callouts: Callout[] = [], sp = 6 * S, yMax = packBottomMax > 0 ? Math.min(f.oy + f.outer.r + f.size * 2, packBottomMax) : f.oy + f.outer.r + f.size * 2;
  for (const side of ['left', 'right'] as const) {
    const ax = side === 'right' ? f.outer.x + f.outer.r + f.gap : f.outer.x - f.outer.r - f.gap, colBox: Box = side === 'right' ? { x0: ax, x1: ax + f.colW, y0: 0, y1: h } : { x0: ax - f.colW, x1: ax, y0: 0, y1: h };
    // the column starts under the header and under any box to avoid that shares its x
    const yMin = Math.max(packHeaderBottomNow(w, h) + sp, ...avoid.filter((b) => boxesMeet(b, colBox)).map((b) => b.y1 + sp));
    const mine = pending.filter((p) => (p.target.x >= f.outer.x ? 'right' : 'left') === side).sort((a, b) => a.target.y - b.target.y);
    const ys: number[] = [];
    mine.forEach((p, j) => { const prev = j ? ys[j - 1] + mine[j - 1].height / 2 + sp : yMin; ys.push(Math.max(p.target.y, prev + p.height / 2)); });
    for (let j = mine.length - 1; j >= 0; j--) { const next = j < mine.length - 1 ? ys[j + 1] - mine[j + 1].height / 2 - sp : yMax; ys[j] = Math.min(ys[j], next - mine[j].height / 2); }
    mine.forEach((p, j) => {
      const y = ys[j], t = p.target, dy = y - t.y, end: Pt = [side === 'right' ? ax - 4 * S : ax + 4 * S, y];
      // a pin leaves the circle's edge at the label's height; when the label sits above or below the circle, it leaves its top or bottom and bends once
      const pin: Pt[] = Math.abs(dy) < t.r * 0.9 ? [[t.x + (side === 'right' ? 1 : -1) * Math.sqrt(t.r * t.r - dy * dy), y], end] : leaderPath([t.x, t.y + Math.sign(dy) * t.r], end, 'v');
      const c: Callout = { ...p, side, x: ax, y, pin, clear: true };
      const b = calloutBox(c);
      c.clear = b.y0 >= yMin - 1e-6 && b.y1 <= yMax + 1e-6 && b.x0 >= 0 && b.x1 <= w && !avoid.some((a) => boxesMeet(a, b));
      callouts.push(c);
    });
  }
  return { inside, callouts };
}

function drawLines(g: Ctx, lines: string[], x: number, y: number, size: number, align: CanvasTextAlign, colors: CardColors, fill?: string) {
  const lh = size * 1.15;
  g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  lines.forEach((t, j) => {
    const yy = y - (lines.length * lh) / 2 + lh * (j + 0.5);
    g.font = `${j === lines.length - 1 ? 600 : 700} ${size}px ${colors.ui}`;
    if (fill) { g.fillStyle = fill; g.fillText(t, x, yy); }
    else { g.lineWidth = size * 0.3; g.strokeStyle = colors.panel; g.strokeText(t, x, yy); g.fillStyle = colors.text; g.fillText(t, x, yy); }
  });
}

export function drawPetitionPack(g: Ctx, w: number, h: number, p: { step: StoryStep; u: number; quiet: number; lang: Lang; colors: CardColors; f: PetitionFrame; format?: Format; legendTop?: number }): boolean {
  // The pack waits `petitionPack.delay` seconds (the camera's flight from Romania to Cluj-Napoca)
  const delay = (p.step.petitionPack as { delay?: number } | undefined)?.delay ?? 0;
  const { step, quiet, lang, colors, f } = p, u = p.u - delay, rows = petitionRowsOf(f.manifest), format = p.format ?? (isPortrait(w, h) ? (h / w > 1.5 ? '9x16' : '4x5') : '16x9');
  if (!step.petitionPack || !rows.length || u < 0) return false;
  const reduced = f.grow === false, ph = petitionPhaseAt(u, reduced, (step.petitionPack as { still?: number } | undefined)?.still), S = h / 1080, minR = 2 * S, size = packLabelSize(h);
  if (ph.circles <= 0) return false;
  g.save();
  if (ph.veil > 0) { g.globalAlpha = 0.82 * ph.veil * quiet; g.fillStyle = colors.panel; g.fillRect(0, 0, w, h); }
  const pl = placedPetitions(w, h, rows, f.project, ph.morph);
  // on the map: the group with no clear place, its dashed outline and its label (they go as the circles fly)
  if (ph.mapNote > 0.01 && pl.some((c) => !c.hasPlace)) {
    const geo = rows.map((r): [number, number] | null => { const q = f.project && r.lng !== null && r.lat !== null ? f.project([r.lng, r.lat]) : null; return q ? [q[0] * w, q[1] * h] : null; });
    const o = mapClusterOf(w, h, rows, geo).outline;
    g.globalAlpha = 0.8 * ph.mapNote * quiet; g.strokeStyle = colors.text; g.lineWidth = Math.max(1, 1.2 * S); g.setLineDash([5 * S, 4 * S]);
    g.beginPath(); g.arc(o.x, o.y, o.r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.globalAlpha = ph.mapNote * quiet;
    const ls = [PACK_LABELS[lang].offTitle, PACK_LABELS[lang].offWhat], ly = o.y - o.r - size * 1.4, lh = size * 0.9 * 1.15;
    const hw = Math.max(...ls.map((t, j) => { g.font = `${j === ls.length - 1 ? 600 : 700} ${size * 0.9}px ${colors.ui}`; return g.measureText(t).width; })) / 2 + size * 0.15;
    drawLines(g, ls, mapLabelX(w, Math.min(Math.max(o.x, w * 0.25), w * 0.75), hw, ly - lh, ly + lh, 10 * S), ly, size * 0.9, 'center', colors);
  }
  // the gray ones first (under), then the environment ones; a petition with no clear place has a thin dashed outline on the map only
  for (const pass of [false, true]) pl.forEach((c) => {
    if (isEnv(rows[pl.indexOf(c)]) !== pass) return;
    const a = (pass ? ph.circles : ph.gray) * quiet;
    if (a <= 0) return;
    const col = pass ? KIT_SUBTHEME[SUBTHEMES[c.group]] : { fill: KIT_OTHER, outline: KIT_OTHER_DARK };
    g.beginPath(); g.arc(c.x, c.y, Math.max(c.r, minR), 0, Math.PI * 2);
    g.globalAlpha = (pass ? 0.9 : GRAY_ALPHA) * a; g.fillStyle = col.fill; g.fill();
    g.globalAlpha = (pass ? 0.95 : 0.6) * a; g.strokeStyle = col.outline; g.lineWidth = Math.max(1, 1.3 * S); g.setLineDash(c.hasPlace || ph.morph > 0 ? [] : [4 * S, 3 * S]); g.stroke(); g.setLineDash([]);
  });
  if (ph.outline > 0.01) {
    const fr = packFrame(w, h, rows), A = ph.outline * quiet, fmt = fmtOf(lang), tot = petitionTotalsOf(f.manifest);
    // the outer circle and the subthemes' circles (a light wash of their green), the title above the outer one
    g.globalAlpha = 0.7 * A; g.strokeStyle = colors.text; g.lineWidth = Math.max(1.4, 1.6 * S);
    g.beginPath(); g.arc(fr.outer.x, fr.outer.y, fr.outer.r, 0, Math.PI * 2); g.stroke();
    for (const { group, c } of outlinesOf(w, h, rows)) {
      const col = KIT_SUBTHEME[SUBTHEMES[group]];
      g.beginPath(); g.arc(c.x, c.y, c.r, 0, Math.PI * 2); g.globalAlpha = 0.14 * A; g.fillStyle = col.fill; g.fill(); g.globalAlpha = 0.9 * A; g.strokeStyle = col.outline; g.lineWidth = Math.max(1.2, 1.4 * S); g.stroke();
    }
    g.globalAlpha = A;
    if (tot) { g.font = `700 ${size * 1.1}px ${colors.ui}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = size * 0.3; g.strokeStyle = colors.panel; const t = PACK_LABELS[lang].title(fmt.format(tot.n), fmt.format(tot.sig)); g.strokeText(t, fr.outer.x, fr.titleY); g.fillStyle = colors.text; g.fillText(t, fr.outer.x, fr.titleY); }
    // the names and the subthemes' labels
    const measure: Measure = (t, px) => { g.font = `700 ${px}px ${colors.ui}`; return g.measureText(t).width; };
    const lab = packLabelsOf(w, h, rows, petitionGroupsOf(f.manifest), lang, measure, [topLegendBox(w, h, format, lang, p.legendTop)]);
    for (const lb of lab.inside) drawLines(g, lb.lines, lb.x, lb.y, lb.size, 'center', colors, textOn(KIT_SUBTHEME[SUBTHEMES[rows[lb.i].group]].fill));
    for (const c of lab.callouts) {
      g.globalAlpha = 0.85 * A; g.strokeStyle = colors.text; g.lineWidth = Math.max(1, 1.1 * S); g.setLineDash([]);
      strokeLeader(g, c.pin[0], c.pin[c.pin.length - 1], c.pin.length > 2 ? 'v' : 'h');
      g.globalAlpha = A; drawLines(g, c.lines, c.x, c.y, c.size, c.side === 'right' ? 'left' : 'right', colors);
    }
    // the header: the small petitions' count and the scale note
    const parts = headerParts(lang, f.manifest);
    g.globalAlpha = A; g.fillStyle = colors.text; g.textBaseline = 'top'; g.font = `500 ${size * 0.8}px ${colors.ui}`;
    if (headerBeside && isPortrait(w, h)) { g.textAlign = 'left'; parts.forEach((t, j) => g.fillText(t, headerBeside!.x, headerBeside!.y + j * size * 0.8 * 1.3)); }
    else { g.textAlign = 'center'; g.fillText(parts.join(' · '), w / 2, packHeaderTopNow(w, h)); }
  }
  g.restore();
  return true;
}
