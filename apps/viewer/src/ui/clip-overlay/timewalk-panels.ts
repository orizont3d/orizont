// Every figure is from the manifest (district_sources: the `dated` series and the counts). Drawn on the steps whose
// reveal runs in the 'timewalk' style; in 16:9 the whole set, in 4:5 and 9:16 the left panel alone, narrower.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import type { Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

// tw-0-done style.css :root
const TW = { ink: '#2a211a', muted: '#6b5d50', panel: 'rgb(251, 247, 238)', line: '#e2d6c1', accent: '#1d3c78', bar: '#cdb994',
  eras: ['#8e3b2c', '#b5643c', '#c99a4d', '#d9c29b', '#e8e1d3'], stops: [1500, 1700, 1850, 1945], unknown: '#f4f8fa', gold: '#f2b630', raised: '#fffaf0' };
// The time line on OUR data, from the step's own years (fx.reveal.from / to), not the demo's 1250
let MIN = 1400, MAX = 2026;
// tw-0-done index.html presets, the labels ours for Cluj-Napoca
const PRESETS: { y: number; l: Record<Lang, string> }[] = [
  { y: 1500, l: { en: 'Medieval town', ro: 'Orașul medieval' } }, { y: 1700, l: { en: 'Before 1700', ro: 'Până la 1700' } },
  { y: 1850, l: { en: 'Mid 19th century', ro: 'Mijlocul sec. XIX' } }, { y: 1900, l: { en: 'Around 1900', ro: 'În jur de 1900' } },
  { y: 1945, l: { en: 'End of the war', ro: 'Sfârșitul războiului' } }, { y: 2026, l: { en: 'Today', ro: 'Azi' } },
];
// The product's name, both languages (as core/share-image.ts writes it; no import, so the public chunks stay as they
// were)
const APP = 'MapTheClouds Map Stories';
const T = {
  en: { kicker: `${APP} · Day 18/30 · Null`, title: 'Cluj-Napoca through time', sub: (n: string) => `${n} buildings, each shown from the year the map gives it.`, play: 'Play', pause: 'Pause',
    stat: (_k: number, _y: number, u: string, n: number) => `${n} buildings have a year or period on the map. For the other ${u}, the date is missing.`,
    keys: ['before 1500', '1500 to 1699', '1700 to 1849', '1850 to 1944', '1945 and later', 'last 15 years', 'no year'], unknown: 'date unknown', marks: 'Landmarks', notYet: 'not yet built' },
  ro: { kicker: `${APP} · Ziua 18/30 · Null`, title: 'Cluj-Napoca prin timp', sub: (n: string) => `${n} de clădiri, fiecare arătată din anul pe care i-l dă harta.`, play: 'Redă', pause: 'Pauză',
    stat: (_k: number, _y: number, u: string, n: number) => `${n} de clădiri au un an sau o perioadă pe hartă. Pentru celelalte ${u}, data lipsește.`,
    keys: ['înainte de 1500', '1500-1699', '1700-1849', '1850-1944', '1945 și după', 'ultimii 15 ani', 'fără an'], unknown: 'an necunoscut', marks: 'Repere', notYet: 'încă neconstruită' },
};
const fmt = (n: number, lang: Lang) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');
const era = (y: number) => TW.eras[TW.stops.filter((s) => y + 0.5 >= s).length];

/** The panels' soft shadow, at a 1080 px frame (u = 1): the Map Stories page's cards take it (layout/story.css --sp-shadow). */
export const PANEL_SHADOW = { color: 'rgba(60, 40, 20, 0.12)', blur: 30, y: 10 } as const;
function box(g: Ctx, x: number, y: number, w: number, h: number, u: number) {
  g.save(); g.shadowColor = PANEL_SHADOW.color; g.shadowBlur = PANEL_SHADOW.blur * u; g.shadowOffsetY = PANEL_SHADOW.y * u;
  g.fillStyle = TW.panel; g.beginPath(); g.roundRect(x, y, w, h, 14 * u); g.fill(); g.restore();
  g.strokeStyle = TW.line; g.lineWidth = Math.max(1, u); g.beginPath(); g.roundRect(x, y, w, h, 14 * u); g.stroke();
}
function fit(g: Ctx, t: string, max: number): string {
  if (g.measureText(t).width <= max) return t;
  let s = t; while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}
