// The question field on the clip's frame (the app's question field drawn as it is used: the question typed, a caret,
// the fragment that acts lit in the accent), the one counter, and the two bars (the circle against the walk). Pure
// layout + drawing on the clip's 2D canvas (core/ask-clip.ts gives the frame); every number from the manifest's
// `school-walk` row, nothing drawn when one is missing (null over wrong).
import type { Manifest } from '@orizont3d/data/manifest';
import type { Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import { ASK_ACCENT, counterValue, type AskFrame } from '../../core/ask-clip';
import { fmt, inkFor, roundRect, safeArea, stat, textPx, type Ctx, type L10n, type Rect } from './common';

const T = {
  label: { en: 'Ask the map', ro: 'Întreabă harta' },
  circle: { en: 'schools in the {m} m circle', ro: 'școli în cercul de {m} m' },
  walk: { en: 'schools in the {min}-minute walking isochrone', ro: 'școli în izocrona pe jos de {min} min' },
  walkSub: { en: '{n} in a straight line · on the street network, {v} km/h, estimated', ro: '{n} în linie dreaptă · pe rețeaua de străzi, {v} km/h, estimată' },
  barsTitle: { en: 'The same question, two rules', ro: 'Aceeași întrebare, două reguli' },
  barCircle: { en: 'straight line, {m} m', ro: 'linie dreaptă, {m} m' },
  barWalk: { en: 'walking isochrone (estimated), {min} min', ro: 'izocronă pe jos (estimată), {min} min' },
  straight: { en: 'Straight line', ro: 'Linie dreaptă' },
  onFoot: { en: 'Walking isochrone', ro: 'Izocronă pe jos' },
  method: { en: 'Method', ro: 'Metoda' },
  barsSource: { en: 'Schools: OpenStreetMap (ODbL); the walk is a model', ro: 'Școli: OpenStreetMap (ODbL); mersul e un model' },
} satisfies Record<string, L10n>;

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);

export function fieldBox(w: number, h: number, format: Format): Rect {
  const a = safeArea(w, h, format), px = textPx(w, h);
  const bw = format === '16x9' ? a.w * 0.62 : a.w;
  return { x: a.x + (a.w - bw) / 2, y: a.y + (format === '16x9' ? a.h * 0.03 : a.h * 0.08) + px * 1.4, w: bw, h: px * 3.2 };
}

/** The question broken into lines no wider than `maxW`, each with its first character's index (so typing does not
 *  move the words already typed: the layout is the whole question's). */
export function fieldLines(g: Pick<Ctx, 'measureText'>, text: string, maxW: number): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  let line = '', start = 0, i = 0;
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxW) { out.push({ text: line, start }); start = i; line = word; } else line = next;
    i += word.length + 1;
  }
  out.push({ text: line, start });
  return out;
}

export function drawAskField(g: Ctx, w: number, h: number, format: Format, f: NonNullable<AskFrame['field']>, lang: Lang, colors: { ui: string }) {
  const px = textPx(w, h), b = fieldBox(w, h, format), size = Math.round(px * (format === '16x9' ? 1.25 : 1.15)), pad = px * 0.9;
  g.save();
  g.font = `500 ${size}px ${colors.ui}`;
  const lines = fieldLines(g, f.text, b.w - pad * 2);
  const lh = size * 1.3, bh = Math.max(b.h, lines.length * lh + pad * 1.6);
  // The label over the field, as in the app's panel.
  // Dark on a white halo: 4.5:1 or more on any map under it.
  g.textBaseline = 'bottom'; g.font = `600 ${Math.round(px * 0.8)}px ${colors.ui}`; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = px * 0.3; g.strokeText(T.label[lang], b.x + 2, b.y - px * 0.3);
  g.fillStyle = '#06141b'; g.fillText(T.label[lang], b.x + 2, b.y - px * 0.3);
  roundRect(g, b.x, b.y, b.w, bh, px * 0.5); g.fillStyle = 'rgba(255,255,255,0.97)'; g.fill();
  g.lineWidth = Math.max(1.5, px * 0.08 + px * 0.18 * f.pulse); g.strokeStyle = f.pulse > 0.05 ? ASK_ACCENT : '#8fa6ae'; g.stroke();
  g.font = `500 ${size}px ${colors.ui}`; g.textBaseline = 'middle';
  const y0 = b.y + (bh - lines.length * lh) / 2 + lh / 2;
  let caretX = b.x + pad, caretY = y0;
  lines.forEach((ln, k) => {
    const y = y0 + k * lh, vis = Math.max(0, Math.min(ln.text.length, f.shown - ln.start)), text = ln.text.slice(0, vis);
    const x = b.x + pad;
    if (f.hl && f.hlAlpha > 0) {
      const s = Math.max(f.hl.start, ln.start), e = Math.min(f.hl.end, ln.start + vis);
      if (e > s) {
        const x1 = x + g.measureText(ln.text.slice(0, s - ln.start)).width, x2 = x + g.measureText(ln.text.slice(0, e - ln.start)).width;
        g.globalAlpha = f.hlAlpha; roundRect(g, x1 - px * 0.15, y - lh * 0.46, x2 - x1 + px * 0.3, lh * 0.92, px * 0.25); g.fillStyle = ASK_ACCENT; g.fill(); g.globalAlpha = 1;
      }
    }
    g.fillStyle = '#06141b'; g.fillText(text, x, y);
    if (f.hl && f.hlAlpha > 0.5) {
      const s = Math.max(f.hl.start, ln.start), e = Math.min(f.hl.end, ln.start + vis);
      if (e > s) { g.fillStyle = '#ffffff'; g.fillText(ln.text.slice(s - ln.start, e - ln.start), x + g.measureText(ln.text.slice(0, s - ln.start)).width, y); }
    }
    if (f.shown >= ln.start && (k === lines.length - 1 || f.shown < lines[k + 1].start)) { caretX = x + g.measureText(text).width + px * 0.08; caretY = y; }
  });
  if (f.caret) { g.fillStyle = '#06141b'; g.fillRect(caretX, caretY - size * 0.6, Math.max(2, px * 0.09), size * 1.2); }
  g.restore();
}

