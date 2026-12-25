// Mark-making primitives. All coordinates are canvas pixels; `u` is the brush unit
// (canvas width / 1600), so a print export repeats the same marks at a finer resolution.
import { gauss } from './prng.js';
import { valueNoise } from './noise.js';
import { resample, simplify } from './geo.js';

// Recursive midpoint displacement: a polygon edge becomes an irregular, wet-looking edge.
export function deform(pts, depth, variance, rng, maxDisp = Infinity) {
  let cur = pts;
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (let i = 0; i < cur.length; i++) {
      const a = cur[i], b = cur[(i + 1) % cur.length];
      next.push(a);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sd = Math.min(len * variance, maxDisp);
      next.push([(a[0] + b[0]) / 2 + gauss(rng) * sd, (a[1] + b[1]) / 2 + gauss(rng) * sd]);
    }
    cur = next;
  }
  return cur;
}

export function tracePath(ctx, pts, closed = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (closed) ctx.closePath();
}

// Layered translucent wash: many thin glazes of slightly different shapes, so the centre
// builds up softly and the edge stays irregular.
export function wash(ctx, pts, color, rng, u, { layers = 7, alpha = 0.09, spread = 0.035, maxDisp = 6, edge = 0.0, edgeColor = null } = {}) {
  if (pts.length < 3) return;
  const base = deform(pts, 2, spread, rng, maxDisp * u);
  ctx.fillStyle = color;
  for (let i = 0; i < layers; i++) {
    ctx.globalAlpha = alpha * (0.75 + 0.5 * rng());
    tracePath(ctx, deform(base, 2, spread * 0.8, rng, maxDisp * 0.7 * u));
    ctx.fill();
  }
  if (edge > 0) {
    ctx.strokeStyle = edgeColor || color;
    ctx.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      ctx.globalAlpha = edge * (0.7 + 0.6 * rng());
      ctx.lineWidth = u * (0.8 + rng() * 1.2);
      tracePath(ctx, deform(base, 1, spread * 0.5, rng, maxDisp * 0.4 * u));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// Irregular round blob (tree crowns, stray blots).
export function blob(cx, cy, r, rng, n = 14, wobble = 0.16) {
  const pts = [];
  const p1 = rng() * Math.PI * 2, p2 = rng() * Math.PI * 2;
  const k1 = 2 + Math.floor(rng() * 2), k2 = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + wobble * (0.5 * Math.sin(k1 * a + p1) + 0.3 * Math.sin(k2 * a + p2) + 0.15 * (rng() - 0.5)));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}

export function fillBlob(ctx, pts) {
  ctx.beginPath();
  const n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(pts[n - 1], pts[0]);
  ctx.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  ctx.closePath();
  ctx.fill();
}

// Pen line: resampled, wobbled by low-frequency noise, varying pressure, and occasional
// pen lifts, so it reads as drawn by hand rather than stroked by a computer.
export function inkLine(ctx, pts, rng, u, { width = 0.9, closed = false, gap = 0.06, wobble = 0.7, alpha = 0.85, step = 5, seed = 1 } = {}) {
  if (pts.length < 2) return;
  const r = resample(pts, step * u, closed);
  if (r.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let pen = true;
  let run = 0;
  const off = rng() * 1000;
  const jit = r.map((p, i) => {
    const n1 = valueNoise(seed, off + i * 0.23, 0.5) - 0.5;
    const n2 = valueNoise(seed + 7, off + i * 0.23, 3.5) - 0.5;
    return [p[0] + n1 * wobble * 2 * u, p[1] + n2 * wobble * 2 * u];
  });
  for (let i = 1; i < jit.length; i++) {
    if (pen && run > 3 && rng() < gap) { pen = false; run = 0; }
    else if (!pen && run > 0 && rng() < 0.55) { pen = true; run = 0; }
    run++;
    if (!pen) continue;
    const pressure = 0.55 + 0.9 * valueNoise(seed + 13, off + i * 0.11, 9.5);
    ctx.globalAlpha = alpha * (0.75 + 0.25 * pressure);
    ctx.lineWidth = Math.max(0.35, width * u * pressure);
    ctx.beginPath();
    ctx.moveTo(jit[i - 1][0], jit[i - 1][1]);
    ctx.lineTo(jit[i][0], jit[i][1]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// Scribbled loop: how a sketcher draws a tree crown in one quick motion. The random draws are
// fixed in number, so the preview and the print scribble exactly the same loop.
export function scribble(ctx, cx, cy, r, rng, u, { width = 0.7, alpha = 0.8 } = {}) {
  const turns = 0.85 + rng() * 0.45;
  const ph = rng() * Math.PI * 2;
  const sd = (rng() * 1e6) | 0;
  const lw = width * u * (0.8 + rng() * 0.4);
  const al = alpha * (0.7 + rng() * 0.3);
  const n = Math.max(16, Math.min(90, Math.round(r * 0.8)));
  const steps = Math.round(n * turns);
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = ph + (i / n) * Math.PI * 2;
    const rr = r * (0.9 + 0.16 * (valueNoise(sd, (i / n) * 7, 0.5) - 0.5) + 0.07 * (i / n));
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.lineWidth = lw;
  ctx.globalAlpha = al;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// Dry-brush strokes: a bundle of thin, slightly diverging lines with tapering width.
export function dryBrush(ctx, pts, rng, u, { width = 3, bristles = 4, alpha = 0.18, color } = {}) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let b = 0; b < bristles; b++) {
    const off = (b / Math.max(1, bristles - 1) - 0.5) * width * u;
    const r = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(c[1] - a[1]), ny = c[0] - a[0];
      const l = Math.hypot(nx, ny) || 1;
      const o = off + gauss(rng) * 0.25 * u;
      return [p[0] + (nx / l) * o, p[1] + (ny / l) * o];
    });
    for (let i = 1; i < r.length; i++) {
      if (rng() < 0.12) continue;
      const t = i / r.length;
      ctx.globalAlpha = alpha * (0.6 + 0.6 * rng());
      ctx.lineWidth = u * (0.5 + 1.1 * Math.sin(Math.PI * t) * rng());
      ctx.beginPath();
      ctx.moveTo(r[i - 1][0], r[i - 1][1]);
      ctx.lineTo(r[i][0], r[i][1]);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// Edge by edge, the way a hand draws a field or a roof: each side its own stroke, with a small
// overshoot past the corner.
export function inkEdges(ctx, pts, rng, u, { closed = true, overshoot = 2.2, tol = 1.6, ...opts } = {}) {
  const s = simplify(pts, tol * u, closed);
  if (s.length < 2) return;
  const n = closed ? s.length : s.length - 1;
  for (let i = 0; i < n; i++) {
    const a = s[i], b = s[(i + 1) % s.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1.5 * u) continue;
    const e0 = (closed || i > 0 ? overshoot * (0.3 + rng()) : 0) * u, e1 = (closed || i < n - 1 ? overshoot * (0.3 + rng()) : 0) * u;
    const p0 = [a[0] - (dx / l) * e0, a[1] - (dy / l) * e0], p1 = [b[0] + (dx / l) * e1, b[1] + (dy / l) * e1];
    inkLine(ctx, [p0, p1], rng, u, { ...opts, seed: (opts.seed || 1) + i * 17 });
  }
}

// Part of a loop only: the shadow side of a crown gets a line, the lit side stays open.
export function inkArc(ctx, cx, cy, r, a0, a1, rng, u, { width = 0.7, alpha = 0.8 } = {}) {
  const sd = (rng() * 1e6) | 0;
  const n = Math.max(10, Math.min(80, Math.round(r * 0.8 * (a1 - a0))));
  ctx.lineCap = 'round';
  for (let i = 1; i <= n; i++) {
    const t0 = (i - 1) / n, t1 = i / n;
    const p = (t) => {
      const a = a0 + (a1 - a0) * t;
      const rr = r * (0.94 + 0.14 * (valueNoise(sd, t * 5, 0.5) - 0.5));
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    };
    const pr = valueNoise(sd + 3, t1 * 4, 2.5);
    if (pr < 0.18) continue;
    const [x0, y0] = p(t0), [x1, y1] = p(t1);
    ctx.globalAlpha = alpha * (0.6 + 0.4 * pr);
    ctx.lineWidth = Math.max(0.35, width * u * (0.5 + pr));
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// Hand-drawn dashes along a closed line.
export function inkDashes(ctx, pts, rng, u, { dash = 9, gap = 5, width = 1.6, alpha = 0.85 } = {}) {
  const r = resample(pts, 1.5 * u, true);
  let on = true, run = 0, lim = dash * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 1; i < r.length; i++) {
    run += 1.5 * u;
    if (on) { ctx.moveTo(r[i - 1][0], r[i - 1][1]); ctx.lineTo(r[i][0], r[i][1]); }
    if (run >= lim) { on = !on; run = 0; lim = (on ? dash : gap) * u * (0.8 + rng() * 0.4); }
  }
  ctx.lineWidth = width * u;
  ctx.globalAlpha = alpha;
  ctx.stroke();
  ctx.globalAlpha = 1;
}
