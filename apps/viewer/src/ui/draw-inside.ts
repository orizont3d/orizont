// The walkthrough's "step inside" painted into the clip frame. Ported from its procedural scene painter (web
// presentation map demo, scene.js: the moods' skies, the seeded random, the glow dots, the town lights, the slow
// camera drift and the vignette), with a scene of our own: St Michael's in Unirii Square. Three views, its moods: the
// square at dusk (the church, its tower, the equestrian statue on its plinth), the nave's warm pointed arches, the
// tower at night. The header, the hotspots, the view buttons and the caption are the walkthrough's. An illustration,
// never a reconstruction: the frame says so.
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { InsideFrame, InsideScene } from '../core/step-inside';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const SERIF = "'Source Serif 4', 'Noto Serif', 'Iowan Old Style', Georgia, serif";
const SANS = 'Inter, system-ui, sans-serif';

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const MOODS = [
  { sky: ['#1d2b4a', '#c76b4a', '#f2b766'], glow: '#ffcf8a', ink: '#14202e' },
  { sky: ['#2a1d2f', '#6b3b3a', '#d98f52'], glow: '#ffd59a', ink: '#1a1418' },
  { sky: ['#070d1a', '#132443', '#2b4a6e'], glow: '#9fd3ff', ink: '#060a12' },
];
const CAMERAS = [{ z: 1.04, x: 0, y: 0 }, { z: 1.2, x: -0.05, y: 0.02 }, { z: 1.16, x: 0.06, y: -0.02 }];

function sky(g: G, w: number, h: number, m: typeof MOODS[number]) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, m.sky[0]); gr.addColorStop(0.62, m.sky[1]); gr.addColorStop(1, m.sky[2]);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function glowDot(g: G, x: number, y: number, r: number, color: string, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
}
/** A pointed (Gothic) window from its base centre. */
function pointed(g: G, x: number, y: number, w: number, h: number) {
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h * 0.62);
  g.quadraticCurveTo(x - w / 2, y - h, x, y - h); g.quadraticCurveTo(x + w / 2, y - h, x + w / 2, y - h * 0.62);
  g.lineTo(x + w / 2, y); g.closePath();
}