export function counterBox(w: number, h: number, format: Format): Rect {
  const a = safeArea(w, h, format), bw = format === '16x9' ? a.w * 0.27 : a.w * 0.6, bh = textPx(w, h) * 7.2;
  return { x: a.x + a.w - bw, y: a.y + a.h * (format === '16x9' ? 0.3 : 0.3), w: bw, h: bh };
}

/** The counter's words: the value, its line and (with the walk) the line under it; null when a number is missing. */
export function counterText(c: NonNullable<AskFrame['counter']>, manifest: Manifest | null, lang: Lang) {
  const nC = stat(manifest, 'school-walk.n_circle'), nW = stat(manifest, 'school-walk.n_walk'), m = stat(manifest, 'school-walk.circle_m'), min = stat(manifest, 'school-walk.minutes'), v = stat(manifest, 'school-walk.speed_kmh');
  if (nC === null || nW === null || m === null || min === null || v === null) return null;
  const walk = c.walk >= 1;
  return {
    value: fmt(counterValue(c, nC, nW), lang, 0),
    line: walk ? fill(T.walk[lang], { min: fmt(min, lang, 0) }) : fill(T.circle[lang], { m: fmt(m, lang, 0) }),
    sub: walk ? fill(T.walkSub[lang], { n: fmt(nC, lang, 0), v: fmt(v, lang, 1) }) : null,
  };
}

export function drawAskCounter(g: Ctx, w: number, h: number, format: Format, c: NonNullable<AskFrame['counter']>, manifest: Manifest | null, lang: Lang, colors: { ui: string; bg?: string }) {
  const t = counterText(c, manifest, lang); if (!t) return;
  const px = textPx(w, h), b = counterBox(w, h, format), ink = inkFor(colors.bg), pad = px * 0.9;
  g.save(); g.globalAlpha = c.alpha;
  roundRect(g, b.x, b.y, b.w, b.h, px * 0.6); g.fillStyle = ink.card; g.fill();
  g.textBaseline = 'top'; g.fillStyle = ink.dark ? '#ffffff' : ASK_ACCENT; g.font = `800 ${Math.round(px * 3.4)}px ${colors.ui}`; g.fillText(t.value, b.x + pad, b.y + pad * 0.6);
  g.fillStyle = ink.text; g.font = `600 ${Math.round(px * 0.95)}px ${colors.ui}`; g.fillText(t.line, b.x + pad, b.y + pad * 0.6 + px * 3.8, b.w - pad * 2);
  if (t.sub) { g.fillStyle = ink.muted; g.font = `400 ${Math.round(px * 0.75)}px ${colors.ui}`; g.fillText(t.sub, b.x + pad, b.y + pad * 0.6 + px * 5.1, b.w - pad * 2); }
  g.restore();
}

/** The two bars' words and values; null when a number is missing. */
export function barsData(manifest: Manifest | null, lang: Lang) {
  const nC = stat(manifest, 'school-walk.n_circle'), nW = stat(manifest, 'school-walk.n_walk'), m = stat(manifest, 'school-walk.circle_m'), min = stat(manifest, 'school-walk.minutes');
  if (nC === null || nW === null || m === null || min === null) return null;
  return { title: T.barsTitle[lang], source: T.barsSource[lang], bars: [
    { label: fill(T.barCircle[lang], { m: fmt(m, lang, 0) }), value: nC, hollow: true },
    { label: fill(T.barWalk[lang], { min: fmt(min, lang, 0) }), value: nW, hollow: false },
  ] };
}

/** The bars card's layout from its content, in px from the card's top: each row's label, its bar, then a fixed gap
 *  before the source line, the card's height after it (no fixed height that a bar could run past). Pure. */
