// The new park on the hero car park (OSM r/15471120) laid out after the planting study. Illustrative (there is no
// design for the park), but every rule is the study's:
// - the sides read from the polygon itself: each outer edge's outward normal gives its side (SE, SW, NW, NE); an edge
//   whose outward ray comes back into the park within 40 m sits in a notch and is no side;
// - a screen 10-15 m deep only on the SE side (the DN1 / DJ107R junction ramps) and on the SW side at the SW end (DN1):
//   two staggered rows of trees 3 and 7.5 m in, 7-9 m apart, and a row of shrub patches towards the road, open 15 m
//   at the S corner (the DN1 pedestrian crossing);
// - on the NW (the store) no screen: a promenade 5 m in along the longest NW-facing run, lined with limes every 9 m,
//   broken at the store's entrances, short links from those to the main alley;
// - the main alley from the S corner to the NE end, curving round the large lawn and through the neck, a maple on one
//   side every 10 m; a loop round the large lawn;
// - a large open lawn in the SW lobe and a small one in the NE head (the study's ellipses, in the polygon's own frame);
// - 8-12 groups of 3-7 trees on the lawns' edges and in the neck, their centres a Poisson-disk sample 25 m apart;
//   4-6 deliberate solitary trees (an oak on the large lawn, a silver lime at the S entrance, a Turkey oak in the head);
// - clearances: trunks 3 m + the crown's radius from buildings, 2 m from the boundary, 20 m from the ramp's entrance
//   (and 5 m beside the ramp), off the alleys; no trunk in the lawns' cores but the solitary ones;
// - the canopy kept to 30-35 % of the park, about 110-140 trees.
// Pure and seeded (mulberry32 of the polygon's name and the seed, never Math.random): the same park every render (N7).
// Local metres east / north of the park's area centroid; the result also in [lng, lat].
import { buildingDist, edgeDist, localOf, minRect } from './park-alleys';

type Pt = [number, number];

/** The variants drawn (three/trees/species.ts); a species of the study without one is drawn as the nearest. */
export type PlanVariant = 'tei' | 'artar' | 'carpen' | 'stejar' | 'mesteacan';
export interface PlanSpecies { latin: string; variant: PlanVariant; /** mature crown diameter (m, the upper half of the study's range in (c): the plan is the park grown) and height */ crown: number; h: number }
export const PLAN_SPECIES: Record<string, PlanSpecies> = {
  tilia_cordata: { latin: 'Tilia cordata', variant: 'tei', crown: 11, h: 17 },
  tilia_tomentosa: { latin: 'Tilia tomentosa', variant: 'tei', crown: 14, h: 22 },
  acer_platanoides: { latin: 'Acer platanoides', variant: 'artar', crown: 13, h: 17 },
  acer_campestre: { latin: 'Acer campestre', variant: 'artar', crown: 7, h: 10 },
  carpinus_betulus: { latin: 'Carpinus betulus', variant: 'carpen', crown: 9, h: 12 },
  quercus_robur: { latin: 'Quercus robur', variant: 'stejar', crown: 18, h: 24 },
  quercus_cerris: { latin: 'Quercus cerris', variant: 'stejar', crown: 14, h: 22 },
  betula_pendula: { latin: 'Betula pendula', variant: 'mesteacan', crown: 7.5, h: 17 },
};
const SCREEN_MIX: [string, number][] = [['carpinus_betulus', 4], ['acer_campestre', 3], ['tilia_tomentosa', 2], ['acer_platanoides', 1]];
// the study's group mix without the wild cherry (no variant for it yet): one dominant species per group
const GROUP_MIX: [string, number][] = [['betula_pendula', 2], ['acer_platanoides', 2], ['tilia_cordata', 2], ['carpinus_betulus', 2]];
const SHRUBS = ['Cornus sanguinea', 'Crataegus monogyna', 'Corylus avellana', 'Viburnum opulus', 'Ligustrum vulgare', 'Rosa canina'];

export type PlanRole = 'screen' | 'promenade' | 'axis' | 'group' | 'solitary';
export interface PlanTree { x: number; y: number; lng: number; lat: number; species: string; latin: string; variant: PlanVariant; crown: number; h: number; rot: number; role: PlanRole; group?: number }
export interface PlanShrub { x: number; y: number; lng: number; lat: number; latin: string; h: number; rot: number }
export type AlleyKind = 'axis' | 'loop' | 'promenade' | 'link';
export interface PlanAlley { kind: AlleyKind; width: number; line: Pt[]; ll: Pt[] }
export type Side = 'SE' | 'SW' | 'NW' | 'NE' | 'notch';

