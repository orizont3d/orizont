// Version 2 of fx.windFlow: the wind as the streamlines of a cartographic wind map. Many particles advected by the
// hourly wind of one point, each leaving a fading comet trail (or, in the `manga` style, an inked speed line), filling
// the WHOLE viewport at any zoom, pitch and bearing, and taking the color of the places a smell is assumed to come
// from as they pass them. Everything is a pure function of (story time, the view, the seed): no state is kept between
// frames, so a video export gives the same frames twice and needs no fixed time step.
//
// What is data and what is drawn:
// - DATA: the speed and the direction of each replayed hour (optionally a moving average of them, `smooth`). The field
//   is spatially uniform (one point has no gradient), so every particle moves by the same displacement D(t). Nothing
//   else moves a particle: no noise, no curl, no swirl (`drawnTurbulence` belongs to the version 1 box layout only).
// - DRAWN: where the particles start, how long they live, the trail's taper and fade, the scale (pixels per km/h),
//   in `manga` the length and the weight of a stroke (never its direction), and in the `still` mode a small hover.
// - ASSUMED: the tint. It marks where a smell is assumed to come from, with the sketch sizes of the smell modules.
//
// How the view is filled. The particles live on jittered lattices anchored to the AIR (the ground lattice shifted by
// D(t)), one lattice per level of detail: level L has cells of 2^(L/2) metres. A screen row uses the level whose cell
// covers `spacing` pixels² of screen there, thinned by a fixed rank per cell to the exact density, so the density per
// screen area is constant across zooms and from the bottom of a tilted view to its far edge; near a level's end the
// next level takes over particle by particle. Only the cells under the viewport are visited, so there is no box and
// no edge. The technique (particles advected through a wind field, drawn with fading trails) is the one of the
// cartographic wind maps; the implementation is this file's own, on the CPU.
import { carryFade, sampleTint, tintStrokes, type TintField, type TintStrokes } from './wind-flow-tint';
import { BACKDROPS, MANGA, hexRgb } from './wind-flow-tint';
import { FAR_SCALE, groundAt, rowAtScale, scaleAtRow, screenOf, seededRows, type FlowView } from './wind-flow-view';
import { WIND_FLOW_MAX, displacementAt, replayFor, resolveLook, type Dominant, type Replay, type WindFlowLook, type WindHour } from './wind-flow';

const RAD = Math.PI / 180;
const LOG_R = Math.LN2 / 2;           // levels are half octaves: cell = 2^(L/2) m
const BAND = 0.25;                    // the share of a level over which the next one takes over
const SOFT = 0.06;                    // the rank interval over which one particle fades in or out
const PATH = 64;                      // samples of the shared path over one life
const TINT_SAMPLES = 40;      // the most samples of one emitter group along a path

/** Quality tiers (0 full .. 3 minimal): the spacing grows, the trail has fewer segments, the cap shrinks. */
export const TIER_SPACING = [1, 1.25, 1.6, 2.1], TIER_SEGMENTS_V2 = [12, 9, 6, 4], TIER_CAP = [1, 0.6, 0.35, 0.2];

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };

