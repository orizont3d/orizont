// Drawing and wrapping of a text with `[[marked]]` words (core/text-marks.ts): the marked words in bold and the stress color, the measure and the wrapping counting their bold width.
import { hasMarks, markColorFor, splitMarks, warmInkFor, type MarkKind, type WarmInk } from '@orizont3d/data/text-marks';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Measure = (text: string, font: string) => number;
/** The bold face of a font string (`500 24px ui` -> `700 24px ui`). */
export const boldOf = (font: string) => font.replace(/^(italic\s+)?\d+/, (_m, i?: string) => `${i ?? ''}700`);

/** Words with their mark, a mark kept across the words of one `[[...]]` run. */
type Tok = { w: string; mark: boolean; kind?: MarkKind };
function tokens(text: string): Tok[] {
  // Words split on ASCII spaces only, so a no-break space (\u00a0) keeps "8 h 32 min" whole A word right after a mark
  // with no space between ("[[verde]].") is glued to it, not spaced
  const segs = splitMarks(text);
  return segs.flatMap((s, k) => s.t.split(/[ \t\n\r]+/).filter(Boolean).map((w, j) => ({ w, mark: s.mark, kind: s.kind, ...(k > 0 && j === 0 && !/^\s/.test(s.t) && !/\s$/.test(segs[k - 1].t) ? { glue: true } : {}) })));
}
const lineOf = (ws: Tok[]) => {
  // a run is the marked tokens of one kind in a row; it is closed and reopened where the kind changes or a plain word comes
  let out = '', open: string | null = null;
  ws.forEach((x, i) => {
    const run = x.mark ? x.kind ?? '' : null, sp = i && !(x as { glue?: boolean }).glue ? ' ' : '';
    if (open !== null && run !== open) { out += ']]'; open = null; }
    if (run !== null && open === null) { out += `${sp}[[${run}${x.w}`; open = run; } else out += `${sp}${x.w}`;
  });
  return open !== null ? `${out}]]` : out;
};

/** The width of a line (marks kept) in px. */
export function measureMarked(line: string, font: string, measure: Measure): number {
  if (!hasMarks(line)) return measure(line, font);
  return splitMarks(line).reduce((a, s) => a + measure(s.t, s.mark ? boldOf(font) : font), 0);
}
/** Greedy wrapping of a marked text into lines no wider than `max`; each line keeps its marks (`[[a b]]` split across a break is closed and reopened). */
export function wrapMarked(text: string, font: string, max: number, measure: Measure): string[] {
  const out: { w: string; mark: boolean }[][] = []; let cur: { w: string; mark: boolean }[] = [];
  for (const t of tokens(text)) {
    const next = [...cur, t];
    // a glued word (punctuation right after a mark) never starts a line: it stays with the word before
    if (cur.length && !(t as { glue?: boolean }).glue && measureMarked(lineOf(next), font, measure) > max) { out.push(cur); cur = [t]; } else cur = next;
  }
  if (cur.length) out.push(cur);
  return out.map(lineOf);
}
/** Draws one line with its marked words stressed: `x` is its left edge, its centre or its right edge by `align`; the context's fill color is the plain words'. */
export function drawMarked(g: Ctx, line: string, x: number, y: number, align: 'left' | 'center' | 'right', font: string, panel: string, warm?: WarmInk) {
  if (!hasMarks(line)) { g.textAlign = align; g.font = font; g.fillText(line, x, y); return; }
  const segs = splitMarks(line), width = (s: { t: string; mark: boolean }) => { g.font = s.mark ? boldOf(font) : font; return g.measureText(s.t).width; };
  const total = segs.reduce((a, s) => a + width(s), 0), plain = g.fillStyle;
  let cx = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
  g.textAlign = 'left';
  const w = warm ?? warmInkFor(panel), size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
  for (const s of segs) {
    g.font = s.mark ? boldOf(font) : font;
    const sw = g.measureText(s.t).width;
    if (s.kind === '=') { g.fillStyle = w.tint; g.fillRect(cx - size * 0.15, y - size * 0.05, sw + size * 0.3, size * 1.2); g.fillStyle = plain; }   // the tint behind the word, the word in the line's own ink
    else g.fillStyle = s.kind === '!' ? w.ink : s.mark ? markColorFor(panel) : plain;
    g.fillText(s.t, cx, y); cx += sw;
  }
  g.fillStyle = plain; g.textAlign = align;
}
