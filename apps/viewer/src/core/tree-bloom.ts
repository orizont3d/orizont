// The mapped trees BLOOM in the order they were mapped instead of popping in. Pure timing and shape here, mirrored by
// the GPU layer (three/tree-bloom-layer.ts) and the reveal (map/tree-order.ts); no imports from the map. A tree's
// birth is its rank in id order (0 the first mapped, 1 the last), read along the story's id quantiles
// (`fx.treeOrder.ids`, as idAt reads them the other way). The sweep's progress k (0..1) wakes them in turn: each lives
// `span` of the sweep: a bud, three to five leaves unfolding into a rosette with one thin ring, then it settles into
// the map's own dot. Its colours come from that dot (the theme's tree colour, `bloomPalette`), never written here.
import { idAt, type BloomSeries } from './tree-order';
export type { BloomSeries };

/** A tree's share of the sweep (about 1 s of an 11 s sweep), and the phases of its life (0..1). */
// The hold is the longest phase (open to foldFrom, 30 % of a life); then the leaves fold back together into the dot.
// A tree opens, stays open a moment (from `open` to `foldFrom` of its life),
// then folds back to its glowing dot; it never vanishes. Only "Your turn"'s tree keeps its leaves (`keep`).
export const BLOOM = { span: 0.06, bud: 0.25, open: 0.55, ringEnd: 0.7, foldFrom: 0.85, peak: 3 };
export const SPAN_MAX = 0.5;
/** With `keep` the leaves never fold back;
 *  only their own light eases down to this share once open, so a city of open crowns does not burn white. */
export const KEEP_GLOW = 0.6;
/** A step that keeps the leaves the steps before it left open: the kept bloom layer stays as it was, no pop at the cut;
 *  a step with its own one tree (`hero`) blooms it on a layer of its own over them. */
/** The layer reads its trees again as the camera's tiles come
 *  in, and the radial ranks move when nearer trees arrive; a tree already started keeps its birth (else its life would
 *  step back and its open leaves fold away); one not started yet takes the new one. */
export function stickyBirth(prev: number | undefined, next: number, clock: number, span: number): number {
  return prev !== undefined && prev * (1 - span) <= clock ? prev : next;
}
export const holdsBloom = (look: { keep?: boolean; seconds: number }) => !!look.keep && !(look.seconds > 0);

/** The rank of a node id along the quantiles (0..1), the inverse of idAt: linear between two quantiles. */
export function birthOf(id: number, ids: number[]): number {
  const n = ids.length - 1;
  if (n < 1 || id <= ids[0]) return 0;
  if (id >= ids[n]) return 1;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ids[mid] <= id) lo = mid; else hi = mid; }
  const d = ids[hi] - ids[lo];
  return (lo + (d > 0 ? (id - ids[lo]) / d : 0)) / n;
}

/** Where a tree is in its life at progress k: 0 not yet, 1 settled. Births are spread over 1 - span so the last tree
 *  settles exactly at k = 1. */