/** A number in [0, 1) from a lattice cell, a salt and the seed: the same everywhere, no state. */
export function hashCell(i: number, j: number, salt: number, seed: number): number {
  let h = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(j | 0, 0x85ebca6b) ^ Math.imul((salt | 0) + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul((seed | 0) + 0x165667b1, 0x27d4eb2f)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A replay whose velocities are the moving average of `seconds` of story time around each slot (only real slots
 *  enter it; a looping replay wraps). Under two slots it is the replay itself. */
export function smoothReplay(r: Replay, seconds: number): Replay {
  const w = Math.round(seconds / r.dt);
  if (!(w >= 2) || r.n < 2) return r;
  const half = Math.floor(w / 2), n = r.n, u = new Float64Array(n), v = new Float64Array(n), cumX = new Float64Array(n + 1), cumY = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let su = 0, sv = 0, c = 0;
    for (let k = -half; k <= half; k++) {
      let q = i + k;
      if (r.loop) q = ((q % n) + n) % n; else if (q < 0 || q >= n) continue;
      su += r.u[q]; sv += r.v[q]; c++;
    }
    u[i] = su / c; v[i] = sv / c;
    cumX[i + 1] = cumX[i] + u[i] * r.dt; cumY[i + 1] = cumY[i] + v[i] * r.dt;
  }
  return { ...r, u, v, cumX, cumY };
}

/** Everything a frame needs that does not change with the frame. */
export interface FlowSetup {
  look: WindFlowLook;
  /** The replay with a travel of 1: its displacement is in km/h x story seconds. */
  replay: Replay;
  dominant: Dominant | null;
  /** The quality level 0..3. */
  level: number; segments: number;
  /** The most particles a frame draws at this level: the hard cap. */
  cap: number;
  tint: TintField | null;
  ink: [number, number, number]; halo: [number, number, number];
  /** The box of the version 1 layout, in local metres (coverage 'box'). */
  box: { x: number; y: number; half: number } | null;
}

export function setupOf(raw: WindFlowLook, hours: WindHour[], dominant: Dominant | null, o: { level?: number; tint?: TintField | null; ink?: string; box?: [number, number] } = {}): FlowSetup {
  const look = resolveLook(raw), level = Math.min(3, Math.max(0, Math.round(o.level ?? 0)));
  let replay = replayFor({ ...look, travel: 1 }, hours);
  if (look.mode === 'season') replay = smoothReplay(replay, look.smooth);
  const b = BACKDROPS[look.backdrop];
  const ink = hexRgb(look.color) ?? hexRgb(o.ink ?? '') ?? hexRgb(look.style === 'manga' ? MANGA.ink : b.ink)!;
  const cap = Math.max(1, Math.floor(Math.min(WIND_FLOW_MAX, Math.max(1, look.maxParticles)) * TIER_CAP[level]));
  return { look, replay, dominant, level, segments: TIER_SEGMENTS_V2[level], cap, tint: o.tint ?? null, ink, halo: hexRgb(look.haloColor) ?? hexRgb(b.halo)!,
    box: look.coverage === 'box' ? { x: o.box?.[0] ?? 0, y: o.box?.[1] ?? 0, half: Math.max(100, look.radius) } : null };
}

/** The pixels between neighboring particles a view is seeded at: the look's spacing at the tier, widened until the
 *  seeded screen (and its margin) holds about 70% of the cap, so the cap is never what leaves a part of it empty. */
export function spacingOf(s: FlowSetup, v: FlowView): number {
  const rows = seededRows(v), area = Math.max(1, v.width * (rows[1] - rows[0]));
  return Math.max(Math.max(8, s.look.spacing) * TIER_SPACING[s.level], Math.sqrt(area / (s.cap * 0.7)));
}

/** One particle, ready to draw. Reused between calls: copy what you keep. */
export interface Particle {
  /** Points of the trail from the head back (local metres), their half width (px) and opacity. */
  n: number; x: Float32Array; y: Float32Array; hw: Float32Array; a: Float32Array;
  /** The direction to draw along where two points coincide (unit, local). */
  dx: number; dy: number;
  r: number; g: number; b: number;
  /** The tint 0..1 and its color (the mix of the emitters it passed). */
  tint: number; tr: number; tg: number; tb: number;
  /** manga: the stroke in the tint's color: its share of the width (0 = none), its opacity, its offset from the path
   *  (px; 0 = on the path itself), and the share of its opacity the ink stroke keeps (1 = all, 0 = the color alone). */
  side: number; sideAlpha: number; sideShift: number; inkShare: number;
  /** The head's dot: radius (px, 0 = none) and opacity. */
  dot: number; dotAlpha: number;
  /** Gaps cut along the stroke (0 = a whole line). */
  dashes: number;
  /** The head on the screen (px), the scale there and the lattice level: for the tests. */
  sx: number; sy: number; scale: number; level: number;
  /** True for a particle of the second pass (drawn only because it carries a tint). */
  extra: boolean;
}

export function newParticle(points: number): Particle {
  return { n: points, x: new Float32Array(points), y: new Float32Array(points), hw: new Float32Array(points), a: new Float32Array(points), dx: 1, dy: 0, r: 0, g: 0, b: 0,
    tint: 0, tr: 0, tg: 0, tb: 0, side: 0, sideAlpha: 0, sideShift: 0, inkShare: 1, dot: 0, dotAlpha: 0, dashes: 0, sx: 0, sy: 0, scale: 1, level: 0, extra: false };
}

/** What every particle of a frame shares: the wind's path back from now (the field is uniform). */
export interface Frame {
  t: number; spacing: number;
  /** Lattice cells per (km/h x story second), and the air's displacement now, in cells. */
  k: number; Dx: number; Dy: number;
  /** The path back over one life: offsets (cells, relative to now) and the length walked (cells). */
  px: Float64Array; py: Float64Array; len: Float64Array; life: number;
  /** 0 = the wind blows, 1 = calm (under the calm threshold over the trail's window). */
  calm: number;
  /** The wind's speed over the trail's window, km/h. */
  kmh: number;
  /** Per level and emitter group: where the path is sampled for the tint (filled on demand). */
  walks: Map<number, Walk>;
}

const D = new Float64Array(2), D2 = new Float64Array(2);

export function frameOf(s: FlowSetup, v: FlowView, t: number, spacing = spacingOf(s, v)): Frame {
  const look = s.look, life = Math.max(0.2, look.life);
  const k = s.box ? look.travel / boxCell(s) : look.speed / spacing;
  displacementAt(s.replay, t, D);
  const px = new Float64Array(PATH + 1), py = new Float64Array(PATH + 1), len = new Float64Array(PATH + 1);
  for (let f = 1; f <= PATH; f++) {
    displacementAt(s.replay, t - (f * life) / PATH, D2);
    px[f] = (D2[0] - D[0]) * k; py[f] = (D2[1] - D[1]) * k;
    len[f] = len[f - 1] + Math.hypot(px[f] - px[f - 1], py[f] - py[f - 1]);
  }
  const trail = Math.max(0.01, Math.min(life, look.trail));
  const kmh = pathAt(len, (trail / life) * PATH) / k / trail;
  const calm = look.mode === 'still' ? 1 : 1 - smooth(0.3 * look.calmKmh, Math.max(1e-6, look.calmKmh), kmh);
  return { t, spacing, k, Dx: D[0] * k, Dy: D[1] * k, px, py, len, life, calm, kmh, walks: new Map() };
}

const pathAt = (arr: Float64Array, f: number) => { const i = Math.min(PATH - 1, Math.max(0, Math.floor(f))), u = Math.min(1, Math.max(0, f - i)); return arr[i] * (1 - u) + arr[i + 1] * u; };

/** The cell (m) of the version 1 layout: `density` per km², thinned by the tier. */
const boxCell = (s: FlowSetup) => Math.max(1000 / Math.sqrt(Math.max(0.01, s.look.density) * TIER_CAP[s.level]), (2 * Math.max(100, s.look.radius)) / Math.sqrt(s.cap));

interface Band { L: number; cell: number; row0: number; row1: number }

/** The cell (m) that covers `spacing`² pixels of screen where the scale is `scale`. */
export const targetCell = (v: FlowView, spacing: number, scale: number) => (spacing * v.mpp * scale ** 1.5) / Math.sqrt(Math.cos(v.pitch * RAD));

/** The levels a view needs and the screen rows each one seeds (px from the top). */
export function bandsOf(s: FlowSetup, v: FlowView, spacing: number): Band[] {
  const rows = seededRows(v);
  if (rows[1] - rows[0] < 1) return [];
  if (s.box) return [{ L: 0, cell: boxCell(s), row0: rows[0], row1: rows[1] }];
  const flat = Math.sin(v.pitch * RAD) < 1e-6;
  const sTop = Math.min(FAR_SCALE, scaleAtRow(v, rows[0] - v.cy)), sBot = scaleAtRow(v, rows[1] + spacing - v.cy);
  const x0 = Math.log(targetCell(v, spacing, sBot)) / LOG_R, x1 = Math.log(targetCell(v, spacing, sTop)) / LOG_R;
  const out: Band[] = [], unit = (spacing * v.mpp) / Math.sqrt(Math.cos(v.pitch * RAD));
  for (let L = Math.floor(x0); L <= Math.floor(x1) + 1; L++) {
    const cell = Math.exp(L * LOG_R);
    if (flat) { out.push({ L, cell, row0: rows[0], row1: rows[1] }); continue; }
    // target in [cell r^-BAND, cell r) -> the scales -> the rows (a larger scale is higher on the screen)
    const sLo = Math.max(sBot, ((cell * Math.exp(-BAND * LOG_R)) / unit) ** (2 / 3)), sHi = Math.min(sTop, ((cell * Math.exp(LOG_R)) / unit) ** (2 / 3));
    if (!(sHi > sLo)) continue;
    out.push({ L, cell, row0: Math.max(rows[0], v.cy + rowAtScale(v, sHi) - spacing), row1: Math.min(rows[1] + spacing, v.cy + rowAtScale(v, sLo) + spacing) });
  }
  return out;
}

const G = new Float64Array(2), S = new Float64Array(2);

/** Visits the lattice cells under the viewport. `place` writes the point's place inside its cell (0..1, 0..1);
 *  `cb` gets the point (local metres), the scale there and the share 0..1 of it that is drawn, and returns false
 *  to stop. `offX / offY` shift the lattice (cells): the air's displacement. */
export function visit(s: FlowSetup, v: FlowView, spacing: number, offX: number, offY: number, salt: number, seed: number,
  place: (i: number, j: number, L: number, out: Float64Array) => void, cb: (i: number, j: number, band: Band, x: number, y: number, scale: number, share: number) => boolean): void {
  const m = spacing;
  for (const band of bandsOf(s, v, spacing)) {
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], ok = true;
    for (const [cx, cy] of [[-m, band.row0], [v.width + m, band.row0], [v.width + m, band.row1], [-m, band.row1]] as [number, number][]) {
      if (!groundAt(v, cx, cy, G)) { ok = false; break; }
      const a = G[0] / band.cell - offX, b = G[1] / band.cell - offY;
      lo = [Math.min(lo[0], a), Math.min(lo[1], b)]; hi = [Math.max(hi[0], a), Math.max(hi[1], b)];
    }
    if (!ok) continue;
    const i0 = Math.floor(lo[0]) - 1, i1 = Math.ceil(hi[0]) + 1, j0 = Math.floor(lo[1]) - 1, j1 = Math.ceil(hi[1]) + 1;
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400000) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      place(i, j, band.L, G);
      const x = (i + G[0] + offX) * band.cell, y = (j + G[1] + offY) * band.cell;
      const scale = screenOf(v, x, y, S);
      if (!(scale > 0) || scale > FAR_SCALE || S[0] < -m || S[0] > v.width + m || S[1] < -m || S[1] > v.height + m) continue;
      let share = 1;
      if (!s.box) {
        const lx = Math.log(targetCell(v, spacing, scale)) / LOG_R - band.L;
        if (lx < -BAND || lx >= 1) continue;
        const weight = lx < 0 ? (lx + BAND) / BAND : lx > 1 - BAND ? (1 - lx) / BAND : 1;
        share = Math.min(1, Math.exp(-2 * Math.max(0, lx) * LOG_R)) * weight;
      } else {
        const edge = Math.min(s.box.half - Math.abs(x - s.box.x), s.box.half - Math.abs(y - s.box.y)) / (s.box.half * 0.12);
        if (edge <= 0) continue;
        share = Math.min(1, edge);
      }
      const rank = hashCell(i, j, band.L * 16 + salt, seed);
      // Under 'box' the share is the soft edge itself; in a view it is the cell's chance to be drawn.
      const vis = s.box ? share : clamp01((share * (1 + SOFT) - rank) / SOFT);
      if (vis <= 0.01) continue;
      if (!cb(i, j, band, x, y, scale, vis)) return;
    }
  }
}

