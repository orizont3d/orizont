// fx.windFlow fed by a FIELD ON A GRID (fx.windFlow.grid, off by default): the same particles, strokes, inks and
// tints as core/wind-flow-particles.ts, but each particle follows the wind where it is, read from the gridded field
// (core/wind-grid.ts) instead of the one displacement all particles share when the wind is known at one point.
//
// Still a pure function of (story time, the view, the seed): no state between frames. A particle is born at a
// jittered point of a lattice fixed to the GROUND, and where it is at time t is the field integrated from its birth
// to t in fixed steps (midpoint rule), the same steps whenever the frame is asked for, so a video export gives the
// same frames twice. Its stroke is the last `trail` seconds of that path: a piece of a streamline of the field.
//
// What is data and what is drawn:
// - DATA: u and v at the model's cells; between them the field is INTERPOLATED (bilinear, and linear between two
//   hours when the day is replayed). The model resolves nothing under its cell (~7 km for ICON-EU): the note says so.
// - RULE of the day's analysis, kept: under `calmKmh` the air is calm and nothing moves; the particle stays as a
//   short broken mark.
// - DRAWN: where the particles are born, how long they live, the stroke's shape, the scale (pixels per km/h).
// - NULL: outside the lattice, or where a cell has no value, there is no particle.
//
// How the view is filled: the lattice of the uniform wind moves with the air; here the air does not move as one, so
// the lattice stays on the ground and the particles drift away from it. To have the upwind edge of the screen filled,
// the cells of a wider window are visited (the screen plus, on the side the wind comes from, the distance it covers
// in one life; never more than the lattice itself), and a particle is kept when its head is on the screen now.
import { carryFade, sampleTint } from './wind-flow-tint';
import { FAR_SCALE, cameraDistance, scaleAtRow, screenOf, seededRows, type FlowView } from './wind-flow-view';
import { SECTOR_WORDS, sector8, type WindFlowLook } from './wind-flow';
import { ARROW_SPACING, hashCell, newParticle, paint, spacingOf, strokeProfile, visit, type FlowSetup, type Particle } from './wind-flow-particles';
import { frameOfHour, insideBy, sampleField, type WindField, type WindGridFrameMeta, type WindGridIndex } from './wind-grid';

/** Steps of the integration over one life, and the most samples of one emitter group along a path. */
export const GRID_STEPS = 24;
const TINT_SAMPLES = 40;
/** The share of the lattice's smaller side over which the particles fade out toward its edge. */
export const GRID_EDGE = 0.06;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

/** How the set's frames are laid on the story clock: one frame held, or all of them replayed in order. */
export interface GridClock {
  /** The frame held (its place in the list), or -1 when the frames are replayed. */
  hold: number;
  /** Replayed: frames per story second, the last frame's place, and whether the day starts again at its end. */
  rate: number; last: number; loop: boolean;
}

/** Null when there is nothing to show: no frame, or the hour asked for is not in the set (null over wrong). */
export function gridClock(look: Pick<WindFlowLook, 'gridHour' | 'gridSeconds' | 'loop'>, field: WindField): GridClock | null {
  const n = field.frames.length;
  if (!n) return null;
  if (look.gridHour >= 0) { const k = frameOfHour(field.frames, look.gridHour); return k < 0 ? null : { hold: k, rate: 0, last: n - 1, loop: false }; }
  if (n < 2) return { hold: 0, rate: 0, last: 0, loop: false };
  return { hold: -1, rate: (n - 1) / Math.max(0.1, look.gridSeconds), last: n - 1, loop: look.loop !== false };
}

/** The place in the frames (2.25 = a quarter of the way from frame 2 to frame 3) at story time `t`. A replay that
 *  loops starts the day again from its first hour (the last hour is never blended into the first: that would be an
 *  hour nobody modeled); one that does not is held at its ends. */
