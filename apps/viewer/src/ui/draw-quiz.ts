// The quiz drawn into the clip frame (Play and the export) in the walking map's look (its styles.css: paper #fffdf8
// cards with a soft shadow, the sea teal eyebrows and primary button, the coral "next" disc, the ink stop disc,
// Inter, pills and 16-22 px radii at its phone scale): the top bar with the stops found, the start card on the hook,
// the options as its buttons (the right one turns primary at the reveal), the stop card ("Stop 2 - you are here",
// coral left edge) and the bottom sheet "Next stop" with the km and the minutes; the results as its stop list.
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import { kmText, type QuizFrame } from '../core/quiz-clip';
import type { InsideScene } from '../core/step-inside';
import { drawInside } from './draw-inside';

/** The stops' painted scenes as the panel's picture (the walkthrough's thumbnail), made once a scene. */
const thumbs = new Map<string, OffscreenCanvas>();
function thumbOf(scene: InsideScene, lang: Lang): OffscreenCanvas {
  const key = scene;
  let c = thumbs.get(key);
  if (!c) {
    c = new OffscreenCanvas(640, 360);
    drawInside(c.getContext('2d')!, 640, 360, '16x9', { alpha: 1, view: 0, viewK: 0, t: 0, title: '', kicker: '', labels: [], caption: '', scene }, lang, false, true);
    thumbs.set(key, c);
  }
  return c;
}

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** The walking map's palette (guam walking map, styles.css). */
/** The serif of the scroll story and the walkthrough's titles (Source Serif 4 / Iowan Old Style there). */
const SERIF = "'Source Serif 4', 'Noto Serif', 'Iowan Old Style', Georgia, serif";
/** The scroll story's palette (dataviz scroll story, style.css). */
export const SCROLL = { bg: '#fbfaf7', ink: '#1b1d21', muted: '#61656d', rule: '#dedbd3', bar: '#008485', accent: '#006e6f' };
/** The development map's palette (surrey, style.css). */
/** The development map's category colours (its POI_CATEGORIES). */
const NEAR_COLOR: Record<string, string> = { transit: '#5d8fc9', school: '#c0662b', park: '#3c9a52', grocery: '#9a5bc4', pharmacy: '#c23b55', library: '#6b6f2a' };
export const SURREY = { ink: '#1d2433', muted: '#5f6b7d', line: '#dfe3ea', panel: '#ffffff', accent: '#1f6fd1' };
/** The walkthrough's palette (web presentation map, styles.css). */
export const WALK = { sea: '#1e5a61', terra: '#c8643b', mustard: '#d9a441', paper: '#f6efe2', ink: '#17242b', muted: '#5b6a70' };
export const GUAM = { ink: '#0f2a3a', ink2: '#3d5566', sea: '#0e7c86', sand: '#f4ead8', coral: '#e2603c', paper: '#fffdf8', line: '#d9d2c3' };

const T = {
  en: { found: (a: number, b: number) => `${a} of ${b} found`, title: 'Cluj-Napoca in 5 stops', next: 'NEXT STOP', riddle: (n: number) => `Riddle ${n}`, about: (m: number) => `about ${m} min`, here: (n: number) => `STOP ${n} · YOU ARE HERE`, of: (n: number, o: number) => `STOP ${n} OF ${o}`, start: 'Start the quiz', stops: (n: number) => `${n} STOPS · ONE CITY`, results: 'YOUR TOUR', total: 'in all', line: 'in a straight line', onFoot: 'on foot', near: 'WITHIN WALKING DISTANCE', none: 'none within 800 m', of5: (n: number, o: number) => `${n} of ${o}`, back: 'Back', nextB: 'Next', min: (m: number) => `${m} min` },
  ro: { found: (a: number, b: number) => `${a} din ${b} găsite`, title: 'Cluj-Napoca în 5 opriri', next: 'URMĂTOAREA OPRIRE', riddle: (n: number) => `Ghicitoarea ${n}`, about: (m: number) => `cam ${m} min`, here: (n: number) => `OPRIREA ${n} · EȘTI AICI`, of: (n: number, o: number) => `OPRIREA ${n} DIN ${o}`, start: 'Începe quiz-ul', stops: (n: number) => `${n} OPRIRI · UN ORAȘ`, results: 'TURUL TĂU', total: 'în total', line: 'în linie dreaptă', onFoot: 'pe jos', near: 'LA CÂȚIVA PAȘI', none: 'nimic pe 800 m', of5: (n: number, o: number) => `${n} din ${o}`, back: 'Înapoi', nextB: 'Înainte', min: (m: number) => `${m} min` },
};

