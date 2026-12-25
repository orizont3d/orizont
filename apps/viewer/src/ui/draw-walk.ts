// The walking map's screens drawn into the clip frame (Play and the export), after its styles.css: the start screen
// (the sand gradient, the paper card, the QR code, the sea-teal button), the location screen, the top bar with the
// stops visited, the stop card (ink disc, "Stop n - you are here", a coral left edge, the close cross), the bottom
// sheet (the coral "next" disc, "Next stop", the metres and minutes, "All stops" / "Show next stop") and the end
// line.
import qrcode from 'qrcode-generator';
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { WalkFrame } from '../core/walk-clip';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** The walking map's tokens (its styles.css). */
const W = { ink: '#0f2a3a', ink2: '#3d5566', sea: '#0e7c86', sand: '#f4ead8', coral: '#e2603c', paper: '#fffdf8', line: '#d9d2c3', mint: '#e7f3f1' };
const SANS = 'Inter, system-ui, sans-serif';
/** Where the building stands in the frame at a stop (the stop's camera is centred on it): the pointer clicks there and
 *  the quiz opens beside it. A share of the frame's width and height. */
export const PICK_XY: [number, number] = [0.5, 0.46];
const QUIZ_ON_FRAME = false as boolean;
/** No drawn pointer in the clip; a click shows only when it is a real one. */
const SIMULATED_POINTER = false as boolean;
const SHOW_HERE = false as boolean;

const T = {
  en: { scan: 'SCAN AT THE START OF THE TOUR', opens: 'Opens in your phone browser. No app to install.', open: 'Open the walking map', facts: (n: number, km: string, min: number) => `${n} STOPS, ${km} KM, ABOUT ${min} MINUTES`,
    see: 'See where you are on the route', uses: 'The map uses your location only on this page, to show your position and the distance to the next stop. Nothing is stored or shared.',
    allow: 'Allow location and start', without: 'Continue without location', visited: (a: number, b: number) => `${a} of ${b} stops visited`, here: (n: number) => `STOP ${n} - YOU ARE HERE`,
    next: 'NEXT STOP', about: (m: number) => `about ${m} min`, mystery: 'Mystery location', which: 'Which place is this?', arrived: (n: number) => `STOP ${n} - YOU HAVE ARRIVED`, all: 'All stops', show: 'Show next stop', enter: 'Enter', here0: 'YOU ARE HERE', lastStop: 'LAST STOP', unwrap: 'Answer to unwrap the place', prev: (n: number) => `STOP ${n} - PREVIOUS STOP`, done: 'You have completed the walk. Thank you for visiting.', tag: 'THANK YOU!', keys: [['W', 'S'], 'walk', ['A', 'D'], 'look', ['Shift'], 'faster'] as (string | string[])[] },
  ro: { scan: 'SCANEAZĂ LA ÎNCEPUTUL TURULUI', opens: 'Se deschide în browserul telefonului. Fără aplicație.', open: 'Deschide harta turului', facts: (n: number, km: string, min: number) => `${n} OPRIRI, ${km} KM, CAM ${min} MINUTE`,
    see: 'Vezi unde ești pe traseu', uses: 'Harta îți folosește locația doar pe această pagină, ca să arate unde ești și cât mai e până la următoarea oprire. Nimic nu se salvează sau trimite.',
    allow: 'Permite locația și începe', without: 'Continuă fără locație', visited: (a: number, b: number) => `${a} din ${b} opriri vizitate`, here: (n: number) => `OPRIREA ${n} - EȘTI AICI`,
    next: 'URMĂTOAREA OPRIRE', about: (m: number) => `cam ${m} min`, mystery: 'Locație misterioasă', which: 'Ce loc este acesta?', arrived: (n: number) => `OPRIREA ${n} - AI AJUNS`, all: 'Toate opririle', show: 'Arată următoarea oprire', enter: 'Intră', here0: 'EȘTI AICI', lastStop: 'ULTIMA OPRIRE', unwrap: 'Răspunde ca să desfaci locul', prev: (n: number) => `OPRIREA ${n} - OPRIREA PRECEDENTĂ`, done: 'Ai terminat turul. Mulțumim pentru vizită.', tag: 'MULȚUMIM!', keys: [['W', 'S'], 'mergi', ['A', 'D'], 'privești', ['Shift'], 'mai repede'] as (string | string[])[] },
};

