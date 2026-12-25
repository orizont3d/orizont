// The reticle after fx.hud's viewfinder (ui/TacticalHud.tsx Reticle: a thin graduated ring and four corner brackets),
// the readout pill in the frame's mono type (its figures tabular, the type being monospaced), and the Marey window of
// the node in detail. Neutral inks only for the reticle and the pill (white and gray, never the load ramp); the
// Marey's lines carry the ramp because they ARE the load. Everything opaque: no transparency over the data.
import type { NodeMarey } from '../core/node-hud';

const INK = '#f4f6fa', MUTED = '#b8bec8', LINE = '#5b6472', PANEL = '#0b0e14';
const mono = () => {
  const v = typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() : '';
  return v || 'ui-monospace, monospace';
};
const canvas2d = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return c.getContext('2d')!;
};

/** The reticle, `size` css px across: a thin ring graduated every 30 degrees and four corner brackets (no center
 *  cross: the node's own ring is there). */
export function reticleImage(size = 64): ImageData {
  const k = 2, S = size * k, r = S / 2, g = canvas2d(S, S);
  g.translate(r, r);
  g.strokeStyle = INK; g.lineCap = 'butt';
  g.lineWidth = 1 * k;
  g.beginPath(); g.arc(0, 0, r - 2 * k, 0, Math.PI * 2); g.stroke();
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180, r0 = r - (a % 90 === 0 ? 9 : 6) * k, r1 = r - 2 * k;
    g.beginPath(); g.moveTo(Math.sin(rad) * r0, -Math.cos(rad) * r0); g.lineTo(Math.sin(rad) * r1, -Math.cos(rad) * r1); g.stroke();
  }
  g.lineWidth = 1.5 * k;
  const a = 0.36 * S, b = 0.22 * S;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x * a, y * b); g.lineTo(x * a, y * a); g.lineTo(x * b, y * a); g.stroke(); }
  return g.getImageData(0, 0, S, S);
}

/** The readout pill: two mono lines on the dark panel with a thin gray rim, the ends round. Its width follows the text. */
export function pillImage(lines: string[], side: 'left' | 'right' = 'right', accent = '#ff4fd8'): ImageData {
  // The text stays white; a thin accent bar on the pill's inner edge and an accent leader from the node (the image's
  // bottom corner on the node's side) to the pill. The icon is anchored at that corner on the node.
  const k = 2, f1 = 12 * k, f2 = 11 * k, padX = 14 * k, padY = 7 * k, gap = 4 * k, LX = 26 * k, LY = 18 * k, bar = 3 * k;
  const probe = canvas2d(4, 4);
  probe.font = `600 ${f1}px ${mono()}`; const w1 = probe.measureText(lines[0]).width;
  probe.font = `500 ${f2}px ${mono()}`; const w2 = probe.measureText(lines[1]).width;
  // A third line, the grade and the wait, as large as the first and in white
  probe.font = `600 ${f1}px ${mono()}`; const w3 = lines[2] ? probe.measureText(lines[2]).width : 0;
  const ph = padY * 2 + f1 + gap + f2 + (lines[2] ? gap + f1 : 0), pw = Math.max(w1, w2, w3) + padX * 2;
  const g = canvas2d(pw + LX, ph + LY);
  const x0 = side === 'right' ? LX : 0;
  g.strokeStyle = accent; g.lineWidth = 1.5 * k; g.lineCap = 'round';
  g.beginPath();
  if (side === 'right') { g.moveTo(k, ph + LY - k); g.lineTo(LX, ph * 0.6); } else { g.moveTo(pw + LX - k, ph + LY - k); g.lineTo(pw, ph * 0.6); }
  g.stroke();
  g.beginPath(); g.roundRect(x0 + k / 2, k / 2, pw - k, ph - k, ph / 2 - k);
  g.fillStyle = PANEL; g.fill();
  g.strokeStyle = LINE; g.lineWidth = k; g.stroke();
  g.fillStyle = accent; g.fillRect(side === 'right' ? x0 + padX * 0.45 : x0 + pw - padX * 0.45 - bar, padY, bar, ph - 2 * padY);
  g.textBaseline = 'top';
  g.fillStyle = INK; g.font = `600 ${f1}px ${mono()}`; g.fillText(lines[0], x0 + padX, padY);
  g.fillStyle = MUTED; g.font = `500 ${f2}px ${mono()}`; g.fillText(lines[1], x0 + padX, padY + f1 + gap);
  if (lines[2]) { g.fillStyle = INK; g.font = `600 ${f1}px ${mono()}`; g.fillText(lines[2], x0 + padX, padY + f1 + gap + f2 + gap); }
  return g.getImageData(0, 0, g.canvas.width, g.canvas.height);
}