/** The square at dusk: the row of facades, the church's long nave and its west tower and spire, the statue. */
function square(g: G, w: number, h: number, t: number, m: typeof MOODS[number]) {
  const ground = h * 0.78, r = rng(13);
  // the square's facades behind, low, with lit windows
  g.fillStyle = m.ink + 'dd';
  for (let x = -20; x < w + 40; ) { const fw = 70 + r() * 90, fh = 90 + r() * 70; g.fillRect(x, ground - fh, fw, fh); for (let k = 0; k < 6; k++) if (r() > 0.45) glowDot(g, x + 10 + r() * (fw - 20), ground - 15 - r() * (fh - 30), 5, m.glow, 0.5 + 0.3 * Math.sin(t * 2 + k)); x += fw + 4; }
  // the church: the nave, the buttresses, the windows, the tower and the spire (the west front)
  const nx = w * 0.42, nw = w * 0.36, nh = h * 0.24;
  g.fillStyle = '#1b1f2b'; g.fillRect(nx, ground - nh, nw, nh);
  g.beginPath(); g.moveTo(nx - 6, ground - nh); g.lineTo(nx + nw / 2, ground - nh - h * 0.11); g.lineTo(nx + nw + 6, ground - nh); g.closePath(); g.fill();
  for (let i = 0; i < 6; i++) { const wx = nx + nw * (0.1 + i * 0.16); g.fillStyle = '#ffc77a'; g.globalAlpha = 0.75 + 0.15 * Math.sin(t * 1.5 + i); pointed(g, wx, ground - nh * 0.22, nw * 0.06, nh * 0.55); g.fill(); g.globalAlpha = 1; }
  const tx = nx - w * 0.07, tw = w * 0.075, th = h * 0.5;
  g.fillStyle = '#171b26'; g.fillRect(tx, ground - th, tw, th);
  g.beginPath(); g.moveTo(tx - 4, ground - th); g.lineTo(tx + tw / 2, ground - th - h * 0.2); g.lineTo(tx + tw + 4, ground - th); g.closePath(); g.fill();
  g.fillStyle = '#ffc77a'; pointed(g, tx + tw / 2, ground - th * 0.62, tw * 0.32, th * 0.16); g.fill();
  glowDot(g, tx + tw / 2, ground - th - h * 0.2, 14, m.glow, 0.6);
  // the equestrian statue on its plinth, in front (a silhouette)
  const sx = w * 0.24, sy = ground;
  g.fillStyle = '#0f131c'; g.fillRect(sx - 38, sy - 46, 76, 46);
  g.beginPath(); g.ellipse(sx, sy - 70, 32, 14, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(sx - 26, sy - 66, 6, 22); g.fillRect(sx + 18, sy - 66, 6, 22);
  g.beginPath(); g.moveTo(sx + 24, sy - 78); g.lineTo(sx + 44, sy - 100); g.lineTo(sx + 36, sy - 74); g.closePath(); g.fill();
  g.fillRect(sx - 6, sy - 104, 12, 30); g.beginPath(); g.arc(sx, sy - 110, 7, 0, Math.PI * 2); g.fill();
  // the paving
  g.fillStyle = m.ink; g.fillRect(0, ground, w, h - ground);
  for (let i = 0; i < 40; i++) glowDot(g, r() * w, ground + 6 + r() * 20, 4 + r() * 3, m.glow, 0.25);
}
/** The nave: pointed arches in perspective, warm light from the windows, the floor's lines to the altar. */
function nave(g: G, w: number, h: number, t: number, m: typeof MOODS[number]) {
  const cx = w / 2, vy = h * 0.46;
  for (let i = 7; i >= 0; i--) {
    const k = 1 / (1 + i * 0.55), aw = w * 0.82 * k, ah = h * 0.92 * k;
    g.fillStyle = i % 2 ? '#2a1e22' : '#33252a';
    g.beginPath(); g.rect(cx - aw / 2 - 30 * k, vy - ah * 0.55, aw + 60 * k, ah * 1.2); pointed(g, cx, vy + ah * 0.45, aw, ah); g.fill('evenodd');
    glowDot(g, cx - aw / 2 - 10 * k, vy - ah * 0.2, 40 * k, m.glow, 0.35 + 0.1 * Math.sin(t * 2 + i));
    glowDot(g, cx + aw / 2 + 10 * k, vy - ah * 0.2, 40 * k, m.glow, 0.35 + 0.1 * Math.sin(t * 2.3 + i));
  }
  glowDot(g, cx, vy + h * 0.1, w * 0.12, '#ffd59a', 0.7);
  g.strokeStyle = 'rgba(255,220,170,0.18)'; g.lineWidth = 2;
  for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(cx, vy + h * 0.12); g.lineTo(cx + i * w * 0.12, h); g.stroke(); }
}
/** The tower at night: the spire close, the lit belfry, the town's lights below. */
function tower(g: G, w: number, h: number, t: number, m: typeof MOODS[number]) {
  const r = rng(29), ground = h * 0.86;
  for (let i = 0; i < 90; i++) glowDot(g, r() * w, ground - r() * 40, 3 + r() * 4, '#ffcf8a', 0.4 + 0.4 * Math.sin(t * (1 + r() * 2) + i));
  const tx = w * 0.5, tw = w * 0.14;
  g.fillStyle = '#0d1220'; g.fillRect(tx - tw / 2, h * 0.38, tw, h);
  g.beginPath(); g.moveTo(tx - tw / 2 - 8, h * 0.38); g.lineTo(tx, h * 0.02); g.lineTo(tx + tw / 2 + 8, h * 0.38); g.closePath(); g.fill();
  for (let i = -1; i <= 1; i++) { g.fillStyle = '#ffd08a'; g.globalAlpha = 0.8; pointed(g, tx + i * tw * 0.28, h * 0.6, tw * 0.16, h * 0.14); g.fill(); g.globalAlpha = 1; }
  glowDot(g, tx, h * 0.55, tw * 0.9, m.glow, 0.25);
  for (let i = 0; i < 40; i++) glowDot(g, r() * w, r() * h * 0.4, 1.5, '#ffffff', 0.5 + 0.5 * Math.sin(t * 3 + i));
}

/** A stop's front at dusk, its shape the building's own kind: the cathedral's domes, the theatre's columns and dome,
 *  the bastion's stone tower, the long Gothic hall. The square's facades behind, lit windows. */