const qrCache = new Map<string, boolean[][]>();
function qrOf(text: string): boolean[][] {
  let m = qrCache.get(text);
  if (!m) { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); m = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c))); qrCache.set(text, m); }
  return m;
}
function card(g: G, x: number, y: number, w: number, h: number, r: number, u: number, fill = W.paper) {
  g.save(); g.shadowColor = 'rgba(15, 42, 58, 0.18)'; g.shadowBlur = 2.6 * u; g.shadowOffsetY = 0.8 * u;
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore();
}
function button(g: G, x: number, y: number, w: number, h: number, label: string, kind: 'primary' | 'plain' | 'ghost', u: number) {
  if (kind !== 'ghost') { g.fillStyle = kind === 'primary' ? W.sea : '#ffffff'; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); }
  if (kind === 'plain') { g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = W.line; g.stroke(); }
  g.fillStyle = kind === 'primary' ? '#ffffff' : kind === 'ghost' ? W.ink2 : W.ink; g.font = `650 ${1.75 * u}px ${SANS}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + w / 2, y + h / 2);
}
function disc(g: G, cx: number, cy: number, r: number, fill: string, label: string, u: number) {
  g.fillStyle = fill; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.font = `800 ${1.6 * u}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, cx, cy + r * 0.04);
}
function wrap(g: G, text: string, width: number, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > width && line) { out.push(line); line = w; if (out.length === max) return out; } else line = t; }
  if (line && out.length < max) out.push(line);
  return out;
}

/** The walk's keys as one line of keycaps and words, right-aligned at (x, y). */
function keyHint(g: G, x: number, y: number, parts: (string | string[])[], u: number) {
  g.save(); g.textBaseline = 'middle';
  const kh = 2.6 * u, gap = 0.5 * u, fontK = `700 ${1.3 * u}px ${SANS}`, fontW = `500 ${1.4 * u}px ${SANS}`;
  const items: { w: number; key?: string; word?: string }[] = [];
  parts.forEach((p, i) => {
    if (Array.isArray(p)) p.forEach((k) => { g.font = fontK; items.push({ w: Math.max(kh, g.measureText(k).width + 1.4 * u), key: k }); });
    else { g.font = fontW; items.push({ w: g.measureText(p).width + (i < parts.length - 1 ? 1.4 * u : 0), word: p }); }
  });
  const total = items.reduce((a, it) => a + it.w + gap, 0) + 2 * u;
  let cx = x - total, cy = y + kh / 2 + 1 * u;
  g.fillStyle = 'rgba(255, 253, 248, 0.88)'; g.beginPath(); g.roundRect(cx, y + 0.2 * u, total, kh + 1.6 * u, (kh + 1.6 * u) / 2); g.fill();
  cx += 1 * u;
  for (const it of items) {
    if (it.key) {
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(cx, cy - kh / 2, it.w, kh, 0.5 * u); g.fill();
      g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = W.line; g.stroke();
      g.fillStyle = W.ink; g.font = fontK; g.textAlign = 'center'; g.fillText(it.key, cx + it.w / 2, cy);
    } else { g.fillStyle = W.ink2; g.font = fontW; g.textAlign = 'left'; g.fillText(it.word!, cx + 0.3 * u, cy); }
    cx += it.w + gap;
  }
  g.restore();
}

/** The pointer where a real click lands (the clip's, map/clip-clicks.ts): an arrow, a ring spreading
 *  from the click (`ring` 0..1), a dip while pressed. */