export function lifeOf(k: number, birth: number, span = BLOOM.span): number {
  return Math.min(1, Math.max(0, (k - birth * (1 - span)) / span));
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The leaves at one moment of their life, as the shader draws them (radii in dots: 1 = the map's tree dot), for a tree
 *  of rosette `size` (treeVariety). `glow` is the bloom's own light, 0 at birth and when settled (then the map's dot is
 *  all that is left). */
export function bloomShape(life: number, size = 1, keep = false) {
  life = keep ? Math.min(1, life) : life;
  const bud = smooth(0, BLOOM.bud, life);
  const open = smooth(BLOOM.bud, BLOOM.open, life), fold = smooth(BLOOM.foldFrom, 1, life), settle = keep ? 0 : fold;
  const ring = smooth(BLOOM.bud, BLOOM.ringEnd, life);
  return {
    // Bud: a small dot fading in.
    bud,
    // Leaves: grow out from the centre and spread into a rosette to the peak, then fold back together and shrink to
    // the dot (only the peak varies with the tree: every tree ends on the same dot).
    radius: (0.5 + 0.5 * bud) + (BLOOM.peak * size - 1) * open * (1 - settle),
    leaves: open * (1 - settle),
    spread: open * (1 - settle),
    turn: 0.35 * smooth(BLOOM.bud, 1, life),
    // One thin ring, from the dot out past the leaves, fading as it goes.
    ringRadius: 1 + (BLOOM.peak * size + 0.9) * ring,
    ring: life > BLOOM.bud && life < BLOOM.ringEnd ? smooth(BLOOM.bud, BLOOM.bud + 0.05, life) * (1 - ring) : 0,
    glow: bud * (1 - (keep ? (1 - KEEP_GLOW) * fold : settle)),
  };
}

/** The node id the map's dots have reached at progress k: a tree's dot comes in at the peak of its leaves (they cover
 *  it), so the bloom shrinks onto it. Without the bloom layer the map falls back to idAt(k, ids). */
export function dotReach(k: number, ids: number[], span = BLOOM.span): number {
  return idAt((k - BLOOM.open * span) / (1 - span), ids);
}

/** The climax of a cumulative series: the shares of its last value before and after its largest one-year rise. */
export function climaxOf(values: (number | null)[]): [number, number] | null {
  const v = values.map((x) => Number(x ?? 0)), last = v[v.length - 1];
  if (!(last > 0) || v.length < 2) return null;
  let at = -1, best = 0;
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > best) { best = v[i] - v[i - 1]; at = i; }
  if (at < 0) return null;
  const share = (x: number) => Math.min(1, Math.max(0, x / last));
  return [share(v[at - 1]), share(v[at])];
}

/** Time (0..1 of the sweep) to progress (0..1): `slow` times slower while the sweep passes the climax, with smooth
 *  shoulders, normal elsewhere. Monotonic, 0 at 0 and 1 at 1. */
export function climaxWarp(climax: [number, number] | null, slow = 2, edge = 0.025): (t: number) => number {
  if (!climax || !(slow > 1) || climax[1] <= climax[0]) return (t) => Math.min(1, Math.max(0, t));
  const [a, b] = climax, N = 512;
  const w = (k: number) => 1 + (slow - 1) * smooth(a - edge, a + edge, k) * (1 - smooth(b - edge, b + edge, k));
  // The time it takes to reach each k, normalised to the whole sweep.
  const T = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) T[i] = T[i - 1] + (w((i - 1) / N) + w(i / N)) / 2;
  for (let i = 1; i <= N; i++) T[i] /= T[N];
  return (t) => {
    if (!(t > 0)) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= t) lo = mid; else hi = mid; }
    return (lo + (t - T[lo]) / (T[hi] - T[lo])) / N;
  };
}


/** The series as a pace: the years run at an even speed from the first counted to `now` (else the last 1 January), and
 *  the share of the trees reached at a moment is the count then (linear between two counts, the running highest: a
 *  year that lost trees adds none) over the final count. `rank(u)` for u the share of the sweep's time (0..1), `at`
 *  its inverse (the first moment a share is reached), `year(u)` the moment in years. Honest by construction: the
 *  order is the node ids' (a proxy for when each tree was mapped), the speed is the real yearly counts. Null when the
 *  series has fewer than two years or no tree. */