function front(g: G, w: number, h: number, t: number, m: typeof MOODS[number], kind: InsideScene) {
  const ground = h * 0.8, r = rng(kind.length * 7 + 3), cx = w * 0.52;
  g.fillStyle = m.ink + 'cc';
  for (let x = -20; x < w + 40; ) { const fw = 60 + r() * 90, fh = 70 + r() * 60; g.fillRect(x, ground - fh, fw, fh); for (let k = 0; k < 5; k++) if (r() > 0.5) glowDot(g, x + 10 + r() * (fw - 20), ground - 12 - r() * (fh - 25), 5, m.glow, 0.45 + 0.3 * Math.sin(t * 2 + k)); x += fw + 4; }
  g.fillStyle = '#1b1f2b';
  if (kind === 'cathedral') {
    const bw = w * 0.34, bh = h * 0.2;
    g.fillRect(cx - bw / 2, ground - bh, bw, bh);
    const dome = (x: number, y: number, rr: number) => { g.beginPath(); g.ellipse(x, y, rr, rr * 0.9, 0, Math.PI, 0); g.fill(); g.fillRect(x - 2, y - rr * 0.9 - 26, 4, 26); g.fillRect(x - 9, y - rr * 0.9 - 18, 18, 4); };
    g.fillRect(cx - w * 0.07, ground - bh - h * 0.12, w * 0.14, h * 0.12); dome(cx, ground - bh - h * 0.12, w * 0.07);
    for (const dx of [-0.13, 0.13]) { g.fillRect(cx + dx * w - w * 0.03, ground - bh - h * 0.05, w * 0.06, h * 0.05); dome(cx + dx * w, ground - bh - h * 0.05, w * 0.03); }
    for (let i = 0; i < 7; i++) { g.fillStyle = '#ffc77a'; g.globalAlpha = 0.75; pointed(g, cx - bw * 0.42 + i * bw * 0.14, ground - bh * 0.2, bw * 0.05, bh * 0.5); g.fill(); g.globalAlpha = 1; g.fillStyle = '#1b1f2b'; }
  } else if (kind === 'theatre') {
    const bw = w * 0.42, bh = h * 0.24;
    g.fillRect(cx - bw / 2, ground - bh, bw, bh);
    g.beginPath(); g.moveTo(cx - bw * 0.2, ground - bh); g.lineTo(cx, ground - bh - h * 0.06); g.lineTo(cx + bw * 0.2, ground - bh); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(cx, ground - bh - h * 0.07, w * 0.045, h * 0.06, 0, Math.PI, 0); g.fill();
    for (const dx of [-0.42, 0.42]) { g.beginPath(); g.ellipse(cx + dx * bw, ground - bh, w * 0.03, h * 0.045, 0, Math.PI, 0); g.fill(); }
    g.fillStyle = '#d9c7a6'; for (let i = 0; i < 6; i++) g.fillRect(cx - bw * 0.2 + i * bw * 0.08, ground - bh * 0.7, w * 0.008, bh * 0.7);
    for (let i = 0; i < 10; i++) glowDot(g, cx - bw * 0.45 + i * bw * 0.1, ground - bh * 0.82, 8, m.glow, 0.7);
  } else if (kind === 'bastion') {
    const bw = w * 0.16, bh = h * 0.32;
    g.beginPath(); g.moveTo(cx - bw / 2 - 10, ground); g.lineTo(cx - bw / 2, ground - bh); g.lineTo(cx + bw / 2, ground - bh); g.lineTo(cx + bw / 2 + 10, ground); g.closePath(); g.fill();
    for (let i = 0; i < 5; i++) g.fillRect(cx - bw / 2 + i * bw * 0.22, ground - bh - 14, bw * 0.12, 14);
    g.beginPath(); g.moveTo(cx - bw / 2 - 6, ground - bh - 14); g.lineTo(cx, ground - bh - h * 0.12); g.lineTo(cx + bw / 2 + 6, ground - bh - 14); g.closePath(); g.fill();
    g.fillRect(cx - w * 0.3, ground - h * 0.08, w * 0.22, h * 0.08); g.fillRect(cx + w * 0.08, ground - h * 0.08, w * 0.22, h * 0.08);
    g.fillStyle = '#ffc77a'; for (const yy of [0.3, 0.6]) g.fillRect(cx - 3, ground - bh * yy - 14, 6, 18);
  } else if (kind === 'gothic') {
    const bw = w * 0.44, bh = h * 0.2;
    g.fillRect(cx - bw / 2, ground - bh, bw, bh);
    g.beginPath(); g.moveTo(cx - bw / 2 - 6, ground - bh); g.lineTo(cx, ground - bh - h * 0.2); g.lineTo(cx + bw / 2 + 6, ground - bh); g.closePath(); g.fill();
    for (let i = 0; i <= 8; i++) { const x = cx - bw / 2 + i * bw / 8; g.beginPath(); g.moveTo(x - 8, ground); g.lineTo(x - 4, ground - bh * 0.9); g.lineTo(x + 4, ground - bh * 0.9); g.lineTo(x + 8, ground); g.fill(); }
    for (let i = 0; i < 8; i++) { g.fillStyle = '#ffc77a'; g.globalAlpha = 0.7; pointed(g, cx - bw / 2 + (i + 0.5) * bw / 8, ground - bh * 0.18, bw * 0.04, bh * 0.6); g.fill(); g.globalAlpha = 1; g.fillStyle = '#1b1f2b'; }
  }
  g.fillStyle = m.ink; g.fillRect(0, ground, w, h - ground);
}
/** The theatre's hall: the stage's glow, the boxes' tiers of warm lights, the stalls. */
function hall(g: G, w: number, h: number, t: number, m: typeof MOODS[number]) {
  glowDot(g, w / 2, h * 0.5, w * 0.25, '#ffd59a', 0.6);
  g.fillStyle = '#3a1f22'; g.fillRect(w * 0.32, h * 0.32, w * 0.36, h * 0.34);
  g.fillStyle = '#7a2a2a'; g.fillRect(w * 0.3, h * 0.28, w * 0.04, h * 0.42); g.fillRect(w * 0.66, h * 0.28, w * 0.04, h * 0.42);
  for (let tier = 0; tier < 4; tier++) for (let i = 0; i < 9; i++) { const k = i < 4.5 ? i : 8 - i; glowDot(g, (i < 4.5 ? w * 0.04 + k * w * 0.06 : w * 0.96 - k * w * 0.06), h * (0.24 + tier * 0.12) + k * 10, 7, m.glow, 0.5 + 0.3 * Math.sin(t * 2 + i + tier)); }
  g.fillStyle = '#20141a'; for (let row = 0; row < 6; row++) g.fillRect(w * (0.2 - row * 0.03), h * (0.74 + row * 0.04), w * (0.6 + row * 0.06), h * 0.018);
}
/** The bastion inside: a stone vault, the arrow slits' light. */
function vault(g: G, w: number, h: number, t: number, m: typeof MOODS[number]) {
  g.fillStyle = '#2a2420'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { const k = 1 / (1 + i * 0.5), aw = w * 0.9 * k, ah = h * 0.9 * k; g.fillStyle = i % 2 ? '#3a322b' : '#443a31'; g.beginPath(); g.rect(w / 2 - aw / 2 - 40 * k, h * 0.5 - ah * 0.6, aw + 80 * k, ah * 1.3); g.ellipse(w / 2, h * 0.5 + ah * 0.2, aw / 2, ah * 0.6, 0, Math.PI, 0, false); g.fill('evenodd'); }
  for (const x of [0.25, 0.75]) { g.fillStyle = '#ffd59a'; g.fillRect(w * x - 4, h * 0.38, 8, h * 0.14); glowDot(g, w * x, h * 0.45, 60, m.glow, 0.35 + 0.1 * Math.sin(t * 2)); }
}
const HOTSPOTS = [[[0.24, 0.62], [0.3, 0.86], [0.22, 0.38]], [[0.5, 0.52], [0.5, 0.8], [0.5, 0.22]]];