export function drawCursor(g: G, x: number, y: number, ring: number | null, press: boolean, u: number, hand = true) {
  g.save();
  if (ring !== null) { g.strokeStyle = `rgba(14,124,134,${0.85 * (1 - ring)})`; g.lineWidth = Math.max(1.5, 0.15 * u); g.beginPath(); g.arc(x, y, (0.4 + ring * 1.4) * u, 0, Math.PI * 2); g.stroke(); }
  // The system's pointer: the arrow on the way, the
  // hand with the index finger up over what can be clicked (its hotspot the fingertip), black outline, white fill, a
  // soft shadow; it dips a little while pressed
  g.translate(x, y);
  const sc = (press ? 0.92 : 1) * u * 0.075;
  g.scale(sc, sc);
  g.shadowColor = 'rgba(0, 0, 0, 0.35)'; g.shadowBlur = 1.6; g.shadowOffsetX = 0.4; g.shadowOffsetY = 0.8;
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath();
  if (hand) {
    g.translate(-6, -0.3);
    g.moveTo(4.5, 1.5); g.quadraticCurveTo(6, -0.2, 7.5, 1.5); g.lineTo(7.5, 7);
    g.quadraticCurveTo(8.75, 5.6, 10, 7); g.lineTo(10, 7.6); g.quadraticCurveTo(11.25, 6.4, 12.5, 7.8); g.lineTo(12.5, 8.6); g.quadraticCurveTo(13.75, 7.6, 15, 9);
    g.lineTo(15, 14); g.quadraticCurveTo(15, 17, 13.5, 19); g.lineTo(6, 19); g.quadraticCurveTo(4.5, 17, 3.2, 14.5); g.lineTo(1.2, 11);
    g.quadraticCurveTo(0.6, 9.6, 2, 9.4); g.quadraticCurveTo(3, 9.4, 4.5, 11.5); g.closePath();
  } else {
    g.moveTo(0, 0); g.lineTo(0, 16); g.lineTo(4, 12.4); g.lineTo(6.8, 18.5); g.lineTo(9.2, 17.4); g.lineTo(6.5, 11.4); g.lineTo(11.5, 11.4); g.closePath();
  }
  g.fillStyle = '#ffffff'; g.fill();
  g.shadowColor = 'transparent'; g.lineWidth = 1.1; g.strokeStyle = '#000000'; g.stroke();
  if (hand) { g.lineWidth = 0.8; g.beginPath(); for (const [fx, y0, y1] of [[7.5, 7, 10.2], [10, 7.6, 10.6], [12.5, 8.6, 11]]) { g.moveTo(fx, y0); g.lineTo(fx, y1); } g.stroke(); }
  g.restore();
}

/** The pointer coming in from `from` px off (eased), resting, clicking at k = 0.72 (a ring spreads, it dips). */
function pointer(g: G, x: number, y: number, k: number, u: number, from: [number, number] = [22, 12]) {
  if (k <= 0.15) return;
  const press = k > 0.72 && k < 0.86, e = Math.min(1, (k - 0.15) / 0.45), s2 = e * e * (3 - 2 * e);
  const px = x + (1 - s2) * from[0] * u, py = y + (1 - s2) * from[1] * u;
  if (k > 0.72) { const r = (k - 0.72) / 0.28; g.strokeStyle = `rgba(14,124,134,${0.8 * (1 - r)})`; g.lineWidth = Math.max(2, 0.3 * u); g.beginPath(); g.arc(px, py, (1 + r * 3) * u, 0, Math.PI * 2); g.stroke(); }
  g.save(); g.translate(px, py); const sc = (press ? 0.9 : 1) * u * 0.42;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 16 * sc); g.lineTo(4 * sc, 12.4 * sc); g.lineTo(6.8 * sc, 18.5 * sc); g.lineTo(9.2 * sc, 17.4 * sc); g.lineTo(6.5 * sc, 11.4 * sc); g.lineTo(11.5 * sc, 11.4 * sc); g.closePath();
  g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = '#0f2a3a'; g.stroke(); g.restore();
}

/** A spray-painted tag popping onto the closing card: a soft spray halo,
 *  the letters in coral with a dark outline and a white highlight, paint drips under some letters, speckles round it;
 *  it pops in (scale with an overshoot) 0.4 s into the card, the drips run over the next second. Deterministic. */