function wrap(g: Ctx, t: string, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of t.split(' ')) { const next = line ? `${line} ${word}` : word; if (g.measureText(next).width > max && line) { out.push(line); line = word; } else line = next; }
  if (line) out.push(line);
  return out;
}

/** The dated buildings (name, year) from the manifest's `district_sources.dated` series, in the clip's language. */
export function datedOf(manifest: Manifest | null | undefined, lang: Lang): { name: string; year: number; label: string }[] {
  const s = manifest?.district_sources?.series?.find((x) => x.id === 'dated');
  if (!s) return [];
  const names = s.xl?.[lang] ?? s.x.map(String);
  // a building dated only to a century is listed as its century, never as a year
  const cent = (c: string | null | undefined) => { const n = c && /^C\d+$/.test(c) ? Number(c.slice(1)) : 0; return n ? (lang === 'ro' ? `sec. ${n}` : `${n}th c.`) : null; };
  return s.values.map((y, i) => ({ name: names[i] ?? '', year: Number(y), label: cent(s.common?.[i]) ?? String(y) })).filter((r) => Number.isFinite(r.year));
}

/** The pill reads "Pause" while the counter runs and "Play" while it waits (the delay), holds or has finished: a pure
 *  function of the clip clock (the step's epochRun and the year against its end), so every export draws the same label. */
export function timewalkRunning(epochRun: boolean | undefined, year: number, from: number | undefined, to: number | undefined): boolean {
  return !!epochRun && Number.isFinite(year) && year > (from ?? -Infinity) && year < (to ?? Infinity);
}

