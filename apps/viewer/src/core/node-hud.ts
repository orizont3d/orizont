// The pure part of the node HUD. The readout pill's lines (every figure from the manifest's keys, never typed), the
// load ramp shared with the corridor's key, and the Marey diagram of the node in detail built from the SUMO tracks
// through core/marey.ts. It draws nothing and reads no file (map/node-hud-draw.ts and map/node-marey.ts do).
//
// Null over wrong: a key the manifest leaves empty reads "-" (node 4, the roundabout, has no modeled conflicts); a car
// whose track does not run along the corridor gives no line; without the street's free speed the lines stay gray.
import type { Lang } from './types';
import { clockText, mareyDiagram, type MareyDiagram, type MareyStop, type MareyTrip } from './marey';

/** The corridor's load ramp: the same colors and the same thresholds of the travel time index (how much longer than
 *  when free). Cyan flows, red is twice as long or more. */
export const LOAD_RAMP = [
  { below: 1.25, color: '#2ee6ff' },
  { below: 1.5, color: '#7a6cff' },
  { below: 2, color: '#ff4fd8' },
  { below: Infinity, color: '#ff3b1f' },
] as const;
/** A neutral gray for a line whose index is unknown (no free speed): never a ramp color it does not have. */
export const LOAD_UNKNOWN = '#9aa3ad';
export const loadColor = (index: number | null): string =>
  index === null || !Number.isFinite(index) ? LOAD_UNKNOWN : LOAD_RAMP.find((r) => index < r.below)!.color;

/** Romanian groups its thousands with a space, a no-break one so a figure never splits. */
export const roThousands = (s: string): string => s.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1 ');

export interface NodeReadout {
  /** The node's short name ("Moților x Coșbuc") and its locality, as the step's title says them. */
  name: string | Record<Lang, string>; place: string;
  /** The node's key in the manifest's `traffic-nodes` stats (n1 .. n8). */
  key: string;
  /** A third line, the node's grade and wait, from keys ("A · 3 s", "Interchange · cars wait 33 s"), as written
   *  (not upper case). */
  grade?: Record<Lang, string>;
}
/** The readout pill's two lines, upper case like the HUD: the node and its locality, then the cars and the modeled
 *  near-misses, filled from `traffic-nodes.<key>_vehicles` and `_conflicts` by `fill` (the manifest's own filler). */