export function barsLayout(px: number, n: number) {
  const pad = px * 0.9, title = px * 0.95 * 1.3, label = px * 0.8 * 1.3, barH = px * 1.2, rowGap = px * 0.7, srcGap = px * 0.9, src = px * 0.66 * 1.35;
  const rows: { label: number; bar: number; barH: number }[] = [];
  let y = pad + title + px * 0.5;
  for (let i = 0; i < n; i++) { rows.push({ label: y, bar: y + label, barH }); y += label + barH + rowGap; }
  const lastBottom = rows.length ? rows[rows.length - 1].bar + barH : y;
  const source = lastBottom + srcGap;
  return { pad, rows, source, height: source + src + pad, barH };
}

export function drawAskBars(g: Ctx, w: number, h: number, format: Format, b0: NonNullable<AskFrame['bars']>, manifest: Manifest | null, lang: Lang, colors: { ui: string; bg?: string }) {
  const d = barsData(manifest, lang); if (!d) return;
  const px = textPx(w, h), box = { ...counterBox(w, h, format) }, ink = inkFor(colors.bg);
  const L = barsLayout(px, d.bars.length), pad = L.pad;
  box.h = L.height;
  const max = Math.max(...d.bars.map((x) => x.value)) || 1, barW = box.w - pad * 2 - px * 2.2, barH = L.barH;
  g.save(); g.globalAlpha = b0.alpha;
  roundRect(g, box.x, box.y, box.w, box.h, px * 0.6); g.fillStyle = ink.card; g.fill();
  g.textBaseline = 'top'; g.fillStyle = ink.text; g.font = `700 ${Math.round(px * 0.95)}px ${colors.ui}`; g.fillText(d.title, box.x + pad, box.y + pad, box.w - pad * 2);
  d.bars.forEach((bar, i) => {
    const y = box.y + L.rows[i].label;
    g.fillStyle = ink.text; g.font = `500 ${Math.round(px * 0.8)}px ${colors.ui}`; g.fillText(bar.label, box.x + pad, y, box.w - pad * 2);
    const len = (barW * bar.value * b0.grow) / max, by = box.y + L.rows[i].bar;
    g.strokeStyle = ASK_ACCENT; g.lineWidth = Math.max(1.5, px * 0.1); g.fillStyle = ASK_ACCENT;
    if (bar.hollow) g.strokeRect(box.x + pad, by, Math.max(1, len), barH); else g.fillRect(box.x + pad, by, len, barH);
    g.fillStyle = ink.text; g.font = `700 ${Math.round(px * 1.05)}px ${colors.ui}`; g.fillText(fmt(bar.value, lang, 0), box.x + pad + len + px * 0.4, by);
  });
  g.fillStyle = ink.muted; g.font = `400 ${Math.round(px * 0.66)}px ${colors.ui}`; g.fillText(d.source, box.x + pad, box.y + L.source, box.w - pad * 2);
  g.restore();
}

/** The frame's words for the descriptions track and the alt text. */
export function askText(f: AskFrame, manifest: Manifest | null, lang: Lang): string {
  const parts: string[] = [];
  if (f.field) parts.push(f.field.text.slice(0, f.field.shown));
  if (f.counter) { const t = counterText(f.counter, manifest, lang); if (t) parts.push(`${t.value} ${t.line}${t.sub ? ` (${t.sub})` : ''}`); }
  if (f.bars) { const d = barsData(manifest, lang); if (d) parts.push(`${d.title}: ${d.bars.map((b) => `${b.label} ${b.value}`).join(', ')}`); }
  return parts.join('. ');
}

/** The method switch under the counter, the same control as the search's mode: two segments, the pressed one filled in
 *  the accent (white text 5.9:1), the other outlined; the pressed one also bold. */
export function toggleBox(w: number, h: number, format: Format): Rect {
  const c = counterBox(w, h, format), px = textPx(w, h);
  return { x: c.x, y: c.y + c.h + px * 0.8, w: c.w, h: px * 2.4 };
}
export function drawAskToggle(g: Ctx, w: number, h: number, format: Format, tg: NonNullable<AskFrame['toggle']>, lang: Lang, colors: { ui: string; bg?: string }) {
  const px = textPx(w, h), b = toggleBox(w, h, format), ink = inkFor(colors.bg), half = b.w / 2;
  g.save(); g.globalAlpha = tg.alpha;
  roundRect(g, b.x, b.y, b.w, b.h, b.h / 2); g.fillStyle = ink.card; g.fill();
  g.lineWidth = Math.max(1.5, px * 0.08); g.strokeStyle = ASK_ACCENT; g.stroke();
  const seg = (i: 0 | 1, label: string) => {
    const on = (i === 1) === (tg.on >= 0.5), x = b.x + i * half;
    if (on) { roundRect(g, x + px * 0.2, b.y + px * 0.2, half - px * 0.4, b.h - px * 0.4, (b.h - px * 0.4) / 2); g.fillStyle = ASK_ACCENT; g.fill(); }
    g.fillStyle = on ? '#ffffff' : ink.text; g.font = `${on ? 800 : 500} ${Math.round(px * 0.95)}px ${colors.ui}`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + half / 2, b.y + b.h / 2, half - px);
  };
  seg(0, T.straight[lang]); seg(1, T.onFoot[lang]);
  g.restore();
}