export function gridTime(c: GridClock, t: number): number {
  if (c.hold >= 0) return c.hold;
  const h = t * c.rate;
  if (!c.loop) return Math.min(c.last, Math.max(0, h));
  return ((h % c.last) + c.last) % c.last;
}

/** The frame nearest to the story time (for the legend's hour). */
export const gridFrameAt = (c: GridClock, t: number) => Math.round(gridTime(c, t));

const V = new Float64Array(2), V2 = new Float64Array(2);

/** The drawn velocity at a point and a time, km/h (x east, y north): the field, brought to zero under the calm
 *  threshold (from three quarters of it down, nothing moves). False where the field has no value. */
export function gridVelocity(f: WindField, c: GridClock, t: number, x: number, y: number, calmKmh: number, out: Float64Array | number[]): boolean {
  if (!sampleField(f, gridTime(c, t), x, y, out)) return false;
  if (calmKmh > 0) { const k = smooth(0.75 * calmKmh, calmKmh, Math.hypot(out[0], out[1])); out[0] *= k; out[1] *= k; }
  return true;
}

/** A particle's way from its birth to now: the nodes of the integration (local metres), their times and the metres
 *  walked. Reused between particles. */
export interface GridPath { n: number; x: Float64Array; y: Float64Array; t: Float64Array; l: Float64Array }
export const newGridPath = (): GridPath => ({ n: 0, x: new Float64Array(GRID_STEPS + 2), y: new Float64Array(GRID_STEPS + 2), t: new Float64Array(GRID_STEPS + 2), l: new Float64Array(GRID_STEPS + 2) });

/**
 * The path of a particle born at (x, y) at story time `born`, followed to `now`: steps of `life / GRID_STEPS` seconds
 * from the birth (so the nodes are the same at every frame) and a last, shorter one to `now`; the midpoint rule.
 * `scale` = metres of map per story second per km/h. False when the particle meets a place without a value: it is
 * not drawn (the field is not continued by guess).
 */
export function tracePath(f: WindField, c: GridClock, scale: number, calmKmh: number, x: number, y: number, born: number, now: number, life: number, path: GridPath): boolean {
  const h = life / GRID_STEPS, age = Math.max(0, now - born), steps = Math.min(GRID_STEPS, Math.max(1, Math.ceil(age / h - 1e-9)));
  path.x[0] = x; path.y[0] = y; path.t[0] = born; path.l[0] = 0; path.n = 1;
  if (!gridVelocity(f, c, born, x, y, calmKmh, V)) return false;
  for (let i = 0; i < steps; i++) {
    const t0 = born + i * h, dt = Math.min(h, now - t0);
    if (dt <= 1e-9) break;
    if (!gridVelocity(f, c, t0, x, y, calmKmh, V)) return false;
    if (!gridVelocity(f, c, t0 + dt / 2, x + V[0] * scale * dt / 2, y + V[1] * scale * dt / 2, calmKmh, V2)) return false;
    const nx = x + V2[0] * scale * dt, ny = y + V2[1] * scale * dt, k = path.n;
    path.x[k] = nx; path.y[k] = ny; path.t[k] = t0 + dt; path.l[k] = path.l[k - 1] + Math.hypot(nx - x, ny - y); path.n = k + 1;
    x = nx; y = ny;
  }
  return true;
}

const P = new Float64Array(3);

/** The path at time `t` (between its nodes, straight): x, y and the metres walked into `out`. */
export function pathAtTime(path: GridPath, t: number, out: Float64Array | number[]): void {
  const last = path.n - 1;
  let k = last;
  while (k > 0 && path.t[k - 1] > t) k--;
  if (k === 0 || t >= path.t[last]) { const q = t >= path.t[last] ? last : 0; out[0] = path.x[q]; out[1] = path.y[q]; out[2] = path.l[q]; return; }
  const span = path.t[k] - path.t[k - 1], w = span > 1e-12 ? (t - path.t[k - 1]) / span : 0;
  out[0] = path.x[k - 1] + (path.x[k] - path.x[k - 1]) * w; out[1] = path.y[k - 1] + (path.y[k] - path.y[k - 1]) * w; out[2] = path.l[k - 1] + (path.l[k] - path.l[k - 1]) * w;
}