/** A lawn: its centre (u, v) and half axes (a along u, b along v), metres, in the park's frame. */
export interface Lawn { u: number; v: number; a: number; b: number }
export interface ParkPlanLook {
  /** Screen rows' offsets in from the boundary (m) and the step along a row [low, high] (m). */
  screenRows: [number, number]; screenStep: [number, number];
  /** The S corner's opening in the screen (m). */
  entryGap: number;
  /** The promenade: metres in from the boundary, its width, the limes' step. */
  promenadeIn: number; promenadeWidth: number; promenadeStep: number;
  /** The main alley's width and its maples' step; the loop's and the links' widths. */
  axisWidth: number; axisStep: number; loopWidth: number; linkWidth: number;
  /** The large lawn (SW lobe) and the small one (NE head), in the park's frame (u towards the NE end, v to its right). */
  lawns: [Lawn, Lawn];
  /** The store's entrances (u, v) the promenade breaks at and the links start from. */
  entrances: Pt[];
  /** Groups [min, max], their centres' least distance (m); solitary trees [min, max], their least distance. */
  groups: [number, number]; groupGap: number; solitary: [number, number]; solitaryGap: number;
  /** The canopy's share of the park [min, max] and the trees [min, max]. */
  cover: [number, number]; count: [number, number];
  /** Clearances (m): from the boundary, from buildings (plus the crown's radius), round the ramp's entrance, beside it. */
  boundary: number; building: number; rampR: number; rampSide: number;
  /** The age: each tree's size a share of its mature size [low, high]. */
  scale: [number, number];
  /** Shrub patches in the screen (false: none), at most `shrubMax`; drawn as small trees of `shrubVariant`. */
  shrubs: boolean; shrubMax: number; shrubVariant?: string;
}
export const PARK_PLAN: ParkPlanLook = {
  screenRows: [3, 7.5], screenStep: [8.75, 9], entryGap: 15,
  promenadeIn: 5, promenadeWidth: 4, promenadeStep: 9,
  axisWidth: 4.5, axisStep: 10, loopWidth: 3, linkWidth: 2.25,
  lawns: [{ u: -128, v: 36, a: 30, b: 22.5 }, { u: 95, v: -15, a: 20, b: 15 }],
  entrances: [[-88, -34], [40, -40]],
  groups: [8, 12], groupGap: 25, solitary: [4, 6], solitaryGap: 25,
  cover: [0.3, 0.35], count: [110, 140],
  boundary: 2, building: 3, rampR: 20, rampSide: 5,
  scale: [0.6, 1.0], shrubs: true, shrubMax: 90,
};