/** Words wrapped to `max` px with the context's current font. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? `${line} ${w}` : w; if (line && g.measureText(t).width > max) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}

/** The Marey window, `width` css px wide: the title, the line of what it shows (wrapped), the plot (time across, the
 *  street upward, the node a dashed guide with the cross street's name), the window's clock under it. */
export function mareyImage(m: NodeMarey, words: { title: string; dek: string }, cross: string, clock: (s: number) => string, width = 620): ImageData {
  // About a third of the frame, the line of what it shows large, the axes readable (the time under the plot every 30
  // s, the metres before the node up the left side, the cross street on its guide).
  const k = 2, W = width * k, pad = 16 * k, fT = 17 * k, fD = 17 * k, fS = 12.5 * k, fA = 13 * k, axisW = 52 * k;
  const probe = canvas2d(4, 4);
  const [first, second = ''] = words.dek.split('\n');
  probe.font = `600 ${fD}px ${mono()}`;
  const dek = wrap(probe, first, W - pad * 2);
  const plotH = 300 * k, top = pad + fT + 8 * k + dek.length * (fD + 4 * k) + (second ? fS + 4 * k : 0) + 10 * k;
  const H = top + plotH + fA + 14 * k + pad;
  const g = canvas2d(W, H);
  g.fillStyle = PANEL; g.fillRect(0, 0, W, H);
  g.strokeStyle = LINE; g.lineWidth = k; g.strokeRect(k / 2, k / 2, W - k, H - k);
  g.textBaseline = 'top';
  g.fillStyle = INK; g.font = `600 ${fT}px ${mono()}`; g.fillText(words.title, pad, pad, W - pad * 2);
  g.font = `600 ${fD}px ${mono()}`;
  dek.forEach((l, i) => g.fillText(l, pad, pad + fT + 8 * k + i * (fD + 4 * k)));
  if (second) { g.fillStyle = MUTED; g.font = `500 ${fS}px ${mono()}`; g.fillText(second, pad, pad + fT + 8 * k + dek.length * (fD + 4 * k)); }
  const x0 = pad + axisW, x1 = W - pad, y0 = top + plotH, y1 = top;
  const X = (x: number) => x0 + x * (x1 - x0), Y = (y: number) => y0 - y * (y0 - y1);
  g.strokeStyle = LINE; g.lineWidth = k; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke();
  g.lineWidth = 2.2 * k; g.lineJoin = 'round'; g.lineCap = 'round';
  m.diagram.lines.forEach((ln, i) => {
    for (let j = 1; j < ln.points.length; j++) {
      g.strokeStyle = m.legColors[i][j - 1];
      g.beginPath(); g.moveTo(X(ln.points[j - 1].x), Y(ln.points[j - 1].y)); g.lineTo(X(ln.points[j].x), Y(ln.points[j].y)); g.stroke();
    }
  });
  // the node: a dashed guide and the cross street's name
  g.strokeStyle = INK; g.lineWidth = 1.2 * k; g.setLineDash([5 * k, 4 * k]);
  g.beginPath(); g.moveTo(x0, Y(m.nodeY)); g.lineTo(x1, Y(m.nodeY)); g.stroke(); g.setLineDash([]);
  g.font = `600 ${fA}px ${mono()}`; g.textBaseline = 'bottom';
  const name = cross.toUpperCase(), nw = g.measureText(name).width;
  g.fillStyle = PANEL; g.fillRect(x1 - nw - 8 * k, Y(m.nodeY) - fA - 5 * k, nw + 8 * k, fA + 4 * k);
  g.fillStyle = INK; g.fillText(name, x1 - nw - 4 * k, Y(m.nodeY) - 2 * k);
  // the metres up the left side: the node is 0, the street before it below
  g.fillStyle = MUTED; g.font = `500 ${fA}px ${mono()}`; g.textBaseline = 'middle'; g.textAlign = 'right';
  const total = m.before + m.after;
  for (const d of [-m.before, -Math.round(m.before / 2), 0, m.after]) {
    const y = Y((d + m.before) / total);
    g.fillText(d === 0 ? '0 m' : `${d > 0 ? '+' : ''}${d}`, x0 - 6 * k, y);
  }
  // the time under the plot, every 30 s
  g.textAlign = 'center'; g.textBaseline = 'top';
  const t0 = m.diagram.t0, t1 = m.diagram.t1, span = Math.max(1, t1 - t0);
  const hms = (s: number) => { const h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = Math.round(s % 60); return `${h}:${String(mi).padStart(2, '0')}:${String(se).padStart(2, '0')}`; };
  for (let t = Math.ceil(t0 / 30) * 30; t <= t1; t += 30) g.fillText(hms(t), X((t - t0) / span), y0 + 5 * k);
  void clock;
  g.textAlign = 'left';
  return g.getImageData(0, 0, W, H);
}