/** The path where the particle had walked `l` metres less than now. */
function pathAtLength(path: GridPath, back: number, out: Float64Array | number[]): void {
  const last = path.n - 1, target = path.l[last] - back;
  let k = last;
  while (k > 0 && path.l[k - 1] > target) k--;
  if (k === 0) { out[0] = path.x[0]; out[1] = path.y[0]; return; }
  const span = path.l[k] - path.l[k - 1], w = span > 1e-12 ? clamp01((target - path.l[k - 1]) / span) : 1;
  out[0] = path.x[k - 1] + (path.x[k] - path.x[k - 1]) * w; out[1] = path.y[k - 1] + (path.y[k] - path.y[k - 1]) * w;
}

/** The tint of a particle that walked `path`: the mix of the emitters it passed, each fading with the metres walked
 *  since (the same rule as the one point wind, along the particle's OWN path). Written into the particle. */
function tintAlong(s: FlowSetup, path: GridPath, p: Particle, ambient: boolean): void {
  p.tint = 0; p.tr = p.tg = p.tb = 0;
  const field = s.tint;
  if (!field) return;
  const last = path.n - 1, x = path.x[last], y = path.y[last], walked = path.l[last];
  let sum = 0, top = 0;
  for (const g of field.groups) {
    let w = 0;
    const far = g.carry + g.reach, out = !g.cols || x < g.x0 - far || y < g.y0 - far || x > g.x0 + g.cols * g.cell + far || y > g.y0 + g.rows * g.cell + far;
    if (out) w = ambient ? g.ambient : 0;
    else {
      const end = Math.min(walked, g.carry), N = end <= 1e-9 ? 0 : Math.min(TINT_SAMPLES, Math.max(1, Math.ceil(end / (0.6 * g.reach))));
      for (let n = 0; n <= N; n++) {
        const l = N ? (end * n) / N : 0;
        pathAtLength(path, l, P);
        const q = sampleTint(g, P[0], P[1], ambient) * carryFade(l, g.carry);
        if (q > w) w = q;
      }
    }
    w *= clamp01(s.look.tintStrength);
    if (w <= 0) continue;
    sum += w; if (w > top) top = w;
    p.tr += g.rgb[0] * w; p.tg += g.rgb[1] * w; p.tb += g.rgb[2] * w;
  }
  if (sum > 0) { p.tr /= sum; p.tg /= sum; p.tb /= sum; p.tint = clamp01(top); }
}

/** The same camera over another window of the screen, (x0, y0) to (x1, y1) in the view's pixels (it may reach past
 *  the screen): the ground under a pixel does not change (the camera's distance is kept), only the pixel's
 *  coordinates shift by the window's corner. */
export function windowView(v: FlowView, x0: number, y0: number, x1: number, y1: number): FlowView {
  const d = cameraDistance(v), height = y1 - y0;
  return { ...v, width: x1 - x0, height, cx: v.cx - x0, cy: v.cy - y0, fov: 2 * Math.atan(height / 2 / d) };
}

/** The fastest wind of the frames in play (the one held, or all of them), km/h. */
export const playMaxKmh = (f: WindField, c: GridClock) => (c.hold >= 0 ? f.frames[c.hold]?.maxKmh ?? 0 : f.maxKmh);

const C = new Float64Array(2);

/**
 * The window of the screen whose lattice cells are visited (x0, y0, x1, y1 in the view's pixels), or null when
 * nothing of the field can be on the screen. It is the screen, widened on the sides the wind comes FROM by what the
 * wind of the frames in play covers in one life (a particle seen now was born upwind), never by more than the
 * screen's longer side, and cut to where the lattice itself falls on the screen.
 */