export interface ParkPlan {
  trees: PlanTree[]; shrubs: PlanShrub[]; alleys: PlanAlley[];
  /** The groups' centres (local metres) and the lawns' cores' test, the canopy's share, the edges' sides. */
  groups: Pt[]; cover: number; sides: { a: Pt; b: Pt; side: Side; screen: boolean; promenade: boolean }[];
  inLawnCore: (x: number, y: number, k?: number) => boolean;
  origin: Pt; toLocal: (p: Pt) => Pt; toLngLat: (p: Pt) => Pt;
}
export interface PlanContext {
  /** Buildings round the park ([lng, lat] polygons). */
  buildings?: Pt[][][];
  /** The ramp's entrance [lng, lat] and, when known, where it ends (the covered part's end). */
  ramp?: { at: Pt; end?: Pt } | null;
  /** The S entrance [lng, lat] (default: the footprint's southernmost vertex). */
  entry?: Pt;
}

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hashStr = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const pickW = (r: () => number, mix: [string, number][]) => { const tot = mix.reduce((a, m) => a + m[1], 0); let x = r() * tot; for (const [k, w] of mix) { x -= w; if (x < 0) return k; } return mix[mix.length - 1][0]; };
const inRing = (x: number, y: number, ring: Pt[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; }
  return inside;
};
function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const lineDist = (p: Pt, l: Pt[]) => { let d = Infinity; for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(p, l[i - 1], l[i])); return l.length === 1 ? Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) : d; };
const lineLen = (l: Pt[]) => { let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return d; };
/** The point and the unit direction `t` metres along a polyline. */
function along(l: Pt[], t: number): { p: Pt; d: Pt } {
  for (let i = 1; i < l.length; i++) {
    const s = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    if (t <= s || i === l.length - 1) { const k = s ? Math.min(1, t / s) : 0, d: Pt = s ? [(l[i][0] - l[i - 1][0]) / s, (l[i][1] - l[i - 1][1]) / s] : [1, 0]; return { p: [l[i - 1][0] + d[0] * k * s, l[i - 1][1] + d[1] * k * s], d }; }
    t -= s;
  }
  return { p: l[0], d: [1, 0] };
}
/** A Catmull-Rom curve through the points, sampled about every metre. */
function spline(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)) as Pt);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The layout. `polys` [lng, lat]; the first polygon's outer ring is the park (the hero car park has one). */
export function parkPlanTrees(polys: Pt[][][], opts: Partial<ParkPlanLook> = {}, seed = 8, ctx: PlanContext = {}): ParkPlan {
  const o = { ...PARK_PLAN, ...opts };
  const rng = mulberry32(hashStr('cora-r15471120') ^ seed);
  const ring0 = polys[0]?.[0] ?? [];
  const L0 = localOf(ring0[0] ?? [0, 0]);
  // the area centroid, the frame's origin
  const r0 = ring0.map(L0.to);
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < r0.length - 1; i++) { const c = r0[i][0] * r0[i + 1][1] - r0[i + 1][0] * r0[i][1]; A += c; cx += (r0[i][0] + r0[i + 1][0]) * c; cy += (r0[i][1] + r0[i + 1][1]) * c; }
  const origin = r0.length > 2 && A ? L0.from([cx / (3 * A), cy / (3 * A)]) : (ring0[0] ?? [0, 0]);
  const L = localOf(origin);
  const ring = ring0.map(L.to), area = Math.abs(A) / 2;
  const P: Pt[][][] = [[ring]];
  const empty: ParkPlan = { trees: [], shrubs: [], alleys: [], groups: [], cover: 0, sides: [], inLawnCore: () => false, origin, toLocal: L.to, toLngLat: L.from };
  if (ring.length < 4 || area < 100) return empty;
  const ccw = A > 0;
  const inside = (p: Pt) => inRing(p[0], p[1], ring);

  // the frame: u along the long axis, from the S entrance towards the far end; v to its right (u turned clockwise)
  const entryL: Pt = ctx.entry ? L.to(ctx.entry) : ring.reduce((m, p) => (p[1] < m[1] ? p : m), ring[0]);
  const f = minRect(ring);
  let U: Pt = [Math.cos(f.angle), Math.sin(f.angle)];
  if (entryL[0] * U[0] + entryL[1] * U[1] > 0) U = [-U[0], -U[1]];
  const V: Pt = [U[1], -U[0]];
  const fr = (u: number, v: number): Pt => [u * U[0] + v * V[0], u * U[1] + v * V[1]];
  const uv = (p: Pt): Pt => [p[0] * U[0] + p[1] * U[1], p[0] * V[0] + p[1] * V[1]];
  const us = ring.map((p) => uv(p)[0]), uMin = Math.min(...us), uMax = Math.max(...us);

  // the sides: each edge's outward normal (azimuth clockwise from north); a notch's edge (its outward ray back in the
  // park within 40 m) is no side; the SW screen only at the SW end (the first 35 % of the long axis)
  const sides = ring.slice(0, -1).map((a, i) => {
    const b = ring[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const n: Pt = ccw ? [dy / l, -dx / l] : [-dy / l, dx / l];
    const az = ((Math.atan2(n[0], n[1]) * 180) / Math.PI + 360) % 360, m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let notch = false;
    for (let s = 1.5; s <= 40 && !notch; s += 1.5) notch = inside([m[0] + n[0] * s, m[1] + n[1] * s]);
    const side: Side = notch ? 'notch' : az >= 90 && az < 180 ? 'SE' : az >= 180 && az < 270 ? 'SW' : az >= 270 ? 'NW' : 'NE';
    const atSW = uv(m)[0] < uMin + 0.35 * (uMax - uMin);
    return { a, b, n: [-n[0], -n[1]] as Pt, len: l, side, screen: side === 'SE' || (side === 'SW' && atSW), promenade: false };
  });
  // the promenade: the longest run of NW-facing edges
  let best: number[] = [];
  for (let i = 0; i < sides.length; i++) {
    if (sides[i].side !== 'NW' || (i > 0 && sides[i - 1].side === 'NW')) continue;
    const run: number[] = [];
    for (let k = i; k < sides.length && sides[k].side === 'NW'; k++) run.push(k);
    if (sides[0].side === 'NW' && run[run.length - 1] === sides.length - 1 && i > 0) for (let k = 0; k < sides.length && sides[k].side === 'NW' && !run.includes(k); k++) run.push(k);
    const len = (r: number[]) => r.reduce((a, k) => a + sides[k].len, 0);
    if (len(run) > len(best)) best = run;
  }
  for (const k of best) sides[k].promenade = true;

  // the ramp, the buildings
  const ramp = ctx.ramp ? { at: L.to(ctx.ramp.at), end: ctx.ramp.end ? L.to(ctx.ramp.end) : null } : null;
  const blds = (ctx.buildings ?? []).map((b) => b.map((r) => r.map(L.to))).filter((b) => b[0]?.some(([x, y]) => Math.hypot(x, y) < 500));
  const onRampZone = (p: Pt, extra = 0) => !!ramp && (Math.hypot(p[0] - ramp.at[0], p[1] - ramp.at[1]) < o.rampR + extra || (!!ramp.end && segDist(p, ramp.at, ramp.end) < o.rampSide + 3.5 + extra));

  // a run of edges as one polyline offset `off` metres in (each point moved along its edge's inward normal)
  const runs = (pick: (s: (typeof sides)[number]) => boolean) => {
    const out: number[][] = [];
    let start = sides.findIndex((s) => !pick(s));
    if (start < 0) start = 0;
    let cur: number[] = [];
    for (let j = 1; j <= sides.length; j++) { const k = (start + j) % sides.length; if (pick(sides[k])) cur.push(k); else if (cur.length) { out.push(cur); cur = []; } }
    if (cur.length) out.push(cur);
    return out;
  };
  const offsetRun = (run: number[], off: number): Pt[] => {
    const pts: Pt[] = [];
    run.forEach((k, j) => {
      const s = sides[k];
      const nPrev = j > 0 ? sides[run[j - 1]].n : s.n;
      const m: Pt = [s.n[0] + nPrev[0], s.n[1] + nPrev[1]], ml = Math.hypot(m[0], m[1]) || 1, cos = Math.max(0.5, (m[0] * s.n[0] + m[1] * s.n[1]) / ml);
      pts.push([s.a[0] + (m[0] / ml) * (off / cos), s.a[1] + (m[1] / ml) * (off / cos)]);
      if (j === run.length - 1) pts.push([s.b[0] + s.n[0] * off, s.b[1] + s.n[1] * off]);
    });
    return pts;
  };

  // ---- the alleys
  const alleys: PlanAlley[] = [];
  const [big, small] = o.lawns;
  const entIn = (() => { const c: Pt = [-entryL[0], -entryL[1]], l = Math.hypot(c[0], c[1]) || 1; return [entryL[0] + (c[0] / l) * 3, entryL[1] + (c[1] / l) * 3] as Pt; })();
  // the far end: the vertex farthest along u (the NE corner), 10 m in
  const far = ring.reduce((m, p) => (uv(p)[0] > uv(m)[0] ? p : m), ring[0]);
  const farIn: Pt = (() => { const l = Math.hypot(far[0], far[1]) || 1; return [far[0] - (far[0] / l) * 10, far[1] - (far[1] / l) * 10]; })();
  // the neck: halfway between the lawns, in the middle of the park's cross-section there
  const neckU = (big.u + big.a + small.u - small.a) / 2;
  const cross = (u: number): [number, number] | null => {
    let lo = Infinity, hi = -Infinity;
    for (let v = -200; v <= 200; v += 1) if (inside(fr(u, v))) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return lo <= hi ? [lo, hi] : null;
  };
  const nc = cross(neckU), neckV = nc ? (nc[0] + nc[1]) / 2 : 0;
  const axis = spline([entIn, fr(big.u + big.a * 0.3, big.v + big.b + 7), fr(neckU, neckV), fr(small.u, small.v + small.b + 8), farIn]).filter(inside);
  alleys.push({ kind: 'axis', width: o.axisWidth, line: axis, ll: [] });
  // the loop round the large lawn, kept 3 m off the boundary, cut where it leaves
  {
    let cur: Pt[] = [];
    const n = Math.ceil(2 * Math.PI * (big.a + 5));
    for (let k = 0; k <= n; k++) {
      const t = (k / n) * 2 * Math.PI, p = fr(big.u + (big.a + 5) * Math.cos(t), big.v + (big.b + 5) * Math.sin(t));
      if (inside(p) && edgeDist(p[0], p[1], P) >= 3 && !onRampZone(p)) cur.push(p); else { if (cur.length > 8) alleys.push({ kind: 'loop', width: o.loopWidth, line: cur, ll: [] }); cur = []; }
    }
    if (cur.length > 8) alleys.push({ kind: 'loop', width: o.loopWidth, line: cur, ll: [] });
  }
  // the promenade along the NW run, `promenadeIn` m in
  const promRuns = runs((s) => s.promenade);
  const prom: Pt[][] = [];
  for (const r of promRuns) {
    const line = offsetRun(r, o.promenadeIn), out: Pt[] = [];
    const len = lineLen(line);
    for (let t = 0; t <= len; t += 1) { const p = along(line, t).p; if (inside(p) && edgeDist(p[0], p[1], P) >= o.promenadeIn - 0.5 && !onRampZone(p)) out.push(p); }
    if (out.length > 8) { prom.push(out); alleys.push({ kind: 'promenade', width: o.promenadeWidth, line: out, ll: [] }); }
  }
  // the links: from each entrance's place on the promenade to the nearest point of the main alley
  const gates: Pt[] = [];
  for (const [eu, ev] of o.entrances) {
    const e = fr(eu, ev);
    let g: Pt | null = null, gd = Infinity;
    for (const l of prom) for (const p of l) { const d = Math.hypot(p[0] - e[0], p[1] - e[1]); if (d < gd) { gd = d; g = p; } }
    if (!g || gd > 30) continue;
    gates.push(g);
    let q: Pt | null = null, qd = Infinity;
    for (const p of axis) { const d = Math.hypot(p[0] - g[0], p[1] - g[1]); if (d < qd) { qd = d; q = p; } }
    if (q && qd < 120) { const n = Math.ceil(qd); alleys.push({ kind: 'link', width: o.linkWidth, line: Array.from({ length: n + 1 }, (_, k) => [g![0] + ((q![0] - g![0]) * k) / n, g![1] + ((q![1] - g![1]) * k) / n] as Pt), ll: [] }); }
  }
  const offPaths = (p: Pt, extra = 0) => alleys.every((a) => lineDist(p, a.line) >= a.width / 2 + 1.5 + extra);

  // ---- the lawns' cores (the lawn scaled by k, 0.8 by default)
  const inLawn = (p: Pt, lw: Lawn, k: number) => { const [u, v] = uv(p); return ((u - lw.u) / (lw.a * k)) ** 2 + ((v - lw.v) / (lw.b * k)) ** 2 <= 1; };
  const inLawnCore = (x: number, y: number, k = 0.8) => o.lawns.some((lw) => inLawn([x, y], lw, k));
  const lawnEdgeDist = (p: Pt, lw: Lawn) => { let d = Infinity; for (let k = 0; k < 72; k++) { const t = (k / 72) * 2 * Math.PI; const q = fr(lw.u + lw.a * Math.cos(t), lw.v + lw.b * Math.sin(t)); d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); } return d; };

  // ---- placing
  const trees: PlanTree[] = [];
  const make = (p: Pt, sp: string, scale: number, role: PlanRole, group?: number): PlanTree => {
    const s = PLAN_SPECIES[sp], ll = L.from(p);
    return { x: p[0], y: p[1], lng: ll[0], lat: ll[1], species: sp, latin: s.latin, variant: s.variant, crown: s.crown * scale, h: s.h * scale, rot: rng() * Math.PI * 2, role, ...(group !== undefined ? { group } : {}) };
  };
  /** The hard clearances for a trunk at `p` with a crown of radius `cr`; `gap` the least distance to another trunk. */
  const ok = (p: Pt, cr: number, gap: number, lawnFree = true) =>
    inside(p) && edgeDist(p[0], p[1], P) >= o.boundary && buildingDist(p[0], p[1], blds) >= o.building + cr && !onRampZone(p) && offPaths(p) &&
    (!lawnFree || !inLawnCore(p[0], p[1])) && trees.every((t) => Math.hypot(t.x - p[0], t.y - p[1]) >= gap);
  const scaleOf = (lo = o.scale[0], hi = o.scale[1]) => lo + (hi - lo) * rng();
  const jit = (p: Pt, r: number): Pt => { const a = rng() * Math.PI * 2, d = rng() * r; return [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]; };

  // 1. the screen: two staggered rows along the SE and SW runs
  const screenRuns = runs((s) => s.screen);
  for (const r of screenRuns) {
    o.screenRows.forEach((off, row) => {
      const line = offsetRun(r, off), len = lineLen(line), step = o.screenStep[0] + (o.screenStep[1] - o.screenStep[0]) * rng();
      for (let t = row * step / 2 + step / 2; t < len; t += step) {
        const p = jit(along(line, t).p, 0.8);
        if (Math.hypot(p[0] - entryL[0], p[1] - entryL[1]) < o.entryGap / 2 + off) continue;
        const sp = pickW(rng, SCREEN_MIX), sc = scaleOf(), cr = (PLAN_SPECIES[sp].crown * sc) / 2;
        if (ok(p, cr, step * 0.6, false) && !inLawnCore(p[0], p[1])) trees.push(make(p, sp, sc, 'screen'));
      }
    });
  }
  // the shrubs: patches of 3-9 of one species, 0.8-2.4 m in from the boundary, towards the road
  const shrubs: PlanShrub[] = [];
  if (o.shrubs) for (const r of screenRuns) {
    const base = offsetRun(r, 1.6), len = lineLen(base);
    for (let t = 2; t < len;) {
      const n = 3 + Math.floor(rng() * 7), latin = SHRUBS[Math.floor(rng() * SHRUBS.length)];
      for (let k = 0; k < n && t < len; k++, t += 1.5 + rng()) {
        const { p, d } = along(base, t), w = (rng() - 0.5) * 1.6, q: Pt = [p[0] - d[1] * w, p[1] + d[0] * w];
        if (Math.hypot(q[0] - entryL[0], q[1] - entryL[1]) < o.entryGap / 2 || !inside(q) || edgeDist(q[0], q[1], P) < 0.6 || onRampZone(q) || !offPaths(q, -1.5)) continue;
        const ll = L.from(q);
        shrubs.push({ x: q[0], y: q[1], lng: ll[0], lat: ll[1], latin, h: 2 + rng() * 2, rot: rng() * Math.PI * 2 });
      }
      t += 3 + rng() * 6;
    }
  }
  const shrubsOut = shrubs.length <= o.shrubMax ? shrubs : Array.from({ length: o.shrubMax }, (_, k) => shrubs[Math.floor((k * shrubs.length) / o.shrubMax)]);

  // 2. the alleys' rows: limes on the promenade's park side, maples on the main alley's right (its SE side)
  const lineRow = (line: Pt[], side: (p: Pt, d: Pt) => Pt, step: number, sp: string, role: PlanRole, where: (p: Pt) => boolean = () => true) => {
    const len = lineLen(line);
    for (let t = step / 2; t < len; t += step) {
      const { p, d } = along(line, t), q = side(p, d);
      if (!where(p)) continue;
      if (gates.some((g) => Math.hypot(g[0] - q[0], g[1] - q[1]) < 6 + o.linkWidth)) continue;
      const sc = scaleOf(0.85, 1.0), cr = (PLAN_SPECIES[sp].crown * sc) / 2;
      if (ok(q, cr, step * 0.6)) trees.push(make(q, sp, sc, role));
    }
  };
  for (const l of prom) {
    const off = o.promenadeWidth / 2 + 1.75;
    lineRow(l, (p, d) => { const a: Pt = [p[0] - d[1] * off, p[1] + d[0] * off], b: Pt = [p[0] + d[1] * off, p[1] - d[0] * off]; return edgeDist(a[0], a[1], P) > edgeDist(b[0], b[1], P) ? a : b; }, o.promenadeStep, 'tilia_cordata', 'promenade');
  }
  {
    const off = o.axisWidth / 2 + 1.75;
    // the study's sketch (d): the maples line the main alley between the two lawns (the perspective through the neck)
    const u0 = big.u + big.a, u1 = small.u;
    lineRow(axis, (p, d) => [p[0] + d[1] * off, p[1] - d[0] * off], o.axisStep, 'acer_platanoides', 'axis', (p) => { const u = uv(p)[0]; return u > u0 && u < u1; });
  }

  // 3. the solitary trees, placed on purpose: an oak in the large lawn's NE third, a silver lime at the S entrance, a
  // Turkey oak at the small lawn's far end, then the loop's and the neck's places, 25 m apart
  const solitary: Pt[] = [];
  const toCentre = (() => { const l = Math.hypot(entIn[0], entIn[1]) || 1; return [-entIn[0] / l, -entIn[1] / l] as Pt; })();
  const cands: [Pt, string][] = [
    [fr(big.u + big.a * 0.32, big.v - big.b * 0.15), 'quercus_robur'],
    [[entIn[0] + toCentre[0] * 14 + toCentre[1] * 8, entIn[1] + toCentre[1] * 14 - toCentre[0] * 8], 'tilia_tomentosa'],
    [fr(small.u + small.a * 0.55, small.v), 'quercus_cerris'],
    [fr(big.u - big.a - 11, big.v - big.b * 0.5), 'tilia_tomentosa'],
    [fr(neckU, neckV - 14), 'quercus_robur'],
    [fr(big.u + big.a * 0.2, big.v - big.b - 11), 'quercus_cerris'],
    [fr(neckU + 18, neckV + 14), 'tilia_tomentosa'],
    [fr(small.u - small.a - 10, small.v - 6), 'quercus_cerris'],
  ];
  for (const [c, sp] of cands) {
    if (solitary.length >= o.solitary[1]) break;
    for (let k = 0; k < 6; k++) {
      const p = k ? jit(c, 3) : c;
      if (solitary.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < o.solitaryGap)) continue;
      const cr = PLAN_SPECIES[sp].crown / 2;
      if (ok(p, cr, cr, false)) { trees.push(make(p, sp, 1.0, 'solitary')); solitary.push(p); break; }
    }
  }

  // 4. the groups: Poisson-disk centres 25 m apart on the lawns' edges (6-16 m out) or in the neck, 3-7 trees each in
  // loose triangles, one species per group (the birches on the large lawn's NW side)
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const centres: Pt[] = [];
  const want = o.groups[0] + Math.floor(rng() * (o.groups[1] - o.groups[0] + 1));
  const nearLawn = (p: Pt) => o.lawns.some((lw) => !inLawn(p, lw, 1) && lawnEdgeDist(p, lw) >= 6 && lawnEdgeDist(p, lw) <= 16);
  const inNeck = (p: Pt) => { const u = uv(p)[0]; return u > big.u + big.a + 5 && u < small.u - small.a - 5; };
  for (let k = 0; k < 3000 && centres.length < want; k++) {
    const c: Pt = [x0 + (x1 - x0) * rng(), y0 + (y1 - y0) * rng()];
    if (!(nearLawn(c) || inNeck(c))) continue;
    if (centres.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < o.groupGap)) continue;
    if (!ok(c, 4, 7) || edgeDist(c[0], c[1], P) < 10 || !offPaths(c, 2)) continue;
    centres.push(c);
  }
  let birch = 0;
  const groupOf: number[][] = [];
  centres.forEach((c, g) => {
    const [cu, cv] = uv(c);
    let sp = pickW(rng, GROUP_MIX);
    if (birch < 2 && cv < big.v && Math.abs(cu - big.u) < big.a + 10) { sp = 'betula_pendula'; birch++; }
    const n = Number(pickW(rng, [['3', 2], ['5', 3], ['7', 1], ['4', 1], ['6', 1]]));
    const d = PLAN_SPECIES[sp].crown * (0.5 + 0.3 * rng());
    const sc0 = scaleOf(), members: number[] = [];
    const first = make(c, sp, sc0, 'group', g);
    trees.push(first); members.push(trees.length - 1);
    for (let tries = 0; tries < 80 && members.length < n; tries++) {
      const a = trees[members[Math.floor(rng() * members.length)]], r = d * (0.9 + 0.3 * rng()), ang = rng() * Math.PI * 2;
      const q: Pt = [a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r], sc = scaleOf(), cr = (PLAN_SPECIES[sp].crown * sc) / 2;
      if (ok(q, cr, Math.max(0.8 * d, PLAN_SPECIES[sp].crown * 0.5))) { trees.push(make(q, sp, sc, 'group', g)); members.push(trees.length - 1); }
    }
    groupOf.push(members);
  });

  // 5. the canopy (crown discs clipped to the park, on a 1 m grid) and the count, kept in range: group trees taken away
  // (never below 3 in a group, never the screen or the rows) or added to the smallest group
  const coverOf = () => {
    let hit = 0, all = 0;
    const cell = 12, bins = new Map<string, PlanTree[]>();
    for (const t of trees) { const r = t.crown / 2; for (let gx = Math.floor((t.x - r) / cell); gx <= Math.floor((t.x + r) / cell); gx++) for (let gy = Math.floor((t.y - r) / cell); gy <= Math.floor((t.y + r) / cell); gy++) { const k = `${gx},${gy}`; (bins.get(k) ?? bins.set(k, []).get(k)!).push(t); } }
    for (let y = Math.floor(y0) + 0.5; y < y1; y++) for (let x = Math.floor(x0) + 0.5; x < x1; x++) {
      if (!inRing(x, y, ring)) continue;
      all++;
      const b = bins.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`);
      if (b?.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 <= (t.crown / 2) ** 2)) hit++;
    }
    return all ? hit / all : 0;
  };
  const removable = () => groupOf.map((m, g) => ({ m, g })).filter(({ m }) => m.length > 3);
  const dropOne = () => {
    const r = removable();
    if (!r.length) {
      // every group down to 3: the main alley's last maple instead (its row runs on, only shorter)
      const idx = trees.map((t) => t.role).lastIndexOf('axis');
      if (idx < 0 || trees.length <= o.count[1]) return false;
      trees.splice(idx, 1);
      for (const m of groupOf) for (let i = 0; i < m.length; i++) if (m[i] > idx) m[i]--;
      return true;
    }
    const pick = r.reduce((a, b) => (b.m.length > a.m.length ? b : a), r[0]), idx = pick.m.pop()!;
    trees.splice(idx, 1);
    for (const m of groupOf) for (let i = 0; i < m.length; i++) if (m[i] > idx) m[i]--;
    return true;
  };
  const addOne = () => {
    const order = groupOf.map((m, g) => ({ m, g })).sort((a, b) => a.m.length - b.m.length);
    for (const { m, g } of order) {
      if (m.length >= 7 || !m.length) continue;
      const sp = trees[m[0]].species, d = PLAN_SPECIES[sp].crown * 0.65;
      for (let tries = 0; tries < 60; tries++) {
        const a = trees[m[Math.floor(rng() * m.length)]], ang = rng() * Math.PI * 2, q: Pt = [a.x + Math.cos(ang) * d * 1.05, a.y + Math.sin(ang) * d * 1.05], sc = scaleOf();
        if (ok(q, (PLAN_SPECIES[sp].crown * sc) / 2, Math.max(0.8 * d, PLAN_SPECIES[sp].crown * 0.5))) { trees.push(make(q, sp, sc, 'group', g)); m.push(trees.length - 1); return true; }
      }
    }
    return false;
  };
  let cover = coverOf();
  for (let k = 0; k < 60 && (cover > o.cover[1] || trees.length > o.count[1]); k++) { if (!dropOne()) break; cover = coverOf(); }
  for (let k = 0; k < 60 && (cover < o.cover[0] || trees.length < o.count[0]) && trees.length < o.count[1]; k++) { if (!addOne()) break; cover = coverOf(); }
  // still under the canopy: the young trees a little older (every crown grown by 5 % of its mature size a round, at
  // most to maturity, the buildings' clearance kept), then a little younger again if a round went past the top
  for (let k = 0; k < 20 && cover < o.cover[0]; k++) {
    for (const t of trees) if (t.role !== 'solitary') { const m = PLAN_SPECIES[t.species]; if (t.crown < m.crown) { const s = Math.min(1, t.crown / m.crown + 0.05); if (buildingDist(t.x, t.y, blds) >= o.building + (m.crown * s) / 2) { t.crown = m.crown * s; t.h = m.h * s; } } }
    cover = coverOf();
  }

  for (const a of alleys) a.ll = a.line.map(L.from);
  return { trees, shrubs: shrubsOut, alleys, groups: centres, cover, sides: sides.map((s) => ({ a: s.a, b: s.b, side: s.side, screen: s.screen, promenade: s.promenade })), inLawnCore, origin, toLocal: L.to, toLngLat: L.from };
}

/** The ramp's anchor for the plan: the ramp's plan when it is known, else the point of the footprint's outline nearest
 *  fx.parkRamp.near (where the ramp layer looks for the access road into the car park). */
export function rampAnchor(polys: Pt[][][], near: Pt | undefined): Pt | null {
  const ring = polys[0]?.[0];
  if (!ring || ring.length < 2 || !near) return null;
  const L = localOf(near), r = ring.map(L.to);
  let best: Pt | null = null, bd = Infinity;
  for (let i = 1; i < r.length; i++) {
    const a = r[i - 1], b = r[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / l2)) : 0;
    const q: Pt = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(q[0], q[1]);
    if (d < bd) { bd = d; best = q; }
  }
  return best ? L.from(best) : null;
}

const NEAREST: Record<PlanVariant, string[]> = { tei: ['tei', 'artar'], artar: ['artar', 'tei'], carpen: ['carpen', 'tei', 'artar'], stejar: ['stejar', 'castan', 'tei'], mesteacan: ['mesteacan', 'plop'] };
/** The plan as the trees layer draws it (fx.parkTrees.layout 'plan'): each tree's variant the index of its species in
 *  look.variants (else the nearest there, else the first), its height its own; the shrubs as small trees of the
 *  look's `shrubVariant` (default carpen), 2-4 m; and the alleys [lng, lat]. Pure. */
export function parkPlanIn(polys: Pt[][][], look: import('./ez-trees').ParkTreesLook, buildings: Pt[][][] = [], ramp: PlanContext['ramp'] = null): { trees: import('./ez-trees').PlacedTree[]; alleys: Pt[][] } {
  const plan = parkPlanTrees(polys, look.plan ?? {}, look.seed, { buildings, ramp });
  const vi = (v: string) => { for (const n of NEAREST[v as PlanVariant] ?? [v]) { const i = look.variants.indexOf(n); if (i >= 0) return i; } return 0; };
  const trees = plan.trees.map((t) => ({ lng: t.lng, lat: t.lat, variant: vi(t.variant), h: t.h, rot: t.rot }));
  const sv = vi(look.plan?.shrubVariant ?? 'carpen');
  const shrubs = plan.shrubs.map((s) => ({ lng: s.lng, lat: s.lat, variant: sv, h: s.h, rot: s.rot }));
  return { trees: [...trees.slice(0, look.max), ...shrubs], alleys: plan.alleys.map((a) => a.ll) };
}