export function drawTimewalkPanels(g: Ctx, w: number, h: number, format: Format, year: number, manifest: Manifest | null | undefined, lang: Lang, c: CardColors, alpha = 1, range?: { from?: number; to?: number }, running = false) {
  if (alpha <= 0) return;
  MIN = range?.from ?? 1400; MAX = Math.min(2026, range?.to ?? 2026);
  const s = safeInsets(format), u = Math.min(w, h) / 1080, wide = format === '16x9';
  const t = T[lang], serif = c.display || "'Cormorant Garamond', Georgia, serif", sans = c.ui || 'Inter, sans-serif';
  const dated = datedOf(manifest, lang);
  const st = (manifest?.district_sources?.stats ?? {}) as Record<string, number | string | null>;
  const nAll = Number(st.city_n) || 0, nUnknown = Number(st.city_year_unknown_n) || 0;
  const y = Math.max(MIN, Math.min(MAX, Math.floor(year)));
  g.save(); g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left';

  const tall = format === '9x16';
  // 9:16: the time line larger, across the safe width
  const pad = (wide ? 20 : tall ? 26 : 18) * u, lw = wide ? 0.19 * w : tall ? (1 - s.left - s.right) * w : 0.68 * w, lx = wide ? s.left * w : tall ? s.left * w : (w - lw) / 2, ly = s.top * h + (wide ? 0.02 : 0.01) * h;
  let cy = ly + pad; const inner = lw - 2 * pad, x0 = lx + pad;
  const parts: (() => void)[] = [];
  const kick = (tall ? 20 : 16) * u, titleS = (wide ? 38 : tall ? 48 : 34) * u, subS = (tall ? 23 : 18) * u, yearS = (wide ? 72 : tall ? 96 : 56) * u;
  g.font = `600 ${subS}px ${sans}`; const subLines = wrap(g, t.sub(fmt(nAll, lang)), inner);
  g.font = `700 ${titleS}px ${serif}`; const titleLines = wrap(g, t.title, inner);
  // The kicker carries the app's name (MapTheClouds Map Stories), longer than the column in 16:9: it wraps like the
  // title
  g.font = `600 ${kick}px ${sans}`; const kickLines = wrap(g, t.kicker.toUpperCase(), inner);
  const histH = (wide ? 60 : tall ? 70 : 36) * u, presetH = 40 * u;
  const h0 = pad + kick * 1.6 + (kickLines.length - 1) * kick * 1.3 + titleLines.length * titleS * 1.1 + titleS * 0.05 + subLines.length * subS * 1.35 + 10 * u + yearS + 16 * u + histH + 14 * u + 18 * u + 22 * u + (wide ? PRESETS.length * (presetH + 6 * u) : 0) + pad;
  box(g, lx, ly, lw, h0, u);
  parts.push(() => { g.font = `600 ${kick}px ${sans}`; g.fillStyle = TW.muted; kickLines.forEach((l, i) => { g.fillText(l, x0, cy); cy += kick * (i < kickLines.length - 1 ? 1.3 : 1.6); }); });
  parts.push(() => { g.font = `700 ${titleS}px ${serif}`; g.fillStyle = TW.ink; for (const l of titleLines) { g.fillText(l, x0, cy); cy += titleS * 1.1; } cy += titleS * 0.05; });
  parts.push(() => { g.font = `400 ${subS}px ${sans}`; g.fillStyle = TW.muted; for (const l of subLines) { g.fillText(l, x0, cy); cy += subS * 1.35; } cy += 10 * u; });
  parts.push(() => {
    // past the last year the counter stays out: the undated buildings come in under their own words, never as built in 2026
    if (year > MAX + 2) { g.font = `700 ${yearS * 0.46}px ${serif}`; g.fillStyle = TW.ink; g.fillText(t.unknown, x0, cy + yearS * 0.3); } else { g.font = `700 ${yearS}px ${serif}`; g.fillStyle = TW.ink; g.fillText(String(y), x0, cy); }
    const pw = (wide ? 110 : 92) * u, ph = (wide ? 42 : 36) * u, px = x0 + inner - pw, py = cy + (yearS - ph) / 2;
    g.fillStyle = TW.accent; g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill();
    g.font = `600 ${20 * u}px ${sans}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(running ? t.pause : t.play, px + pw / 2, py + (ph - 20 * u) / 2); g.textAlign = 'left';
    cy += yearS + 16 * u;
  });
  parts.push(() => {
    // the histogram by decade (tw main.js 179-195): bars up to the year in the era colour, the rest in the bar tone
    const n = Math.floor((MAX - MIN) / 10) + 1, bw = inner / n, counts = new Array(n).fill(0) as number[];
    for (const d of dated) counts[Math.max(0, Math.min(n - 1, Math.floor((d.year - MIN) / 10)))]++;
    const top = Math.max(1, ...counts);
    counts.forEach((k, i) => { if (!k) return; const bh = Math.max(3 * u, (k / top) * histH); const d = MIN + i * 10;
      g.fillStyle = d <= y ? era(d) : TW.bar; g.fillRect(x0 + i * bw, cy + histH - bh, Math.max(1, bw - 1), bh); });
    cy += histH + 6 * u;
    // the slider
    const k = (y - MIN) / (MAX - MIN);
    g.fillStyle = TW.line; g.fillRect(x0, cy + 5 * u, inner, 6 * u); g.fillStyle = TW.accent; g.fillRect(x0, cy + 5 * u, inner * k, 6 * u);
    g.beginPath(); g.arc(x0 + inner * k, cy + 8 * u, 10 * u, 0, Math.PI * 2); g.fill();
    cy += 22 * u;
    g.font = `400 ${17 * u}px ${sans}`; g.fillStyle = TW.muted;
    const ticks = [MIN, Math.round((MIN + (MAX - MIN) / 3) / 50) * 50, Math.round((MIN + 2 * (MAX - MIN) / 3) / 50) * 50, MAX];
    for (const [i, lab] of ticks.entries()) { g.textAlign = i === 0 ? 'left' : i === 3 ? 'right' : 'center'; g.fillText(String(lab), x0 + inner * ((lab - MIN) / (MAX - MIN)), cy); }
    g.textAlign = 'left'; cy += 18 * u + 14 * u;
  });
  if (wide) parts.push(() => {
    // the six era buttons (presets), ONE UNDER ANOTHER: the year and its name on one line, the one at or before the
    // year pressed
    const gap = 6 * u, on = PRESETS.filter((p) => p.y <= y).length - 1;
    PRESETS.forEach((p, i) => {
      const bx = x0, by = cy + i * (presetH + gap), pressed = i === on;
      g.fillStyle = pressed ? TW.accent : TW.raised; g.beginPath(); g.roundRect(bx, by, inner, presetH, 8 * u); g.fill();
      g.strokeStyle = pressed ? TW.accent : TW.line; g.stroke();
      g.font = `700 ${20 * u}px ${sans}`; g.fillStyle = pressed ? '#fff' : TW.ink; g.textAlign = 'left'; g.fillText(String(p.y), bx + 12 * u, by + (presetH - 20 * u) / 2);
      g.font = `400 ${17 * u}px ${sans}`; g.fillStyle = pressed ? '#dfe7f7' : TW.muted; g.textAlign = 'right'; g.fillText(fit(g, p.l[lang], inner - 90 * u), bx + inner - 12 * u, by + (presetH - 17 * u) / 2); g.textAlign = 'left';
    });
  });
  for (const p of parts) p();
  if (!wide) { g.restore(); return; }

  // ---- right, top: "Of today" and the colour key ----
  const rw = 0.19 * w, rx = w * (1 - s.right) - rw, ry = s.top * h + 0.02 * h, rin = rw - 2 * pad;
  const standing = dated.filter((d) => d.year <= y).length;
  const statS = 18 * u; g.font = `400 ${statS}px ${sans}`; const statLines = wrap(g, t.stat(standing, y, fmt(nUnknown, lang), dated.length), rin);
  const keyS = 17 * u, keyRows = Math.ceil(t.keys.length / 2), rh = pad + statLines.length * statS * 1.4 + 14 * u + keyRows * keyS * 1.9 + pad;
  // ONE panel on the right: the count, the key and the landmarks in the same box
  const lmRows = Math.min(8, dated.length), lmH = dated.length ? 17 * u * 1.7 + lmRows * 17 * u * 1.7 + pad * 0.9 : 0;
  box(g, rx, ry, rw, rh + lmH, u);
  let ky = ry + pad;
  g.fillStyle = TW.ink; for (const l of statLines) { g.fillText(l, rx + pad, ky); ky += statS * 1.4; }
  ky += 14 * u;
  const keyColors = [...TW.eras, TW.gold, TW.unknown], colW = rin / 2;
  t.keys.forEach((label, i) => {
    const kx = rx + pad + (i % 2) * colW, kyy = ky + Math.floor(i / 2) * keyS * 1.9;
    g.fillStyle = keyColors[i]; g.fillRect(kx, kyy + 1 * u, 18 * u, 18 * u); g.strokeStyle = 'rgba(0,0,0,0.15)'; g.strokeRect(kx, kyy + 1 * u, 18 * u, 18 * u);
    g.font = `400 ${keyS}px ${sans}`; g.fillStyle = TW.ink; g.fillText(fit(g, label, colW - 28 * u), kx + 26 * u, kyy);
  });

  // ---- right, below: the landmarks, one column in a window of ROWS rows with a scroll bar; the list scrolls as
  // the years reach each building, the newest standing one kept in view ----
  if (dated.length) {
    const ROWS = Math.min(8, dated.length), my = ry + rh - pad * 0.5, rowS = 17 * u, rowH = rowS * 1.7, headH = rowS * 1.7;
    const mh = pad * 0.8 + headH + ROWS * rowH + pad * 0.6, listY = my + pad * 0.8 + headH, barW = 6 * u;
    g.strokeStyle = TW.line; g.lineWidth = Math.max(1, u); g.beginPath(); g.moveTo(rx + pad, my + pad * 0.3); g.lineTo(rx + rw - pad, my + pad * 0.3); g.stroke(); void mh;
    g.font = `600 ${rowS}px ${sans}`; g.fillStyle = TW.ink; g.textAlign = 'left'; g.fillText(t.marks, rx + pad, my + pad * 0.8);
    // The three houses of the tour lead the list, the others enter below them as their years come; the list does NOT
    // scroll: once its window is full, the last row counts the ones not shown
    const lead = ['Casa Matia', 'Casa Aurarului', 'Palatul Jósika'];
    const order = [...dated].sort((p, q) => (lead.includes(p.name) ? 0 : 1) - (lead.includes(q.name) ? 0 : 1) || p.year - q.year);
    // a landmark enters the list once its house stands (the rise takes about 12 years on the clock), measured on the clock itself, not on the panel's clamped year
    const here = order.filter((d) => d.year + 14 <= year), more = here.length > ROWS ? here.length - (ROWS - 1) : 0, shown = more ? here.slice(0, ROWS - 1) : here;
    shown.forEach((d, i) => {
      const yy = listY + i * rowH + (rowH - rowS) / 2;
      g.font = `400 ${rowS}px ${sans}`; g.fillStyle = TW.ink; g.textAlign = 'left';
      g.fillText(fit(g, d.name, rin - 84 * u), rx + pad, yy);
      g.textAlign = 'right'; g.fillStyle = TW.muted; g.fillText(d.label, rx + pad + rin, yy); g.textAlign = 'left';
    });
    if (more) { g.font = `400 ${rowS}px ${sans}`; g.fillStyle = TW.muted; g.fillText(lang === 'ro' ? `și încă ${more}` : `and ${more} more`, rx + pad, listY + (ROWS - 1) * rowH + (rowH - rowS) / 2); }
    void barW;
  }
  g.restore();
}

/** A label above a building once it has its colour: not its name, the date as the map has it (a year, or a century
 *  when that is all the map knows). `pt`: the building on the frame (px); `k` 0..1 fades it in. */
export function drawTimewalkLabel(g: Ctx, w: number, h: number, pt: [number, number], text: string, c: CardColors, k: number) {
  if (k <= 0) return;
  const u = Math.min(w, h) / 1080, serif = c.display || "'Cormorant Garamond', Georgia, serif";
  const fs = 40 * u, padX = 18 * u, padY = 9 * u, stem = 64 * u;
  g.save(); g.globalAlpha = Math.min(1, k); g.font = `700 ${fs}px ${serif}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  const tw = g.measureText(text).width, bw = tw + 2 * padX, bh = fs + 2 * padY;
  const x = Math.min(w - bw / 2 - 12 * u, Math.max(bw / 2 + 12 * u, pt[0])), y = pt[1] - stem - bh / 2 - (1 - Math.min(1, k)) * 14 * u;
  g.strokeStyle = TW.ink; g.lineWidth = Math.max(1.5, 2 * u); g.beginPath(); g.moveTo(pt[0], pt[1] - 6 * u); g.lineTo(x, y + bh / 2); g.stroke();
  g.fillStyle = TW.ink; g.beginPath(); g.arc(pt[0], pt[1] - 6 * u, 4 * u, 0, Math.PI * 2); g.fill();
  g.shadowColor = 'rgba(60, 40, 20, 0.18)'; g.shadowBlur = 18 * u; g.shadowOffsetY = 6 * u;
  g.fillStyle = 'rgb(251, 247, 238)'; g.beginPath(); g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 10 * u); g.fill();
  g.shadowColor = 'transparent'; g.strokeStyle = TW.line; g.lineWidth = Math.max(1, u); g.stroke();
  g.fillStyle = TW.ink; g.fillText(text, x, y + fs * 0.04);
  g.restore();
}