export function seriesPace(series: BloomSeries | null | undefined): { rank: (u: number) => number; at: (rank: number) => number; year: (u: number) => number; total: number } | null {
  if (!series || series.x.length < 2 || series.x.length !== series.values.length) return null;
  const pts: [number, number][] = [];
  let top = 0;
  series.x.forEach((y, i) => { top = Math.max(top, Number(series.values[i] ?? 0)); pts.push([Number(y), top]); });
  const lastYear = pts[pts.length - 1][0];
  if (series.now && series.now.year > lastYear) pts.push([series.now.year, Math.max(top, series.now.count)]);
  const total = pts[pts.length - 1][1], y0 = pts[0][0], y1 = pts[pts.length - 1][0];
  if (!(total > 0) || !(y1 > y0)) return null;
  const year = (u: number) => y0 + (y1 - y0) * Math.min(1, Math.max(0, u));
  const rank = (u: number) => {
    const y = year(u);
    for (let i = 1; i < pts.length; i++) {
      const [ya, a] = pts[i - 1], [yb, b] = pts[i];
      if (y <= yb) return (a + (b - a) * (yb > ya ? (y - ya) / (yb - ya) : 1)) / total;
    }
    return 1;
  };
  const at = (r: number) => {
    const goal = Math.min(1, Math.max(0, r)) * total;
    if (goal <= pts[0][1]) return 0;
    for (let i = 1; i < pts.length; i++) {
      const [ya, a] = pts[i - 1], [yb, b] = pts[i];
      if (b >= goal && b > a) return (ya + ((goal - a) / (b - a)) * (yb - ya) - y0) / (y1 - y0);
    }
    return 1;
  };
  return { rank, at, year, total };
}

/** The bloom's timing `s` seconds into its step, one source for the map, the bloom layer, the Play page's chart and the
 *  clip's chart: `clock` what each tree's life runs on (the layer's uniform), `birth(rank)` a tree's birth on that
 *  clock, `reach` the share of the trees (in id order) whose dot is in, `share` how far the yearly chart has grown (its
 *  stock's share of its last value, for stockCursor). With `pace: 'series'` the clock is the step's time and the
 *  births follow the series (seriesPace), so a tree lives the same second whether it was mapped in a busy year or a
 *  quiet one; otherwise the clock is the sweep's progress (bloomProgress), as before. */
export function bloomTiming(s: number, look: BloomLook, series?: BloomSeries | null) {
  const pace = look.pace === 'series' ? seriesPace(series) : null;
  if (!pace || !series) {
    const k = bloomProgress(s, look, series?.values);
    return { clock: k, birth: (r: number) => r, reach: (k - BLOOM.open * BLOOM.span) / (1 - BLOOM.span), share: k, span: BLOOM.span, maxBirth: 2 };
  }
  // A step plays its `part` of the sweep (the fast city, then the slow district), at an even speed in years.
  const [a, b] = partOf(look);
  const span = spanOf(look);
  if (look.order === 'radial') {
    // Radial: tree k's leaves start at the moment the chart's stock reaches k + 1/2 trees (radialRanks), so
    // the trees started equal the chart's count at every frame; the clock runs on a span past the end, so the last
    // ones settle too.
    const u = a + (b + span - a) * Math.min(1, Math.max(0, (s - (look.start ?? 0)) / Math.max(0.001, look.seconds)));
    const at = Math.min(1, u), last = Number(series.values[series.values.length - 1] ?? 0);
    const share = at >= 1 || !(last > 0) ? 1 : Math.min(1, (pace.rank(at) * pace.total) / last);
    return { clock: u, birth: (r: number) => pace.at(r) / (1 - span), reach: pace.rank(Math.max(0, Math.min(1, u - BLOOM.open * span))), share, span, maxBirth: 2 / (1 - span), count: Math.round(pace.rank(at) * pace.total) };
  }
  // A part that stops before the end runs its clock on until its last trees (born by b) have settled; the trees born
  // after b wait for the next part (maxBirth), their dots too.
  const end = b < 1 ? b + span * (1 - b) : 1;
  const u = a + (end - a) * Math.min(1, Math.max(0, (s + (look.lead ?? 0)) / Math.max(0.001, look.seconds)));
  // The chart's stock at that moment over its last value (1 from its last 1 January on: the chart is whole).
  const last = Number(series.values[series.values.length - 1] ?? 0), at = Math.min(u, b);
  const share = at >= 1 || !(last > 0) ? 1 : Math.min(1, (pace.rank(at) * pace.total) / last);
  const reach = u >= 1 ? 1 : Math.min(b < 1 ? pace.rank(b) : 1, pace.rank((u - BLOOM.open * span) / (1 - span)));
  return { clock: u, birth: pace.at, reach, share, span, maxBirth: b < 1 ? b : 2 };
}