function graffiti(g: G, cx: number, cy: number, colW: number, text: string, t: number, u: number) {
  const k = Math.max(0, Math.min(1, (t - 0.4) / 0.45));
  if (k <= 0) return;
  const pop = k < 1 ? 1 + 0.18 * Math.sin(k * Math.PI) * (1 - k) * 2.2 - (1 - k) * (1 - k) * 0.9 : 1;
  const drip = Math.max(0, Math.min(1, (t - 0.8) / 1.1));
  let rnd = 7; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  g.save(); g.translate(cx, cy); g.rotate(-0.09); g.scale(pop, pop);
  let size = 5.6 * u; g.font = `900 ${size}px ${SANS}`;
  while (g.measureText(text).width > colW * 0.86 && size > 2 * u) { size *= 0.94; g.font = `900 ${size}px ${SANS}`; }
  const tw = g.measureText(text).width;
  // the spray's halo behind the letters
  const halo = g.createRadialGradient(0, 0, size * 0.2, 0, 0, tw * 0.62);
  halo.addColorStop(0, 'rgba(34, 211, 238, 0.35)'); halo.addColorStop(1, 'rgba(34, 211, 238, 0)');
  g.fillStyle = halo; g.beginPath(); g.ellipse(0, 0, tw * 0.62, size * 0.95, 0, 0, Math.PI * 2); g.fill();
  // speckles of spray round the tag
  for (let i = 0; i < 28; i++) {
    const a = r() * Math.PI * 2, d = 0.45 + r() * 0.35;
    g.fillStyle = i % 3 ? 'rgba(226, 96, 60, 0.75)' : 'rgba(15, 42, 58, 0.6)';
    g.beginPath(); g.arc(Math.cos(a) * tw * d, Math.sin(a) * size * d * 1.5, (0.08 + r() * 0.22) * u, 0, Math.PI * 2); g.fill();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // drips under some letters, the paint running down
  g.fillStyle = W.coral;
  // Three short, thin runs that stay on the card
  for (let i = 0; i < 3; i++) {
    const x = -tw / 2 + tw * (0.2 + 0.3 * i + r() * 0.06), len = (0.12 + r() * 0.16) * size * drip, wd = (0.05 + r() * 0.03) * size;
    if (len < 1) continue;
    g.fillRect(x - wd / 2, size * 0.25, wd, len); g.beginPath(); g.arc(x, size * 0.25 + len, wd * 0.62, 0, Math.PI * 2); g.fill();
  }
  // the letters: a dark outline, the coral fill, a white highlight a touch up and left
  g.strokeStyle = W.ink; g.lineWidth = size * 0.16; g.strokeText(text, 0, 0);
  g.fillStyle = W.coral; g.fillText(text, 0, 0);
  g.save(); g.beginPath(); g.rect(-tw, -size, tw * 2, size * 0.42); g.clip(); g.fillStyle = 'rgba(255, 255, 255, 0.35)'; g.fillText(text, 0, 0); g.restore();
  // a sparkle at the tag's corner
  const sx = tw / 2 + size * 0.25, sy = -size * 0.55, sr = size * 0.32;
  g.fillStyle = '#22d3ee'; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? sr * 0.32 : sr; g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); }
  g.closePath(); g.fill();
  g.restore();
}