export function gridWindow(s: FlowSetup, f: WindField, v: FlowView, spacing: number, c: GridClock): [number, number, number, number] | null {
  const life = Math.max(0.2, s.look.life), b = (v.bearing * Math.PI) / 180, cb = Math.cos(b), sb = Math.sin(b);
  // Where the wind of the frames in play can carry a particle, along the screen's axes (km/h; 0 = it may stay).
  let right = 0, left = 0, up = 0, down = 0;
  const k0 = c.hold >= 0 ? c.hold : 0, k1 = c.hold >= 0 ? c.hold : f.frames.length - 1;
  for (let k = k0; k <= k1; k++) for (let q = 0; q < 4; q++) {
    const u = f.ranges[k * 4 + (q & 1)], w = f.ranges[k * 4 + 2 + (q >> 1)], sx = u * cb - w * sb, sy = u * sb + w * cb;
    right = Math.max(right, sx); left = Math.max(left, -sx); up = Math.max(up, sy); down = Math.max(down, -sy);
  }
  // Pixels per km/h per second: the look's own, more where a tilted view shows the ground from further away.
  const top = Math.min(FAR_SCALE, scaleAtRow(v, seededRows(v)[0] - v.cy)), cosP = Math.max(0.05, Math.cos((v.pitch * Math.PI) / 180));
  const px = (s.box ? s.look.travel / v.mpp : s.look.speed) * 1.15 * Math.sqrt(Math.max(1, top) / cosP) * life, cap = Math.max(v.width, v.height);
  const m = (kmh: number) => spacing + Math.min(cap, kmh * px);
  let x0 = -m(right), x1 = v.width + m(left), y0 = -m(down), y1 = v.height + m(up);
  // The lattice on the screen: when all of its corners are in front of the camera, nothing outside them is visited.
  let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity, all = true;
  for (const gx of [f.xs[0], f.xs[f.cols - 1]]) for (const gy of [f.ys[0], f.ys[f.rows - 1]]) {
    const sc = screenOf(v, gx, gy, C);
    if (!(sc > 0) || sc > FAR_SCALE) { all = false; continue; }
    lx0 = Math.min(lx0, C[0]); lx1 = Math.max(lx1, C[0]); ly0 = Math.min(ly0, C[1]); ly1 = Math.max(ly1, C[1]);
  }
  if (all) { x0 = Math.max(x0, lx0 - spacing); x1 = Math.min(x1, lx1 + spacing); y0 = Math.max(y0, ly0 - spacing); y1 = Math.min(y1, ly1 + spacing); }
  return x1 - x0 > 1 && y1 - y0 > 1 ? [x0, y0, x1, y1] : null;
}

const S = new Float64Array(2), H = new Float64Array(2), T = new Float64Array(3);
const PATH = newGridPath();

/**
 * The particles of a frame over a gridded field: `sink` is called once per visible particle with a record that is
 * reused. Returns how many were drawn (never more than the setup's cap). Pure: the same setup, field, view and time
 * give the same calls. The strokes, the inks, the manga variation and the tint are those of particlesAt.
 */