/** The share of the sweep's time a step plays: [from, to], the whole sweep by default. */
export const partOf = (look: Pick<BloomLook, 'part'>): [number, number] => {
  const p = look.part;
  return p ? [Math.min(1, Math.max(0, p[0])), Math.min(1, Math.max(0, p[1]))] : [0, 1];
};
/** A tree's life on the sweep's clock: BLOOM.span, or `life` seconds of this step (a slow-motion step's leaves open
 *  slower, but not by its whole stretch). */
export const spanOf = (look: Pick<BloomLook, 'part' | 'life' | 'seconds'>) => {
  const [a, b] = partOf(look);
  return look.life && look.seconds > 0 && b > a ? Math.min(SPAN_MAX, (look.life * (b - a)) / look.seconds) : BLOOM.span;
};
/** How many times slower a step plays the sweep than `fast` (seconds of the clip per share of the sweep). */
export const slowFactor = (look: Pick<BloomLook, 'part' | 'seconds'>, fast: Pick<BloomLook, 'part' | 'seconds'>) => {
  const per = (l: Pick<BloomLook, 'part' | 'seconds'>) => { const [a, b] = partOf(l); return l.seconds / Math.max(1e-6, b - a); };
  return per(look) / per(fast);
};

/** Each tree's rank (0..1) from its node id, spread evenly by its order:
 *  within each stretch between two of the story's id quantiles, the trees given (the loaded ones) take that stretch's
 *  share of the ranks one after another at an even step, so trees mapped together (consecutive ids, one changeset, a
 *  tie group) start one after another, never all in one frame; the quantiles keep each stretch at its place in time.
 *  Equal ids keep their order in the input. Same input, same ranks. */
export function spreadRanks(nodes: ArrayLike<number>, ids: number[]): Float64Array {
  const n = nodes.length, out = new Float64Array(n), q = ids.length - 1;
  if (q < 1) { for (let i = 0; i < n; i++) out[i] = n > 1 ? i / (n - 1) : 0; return out; }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => nodes[x] - nodes[y] || x - y);
  // The stretch of each tree: the quantile interval its id falls in (the first and the last bound inclusive).
  const stretch = (id: number) => { if (id <= ids[0]) return 0; if (id >= ids[q]) return q - 1; let lo = 0, hi = q; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ids[mid] <= id) lo = mid; else hi = mid; } return lo; };
  let k = 0;
  while (k < n) {
    const j = stretch(nodes[order[k]]);
    let e = k;
    while (e < n && stretch(nodes[order[e]]) === j) e++;
    const count = e - k;
    for (let c = 0; c < count; c++) out[order[k + c]] = (j + (c + 0.5) / count) / q;
    k = e;
  }
  return out;
}

export interface BloomLook { seconds: number; ids: number[]; climax?: number; lead?: number; /** 'series': the pace of trees.mapped_by_year (seriesPace). */ pace?: 'even' | 'series';
  /** The share of the sweep's time this step plays ([0, 1]: all of it); a later step plays on from where an
   *  earlier one stopped. */ part?: [number, number];
  /** A tree's life in seconds of this step (its leaves opening), in place of BLOOM.span of the sweep. */ life?: number;
  /** The step is declared slow motion (said on screen); the pace is the series', its time stretched. */ slow?: boolean;
  /** 'radial': the trees leaf out by their distance from the centre tree (the one nearest to
   *  `centre`), the count at every moment the chart's (radialRanks); a storytelling order, said in the board. */ order?: 'radial';
  centre?: [number, number];
  /** Seconds before the sweep starts (the mapped trees fading out, SWITCH_OFF, and a breath). */ start?: number }