/** `chrome` false: the page's own buttons (the map's window) stand for the painted Close pill and view buttons. */
export function drawInside(g: G, w: number, h: number, format: Format, f: InsideFrame, lang: Lang, chrome = true, thumb = false) {
  if (f.alpha <= 0.002) return;
  const m = MOODS[f.view % MOODS.length], cam = CAMERAS[f.view % CAMERAS.length];
  const k = format === '4x5' ? 0.82 : format === '1x1' ? 0.74 : format === '9x16' ? 0.6 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  g.save(); g.globalAlpha = f.alpha;
  g.fillStyle = m.ink; g.fillRect(0, 0, w, h);
  g.save();
  const drift = Math.sin(f.t * 0.6) * 0.015 + f.viewK * 0.03;
  g.translate(w / 2, h / 2); g.scale(cam.z + drift, cam.z + drift); g.translate(-w / 2 + cam.x * w, -h / 2 + cam.y * h);
  sky(g, w, h, m);
  const sc = f.scene;
  if (f.view === 0) { if (sc === 'church') square(g, w, h, f.t, m); else front(g, w, h, f.t, m, sc); }
  else if (f.view === 1) { if (sc === 'theatre') hall(g, w, h, f.t, m); else if (sc === 'bastion') vault(g, w, h, f.t, m); else nave(g, w, h, f.t, m); }
  else { if (sc === 'church') tower(g, w, h, f.t, m); else front(g, w, h, f.t, m, sc); }
  g.restore();
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.globalAlpha = f.alpha;
  // the walkthrough's panel thumbnail: the painted scene alone, no header, hotspots or caption
  if (thumb) { g.restore(); return; }
  const left = w * s.left, top = h * s.top, right = w * (1 - s.right), bottom = h * (1 - s.bottom);
  // the walkthrough's header: the kicker and the serif title; its "Close" pill top right
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f6efe2';
  g.font = `700 ${1.4 * u}px ${SANS}`; g.fillText(f.kicker.toUpperCase(), left, top + 2 * u);
  g.font = `600 ${4.6 * u}px ${SERIF}`; g.fillText(f.title, left, top + 7 * u);
  if (chrome) { const txt = lang === 'ro' ? 'Închide' : 'Close'; g.font = `600 ${1.6 * u}px ${SANS}`; const pw = g.measureText(txt).width + 3.6 * u, ph = 4 * u;
    g.strokeStyle = 'rgba(246,239,226,0.7)'; g.lineWidth = Math.max(1, 0.15 * u); g.beginPath(); g.roundRect(right - pw, top, pw, ph, ph / 2); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, right - pw / 2, top + ph / 2); }
  // the hotspots: rings that lead to the other views, labelled
  g.textBaseline = 'middle';
  f.labels.forEach((label, i) => {
    if (i === f.view) return;
    const [hx, hy] = HOTSPOTS[f.view % 2][i % 3] ?? [0.5, 0.5];
    const x = w * hx, y = h * hy, pulse = 1 + 0.12 * Math.sin(f.t * 4 + i);
    // the walkthrough's hotspot: a faint outer ring (pulsing), a white-rimmed disc and a "+" (you can step in there)
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = Math.max(1, 0.12 * u);
    g.beginPath(); g.arc(x, y, 2.6 * u * pulse, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.arc(x, y, 1.6 * u, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.5, 0.18 * u); g.stroke();
    g.beginPath(); g.moveTo(x - 0.55 * u, y); g.lineTo(x + 0.55 * u, y); g.moveTo(x, y - 0.55 * u); g.lineTo(x, y + 0.55 * u); g.stroke();
    g.font = `600 ${1.3 * u}px ${SANS}`; const lw = g.measureText(label).width + 1.6 * u;
    g.fillStyle = 'rgba(15,20,30,0.75)'; g.beginPath(); g.roundRect(x - lw / 2, y + 2.4 * u, lw, 2.4 * u, 1.2 * u); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.fillText(label, x, y + 3.6 * u);
  });
  // the caption and the view buttons, bottom left
  g.textAlign = 'left'; g.fillStyle = '#f6efe2'; g.font = `400 ${2.1 * u}px ${SERIF}`;
  g.fillText(f.caption, left, bottom - 6.4 * u);
  let bx = left;
  if (chrome) f.labels.forEach((label, i) => {
    g.font = `600 ${1.5 * u}px ${SANS}`; const bw = g.measureText(label).width + 3 * u, bh = 3.4 * u, by = bottom - bh;
    g.fillStyle = i === f.view ? '#f6efe2' : 'rgba(246,239,226,0.14)'; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill();
    g.fillStyle = i === f.view ? '#17242b' : '#f6efe2'; g.textAlign = 'center'; g.fillText(label, bx + bw / 2, by + bh / 2);
    bx += bw + 0.8 * u;
  });
  // honest: an illustration
  g.textAlign = 'right'; g.font = `500 ${1.3 * u}px ${SANS}`; g.fillStyle = 'rgba(246,239,226,0.8)';
  g.fillText(lang === 'ro' ? 'Ilustrație, nu o reconstrucție' : 'Illustration, not a reconstruction', right, bottom - 1.7 * u);
  g.restore();
}