export function gridParticlesAt(s: FlowSetup, f: WindField, v: FlowView, t: number, sink: (p: Particle) => void, scratch?: Particle): number {
  const look = s.look, K = s.segments, p = scratch && scratch.n === K + 1 ? scratch : newParticle(K + 1);
  const clock = gridClock(look, f);
  if (!clock || f.cols < 2 || f.rows < 2) return 0;
  const manga = look.style === 'manga', life = Math.max(0.2, look.life), trail0 = Math.max(0.01, Math.min(life, look.trail));
  const width = Math.max(0.5, look.width) / 2, opacity = clamp01(look.opacity), calmKmh = Math.max(0, look.calmKmh);
  const edge = Math.max(1, GRID_EDGE * Math.min(f.xs[f.cols - 1] - f.xs[0], f.ys[0] - f.ys[f.rows - 1]));
  // Where a mark that has no direction of its own points: along the mean wind of the frame, east without one.
  const meta = f.frames[Math.min(f.frames.length - 1, Math.max(0, gridFrameAt(clock, t)))]?.meta, mean = meta?.stats?.meanVectorFrom;
  const fallTo = typeof mean === 'number' && Number.isFinite(mean) ? ((mean + 180) * Math.PI) / 180 : Math.PI / 2;
  let count = 0;
  const fastest = playMaxKmh(f, clock), gx0 = f.xs[0], gx1 = f.xs[f.cols - 1], gy0 = f.ys[f.rows - 1], gy1 = f.ys[0];
  const pass = (spacing: number, seed: number, extra: boolean) => {
    const win = gridWindow(s, f, v, spacing, clock);
    if (!win) return;
    const wide = windowView(v, win[0], win[1], win[2], win[3]);
    const place = (i: number, j: number, L: number, out: Float64Array) => {
      const phase = hashCell(i, j, L * 16 + 1, seed) * life, n = Math.floor((t + phase) / life);
      out[0] = hashCell(i, j, L * 16 + 2 + n * 64, seed); out[1] = hashCell(i, j, L * 16 + 3 + n * 64, seed);
    };
    visit(s, wide, spacing, 0, 0, 0, seed, place, (i, j, band, x0, y0, scale0, vis) => {
      if (x0 < gx0 || x0 > gx1 || y0 < gy0 || y0 > gy1) return true;        // born outside the lattice: no wind to follow
      const L = band.L;
      if (manga && !extra && look.bundles > 0) {
        const bundle = hashCell(Math.floor(i / 3), Math.floor(j / 3), L * 16 + 7, seed);
        vis *= clamp01(1 - look.bundles + look.bundles * (0.1 + 1.9 * bundle * bundle) * 1.4);
        if (vis <= 0.01) return true;
      }
      const phase = hashCell(i, j, L * 16 + 1, seed) * life, n = Math.floor((t + phase) / life), age = t + phase - n * life;
      const al = age / life;
      let e = smooth(0, 0.15, al) * (1 - smooth(0.75, 1, al)) * vis;
      if (e <= 0.01) return true;
      // Metres of map per story second per km/h: the pixels of the look at this lattice level (or the box's metres).
      const mps = s.box ? look.travel : (look.speed / spacing) * band.cell;
      // Born too far from the screen to have reached it by now: not followed.
      screenOf(v, x0, y0, S);
      const reach = spacing + (1.3 * age * fastest * mps) / (v.mpp * Math.max(0.2, scale0));
      if (S[0] < -reach || S[0] > v.width + reach || S[1] < -reach || S[1] > v.height + reach) return true;
      if (!tracePath(f, clock, mps, calmKmh, x0, y0, t - age, t, life, PATH)) return true;
      const last = PATH.n - 1, x = PATH.x[last], y = PATH.y[last];
      const scale = screenOf(v, x, y, S);
      if (!(scale > 0) || S[0] < -spacing || S[0] > v.width + spacing || S[1] < -spacing || S[1] > v.height + spacing) return true;
      e *= clamp01(insideBy(f, x, y) / edge);
      if (e <= 0.01) return true;
      const mpp = v.mpp * scale;
      tintAlong(s, PATH, p, !extra);
      if (extra) { if (p.tint < 0.03) return true; e *= p.tint; if (e <= 0.01) return true; }
      const h1 = hashCell(i, j, L * 16 + 5 + n * 64, seed), h2 = hashCell(i, j, L * 16 + 6 + n * 64, seed);
      const vary = manga ? clamp01(look.variation) : 0, weight = 1 + vary * (h2 - 0.5), trail = Math.min(life, trail0 * (1 + vary * 1.2 * (h1 - 0.5)));
      const back = Math.min(trail, age);
      pathAtTime(PATH, t - back, T);
      const lengthPx = (PATH.l[last] - T[2]) / mpp;
      // The wind where the particle is now (the field itself, before the calm rule): its speed and where it blows to.
      if (!sampleField(f, gridTime(clock, t), x, y, H)) return true;
      const kmh = Math.hypot(H[0], H[1]), calm = calmKmh > 0 ? 1 - smooth(0.3 * calmKmh, calmKmh, kmh) : 0;
      const stub = lengthPx < look.minLength;
      // A still mark points along the wind's own direction when it has a speed worth a direction, else the frame's.
      const own = kmh >= Math.max(1e-6, calmKmh);
      p.dx = own ? H[0] / kmh : Math.sin(fallTo); p.dy = own ? H[1] / kmh : Math.cos(fallTo);
      p.dashes = 0; p.dot = 0; p.dotAlpha = 0;
      const base = opacity * (1 - (1 - clamp01(look.calmOpacity)) * calm);
      for (let q = 0; q <= K; q++) {
        const u = q / K;
        if (stub) { const d = u * look.minLength * mpp; p.x[q] = x - p.dx * d; p.y[q] = y - p.dy * d; }
        else { pathAtTime(PATH, t - u * back, T); p.x[q] = T[0]; p.y[q] = T[1]; }
        if (manga) { p.hw[q] = width * weight * strokeProfile('manga', u, look.taper) * Math.sqrt(e); p.a[q] = base * Math.min(1, 2 * e); }
        else { p.hw[q] = width * strokeProfile('comet', u, 0); p.a[q] = base * e * (1 - u) ** 1.6; }
      }
      paint(s, p, width * weight);
      if (!manga && look.ramp?.length) { const c = rampRgb(look.ramp, kmh / Math.max(1, look.rampMaxKmh ?? 108)); p.r = c[0] + (p.tr - c[0]) * p.tint; p.g = c[1] + (p.tg - c[1]) * p.tint; p.b = c[2] + (p.tb - c[2]) * p.tint; }
      if (extra && manga) { p.r = p.tr; p.g = p.tg; p.b = p.tb; p.side = 0; p.sideAlpha = 0; p.sideShift = 0; p.inkShare = 1; }
      if (manga) {
        if (stub) { if (h1 < 0.3) { for (let q = 0; q <= K; q++) p.a[q] = 0; p.dot = width * 0.9 * Math.sqrt(e); p.dotAlpha = base * Math.min(1, 2 * e); } else p.dashes = 2; }
      } else {
        if (p.tint > 0) for (let q = 0; q <= K; q++) { p.hw[q] *= 1 + 0.25 * p.tint; p.a[q] = Math.min(1, p.a[q] * (1 + 0.3 * p.tint)); }
        if (look.headDot > 0) { p.dot = width * look.headDot * (1 + 0.25 * p.tint); p.dotAlpha = Math.min(1, base * e * (1 + 0.3 * p.tint)); }
      }
      p.sx = S[0]; p.sy = S[1]; p.scale = scale; p.level = L; p.extra = extra;
      sink(p);
      return ++count < s.cap;
    });
  };
  const spacing = spacingOf(s, v);
  pass(spacing, look.seed | 0, false);
  if (s.tint && !s.box && look.tintDensity > 1 && s.level < 2 && count < s.cap) pass(spacing / Math.min(4, look.tintDensity), (look.seed | 0) + 7919, true);
  return count;
}

