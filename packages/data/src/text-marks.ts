// The kit's one mechanism to stress a word in a text drawn on the frame (the cues' pill, the cards' headline and dek, the chart card of the
// unit dots). A word between double square brackets, `[[green]]`, is drawn bold in the accent color; the brackets are never shown, and every other reader of the text (subtitles, the
// post texts, the speed rules, the schema) gets the plain words (`fillNumbers` strips them, `fillMarked` keeps them for the drawing). Not for credits or proper names.
/** `kind`: '' the kit's green stress, '!' the warm accent for the one figure of the frame (`[[!19]]`), '=' the warm tint behind a word (`[[=Cluj-Napoca]]`, the text keeps its own ink). */
export type MarkKind = '' | '!' | '=';
export interface Seg { t: string; mark: boolean; kind?: MarkKind }
// The inside of a mark holds no bracket: a run of `[` is never rescanned, so a long or broken text stays linear.
const MARK = /\[\[([^[\]]+)\]\]/g;

export const hasMarks = (s: string) => /\[\[[^[\]]+\]\]/.test(s);
export const stripMarks = (s: string) => s.replace(MARK, (_m, t: string) => t.replace(/^[!=]/, ''));
export const kindOf = (inner: string): MarkKind => (inner[0] === '!' || inner[0] === '=' ? inner[0] : '');
/** The text cut into plain and marked runs, in order (the brackets gone). */
export function splitMarks(s: string): Seg[] {
  const out: Seg[] = []; let at = 0;
  for (const m of s.matchAll(MARK)) { if (m.index! > at) out.push({ t: s.slice(at, m.index), mark: false }); { const k = kindOf(m[1]); out.push(k ? { t: m[1].slice(1), mark: true, kind: k } : { t: m[1], mark: true }); } at = m.index! + m[0].length; }
  if (at < s.length) out.push({ t: s.slice(at), mark: false });
  return out;
}

/** The stress color: the kit's accent green, and the darker one where the accent does not keep 3:1 over the panel (large text). */
export const MARK_COLOR = '#3E9B3A', MARK_COLOR_DARK = '#2c7a29';
export function parseRgb(c: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(c.trim());
  if (hex) { let h = hex[1]; if (h.length <= 4) h = [...h].map((x) => x + x).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c.trim());
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}
const lum = ([r, g, b]: [number, number, number]) => { const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export function contrast(a: [number, number, number], b: [number, number, number]) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
export function markColorFor(panel: string): string {
  const p = parseRgb(panel), m = parseRgb(MARK_COLOR)!;
  return p && contrast(m, p) >= 3 ? MARK_COLOR : MARK_COLOR_DARK;
}

/** How many warm marks (`[[!..]]` or `[[=..]]`) a list of texts drawn on one frame holds; the rule is one at most per frame. */
export const warmMarksIn = (texts: string[]) => texts.reduce((n, t) => n + [...t.matchAll(MARK)].filter((m) => kindOf(m[1]) !== '').length, 0);

/** The warm ink and its tint behind a word. The theme gives them (`ui.accent-warm`, `ui.accent-warm-tint`, read into the card colors); without a theme's own, these by the panel: terracotta on a light one, amber on a dark one. */
export interface WarmInk { ink: string; tint: string }
export const WARM_LIGHT: WarmInk = { ink: '#9a3412', tint: '#e8dfdc' }, WARM_DARK: WarmInk = { ink: '#f59e0b', tint: '#4a3a14' };
export function warmInkFor(panel: string): WarmInk { const p = parseRgb(panel); return p && lum(p) < 0.18 ? WARM_DARK : WARM_LIGHT; }