const warps = new WeakMap<object, Map<number, (t: number) => number>>();
/** The sweep's progress `s` seconds into the step (one source for the map, the Play preview and the export's chart):
 *  `lead` seconds already run at the step's first frame (it opens on buds, never empty), the climax `climax` times
 *  slower (from the series' largest rise; none without the series). */
export function bloomProgress(s: number, look: BloomLook, values?: (number | null)[] | null): number {
  const t = (s + (look.lead ?? 0)) / Math.max(0.001, look.seconds);
  const slow = look.climax ?? 1;
  if (!values || !(slow > 1)) return Math.min(1, Math.max(0, t));
  let byValues = warps.get(values);
  if (!byValues) { byValues = new Map(); warps.set(values, byValues); }
  let warp = byValues.get(slow);
  if (!warp) { warp = climaxWarp(climaxOf(values), slow); byValues.set(slow, warp); }
  return warp(t);
}

/** Additive light with a clamp: each tree's light divided by the trees blooming with it nearby (within `radius`
 *  metres and a span of each other), so a street mapped in one evening glows and does not burn out. x, y in metres. */
export function bloomGains(x: Float32Array | number[], y: Float32Array | number[], birth: Float32Array | number[], radius: number, span = BLOOM.span): Float32Array {
  const n = birth.length, out = new Float32Array(n), cell = Math.max(1e-3, radius), grid = new Map<number, number[]>();
  // A cell's key as one number (a string per tree per zoom step was garbage during a flight).
  const key = (i: number, j: number) => (i + 1048576) * 2097152 + (j + 1048576);
  for (let p = 0; p < n; p++) {
    const k = key(Math.floor(x[p] / cell), Math.floor(y[p] / cell));
    const g = grid.get(k); if (g) g.push(p); else grid.set(k, [p]);
  }
  const r2 = radius * radius;
  for (let p = 0; p < n; p++) {
    const ci = Math.floor(x[p] / cell), cj = Math.floor(y[p] / cell);
    let near = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const q of grid.get(key(ci + di, cj + dj)) ?? []) {
        if (q === p || Math.abs(birth[q] - birth[p]) > span) continue;
        const dx = x[q] - x[p], dy = y[q] - y[p];
        if (dx * dx + dy * dy <= r2) near++;
      }
    }
    out[p] = 1 / Math.sqrt(1 + 0.5 * near);
  }
  return out;
}

/** A tree's own rosette (particles are never identical), fixed by its node id so every render is the
 *  same: its size (0.8 to 1.2 of the peak), its turn (radians), its leaves (3 to 5) and a small jitter of its birth
 *  (within 0.01 of the sweep), so the wave reads alive, not as a grid. */
export function treeVariety(node: number) {
  // Two 32-bit halves of the id (OSM node ids pass 2^32), mixed (murmur3's finaliser), four numbers in 0..1.
  let h = (Math.imul(node % 4294967296 >>> 0, 0x9e3779b1) ^ Math.floor(node / 4294967296)) >>> 0;
  const next = () => {
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
    const v = h / 4294967296; h = (h + 0x6d2b79f5) >>> 0; return v;
  };
  const a = next(), b = next(), c = next(), d = next();
  return { size: 0.8 + 0.4 * a, turn: b * 2 * Math.PI, leaves: 3 + Math.min(2, Math.floor(c * 3)), jitter: (d * 2 - 1) * 0.01 };
}

/** A tree's birth in the sweep: its rank, jittered, kept in 0..1 (so at k = 0 no tree has started, at k = 1 all settled). */
export const jitteredBirth = (rank: number, node: number) => Math.min(1, Math.max(0, rank + treeVariety(node).jitter));