/**
 * Reduced motion, or the `arrows` mode: static arrows over the view, each pointing where the field blows TO at its
 * own place, at the frame of the story time. No arrow where the field has no value or the air is calm (under the
 * calm threshold a direction is noise). Tinted where they stand within an emitter's reach, as the one point arrows.
 */
export function gridArrowsAt(s: FlowSetup, f: WindField, v: FlowView, t: number, sink: (p: Particle) => void, scratch?: Particle): number {
  const K = Math.max(3, s.segments), p = scratch && scratch.n === K + 1 ? scratch : newParticle(K + 1);
  const clock = gridClock(s.look, f);
  if (!clock) return 0;
  const look = s.look, h = gridTime(clock, t), calmKmh = Math.max(0, look.calmKmh);
  const spacing = spacingOf(s, v) * ARROW_SPACING, width = Math.max(0.5, look.width) / 2, opacity = clamp01(look.opacity);
  const edge = Math.max(1, GRID_EDGE * Math.min(f.xs[f.cols - 1] - f.xs[0], f.ys[0] - f.ys[f.rows - 1]));
  let count = 0;
  visit(s, v, spacing, 0, 0, 8, look.seed | 0, (_i, _j, _L, out) => { out[0] = 0.5; out[1] = 0.5; }, (_i, _j, band, x, y, scale, vis) => {
    if (!sampleField(f, h, x, y, H)) return true;
    const kmh = Math.hypot(H[0], H[1]);
    if (kmh < Math.max(1e-6, calmKmh)) return true;
    const fade = vis * clamp01(insideBy(f, x, y) / edge);
    if (fade <= 0.01) return true;
    const ux = H[0] / kmh, uy = H[1] / kmh;
    const mpp = v.mpp * scale, len = spacing * 0.5 * mpp, head = Math.min(len * 0.4, width * 9 * mpp);
    const tipX = x + (ux * len) / 2, tipY = y + (uy * len) / 2, baseX = tipX - ux * head, baseY = tipY - uy * head, tailX = x - (ux * len) / 2, tailY = y - (uy * len) / 2;
    p.dx = ux; p.dy = uy; p.dashes = 0; p.dot = 0; p.dotAlpha = 0;
    for (let q = 0; q <= K; q++) {
      p.a[q] = opacity * fade;
      if (q === 0) { p.x[q] = tipX; p.y[q] = tipY; p.hw[q] = 0; }
      else if (q === 1) { p.x[q] = baseX; p.y[q] = baseY; p.hw[q] = width * 3.5; }
      else if (q === 2) { p.x[q] = baseX; p.y[q] = baseY; p.hw[q] = width; }
      else { p.x[q] = tailX; p.y[q] = tailY; p.hw[q] = width; }
    }
    p.tint = 0; p.tr = p.tg = p.tb = 0;
    if (s.tint) {
      let sum = 0, top = 0;
      for (const g of s.tint.groups) { const w = sampleTint(g, x, y) * clamp01(look.tintStrength); if (w > 0) { sum += w; if (w > top) top = w; p.tr += g.rgb[0] * w; p.tg += g.rgb[1] * w; p.tb += g.rgb[2] * w; } }
      if (sum > 0) { p.tr /= sum; p.tg /= sum; p.tb /= sum; p.tint = clamp01(top); }
    }
    paint(s, p, width);
    screenOf(v, x, y, S);
    p.sx = S[0]; p.sy = S[1]; p.scale = scale; p.level = band.L; p.extra = false;
    sink(p);
    return ++count < s.cap;
  });
  return count;
}