interface Walk { n: number; x: Float64Array; y: Float64Array; l: Float64Array; fade: Float64Array }

/** Where a group is sampled along the frame's path at a level: offsets and metres walked, and what is left of the
 *  tint there. Kept on the frame. */
function walkOf(fr: Frame, cell: number, g: { reach: number; carry: number }, gi: number): Walk {
  const key = cell * 8 + gi;
  let w = fr.walks.get(key);
  if (w) return w;
  const lEnd = Math.min(fr.len[PATH], g.carry / cell), N = lEnd <= 1e-9 ? 0 : Math.min(TINT_SAMPLES, Math.max(1, Math.ceil(lEnd / ((0.6 * g.reach) / cell))));
  w = { n: N + 1, x: new Float64Array(N + 1), y: new Float64Array(N + 1), l: new Float64Array(N + 1), fade: new Float64Array(N + 1) };
  for (let n = 0, i = 0; n <= N; n++) {
    const l = N ? (lEnd * n) / N : 0;
    while (i < PATH - 1 && fr.len[i + 1] < l) i++;
    const seg = fr.len[i + 1] - fr.len[i], f = seg > 1e-12 ? i + Math.min(1, Math.max(0, (l - fr.len[i]) / seg)) : i;
    w.x[n] = pathAt(fr.px, f) * cell; w.y[n] = pathAt(fr.py, f) * cell; w.l[n] = l * cell; w.fade[n] = carryFade(l * cell, g.carry);
  }
  fr.walks.set(key, w);
  return w;
}