type Rgb = [number, number, number];
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** A CSS colour as the map's paint gives it (#rgb, #rrggbb, rgb() / rgba()) in 0..1, null otherwise. */
export function parseColour(css: unknown): Rgb | null {
  if (typeof css !== 'string') return null;
  const s = css.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return [...m[1]].map((ch) => parseInt(ch + ch, 16) / 255) as Rgb;
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16) / 255) as Rgb;
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
  return m ? [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255] : null;
}
function hsl([r, g, b]: Rgb): Rgb {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb([h, s, l]: Rgb): Rgb {
  const f = (n: number) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

/** The bloom's colours from the tree colour of the theme (the od:copaci dot): the bud that colour darkened by a quarter,
 *  the leaves at their peak its hue at full colour lightened toward white (a fresh spring green on the green themes),
 *  the ring that hue (drawn faint), the settle exactly the dot. Any theme gets its own trees' colours. */
export function bloomPalette(tree: string): { bud: string; leaf: string; ring: string; core: string } | null {
  const c = parseColour(tree);
  if (!c) return null;
  const [h, s] = hsl(c), pure = rgb([h, Math.max(s, 0.65) * (s > 0 ? 1 : 0), 0.5]);
  return {
    bud: hex(c.map((v) => v * 0.75) as Rgb),
    leaf: hex(pure.map((v) => v + (1 - v) * 0.4) as Rgb),
    ring: hex(pure),
    core: hex(c),
  };
}

/** The map's tree dot radius (modules/copaci `radius(base)`) as a + b * trunk, in CSS px per unit of base: MapLibre's
 *  exponential (base 2) interpolation over zoom 11, 14, 17, the trunk (dbh / 12, 16.8 cm when unknown) only at 17. */
export function dotTerms(zoom: number): [number, number] {
  const ex = (z0: number, z1: number) => (2 ** (Math.min(z1, Math.max(z0, zoom)) - z0) - 1) / (2 ** (z1 - z0) - 1);
  if (zoom <= 11) return [0.9, 0];
  if (zoom <= 14) return [0.9 + (1.6 - 0.9) * ex(11, 14), 0];
  if (zoom >= 17) return [0, 2.2];
  const t = ex(14, 17);
  return [1.6 * (1 - t), 2.2 * t];
}

/** One tree leafing out alone, close, in slow motion: its life `(s - at) / life` of
 *  the way to its leaves' peak (BLOOM.open), where it stays, open, until the step ends (never folding back into the
 *  dot). The layer's clock with the tree born at 0 and a span of 1. */
export const heroLife = (hero: { at: number; life: number }, s: number) => BLOOM.open * Math.min(1, Math.max(0, (s - hero.at) / Math.max(0.001, hero.life)));

/** The mapped trees switched off at the start of the radial leaf-out, over this many seconds. */
export const SWITCH_OFF = 0.6;
/** The radial order: the loaded trees by their distance (metres, x / y) from the centre tree (the one nearest to
 *  (cx, cy)), nearest first, ties by node id; each one's rank (k + 1/2) / total, `total` the city's mapped trees (the
 *  manifest's count, the chart's last value): tree k starts when the chart's stock reaches it. */
export function radialRanks(x: ArrayLike<number>, y: ArrayLike<number>, node: ArrayLike<number>, cx: number, cy: number, total: number): { ranks: Float64Array; order: number[]; dist: Float64Array } {
  const n = x.length, ranks = new Float64Array(n), dist = new Float64Array(n);
  if (!n) return { ranks, order: [], dist };
  let c = 0;
  for (let i = 1; i < n; i++) if (Math.hypot(x[i] - cx, y[i] - cy) < Math.hypot(x[c] - cx, y[c] - cy)) c = i;
  for (let i = 0; i < n; i++) dist[i] = Math.hypot(x[i] - x[c], y[i] - y[c]);
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => dist[p] - dist[q] || node[p] - node[q]);
  const T = Math.max(n, total);
  order.forEach((i, k) => { ranks[i] = (k + 0.5) / T; });
  return { ranks, order, dist };
}