// ---- the words: the legend's line and the sentence of the list alternative. Every number comes from the set's own
// index.json (the pipeline's manifest); none is typed here. ----

/** What the layer shows of a set, for a legend or a caption. */
export interface WindGridSummary {
  set: string; day?: string; frames: number;
  model?: string; resolutionKm?: number; attribution?: string; license?: string; tier?: string; source?: string; extracted?: string;
  synthetic: boolean;
}

export function windGridSummary(index: WindGridIndex): WindGridSummary {
  return { set: index.set ?? '', day: index.day, frames: index.frames.length, model: index.model, resolutionKm: typeof index.resolutionKm === 'number' ? index.resolutionKm : undefined,
    attribution: index.attribution, license: index.license, tier: index.tier, source: index.source, extracted: index.extracted, synthetic: index.synthetic === true };
}

/** The legend / how-to-read line: the wind is a model's, at the model's resolution, interpolated between its cells.
 *  A synthetic set says that it is not weather. Without a resolution in the index, none is named. */
export function windGridNote(lang: 'en' | 'ro', index: Pick<WindGridIndex, 'model' | 'resolutionKm' | 'synthetic'>): string {
  if (index.synthetic) return lang === 'ro' ? 'Vânt: câmp sintetic de test, nu date meteo.' : 'Wind: synthetic test field, not weather data.';
  const km = typeof index.resolutionKm === 'number' && Number.isFinite(index.resolutionKm) ? index.resolutionKm : null;
  const model = index.model ? ` (${index.model})` : '';
  return lang === 'ro'
    ? `Vânt: modelat${km != null ? ` la ~${km} km` : ''}${model}, interpolat între celulele modelului. Văile și străzile nu sunt rezolvate.`
    : `Wind: modeled${km != null ? ` at ~${km} km` : ''}${model}, interpolated between the model's cells. Valleys and streets are not resolved.`;
}