/** The tint of a point that walked the frame's path: the mix of the emitters it passed, each fading with the metres
 *  walked since. Written into the particle (tint, tr, tg, tb). `age` limits the walk to the particle's own life. */
function tintOf(s: FlowSetup, fr: Frame, cell: number, x: number, y: number, age: number, p: Particle, ambient = true): void {
  p.tint = 0; p.tr = p.tg = p.tb = 0;
  const field = s.tint;
  if (!field) return;
  let sum = 0, top = 0;
  for (let gi = 0; gi < field.groups.length; gi++) {
    const g = field.groups[gi];
    let w = 0;
    // Far from this color's sources, and further than its carry: nothing to look for.
    const far = g.carry + g.reach, out = !g.cols || x < g.x0 - far || y < g.y0 - far || x > g.x0 + g.cols * g.cell + far || y > g.y0 + g.rows * g.cell + far;
    if (out) w = ambient ? g.ambient : 0;
    else if (s.look.mode === 'still') {
      w = sampleTint(g, x, y, ambient);
    } else {
      // Along the path back, by the metres walked: steps of about half the reach, until the carry (or the particle's
      // own life) is spent. A particle that does not move is sampled where it stands. The steps are the same for
      // every particle of a level (the field is uniform), so they are laid out once per frame.
      const walk = walkOf(fr, cell, g, gi), lAge = pathAt(fr.len, Math.min(PATH, (age / fr.life) * PATH)) * cell + 1e-9;
      for (let n = 0; n < walk.n && walk.l[n] <= lAge; n++) {
        const q = sampleTint(g, x + walk.x[n], y + walk.y[n], ambient) * walk.fade[n];
        if (q > w) w = q;
      }
    }
    // No wind: nothing is carried. The tint gathers where its source is, over `accumulate` seconds of the story.
    if (s.look.mode === 'still') w *= 0.3 + 0.7 * smooth(0, Math.max(0.01, s.look.accumulate), fr.t);
    w *= clamp01(s.look.tintStrength);
    if (w <= 0) continue;
    sum += w; if (w > top) top = w;
    p.tr += g.rgb[0] * w; p.tg += g.rgb[1] * w; p.tb += g.rgb[2] * w;
  }
  if (sum > 0) { p.tr /= sum; p.tg /= sum; p.tb /= sum; p.tint = clamp01(top); }
}

