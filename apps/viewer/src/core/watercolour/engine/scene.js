// Turns a lot file into a scene: pixel geometry, generated trees, the fade-to-paper field and the reveal timing field.
// Decisions are taken in metres, so any output size gives the same picture. Orizont options on the lot (all
// optional, the demo's behaviour without them): `dissolve: false` paints the whole frame (no fade into the paper),
// `from` the point the build-up starts from (metres; the boundary's centre otherwise), `maxTrees` an even, seeded
// thinning of the trees.
import { hashString, rngFor, range } from './prng.js';
import { fbm, valueNoise } from './noise.js';
import { signedDistance, pointInPolygon, bbox, resample, centroid, area } from './geo.js';

const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const ROAD_WIDTH = { 'road-major': 8, 'road-minor': 5.5, track: 3.2, path: 1.4 };

export function makeScene(lot, W, H) {
  const [vw, vh] = lot.view;
  const s = Math.min(W / vw, H / vh);
  const u = W / 1600;
  const seed = hashString(lot.id);
  const px = ([x, y]) => [W / 2 + x * s, H / 2 - y * s];
  const boundary = lot.boundary;
  const lotCentre = centroid(boundary);
  const rmax = Math.hypot(vw, vh) * 0.5;
  const dissolve = lot.dissolve !== false;
  const from = lot.from ?? lotCentre;

  // 1 = full painting, 0 = bare paper. Irregular, noise-driven falloff outside the boundary.
  function fade(x, y) {
    if (!dissolve) return 1;
    const d = signedDistance(x, y, boundary);
    const n1 = fbm(seed + 5, x / (vw * 0.12), y / (vw * 0.12), 3) - 0.5;
    const n2 = fbm(seed + 9, x / (vw * 0.03), y / (vw * 0.03), 2) - 0.5;
    return 1 - smoothstep(vw * 0.015, vw * 0.15, d + n1 * vw * 0.16 + n2 * vw * 0.035);
  }

  // When each place gets drawn during the build-up (0 first, 1 last): from the lot outward.
  function timing(x, y, pass) {
    const r = Math.hypot(x - from[0], y - from[1]) / rmax;
    let t = r * 0.85 + (fbm(seed + 21 + pass, x / (vw * 0.09), y / (vw * 0.09), 3) - 0.5) * 0.32;
    if (pass === 0) t += (valueNoise(seed + 33, x / 6, y / 6) - 0.5) * 0.16;
    return Math.max(0, Math.min(1, t));
  }

  // the actual edge of the painting: a ragged, fairly crisp line through the fade field,
  // so the washes end the way real washes end instead of blurring out
  function edge(x, y) {
    if (!dissolve) return 1;
    const hf = fbm(seed + 41, x / (vw * 0.012), y / (vw * 0.012), 3) - 0.5;
    return smoothstep(0.4, 0.6, fade(x, y) + hf * 0.42);
  }

  const features = lot.features.map((f) => ({ ...f, px: f.pts.map(px), area: f.line ? 0 : area(f.pts) }));
  const trees = makeTrees(lot, seed, fade, edge);

  return { lot, W, H, s, u, seed, px, fade, edge, timing, features, trees, boundaryPx: boundary.map(px), lotCentre };
}