export function readoutLines(r: NodeReadout, lang: Lang, fill: (text: string) => string): string[] {
  const f = (k: string) => { const v = fill(`{traffic-nodes.${r.key}_${k}}`); return lang === 'ro' ? roThousands(v) : v; };
  const name = typeof r.name === 'string' ? r.name : r.name[lang] ?? r.name.en;
  const head = `${name} · ${r.place}`.toLocaleUpperCase(lang === 'ro' ? 'ro-RO' : 'en-US');
  const cars = f('vehicles'), near = f('conflicts');
  // A node without a modeled near-miss count (the roundabout: none in the SSM tables) says nothing about it.
  const nearOk = near !== '-' && near.trim() !== '';
  const out = [head, lang === 'ro' ? `MAȘINI ${cars}${nearOk ? ` · APROAPE-ACCIDENTE ${near}` : ''}` : `CARS ${cars}${nearOk ? ` · NEAR-MISSES ${near}` : ''}`];
  if (r.grade) out.push(fill(r.grade[lang] ?? r.grade.en));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The Marey diagram of the node in detail: the cars of the scenario along the approach street, time across, distance
// along the street up (the node a guide line), every line one car, its slope its speed, a flat piece a car standing.

/** A point in the tracks' local metres (x east, y north of the scenario's origin). */
export interface XY { x: number; y: number }
export interface Corridor { pts: XY[]; /** metres from the first point at every vertex */ cum: number[]; /** the node's distance along it */ nodeAt: number }

const KY = 111_320;
/** lng/lat in the tracks' local metres (three/traffic-tracks.ts: x = (lon - lon0) x 111320 x cos(lat0)). */
export const toLocal = (lng: number, lat: number, lon0: number, lat0: number): XY => ({ x: (lng - lon0) * KY * Math.cos((lat0 * Math.PI) / 180), y: (lat - lat0) * KY });

export interface EdgeLine { id: string; name: string; coords: [number, number][] }

/** The approach street as one line through the node: from the approach edge, the edges of the same street chained
 *  upstream (an edge whose end lies within `gap` m of the chain's start and that heads the same way) until `up` m, and
 *  downstream until `down` m. Null when the approach edge is not in the file. */
export function corridorOf(edges: EdgeLine[], approach: string, node: [number, number], lon0: number, lat0: number, up = 800, down = 250, gap = 30): Corridor | null {
  const local = edges.map((e) => ({ ...e, xy: e.coords.map(([a, b]) => toLocal(a, b, lon0, lat0)) }));
  const first = local.find((e) => e.id === approach);
  if (!first || first.xy.length < 2) return null;
  const len = (p: XY[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
  const dir = (p: XY[]) => { const a = p[0], b = p[p.length - 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
  const same = (e: typeof first) => e.name === first.name && e.id !== first.id;
  const used = new Set([first.id]);
  let chain = [...first.xy];
  // upstream: the edge that ends where the chain starts, heading the same way
  for (let l = len(first.xy); l < up;) {
    const s = chain[0], d = dir(chain.slice(0, 2));
    const next = local.filter((e) => same(e) && !used.has(e.id) && e.xy.length > 1)
      .map((e) => ({ e, g: Math.hypot(e.xy[e.xy.length - 1].x - s.x, e.xy[e.xy.length - 1].y - s.y), h: dir(e.xy) }))
      .filter((c) => c.g <= gap && c.h.x * d.x + c.h.y * d.y > 0.5).sort((a, b) => a.g - b.g)[0];
    if (!next) break;
    used.add(next.e.id); chain = [...next.e.xy, ...chain]; l += len(next.e.xy) + next.g;
  }
  // downstream: the edge that starts where the chain ends, the same way
  for (let l = 0; l < down;) {
    const s = chain[chain.length - 1], d = dir(chain.slice(-2));
    const next = local.filter((e) => same(e) && !used.has(e.id) && e.xy.length > 1)
      .map((e) => ({ e, g: Math.hypot(e.xy[0].x - s.x, e.xy[0].y - s.y), h: dir(e.xy) }))
      .filter((c) => c.g <= gap && c.h.x * d.x + c.h.y * d.y > 0.5).sort((a, b) => a.g - b.g)[0];
    if (!next) break;
    used.add(next.e.id); chain = [...chain, ...next.e.xy]; l += len(next.e.xy) + next.g;
  }
  const cum = [0];
  for (let i = 1; i < chain.length; i++) cum.push(cum[i - 1] + Math.hypot(chain[i].x - chain[i - 1].x, chain[i].y - chain[i - 1].y));
  const n = toLocal(node[0], node[1], lon0, lat0);
  const at = project(chain, cum, n);
  return { pts: chain, cum, nodeAt: at.s };
}

/** A point's distance along the line and its distance off it. */
export function project(pts: XY[], cum: number[], p: XY): { s: number; off: number } {
  let best = { s: 0, off: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    const k = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    const off = Math.hypot(p.x - (a.x + k * vx), p.y - (a.y + k * vy));
    if (off < best.off) best = { s: cum[i - 1] + k * Math.sqrt(l2), off };
  }
  return best;
}

export interface Track { t: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> }
export interface CorridorRun { id: string; /** time (s) and distance (m) along the corridor, both increasing */ t: number[]; s: number[] }

/** Every car that drives along the corridor downstream: its points within `width` m of the line, kept while the
 *  distance grows (a car going the other way, or one only crossing it, gives no run). */
export function corridorRuns(tracks: Track[], c: Corridor, width = 9, minLength = 120): CorridorRun[] {
  const xs = c.pts.map((p) => p.x), ys = c.pts.map((p) => p.y);
  const box = { x0: Math.min(...xs) - width, x1: Math.max(...xs) + width, y0: Math.min(...ys) - width, y1: Math.max(...ys) + width };
  const out: CorridorRun[] = [];
  tracks.forEach((tr, id) => {
    const t: number[] = [], s: number[] = [];
    for (let k = 0; k < tr.t.length; k++) {
      const x = tr.x[k], y = tr.y[k];
      if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) { if (t.length) break; continue; }
      const p = project(c.pts, c.cum, { x, y });
      if (p.off > width) { if (t.length) break; continue; }
      // a step back (the lane's jitter, a car reversing) keeps the furthest point: the run never goes backwards
      if (s.length && p.s < s[s.length - 1]) { if (s[s.length - 1] - p.s > 15) { t.length = 0; s.length = 0; break; } continue; }
      t.push(tr.t[k]); s.push(p.s);
    }
    if (s.length >= 2 && s[s.length - 1] - s[0] >= minLength) out.push({ id: String(id), t, s });
  });
  return out;
}

/** The time a run passes distance `d` (linear between its points); null outside it. */
export function runTimeAt(r: CorridorRun, d: number): number | null {
  if (d < r.s[0] || d > r.s[r.s.length - 1]) return null;
  for (let i = 1; i < r.s.length; i++) if (d <= r.s[i]) return r.s[i] === r.s[i - 1] ? r.t[i - 1] : r.t[i - 1] + ((r.t[i] - r.t[i - 1]) * (d - r.s[i - 1])) / (r.s[i] - r.s[i - 1]);
  return null;
}

/** The window of `span` s (aligned on the scenario's start) whose cars take the longest, median, over the last `probe` m
 *  before the node: the diagram shows the worst slice, chosen by the data, never by hand. Null without a crossing. */
export function worstWindow(runs: CorridorRun[], nodeAt: number, start: number, span = 600, probe = 300): { t0: number; t1: number; medianS: number } | null {
  const bins = new Map<number, number[]>();
  for (const r of runs) {
    const a = runTimeAt(r, nodeAt - probe), b = runTimeAt(r, nodeAt);
    if (a === null || b === null) continue;
    const k = Math.floor((b - start) / span);
    (bins.get(k) ?? bins.set(k, []).get(k)!).push(b - a);
  }
  let best: { t0: number; t1: number; medianS: number } | null = null;
  for (const [k, v] of [...bins.entries()].sort((p, q) => p[0] - q[0])) {
    const m = [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)];
    if (!best || m > best.medianS) best = { t0: start + k * span, t1: start + (k + 1) * span, medianS: m };
  }
  return best;
}

export interface NodeMarey {
  diagram: MareyDiagram;
  /** one color per line and leg (the load ramp on the leg's own index: free speed over the leg's speed) */
  legColors: string[][];
  /** the node's guide, 0..1 up; the window of the cars shown (they reach the node in it) */
  nodeY: number; t0: number; t1: number; cars: number;
  /** metres shown before and after the node */
  before: number; after: number;
}

/** The node's Marey diagram: the cars that reach the node within the window, crossing stations every `step` m from
 *  `before` m upstream to `after` m downstream, through core/marey.ts. `freeKmh` null = gray lines. */
export function nodeMarey(runs: CorridorRun[], nodeAt: number, win: { t0: number; t1: number }, freeKmh: number | null, before = 600, after = 150, step = 20): NodeMarey | null {
  const lo = Math.max(0, nodeAt - before);
  const hi = nodeAt + after;
  const stops: MareyStop[] = [];
  for (let d = lo; d <= hi + 1e-6; d += step) stops.push({ id: `s${Math.round(d)}`, name: '', distM: d });
  const picked = runs.filter((r) => { const b = runTimeAt(r, nodeAt); return b !== null && b >= win.t0 && b < win.t1; });
  const trips: MareyTrip[] = picked.map((r) => ({ id: r.id, times: stops.map((st) => { const t = runTimeAt(r, st.distM); return { stopId: st.id, arrival: t, departure: t }; }).filter((x) => x.arrival !== null) }));
  const diagram = mareyDiagram(stops, trips);
  if (!diagram) return null;
  const legColors = diagram.lines.map((ln) => ln.points.slice(1).map((q, i) => {
    const p = ln.points[i];
    const dt = (q.x - p.x) * (diagram.t1 - diagram.t0), dd = (q.y - p.y) * (diagram.d1 - diagram.d0);
    if (freeKmh === null || !(dd > 0)) return LOAD_UNKNOWN;
    return loadColor(dt > 0 ? freeKmh / ((dd / dt) * 3.6) : Infinity);
  }));
  const nodeY = diagram.d1 > diagram.d0 ? (nodeAt - diagram.d0) / (diagram.d1 - diagram.d0) : 0;
  return { diagram, legColors, nodeY, t0: win.t0, t1: win.t1, cars: diagram.lines.length, before: Math.round(nodeAt - diagram.d0), after: Math.round(diagram.d1 - nodeAt) };
}

/** The diagram's title, its line of what it shows and how to read it, and its text alternative. */
export function mareyWords(m: NodeMarey, street: string, cross: string, lang: Lang): { title: string; dek: string; alt: string } {
  const win = `${clockText(m.t0)}-${clockText(m.t1)}`;
  const n = lang === 'ro' ? roThousands(new Intl.NumberFormat('ro-RO', { useGrouping: 'always' as never }).format(m.cars)) : new Intl.NumberFormat('en-US').format(m.cars);
  if (lang === 'ro') return {
    title: `${street.toLocaleUpperCase('ro-RO')} SPRE ${cross.toLocaleUpperCase('ro-RO')} · ${win}`,
    dek: 'Fiecare linie e o mașină. Linie culcată = stă la coadă.\nScenariu SUMO, nu măsurătoare.',
    alt: `Diagrama Marey, scenariu SUMO, nu măsurătoare: ${n} mașini simulate care ajung la ${cross} între ${clockText(m.t0)} și ${clockText(m.t1)}, pe ultimii ${m.before} m de ${street}.`,
  };
  return {
    title: `${street.toUpperCase()} TO ${cross.toUpperCase()} · ${win}`,
    dek: 'Each line is a car. Flat = standing in the queue.\nSUMO scenario, not measured.',
    alt: `Marey diagram, SUMO scenario, not measured: ${n} simulated cars reaching ${cross} between ${clockText(m.t0)} and ${clockText(m.t1)}, over the last ${m.before} m of ${street}.`,
  };
}