export function drawWalk(g: G, w: number, h: number, format: Format, f: WalkFrame, lang: Lang) {
  const t = T[lang];
  const k = format === '4x5' ? 0.82 : format === '1x1' ? 0.74 : format === '9x16' ? 0.6 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  // On the narrow formats the
  // line runs across the frame's foot, so the closing card stands above it
  const lift = f.screen === 'done' && format !== '16x9' ? 10.5 * u : 0;
  const left = w * s.left, right = w * (1 - s.right), top = h * s.top, bottom = h * (1 - s.bottom) - 3.6 * u - lift;
  g.save(); g.textBaseline = 'middle';
  if (f.screen === 'start' || f.screen === 'permission') {
    // the walking map's first screens: the sand gradient over the whole frame, the paper card in the middle
    const gr = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, Math.max(w, h) * 0.9);
    gr.addColorStop(0, W.mint); gr.addColorStop(0.6, W.sand); gr.addColorStop(1, W.sand);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const cw = Math.min(46 * u, w * 0.9), pad = 3 * u, cx = (w - cw) / 2;
    g.globalAlpha = f.enter01;
    if (f.screen === 'start') {
      const q = qrOf(f.qr), qs = 22 * u, ch = 52 * u, cy = (h - ch) / 2 + (1 - f.enter01) * 2 * u;
      card(g, cx, cy, cw, ch, 2.8 * u, u);
      g.textAlign = 'center'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(t.scan, w / 2, cy + pad + 1 * u);
      g.fillStyle = W.ink; g.font = `750 ${3.2 * u}px ${SANS}`; g.fillText(f.title, w / 2, cy + pad + 5.4 * u);
      const qx = (w - qs) / 2, qy = cy + pad + 9 * u, cell = qs / (q.length + 2);
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(qx, qy, qs, qs, 1.2 * u); g.fill(); g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = W.line; g.stroke();
      g.fillStyle = W.ink; q.forEach((row, r) => row.forEach((dark, c) => { if (dark) g.fillRect(qx + (c + 1) * cell, qy + (r + 1) * cell, cell + 0.5, cell + 0.5); }));
      g.fillStyle = W.ink2; g.font = `400 ${1.6 * u}px ${SANS}`; g.fillText(t.opens, w / 2, qy + qs + 3 * u);
      button(g, cx + pad, cy + ch - pad - 5.6 * u, cw - 2 * pad, 5.6 * u, t.open, 'primary', u);
    } else {
      const ch = 36 * u, cy = (h - ch) / 2 + (1 - f.enter01) * 2 * u;
      card(g, cx, cy, cw, ch, 2.8 * u, u);
      g.textAlign = 'center'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`;
      g.fillText(t.facts(f.of, (f.totalM / 1000).toFixed(1).replace('.', lang === 'ro' ? ',' : '.'), f.totalMin), w / 2, cy + pad + 1 * u);
      g.fillStyle = W.ink; g.font = `750 ${2.8 * u}px ${SANS}`; g.fillText(t.see, w / 2, cy + pad + 5.2 * u);
      g.fillStyle = W.ink2; g.font = `400 ${1.6 * u}px ${SANS}`;
      wrap(g, t.uses, cw - 2 * pad, 4).forEach((l, i) => g.fillText(l, w / 2, cy + pad + 9.4 * u + i * 2.4 * u));
      button(g, cx + pad, cy + ch - pad - 11 * u, cw - 2 * pad, 5.4 * u, t.allow, 'primary', u);
      button(g, cx + pad, cy + ch - pad - 5 * u, cw - 2 * pad, 4.6 * u, t.without, 'ghost', u);
    }
    g.restore();
    return;
  }
  // the map's screens: the left column, as wide as the walking map's phone layout
  const colW = Math.min(52 * u, (right - left) * 0.5), x0 = left;
  // the top bar: the tour's title, the stops visited, the recentre button
  { const bh = 7.2 * u; card(g, x0, top, colW, bh, 2 * u, u, 'rgba(255, 253, 248, 0.94)');
    g.textAlign = 'left'; g.fillStyle = W.ink; g.font = `750 ${2 * u}px ${SANS}`; g.fillText(f.title, x0 + 2 * u, top + 2.6 * u);
    g.fillStyle = W.ink2; g.font = `400 ${1.6 * u}px ${SANS}`; g.fillText(t.visited(f.visited, f.of), x0 + 2 * u, top + 5 * u);
    const bx = x0 + colW - 4.2 * u, by = top + bh / 2; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx, by, 2.4 * u, 0, Math.PI * 2); g.fill(); g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = W.line; g.stroke();
    g.strokeStyle = W.ink; g.lineWidth = Math.max(1.5, 0.22 * u); g.beginPath(); g.arc(bx, by, 0.9 * u, 0, Math.PI * 2); g.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.beginPath(); g.moveTo(bx + dx * 1.2 * u, by + dy * 1.2 * u); g.lineTo(bx + dx * 1.8 * u, by + dy * 1.8 * u); g.stroke(); } }
  // the bottom sheet: before the answer, the stop reached; once answered, "you are here" (the place's
  // name and line) on top and the next stop below on the same card (at the last stop, "Enter"); when the walk starts
  // only the "you are here" part goes, the next stop stays
  const asking = f.screen === 'stop' && f.answered === false;
  const here = (f.screen === 'stop' || !!f.previous) && !!f.stopName && !asking;
  g.font = `400 ${1.75 * u}px ${SANS}`;
  const placeLines = here && f.stopText ? wrap(g, f.stopText, colW - 10 * u, 3) : [];
  // Fixed places: the next stop always at the bottom, "you are here" in a slot of its own above it
  // (three lines of text), the quiz above that slot; only "you are here" comes and goes, nothing moves
  const lastCard = f.screen === 'stop' && f.last && !f.next && here;
  const NEXT_H = 14.6 * u, HERE_H = 8.4 * u + 3 * 2.5 * u;
  const nextTop = bottom - NEXT_H, hereTop = nextTop - HERE_H;
  // The place is on
  // the map's popup now; the sheet keeps only the next stop (at the last, the stop before it and "Enter")
  const showHere = SHOW_HERE && (asking || here), showNext = !!f.next || !!f.prevStop || lastCard || f.screen === 'done';
  const hereH = showHere ? HERE_H : 0, nextH = showNext ? NEXT_H : 0;
  const sy = showHere ? hereTop : nextTop, sheetH = (showHere ? HERE_H : 0) + (showNext ? NEXT_H : 0);
  card(g, x0, sy, colW, sheetH, 2.4 * u, u);
  if (hereH) {
    g.fillStyle = W.coral; g.beginPath(); g.roundRect(x0, sy, 0.75 * u, hereH, [2.4 * u, 0, 0, nextH ? 0 : 2.4 * u]); g.fill();
    disc(g, x0 + 4.4 * u, sy + 4 * u, 2.4 * u, f.previous ? W.sea : W.ink, String((f.stop ?? 0) + 1), u);
    const tx = x0 + 8.4 * u;
    g.textAlign = 'left'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(lastCard ? t.lastStop : f.previous ? t.prev((f.stop ?? 0) + 1) : t.here((f.stop ?? 0) + 1), tx, sy + 2.8 * u);
    if (here) { g.fillStyle = W.ink; g.font = `750 ${2.3 * u}px ${SANS}`; g.fillText(f.stopName!, tx, sy + 5.5 * u); }
    if (asking) {
      // Nothing known yet, a closed gift box with its ribbon, bow and a question mark, and a line
      const bs = 6.2 * u, bx = tx + 0.4 * u, by = sy + 4.6 * u, wob = Math.sin(((f.enter01 >= 1 ? 1 : f.enter01) * 6.28)) * 0;
      g.save(); g.translate(bx + bs / 2, by + bs / 2 + wob); g.rotate(-0.06);
      g.fillStyle = W.coral; g.beginPath(); g.roundRect(-bs / 2, -bs * 0.28, bs, bs * 0.78, 0.5 * u); g.fill();          // the box
      g.fillStyle = '#c94f2d'; g.beginPath(); g.roundRect(-bs * 0.56, -bs * 0.46, bs * 1.12, bs * 0.24, 0.5 * u); g.fill(); // the lid
      g.fillStyle = W.sea; g.fillRect(-bs * 0.09, -bs * 0.46, bs * 0.18, bs * 0.96);                                       // the ribbon
      g.beginPath(); g.ellipse(-bs * 0.2, -bs * 0.56, bs * 0.2, bs * 0.11, -0.5, 0, Math.PI * 2); g.ellipse(bs * 0.2, -bs * 0.56, bs * 0.2, bs * 0.11, 0.5, 0, Math.PI * 2); g.fill(); // the bow
      g.fillStyle = '#ffffff'; g.font = `800 ${2.6 * u}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', bs * 0.24, bs * 0.12);
      g.restore();
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = W.ink2; g.font = `500 ${1.75 * u}px ${SANS}`; g.fillText(t.unwrap, bx + bs + 2.2 * u, by + bs * 0.5);
    }
    g.fillStyle = W.ink2; g.font = `400 ${1.75 * u}px ${SANS}`;
    placeLines.forEach((l, k) => g.fillText(l, tx, sy + 8.4 * u + k * 2.5 * u));
    if (nextH) { g.fillStyle = W.line; g.fillRect(x0 + 2 * u, sy + hereH - 0.06 * u, colW - 4 * u, Math.max(1, 0.12 * u)); }
  }
  const ny = nextTop;
  if (f.prevStop) {
    // At the last stop, where "next stop" was, the stop before it; "Enter" below it
    disc(g, x0 + 4 * u, ny + 4.4 * u, 2.4 * u, W.sea, String(f.prevStop.i + 1), u);
    g.textAlign = 'left'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(t.prev(f.prevStop.i + 1), x0 + 7.8 * u, ny + 3.2 * u);
    g.fillStyle = W.ink; g.font = `700 ${2.1 * u}px ${SANS}`;
    let name = f.prevStop.name; while (name.length > 4 && g.measureText(name).width > colW - 10 * u) name = `${name.slice(0, -2)}…`;
    g.fillText(name, x0 + 7.8 * u, ny + 5.8 * u);
  }
  if (lastCard && f.enter) {
    const bx = x0 + 2 * u, by = ny + nextH - 6.6 * u, bw = colW - 4 * u, bh = 4.8 * u;
    const k = f.clickAt ?? 0, press = k > 0.72 && k < 0.86;
    button(g, bx, by, bw, bh, t.enter, 'primary', u);
    if (press) { g.globalAlpha = 0.25; g.fillStyle = '#000'; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill(); g.globalAlpha = 1; }
    // the pointer comes in, rests on "Enter", clicks (a ring spreads), then the inside opens
    if (SIMULATED_POINTER && f.clickAt != null) pointer(g, bx + bw * 0.62, by + bh * 0.55, k, u);
  } else if (f.next) {
    disc(g, x0 + 4 * u, ny + 4.4 * u, 2.4 * u, W.coral, String(f.next.i + 1), u);
    g.textAlign = 'left'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(t.next, x0 + 7.8 * u, ny + 3.2 * u);
    g.fillStyle = W.ink; g.font = `700 ${2.1 * u}px ${SANS}`;
    let name = t.mystery; while (name.length > 4 && g.measureText(name).width > colW - 22 * u) name = `${name.slice(0, -2)}…`;
    g.fillText(name, x0 + 7.8 * u, ny + 5.8 * u);
    g.textAlign = 'right'; g.font = `750 ${2.3 * u}px ${SANS}`; g.fillText(f.next.m > 0 ? `${f.next.m} m` : '-', x0 + colW - 2 * u, ny + 3.4 * u);
    g.fillStyle = W.ink2; g.font = `500 ${1.4 * u}px ${SANS}`; if (f.next.m > 0) g.fillText(t.about(f.next.min), x0 + colW - 2 * u, ny + 5.8 * u);
    const bw = (colW - 5 * u) / 2;
    button(g, x0 + 2 * u, ny + nextH - 6.6 * u, bw, 4.8 * u, t.all, 'plain', u);
    button(g, x0 + 3 * u + bw, ny + nextH - 6.6 * u, bw, 4.8 * u, t.show, 'primary', u);
  } else if (f.screen === 'done') {
    g.textAlign = 'left'; g.fillStyle = W.ink; g.font = `700 ${1.9 * u}px ${SANS}`;
    const doneLines = wrap(g, t.done, colW - 4 * u, 2);
    doneLines.forEach((l, k) => g.fillText(l, x0 + 2 * u, ny + 2.8 * u + k * 2.6 * u));
    // The tag under the text however many lines it takes
    graffiti(g, x0 + colW * 0.5, ny + 2.8 * u + doneLines.length * 2.6 * u + 3.6 * u, colW, t.tag, f.doneU ?? 99, u);
  }
  // On a walk, one quiet line at the top right, the keys as keycaps
  // ("W S walk · A D look · Shift faster"), nothing lighting up; the same keys walk the tour in the app
  if (f.screen === 'leg') keyHint(g, right, top, t.keys, u);
  // The pointer goes to the building and clicks it; the quiz opens beside the click
  const pk = f.pickAt ?? PICK_XY, pkx = pk[0] * w, pky = pk[1] * h;
  if (SIMULATED_POINTER && f.pick != null && f.pick > 0 && f.pick < 1) pointer(g, pkx, pky, f.pick, u, [18, 16]);
  if (SIMULATED_POINTER && f.nextPick != null && f.nextAt && f.nextPick > 0) pointer(g, f.nextAt[0] * w, f.nextAt[1] * h, Math.min(f.nextPick, 0.99), u, [10, 14]);
  // The quiz popup when the dot reaches the stop (before its card): the question, three options as the walking
  // map's buttons, the right one turning sea teal with a tick at the reveal, the others muted
  // The quiz is a popup in the map itself (map/ask-pop.ts), not on the frame; this one kept off
  if (QUIZ_ON_FRAME && f.stop !== null && f.quiz && (f.quizFade ?? 1) > 0.01) {
    g.save(); g.globalAlpha = f.quizFade ?? 1;
    const qz = f.quiz, bh = 5 * u, gap = 1 * u, pad = 2 * u;
    // Beside the click
    // on the building, to its right (to its left when the frame ends), popping up from it
    // A map popup anchored on the "?" the pointer clicked (its place
    // projected by the map every frame, so it stays on the building as the camera moves), its tip pointing at it
    const ch = 7.6 * u + qz.options.length * (bh + gap) + pad, tip = 1.4 * u, off = 2.6 * u;
    const onRight = pkx + off + tip + colW <= right, rx = onRight ? pkx + off + tip : Math.max(left, pkx - off - tip - colW);
    const cy = Math.max(top + 9 * u, Math.min(bottom - ch, pky - ch * 0.35)) + (1 - f.enter01) * 2 * u;
    { const ty = Math.max(cy + 2 * u, Math.min(cy + ch - 2 * u, pky)), ex = onRight ? rx : rx + colW;
      g.save(); g.globalAlpha = f.enter01 * (f.quizFade ?? 1); g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(ex, ty - tip); g.lineTo(onRight ? pkx + off : pkx - off, pky); g.lineTo(ex, ty + tip); g.closePath(); g.fill(); g.restore(); }
    g.globalAlpha = f.enter01 * (f.quizFade ?? 1);
    card(g, rx, cy, colW, ch, 2.4 * u, u, '#ffffff');
    g.fillStyle = W.coral; g.beginPath(); g.roundRect(rx, cy, 0.75 * u, ch, [2.4 * u, 0, 0, 2.4 * u]); g.fill();
    g.textAlign = 'left'; g.fillStyle = W.sea; g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(f.previous ? t.prev(f.stop + 1) : t.arrived(f.stop + 1), rx + 2.6 * u, cy + 2.6 * u);
    g.fillStyle = W.ink; g.font = `750 ${2.3 * u}px ${SANS}`; g.fillText(t.which, rx + 2.6 * u, cy + 5.3 * u);
    qz.options.forEach((o, j) => {
      const by = cy + 7.6 * u + j * (bh + gap), bx = rx + 2.6 * u, bw = colW - 5.2 * u, right_ = j === qz.answer, lit = right_ ? qz.revealed : 0;
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill(); g.lineWidth = Math.max(1, 0.12 * u); g.strokeStyle = W.line; g.stroke();
      if (lit > 0) { g.save(); g.globalAlpha = f.enter01 * lit * (f.quizFade ?? 1); g.fillStyle = W.sea; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill(); g.restore(); }
      const on = lit > 0.5, muted = qz.revealed > 0 && !right_;
      g.textAlign = 'left'; g.fillStyle = on ? '#ffffff' : W.sea; g.font = `800 ${1.8 * u}px ${SANS}`; g.fillText(String.fromCharCode(65 + j), bx + 2 * u, by + bh / 2);
      g.fillStyle = on ? '#ffffff' : muted ? W.ink2 : W.ink; g.font = `650 ${1.8 * u}px ${SANS}`; g.fillText(o, bx + 4.8 * u, by + bh / 2);
      if (on) { g.textAlign = 'right'; g.fillText('✓', bx + bw - 2 * u, by + bh / 2); }
    });
    g.globalAlpha = f.quizFade ?? 1;
    g.restore();
  }
  g.restore();
}