function makeTrees(lot, seed, fade, edge) {
  const out = [];
  const add = (x, y, r, kind, id) => {
    if (edge(x, y) > 0.5) { out.push({ x, y, r, kind, id, free: false }); return; }
    // beyond the painted edge a few trees carry on alone, thinning out
    const m = fade(x, y);
    if (m < 0.06) return;
    const rng = rngFor(seed, id, 'keep');
    if (rng() > m * 0.55) return;
    out.push({ x, y, r, kind, id, free: true });
  };
  const [vw, vh] = lot.view;
  const inView = (x, y) => Math.abs(x) < vw * 0.55 && Math.abs(y) < vh * 0.55;

  for (const f of lot.features) {
    if (f.kind === 'wood' || f.kind === 'scrub') {
      const step = f.kind === 'wood' ? 7.2 : 10;
      // the grid kept to the view (a wood far larger than the frame is walked only where it can be seen)
      const [bx0, by0, bx1, by1] = bbox(f.pts);
      const x0 = Math.max(bx0, -vw * 0.55 - step), y0 = Math.max(by0, -vh * 0.55 - step);
      const x1 = Math.min(bx1, vw * 0.55 + step), y1 = Math.min(by1, vh * 0.55 + step);
      const rng = rngFor(seed, f.id, 'trees');
      for (let y = y0; y <= y1; y += step) {
        for (let x = x0; x <= x1; x += step) {
          const tx = x + range(rng, -0.75, 0.75) * step, ty = y + range(rng, -0.75, 0.75) * step;
          const big = rng();
          const r = f.kind === 'wood' ? (big < 0.15 ? range(rng, 6.5, 9) : range(rng, 2.6, 6)) : range(rng, 2, 3.8);
          if (rng() < (f.kind === 'scrub' ? 0.35 : 0.04)) continue;
          if (!inView(tx, ty) || !pointInPolygon(tx, ty, f.pts)) continue;
          // clearings where the field shows through, and a ragged forest edge
          if (fbm(seed + 61, tx / 28, ty / 28, 2) > 0.72) continue;
          if (-signedDistance(tx, ty, f.pts) < 6 && rng() < 0.35) continue;
          add(tx, ty, r, f.kind, `${f.id}:${Math.round(x)}:${Math.round(y)}`);
        }
      }
    } else if (f.kind === 'treerow' || f.kind === 'hedge') {
      const rng = rngFor(seed, f.id, 'row');
      const hedge = f.kind === 'hedge';
      resample(f.pts, hedge ? 2.6 : 5).forEach((p, i) => {
        if (rng() < (hedge ? 0.3 : 0.2)) return; // irregular spacing, gaps in the hedge
        const big = hedge && rng() < 0.08; // standard trees left to grow in the hedge
        add(p[0] + range(rng, -0.8, 0.8), p[1] + range(rng, -0.8, 0.8), big ? range(rng, 3.8, 5.2) : hedge ? range(rng, 1.7, 2.6) : range(rng, 2.8, 4.4), hedge ? 'hedge' : 'row', `${f.id}:${i}`);
      });
    } else if (f.kind === 'water' && area(f.pts) > 300) {
      // shore trees: sparse, pushed just outside the bank
      const rng = rngFor(seed, f.id, 'shore');
      const c = centroid(f.pts);
      resample(f.pts, 9, true).forEach((p, i) => {
        if (rng() > 0.32) return;
        const dx = p[0] - c[0], dy = p[1] - c[1], l = Math.hypot(dx, dy) || 1;
        const o = range(rng, 3, 6);
        const x = p[0] + (dx / l) * o, y = p[1] + (dy / l) * o;
        if (inView(x, y)) add(x, y, range(rng, 2.6, 4.2), 'shore', `${f.id}:s${i}`);
      });
    } else if (f.kind === 'river') {
      // riparian band on both banks
      const rng = rngFor(seed, f.id, 'river');
      const pts = resample(f.pts, 7);
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0];
        const l = Math.hypot(nx, ny) || 1;
        for (const side of [-1, 1]) {
          if (rng() > 0.6) continue;
          const o = range(rng, 7, 12) * side;
          const x = p[0] + (nx / l) * o, y = p[1] + (ny / l) * o;
          if (inView(x, y)) add(x, y, range(rng, 2.8, 4.6), 'shore', `${f.id}:r${i}:${side}`);
        }
      });
    } else if (f.kind === 'road-minor' || f.kind === 'track' || f.kind === 'road-major') {
      // occasional roadside trees, as on most farm lanes
      const rng = rngFor(seed, f.id, 'lane');
      const pts = resample(f.pts, 12);
      pts.forEach((p, i) => {
        if (rng() > 0.2) return;
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0];
        const l = Math.hypot(nx, ny) || 1;
        const side = rng() < 0.5 ? -1 : 1, o = range(rng, 6, 9);
        const x = p[0] + (nx / l) * o * side, y = p[1] + (ny / l) * o * side;
        if (inView(x, y)) add(x, y, range(rng, 2.6, 4.2), 'lane', `${f.id}:l${i}`);
      });
    }
  }
  (lot.trees ?? []).forEach(([x, y], i) => add(x, y, range(rngFor(seed, 'n', i), 3.6, 5.4), 'single', `n${i}`));
  // a dense view: an even pick by each tree's own hash (the same trees whatever the order they were read in)
  if (Number.isFinite(lot.maxTrees) && out.length > lot.maxTrees) {
    const rank = new Map(out.map((t) => [t, hashString(`${seed}|${t.id}|keep-n`)]));
    const kept = new Set([...out].sort((a, b) => rank.get(a) - rank.get(b)).slice(0, Math.max(0, lot.maxTrees)));
    for (let i = out.length - 1; i >= 0; i--) if (!kept.has(out[i])) out.splice(i, 1);
  }
  // each crown is a clump of overlapping lobes, fixed here so every pass draws the same tree
  for (const t of out) {
    const rng = rngFor(seed, t.id, 'lobes');
    const n = t.r < 2.6 ? 1 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 5);
    t.lobes = [];
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = i === 0 ? 0 : range(rng, 0.25, 0.6) * t.r;
      t.lobes.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: t.r * (i === 0 ? range(rng, 0.62, 0.8) : range(rng, 0.35, 0.6)) });
    }
  }
  // how crowded each tree is: where crowns press together the washes carry them and the pen stops outlining
  const cell = 12, grid = new Map();
  for (const t of out) {
    const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(t);
  }
  for (const t of out) {
    let n = 0;
    const gx = Math.floor(t.x / cell), gy = Math.floor(t.y / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const o of grid.get(`${gx + i},${gy + j}`) || []) if (o !== t && Math.hypot(o.x - t.x, o.y - t.y) < (t.r + o.r) * 1.25) n++;
    }
    t.crowd = Math.min(1, n / 5);
  }
  // north first, so southern crowns overlap the ones behind them
  out.sort((a, b) => b.y - a.y || a.x - b.x);
  return out;
}