const num = (x: number, lang: 'en' | 'ro') => { const s = (Math.round(x * 10) / 10).toFixed(1); return lang === 'ro' ? s.replace('.', ',') : s; };

/** One hour of the set in a sentence (the list alternative of the moving picture): the local time, the mean speed,
 *  where the field blows from as a whole, and the range across the grid. Empty without the figures. */
export function windGridLine(lang: 'en' | 'ro', meta: WindGridFrameMeta | null | undefined): string {
  const st = meta?.stats;
  if (!meta || !st || typeof st.meanKmh !== 'number' || typeof st.minKmh !== 'number' || typeof st.maxKmh !== 'number') return '';
  const when = meta.timeLocal ? meta.timeLocal.replace('T', ' ') : `${String(meta.hourLocal).padStart(2, '0')}:00`;
  const from = typeof st.meanVectorFrom === 'number' ? SECTOR_WORDS[lang][sector8(st.meanVectorFrom)] : null;
  const cells = typeof st.points === 'number' ? st.points - (st.nulls ?? 0) : null;
  // Romanian counts with "de" from 20 on (and at round hundreds): "48 de celule", "7 celule".
  const de = cells != null && (cells % 100 >= 20 || (cells >= 100 && cells % 100 === 0)) ? ' de' : '';
  return lang === 'ro'
    ? `${when}, vânt mediu ${num(st.meanKmh, 'ro')} km/h${from ? ` dinspre ${from}` : ''}, între ${num(st.minKmh, 'ro')} și ${num(st.maxKmh, 'ro')} km/h${cells != null ? ` în ${cells}${de} ${cells === 1 ? 'celulă a' : 'celule ale'} modelului` : ''}.`
    : `${when}, mean wind ${num(st.meanKmh, 'en')} km/h${from ? ` from the ${from}` : ''}, ${num(st.minKmh, 'en')} to ${num(st.maxKmh, 'en')} km/h${cells != null ? ` across ${cells} model cells` : ''}.`;
}

/** The URL flag: `?windgrid=<set>` puts a set under the wind of a step that already has fx.windFlow on (it turns no
 *  wind on by itself), `&windgridHour=<0-23 | play>` picks the hour held or the replay. Null without the flag. */
export function windGridFlag(search: string): { grid: string; gridHour?: number } | null {
  const q = new URLSearchParams(search), set = (q.get('windgrid') ?? '').replace(/[^a-z0-9-]/gi, '');
  if (!set) return null;
  const hour = q.get('windgridHour');
  if (hour === 'play') return { grid: set, gridHour: -1 };
  const n = hour == null || hour === '' ? NaN : Number(hour);
  return Number.isInteger(n) && n >= 0 && n <= 23 ? { grid: set, gridHour: n } : { grid: set };
}

export function rampRgb(stops: [number, string][], k: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, k)), rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const [a0, c0] = stops[i], [a1, c1] = stops[Math.min(stops.length - 1, i + 1)], t = a1 > a0 ? Math.min(1, Math.max(0, (x - a0) / (a1 - a0))) : 0;
  const A = rgb(c0), B = rgb(c1);
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}