function card(g: G, x: number, y: number, w: number, h: number, r: number, u: number, fill = GUAM.paper) {
  g.save();
  g.shadowColor = 'rgba(15, 42, 58, 0.18)'; g.shadowBlur = 2.6 * u; g.shadowOffsetY = 0.8 * u;
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  g.restore();
}

/** The pieces after the other three demos: the scroll story's progress slider and small multiples, the development
 *  map's list of stops, the walkthrough's serif place title and "n of N" pill. The 9:16 frame keeps the slider only. */
function drawQuizExtras(g: G, w: number, h: number, format: Format, q: QuizFrame, lang: Lang, alpha: number, b: { u: number; left: number; right: number; top: number; bottom: number; sans: string }) {
  const { u, left, right, top, bottom, sans } = b, t = T[lang];
  const f = (wt: number, px: number) => `${wt} ${px * u}px ${sans}`;
  const roomy = format !== '9x16';
  // The progress slider along the bottom edge, one tick per stop (the scroll story's years slider).
  {
    const y = h - 1.3 * u, x0 = left, x1 = right;
    g.globalAlpha = alpha * 0.9; g.fillStyle = SCROLL.rule; g.fillRect(x0, y - 0.25 * u, x1 - x0, 0.5 * u);
    g.fillStyle = SCROLL.bar; g.fillRect(x0, y - 0.25 * u, (x1 - x0) * q.progress, 0.5 * u);
    for (let i = 0; i <= q.of; i++) {
      const x = x0 + ((x1 - x0) * i) / q.of;
      g.beginPath(); g.arc(x, y, 0.75 * u, 0, Math.PI * 2); g.fillStyle = i / q.of <= q.progress + 1e-6 ? SCROLL.bar : SCROLL.bg; g.fill();
      g.lineWidth = Math.max(1, 0.15 * u); g.strokeStyle = SCROLL.bar; g.stroke();
    }
    g.globalAlpha = alpha;
  }
  if (!roomy) return;
  // The walkthrough's place title, big serif over the map, once the stop is found.
  if (q.kind === 'round' && q.stop && q.revealed > 0) {
    g.globalAlpha = alpha * q.revealed; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = WALK.paper; g.font = f(700, 1.4); g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 2.2 * u;
    g.fillText(`${String(q.round).padStart(2, '0')} · ${t.of5(q.round, q.of).toUpperCase()}`, left, top + 2 * u);
    g.font = `600 ${5.2 * u}px ${SERIF}`; g.fillText(q.stop.name, left, top + 7.4 * u); g.restore();
    g.textBaseline = 'middle'; g.globalAlpha = alpha;
  }
  // The development map's list of stops, left: a disc per stop, the name once found.
  if (q.list && q.kind === 'round') {
    const rh = 3.4 * u, lw = 26 * u, lx = left, ly = top + 10 * u;
    card(g, lx, ly, lw, q.list.length * rh + 2 * u, 1.8 * u, u, SURREY.panel);
    q.list.forEach((r, i) => {
      const y = ly + u + i * rh + rh / 2;
      disc(g, lx + 2.4 * u, y, 1.2 * u, r.state === 'done' ? GUAM.sea : r.state === 'active' ? GUAM.coral : GUAM.ink, String(i + 1), f(800, 1.2));
      g.textAlign = 'left'; g.fillStyle = r.state === 'todo' ? SURREY.muted : SURREY.ink; g.font = f(r.state === 'active' ? 700 : 550, 1.6);
      let line = r.label; while (line.length > 4 && g.measureText(line).width > lw - 6 * u) line = `${line.slice(0, -2)}…`;
      g.fillText(line, lx + 4.6 * u, y);
    });
  }
  // The walkthrough's "Back · n of N · Next" pill, top centre (the bottom is the options' and the sheet's).
  if (q.kind === 'round') {
    const txt = `‹ ${t.back}    ${t.of5(q.round, q.of)}    ${t.nextB} ›`;
    g.font = f(600, 1.6); const pw = g.measureText(txt).width + 4 * u, ph = 4 * u, px = (w - pw) / 2, py = top;
    g.globalAlpha = alpha * 0.94; g.fillStyle = WALK.sea; g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill();
    g.globalAlpha = alpha; g.fillStyle = WALK.paper; g.textAlign = 'center'; g.fillText(txt, w / 2, py + ph / 2);
  }
  // The scroll story's small multiples on the results: one card a stop, the same scale for every leg.
  if (q.kind === 'results' && q.results) {
    const n = q.results.length, gap = 1.2 * u, cwid = Math.min(24 * u, (right - left - 46 * u - gap * (n - 1)) / n), chh = 8 * u, y = bottom - chh;
    const maxKm = Math.max(0.001, ...q.results.map((r) => r.km));
    q.results.forEach((r, i) => {
      const x = left + i * (cwid + gap);
      card(g, x, y, cwid, chh, 1.4 * u, u, '#ffffff');
      if (q.hi === i) { g.lineWidth = Math.max(1, 0.3 * u); g.strokeStyle = GUAM.coral; g.beginPath(); g.roundRect(x, y, cwid, chh, 1.4 * u); g.stroke(); }
      disc(g, x + 2.2 * u, y + 2.4 * u, 1.3 * u, q.hi === i ? GUAM.coral : GUAM.sea, String(i + 1), f(800, 1.2));
      g.textAlign = 'left'; g.fillStyle = GUAM.ink; g.font = f(650, 1.4);
      let line = r.name; while (line.length > 4 && g.measureText(line).width > cwid - 5 * u) line = `${line.slice(0, -2)}…`;
      g.fillText(line, x + 4.2 * u, y + 2.4 * u);
      const bw = (cwid - 3 * u) * (r.km / maxKm) * q.grow;
      g.fillStyle = SCROLL.rule; g.fillRect(x + 1.5 * u, y + 5.3 * u, cwid - 3 * u, 0.7 * u);
      g.fillStyle = SCROLL.bar; g.fillRect(x + 1.5 * u, y + 5.3 * u, bw, 0.7 * u);
      g.fillStyle = SCROLL.muted; g.font = f(500, 1.2); g.textAlign = 'right'; g.fillText(r.km > 0 ? kmText(r.km, lang) : '·', x + cwid - 1.5 * u, y + 7 * u);
    });
  }
}
function disc(g: G, cx: number, cy: number, r: number, fill: string, label: string, font: string) {
  g.fillStyle = fill; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, cx, cy + r * 0.04);
}
/** Lines of `text` that fit `width` at the current font (at most `max`). */
function wrap(g: G, text: string, width: number, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > width && line) { out.push(line); line = w; if (out.length === max) break; } else line = t;
  }
  if (out.length < max && line) out.push(line);
  return out;
}