const STROKES: TintStrokes = { ink: 1, color: 0, width: 0, shift: 0 };

/** The ink and the tint into the particle's colors, by style: a comet takes the tint itself (one stroke, its color
 *  mixed: all tint at a tint of 1); a manga stroke is the ink OR the spot color (`tintMode: 'replace'`: the colored
 *  stroke takes the ink's place) or the ink with a parallel stroke in the spot color ('beside'). */
export function paint(s: FlowSetup, p: Particle, halfWidth: number): void {
  const [r, g, b] = s.ink, w = p.tint;
  p.side = 0; p.sideAlpha = 0; p.sideShift = 0; p.inkShare = 1;
  if (s.look.style === 'manga') {
    p.r = r; p.g = g; p.b = b;
    const k = tintStrokes(s.look.tintMode, w, halfWidth, STROKES);
    p.side = k.width; p.sideAlpha = k.color; p.sideShift = k.shift; p.inkShare = k.ink;
  } else { p.r = r + (p.tr - r) * w; p.g = g + (p.tg - g) * w; p.b = b + (p.tb - b) * w; }
}

/** The stroke's half width along it (u = 0 at the head, 1 at the tail), as a share of the full one. */
export function strokeProfile(style: 'comet' | 'manga', u: number, taper: number): number {
  if (style !== 'manga') return 1 - 0.75 * u;
  const peak = Math.min(0.9, Math.max(0.05, taper));
  return u < peak ? 0.25 + 0.75 * Math.sqrt(u / peak) : Math.max(0, (1 - u) / (1 - peak)) ** 0.8;
}

/**
 * The particles of a frame: `sink` is called once per visible particle with a record that is reused. Returns how
 * many were drawn (never more than the setup's cap). Pure: the same setup, view and time give the same calls.
 * Two passes: the field over the whole view, then (with emitters, at the two upper tiers) a finer lattice of which
 * only the particles that carry a tint are drawn, fading out as the tint does: a source is one point or one wood, and
 * the field's own particles through it are too few to show where its color goes.
 */