export function drawQuiz(g: G, w: number, h: number, format: Format, q: QuizFrame, lang: Lang, c: CardColors, alpha = 1) {
  if (alpha <= 0.002) return;
  const t = T[lang], sans = c.ui || 'Inter, system-ui, sans-serif';
  const k = format === '4x5' ? 0.82 : format === '1x1' ? 0.74 : format === '9x16' ? 0.6 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  // the bottom kept clear of the frame's source line (it sits on the safe bottom)
  const left = w * s.left, right = w * (1 - s.right), top = h * s.top, bottom = h * (1 - s.bottom) - 3.6 * u;
  const f = (wt: number, px: number) => `${wt} ${px * u}px ${sans}`;
  g.save(); g.globalAlpha = alpha; g.textBaseline = 'middle';
  // The top bar: the quiz's title and the stops found (the walking map's "n of N stops visited").
  if (q.kind !== 'hook') {
    g.font = f(750, 1.9);
    const bw = Math.max(30 * u, g.measureText(t.title).width + 3.8 * u), bh = 7.4 * u, bx = right - bw, by = top;
    card(g, bx, by, bw, bh, 1.8 * u, u, 'rgba(255, 253, 248, 0.94)');
    g.textAlign = 'left'; g.fillStyle = GUAM.ink; g.font = f(750, 1.9); g.fillText(t.title, bx + 1.9 * u, by + 2.6 * u);
    g.fillStyle = GUAM.ink2; g.font = f(500, 1.6); g.fillText(t.found(q.found, q.of), bx + 1.9 * u, by + 5.1 * u);
    for (let i = 0; i < q.of; i++) {
      const cx = bx + bw - 1.9 * u - (q.of - 1 - i) * 2.4 * u, cy = by + 5.1 * u;
      g.beginPath(); g.arc(cx, cy, 0.85 * u, 0, Math.PI * 2);
      g.fillStyle = i < q.found ? GUAM.sea : GUAM.line; g.fill();
    }
  }
  if (q.kind === 'hook') {
    // The start card, centred (the walking map's first screen): the eyebrow, the title, the primary button.
    const cw = 40 * u, ch = 20 * u, cx = (w - cw) / 2, cy = h * 0.5 - ch / 2 + (1 - q.enter) * 3 * u;
    g.globalAlpha = alpha * q.enter;
    card(g, cx, cy, cw, ch, 2.6 * u, u);
    g.textAlign = 'center'; g.fillStyle = GUAM.sea; g.font = f(700, 1.5); g.fillText(t.stops(q.of), w / 2, cy + 4 * u);
    g.fillStyle = GUAM.ink; g.font = `600 ${3.6 * u}px ${SERIF}`; g.fillText(t.title, w / 2, cy + 8.8 * u);
    const bw = cw - 6 * u, bh = 5.4 * u, bx = cx + 3 * u, by = cy + ch - bh - 3 * u;
    g.fillStyle = GUAM.sea; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill();
    g.fillStyle = '#ffffff'; g.font = f(650, 2); g.fillText(t.start, w / 2, by + bh / 2);
  }
  if (q.kind === 'round' && q.options) {
    // The options: the walking map's buttons (white, a fine border, pills); the right one turns primary (sea).
    const bh = 5.6 * u, gap = 1.1 * u;
    g.font = f(650, 2.1);
    const bw = Math.min((right - left) * 0.42, Math.max(...q.options.map((o) => g.measureText(o).width)) + 9 * u);
    const sheetH = q.nextKm != null || q.round === q.of ? 9 * u : 0;
    const y0 = bottom - sheetH - 2 * u - q.options.length * (bh + gap);
    q.options.forEach((o, i) => {
      const e = Math.max(0, Math.min(1, q.enter * 1.6 - i * 0.3));
      if (e <= 0) return;
      const y = y0 + i * (bh + gap), x = left - (1 - e) * 5 * u;
      const right_ = i === q.answer, lit = right_ ? q.revealed : 0;
      g.globalAlpha = alpha * e;
      const wrong = q.revealed > 0 && !right_;
      card(g, x, y, bw, bh, bh / 2, u, '#ffffff');
      g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = GUAM.line; g.beginPath(); g.roundRect(x, y, bw, bh, bh / 2); g.stroke();
      if (lit > 0) { g.save(); g.globalAlpha = alpha * e * lit; g.fillStyle = GUAM.sea; g.beginPath(); g.roundRect(x, y, bw, bh, bh / 2); g.fill(); g.restore(); }
      const ink = lit > 0.5 ? '#ffffff' : wrong ? GUAM.ink2 : GUAM.ink;
      g.textAlign = 'left'; g.fillStyle = lit > 0.5 ? '#ffffff' : GUAM.sea; g.font = f(800, 2.1); g.fillText(String.fromCharCode(65 + i), x + 2.2 * u, y + bh / 2);
      g.fillStyle = ink; g.font = f(650, 2.1); g.fillText(o, x + 5.2 * u, y + bh / 2);
      if (lit > 0.5) { g.textAlign = 'right'; g.fillText('✓', x + bw - 2.2 * u, y + bh / 2); }
    });
    g.globalAlpha = alpha;
    // The stop card after the reveal: the ink disc, "STOP n · YOU ARE HERE", the name, one line; the coral edge.
    if (q.stop && q.revealed > 0) {
      const cw = Math.min(46 * u, (right - left) * 0.5), cx = right - cw, pad = 2.2 * u;
      g.font = f(400, 1.8);
      const lines = q.stop.text ? wrap(g, q.stop.text, cw - 9.5 * u, 3) : [];
      const near = q.nearby ?? [];
      // the walkthrough's panel picture: the stop's painted scene, on top of the card
      const thumbH = q.stop.scene ? 12 * u : 0;
      const ch = thumbH + 9.4 * u + lines.length * 2.6 * u + (near.length ? 3.4 * u + near.length * 2.4 * u : 0), cy = bottom - ch - (q.nextKm != null ? 10 * u : 0);
      g.globalAlpha = alpha * q.revealed;
      card(g, cx, cy, cw, ch, 2.4 * u, u, '#ffffff');
      g.fillStyle = GUAM.coral; g.beginPath(); g.roundRect(cx, cy, 0.75 * u, ch, [2.4 * u, 0, 0, 2.4 * u]); g.fill();
      if (q.stop.scene) {
        const pic = thumbOf(q.stop.scene, lang), tw = cw - 2 * pad - 0.75 * u, th = thumbH - 1.2 * u;
        g.save(); g.beginPath(); g.roundRect(cx + 0.75 * u + pad, cy + pad, tw, th, 1.4 * u); g.clip();
        g.drawImage(pic, 0, (pic.height - pic.width * (th / tw)) / 2, pic.width, pic.width * (th / tw), cx + 0.75 * u + pad, cy + pad, tw, th); g.restore();
      }
      const cy0 = cy + thumbH;
      disc(g, cx + pad + 2.6 * u, cy0 + pad + 2.4 * u, 2.4 * u, GUAM.ink, String(q.round), f(800, 1.8));
      const tx = cx + pad + 6.6 * u;
      g.textAlign = 'left'; g.fillStyle = GUAM.sea; g.font = f(700, 1.4); g.fillText(t.here(q.round), tx, cy0 + pad + 1.1 * u);
      g.fillStyle = GUAM.ink; g.font = f(750, 2.3); g.fillText(q.stop.name, tx, cy0 + pad + 4 * u);
      g.fillStyle = GUAM.ink2; g.font = f(400, 1.8);
      lines.forEach((l, i) => g.fillText(l, tx, cy0 + pad + 7.2 * u + i * 2.6 * u));
      // Within walking distance (the development map's card): the nearest real amenity of each kind, its minutes.
      if (near.length) {
        let y = cy0 + pad + 7.2 * u + lines.length * 2.6 * u + 1.2 * u;
        g.fillStyle = SURREY.accent; g.font = f(700, 1.3); g.fillText(t.near, tx, y); y += 2.4 * u;
        for (const r of near) {
          g.textAlign = 'left'; g.fillStyle = SURREY.ink; g.font = f(600, 1.55);
          const head = r.name ? `${r.label} · ${r.name}` : r.label;
          g.fillStyle = NEAR_COLOR[r.kind ?? ''] ?? '#5d8fc9'; g.beginPath(); g.arc(tx - 1.1 * u, y, 0.45 * u, 0, Math.PI * 2); g.fill(); g.fillStyle = SURREY.ink;
          let line = head; while (line.length > 4 && g.measureText(line).width > cw - 9.5 * u - 9 * u) line = `${line.slice(0, -2)}…`;
          g.fillText(line, tx, y);
          g.textAlign = 'right'; g.fillStyle = r.min == null ? SURREY.muted : SURREY.ink; g.font = f(r.min == null ? 400 : 650, 1.5);
          g.fillText(r.min == null ? t.none : t.min(r.min), cx + cw - pad, y);
          y += 2.4 * u;
        }
      }
    }
    // The bottom sheet: the coral disc of the next stop, "NEXT STOP", its riddle number (never its name), km and minutes.
    if (q.nextKm != null && q.revealed > 0) {
      const sw = Math.min(56 * u, right - left), sh = 8 * u, sx = right - sw, sy = bottom - sh;
      g.globalAlpha = alpha * q.revealed;
      card(g, sx, sy, sw, sh, 2.4 * u, u);
      disc(g, sx + 4 * u, sy + sh / 2, 2.4 * u, GUAM.coral, String(q.round + 1), f(800, 1.8));
      g.textAlign = 'left'; g.fillStyle = GUAM.sea; g.font = f(700, 1.4); g.fillText(t.next, sx + 7.8 * u, sy + 2.7 * u);
      g.fillStyle = GUAM.ink; g.font = f(700, 2.2); g.fillText(t.riddle(q.round + 1), sx + 7.8 * u, sy + 5.4 * u);
      g.textAlign = 'right'; g.font = f(750, 2.4); g.fillText(kmText(q.nextKm, lang), sx + sw - 2.2 * u, sy + 3.1 * u);
      g.fillStyle = GUAM.ink2; g.font = f(500, 1.4); g.fillText(`${t.about(q.walkMin ?? 1)}, ${q.routed ? t.onFoot : t.line}`, sx + sw - 2.2 * u, sy + 5.7 * u);
    }
  }
  if (q.kind === 'results' && q.results) {
    // The results: the walking map's stop list (a numbered disc, the name, the leg's km), sea for each found.
    const rows = q.results, rh = 5.2 * u, cw = 44 * u, cx = right - cw, cy = top + 10 * u, pad = 2.2 * u;
    const ch = pad * 2 + 3 * u + rows.length * rh + 3.4 * u;
    card(g, cx, cy, cw, ch, 2.4 * u, u);
    g.textAlign = 'left'; g.fillStyle = GUAM.sea; g.font = f(700, 1.5); g.fillText(t.results, cx + pad, cy + pad + 1 * u);
    const maxKm = Math.max(0.001, ...rows.map((r) => r.km));
    rows.forEach((r, i) => {
      const y = cy + pad + 3 * u + i * rh + rh / 2;
      if (q.hi === i) { g.fillStyle = 'rgba(226, 96, 60, 0.12)'; g.fillRect(cx + 0.8 * u, y - rh / 2, cw - 1.6 * u, rh); }
      disc(g, cx + pad + 1.9 * u, y, 1.9 * u, q.hi === i ? GUAM.coral : GUAM.sea, String(i + 1), f(800, 1.5));
      g.textAlign = 'left'; g.fillStyle = GUAM.ink; g.font = f(650, 1.8); g.fillText(r.name, cx + pad + 5 * u, y - 0.6 * u);
      const len = (cw - pad * 2 - 5 * u - 9 * u) * (r.km / maxKm) * q.grow;
      g.fillStyle = SCROLL.bar; g.globalAlpha = alpha * 0.8; g.fillRect(cx + pad + 5 * u, y + 1.2 * u, len, 0.6 * u); g.globalAlpha = alpha;
      if (r.km > 0) { g.textAlign = 'right'; g.fillStyle = GUAM.ink2; g.font = f(500, 1.5); g.fillText(`+${kmText(r.km, lang)}`, cx + cw - pad, y - 0.6 * u); }
    });
    if (q.totalKm != null) { g.textAlign = 'right'; g.fillStyle = GUAM.ink; g.font = f(750, 1.9); g.fillText(`${kmText(q.totalKm * q.grow, lang)} ${t.total}, ${q.routed ? t.onFoot : t.line}`, cx + cw - pad, cy + ch - pad - 0.6 * u); }
  }
  drawQuizExtras(g, w, h, format, q, lang, alpha, { u, left, right, top, bottom, sans });
  g.restore();
}