export function particlesAt(s: FlowSetup, v: FlowView, t: number, sink: (p: Particle) => void, scratch?: Particle): number {
  const look = s.look, K = s.segments, p = scratch && scratch.n === K + 1 ? scratch : newParticle(K + 1);
  if (!s.replay.n || (!s.replay.loop && (t < 0 || t > s.replay.duration))) return 0;
  const manga = look.style === 'manga', still = look.mode === 'still';
  const width = Math.max(0.5, look.width) / 2, opacity = clamp01(look.opacity);
  const dom = s.dominant ? (s.dominant.fromDeg + 180) * RAD : Math.PI / 2;
  let count = 0;
  const pass = (fr: Frame, seed: number, extra: boolean) => {
    const life = fr.life, trail0 = Math.max(0.01, Math.min(life, look.trail));
    // The direction a mark that does not move is drawn along: the wind's own if it has one, else the dominant one.
    const calmDir: [number, number] = fr.len[1] > 1e-9 ? [-fr.px[1] / fr.len[1], -fr.py[1] / fr.len[1]] : [Math.sin(dom), Math.cos(dom)];
    const place = (i: number, j: number, L: number, out: Float64Array) => {
      const phase = hashCell(i, j, L * 16 + 1, seed) * life, n = Math.floor((t + phase) / life);
      out[0] = hashCell(i, j, L * 16 + 2 + n * 64, seed); out[1] = hashCell(i, j, L * 16 + 3 + n * 64, seed);
    };
    visit(s, v, fr.spacing, fr.Dx, fr.Dy, 0, seed, place, (i, j, band, x0, y0, scale, vis) => {
      const L = band.L, cell = band.cell, mpp = v.mpp * scale;
      if (manga && !extra && look.bundles > 0) {
        // Loose bundles: neighboring cells share a chance, so the strokes gather and leave paper between them.
        const bundle = hashCell(Math.floor(i / 3), Math.floor(j / 3), L * 16 + 7, seed);
        vis *= clamp01(1 - look.bundles + look.bundles * (0.1 + 1.9 * bundle * bundle) * 1.4);
        if (vis <= 0.01) return true;
      }
      const phase = hashCell(i, j, L * 16 + 1, seed) * life, n = Math.floor((t + phase) / life), age = t + phase - n * life;
      const al = age / life;
      let e = smooth(0, 0.15, al) * (1 - smooth(0.75, 1, al)) * vis;
      if (e <= 0.01) return true;
      let x = x0, y = y0;
      if (still && look.stillDrift > 0) {
        // DRAWN: a slow hover, so stillness is seen. Not wind.
        const ph = 2 * Math.PI * (t / 9 + hashCell(i, j, L * 16 + 4, seed)), rr = look.stillDrift * mpp;
        x += Math.cos(ph) * rr; y += Math.sin(ph * 0.7) * rr;
      }
      tintOf(s, fr, cell, x, y, age, p, !extra);
      if (extra) { if (p.tint < 0.03) return true; e *= p.tint; if (e <= 0.01) return true; }
      const h1 = hashCell(i, j, L * 16 + 5 + n * 64, seed), h2 = hashCell(i, j, L * 16 + 6 + n * 64, seed);
      const vary = manga ? clamp01(look.variation) : 0, weight = 1 + vary * (h2 - 0.5), trail = Math.min(life, trail0 * (1 + vary * 1.2 * (h1 - 0.5)));
      const back = Math.min(trail, age), lengthPx = (pathAt(fr.len, (back / life) * PATH) * cell) / mpp;
      const stub = lengthPx < look.minLength;
      p.dx = calmDir[0]; p.dy = calmDir[1]; p.dashes = 0; p.dot = 0; p.dotAlpha = 0;
      const base = opacity * (1 - (1 - clamp01(look.calmOpacity)) * fr.calm);
      for (let q = 0; q <= K; q++) {
        const u = q / K;
        if (stub) { const d = u * look.minLength * mpp; p.x[q] = x - calmDir[0] * d; p.y[q] = y - calmDir[1] * d; }
        else { const f = ((u * back) / life) * PATH; p.x[q] = x + pathAt(fr.px, f) * cell; p.y[q] = y + pathAt(fr.py, f) * cell; }
        if (manga) { p.hw[q] = width * weight * strokeProfile('manga', u, look.taper) * Math.sqrt(e); p.a[q] = base * Math.min(1, 2 * e); }
        else { p.hw[q] = width * strokeProfile('comet', u, 0); p.a[q] = base * e * (1 - u) ** 1.6; }
      }
      paint(s, p, width * weight);
      // A particle of the second pass is the color itself: in manga a stroke in the spot color beside the ink ones.
      if (extra && manga) { p.r = p.tr; p.g = p.tg; p.b = p.tb; p.side = 0; p.sideAlpha = 0; p.sideShift = 0; p.inkShare = 1; }
      if (manga) {
        // Stillness as it is drawn in comics: short broken dashes, and here and there a small dot instead.
        if (stub) { if (h1 < 0.3) { for (let q = 0; q <= K; q++) p.a[q] = 0; p.dot = width * 0.9 * Math.sqrt(e); p.dotAlpha = base * Math.min(1, 2 * e); } else p.dashes = 2; }
      } else {
        if (p.tint > 0) for (let q = 0; q <= K; q++) { p.hw[q] *= 1 + 0.25 * p.tint; p.a[q] = Math.min(1, p.a[q] * (1 + 0.3 * p.tint)); }
        if (look.headDot > 0) { p.dot = width * look.headDot * (1 + 0.25 * p.tint); p.dotAlpha = Math.min(1, base * e * (1 + 0.3 * p.tint)); }
      }
      screenOf(v, x, y, S);
      p.sx = S[0]; p.sy = S[1]; p.scale = scale; p.level = L; p.extra = extra;
      sink(p);
      return ++count < s.cap;
    });
  };
  const fr = frameOf(s, v, t);
  pass(fr, look.seed | 0, false);
  if (s.tint && !s.box && look.tintDensity > 1 && s.level < 2 && count < s.cap) pass(frameOf(s, v, t, fr.spacing / Math.min(4, look.tintDensity)), (look.seed | 0) + 7919, true);
  return count;
}

/** The pixels between the static arrows, as a multiple of the particles' spacing. */
export const ARROW_SPACING = 2.6;

/**
 * Reduced motion: static arrows over the whole view, pointing where the dominant wind blows TO (a wind from 270
 * degrees points east), tinted where they stand within an emitter's reach. Nothing moves; without a dominant
 * direction there are no arrows. The arrows stay on the ground when the map is panned.
 */
export function arrowsAt(s: FlowSetup, v: FlowView, sink: (p: Particle) => void, scratch?: Particle): number {
  const K = Math.max(3, s.segments), p = scratch && scratch.n === K + 1 ? scratch : newParticle(K + 1);
  if (!s.dominant) return 0;
  const look = s.look, to = (s.dominant.fromDeg + 180) * RAD, ux = Math.sin(to), uy = Math.cos(to);
  const spacing = spacingOf(s, v) * ARROW_SPACING, width = Math.max(0.5, look.width) / 2, opacity = clamp01(look.opacity);
  let count = 0;
  visit(s, v, spacing, 0, 0, 8, look.seed | 0, (_i, _j, _L, out) => { out[0] = 0.5; out[1] = 0.5; }, (_i, _j, band, x, y, scale, vis) => {
    const mpp = v.mpp * scale, len = spacing * 0.5 * mpp, head = Math.min(len * 0.4, width * 9 * mpp);
    const tipX = x + (ux * len) / 2, tipY = y + (uy * len) / 2, baseX = tipX - ux * head, baseY = tipY - uy * head, tailX = x - (ux * len) / 2, tailY = y - (uy * len) / 2;
    p.dx = ux; p.dy = uy; p.dashes = 0; p.dot = 0; p.dotAlpha = 0;
    for (let q = 0; q <= K; q++) {
      p.a[q] = opacity * vis;
      if (q === 0) { p.x[q] = tipX; p.y[q] = tipY; p.hw[q] = 0; }
      else if (q === 1) { p.x[q] = baseX; p.y[q] = baseY; p.hw[q] = width * 3.5; }
      else if (q === 2) { p.x[q] = baseX; p.y[q] = baseY; p.hw[q] = width; }
      else { p.x[q] = tailX; p.y[q] = tailY; p.hw[q] = width; }
    }
    // Where it stands: the emitters' fields at the arrow itself, nothing carried.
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
