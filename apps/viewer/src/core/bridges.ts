// Bridges with volume: the deck raised over the ground at the bridge's ends by a height per kind and OSM level,
// simple piers at a fixed spacing under it, rails on a rail deck. The line, kind and level are OSM's; the heights,
// widths and piers are a generic drawing (OSM rarely says them), said so in the layer's note.
export type BridgeKind = 'rail' | 'subway' | 'tram' | 'road' | 'path';
// `parapets` adds a low wall
// (`parapetHeight` m) along both edges of every road, path and tram deck; a generic drawing too (OSM has no parapets).
// `truss` draws steel truss girders with an arched top chord over the long road and rail
// decks (`trussFrom` metres and more; with `trussNamed` only the ways OSM names as a bridge, so an elevated road is
// left alone). A generic drawing: OSM does not say what a bridge is made of.
export interface BridgesLook {
  /** Off at every detail level (core/detail-level.ts). */
  never?: boolean; enabled: boolean; color: string; pierSpacing: number; levelHeight: number; parapets: boolean; parapetHeight: number; truss?: boolean; trussFrom?: number; trussNamed?: boolean; trussHeight?: number; trussColor?: string }
export const BRIDGES: BridgesLook = { enabled: false, color: '', pierSpacing: 30, levelHeight: 6, parapets: false, parapetHeight: 1.1, truss: false, trussFrom: 120, trussNamed: true, trussHeight: 9, trussColor: '#4d5560', never: false };
/** The parapets' thickness (m) and the decks that carry one (a rail deck has its rails instead). */
export const PARAPET = 0.3;
export const hasParapet = (kind: BridgeKind) => kind === 'road' || kind === 'path' || kind === 'tram';

export const BRIDGE_KIND: Record<BridgeKind, { width: number; lift: number; viaductLift: number }> = {
  rail: { width: 6, lift: 1.5, viaductLift: 8 },
  subway: { width: 8, lift: 1.5, viaductLift: 9 },
  tram: { width: 6, lift: 1.5, viaductLift: 6 },
  road: { width: 10, lift: 1.5, viaductLift: 7 },
  path: { width: 4, lift: 1.2, viaductLift: 6 },
};

/** The deck's height over the mean ground at the ends. */
export function deckLift(kind: BridgeKind, level: number, structure: string | null | undefined, levelHeight: number): number {
  const k = BRIDGE_KIND[kind];
  return (structure === 'viaduct' ? k.viaductLift : k.lift) + Math.max(0, level - 1) * levelHeight;
}

/** Points every `spacing` metres along a line (local metres), the ends left out (abutments, not piers). */
export function piersAlong(pts: [number, number][], spacing: number): [number, number][] {
  const out: [number, number][] = [];
  let next = spacing;
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const seg = Math.hypot(bx - ax, by - ay);
    while (next <= walked + seg) {
      const k = (next - walked) / seg;
      out.push([ax + (bx - ax) * k, ay + (by - ay) * k]);
      next += spacing;
    }
    walked += seg;
  }
  // No pier closer than half a spacing to the far end.
  return out.filter((p) => Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > spacing / 2);
}

/** The length of a line in local metres. */
export const lineLength = (pts: [number, number][]): number => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
/** A name that says "bridge" in the languages of our places (Pod, Podul, Bridge, Brücke, Pont, Ponte, Puente, híd). */
export const namedBridge = (name: string | null | undefined): boolean => !!name && /(^|[\s-])(pod(ul)?|bridge|br[uü]cke|pont[e]?|puente|h[ií]d)([\s,-]|$)/i.test(name);
/** Whether a bridge line carries the truss: the look asks, a road or rail deck, long enough, and (with trussNamed)
 *  named as a bridge in the data. */
export function trussOn(l: { kind: BridgeKind; name?: string | null }, length: number, look: BridgesLook): boolean {
  if (!look.truss || !(l.kind === 'road' || l.kind === 'rail')) return false;
  if (!(length >= (look.trussFrom ?? 120))) return false;
  return look.trussNamed === false || namedBridge(l.name);
}

export type P3 = [number, number, number];
/** The members of a truss over a deck, as segments in local metres, z above the deck: on each side a bottom chord,
 *  a top chord arched over the span (0.35 of `rise` near the ends, the whole at mid-span), posts, diagonals that lean
 *  to mid-span, and a strut across the top at every panel point. Panels of about `panel` metres, at most `maxPanels`
 *  (longer panels on a very long bridge). Deterministic. */
export function trussMembers(pts: [number, number][], width: number, rise: number, panel = 9, maxPanels = 60, shape: { flat?: boolean; struts?: boolean } = {}): { a: P3; b: P3 }[] {
  const len = lineLength(pts), out: { a: P3; b: P3 }[] = [];
  if (!(len > 2 * panel) || !(rise > 0)) return out;
  const n = Math.min(maxPanels, Math.max(4, Math.round(len / panel)));
  // the panel points along the line, with the line's left normal there
  const nodes: { x: number; y: number; nx: number; ny: number }[] = [];
  let seg = 1, walked = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * len;
    while (seg < pts.length - 1 && walked + Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]) < s) { walked += Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]); seg++; }
    const [ax, ay] = pts[seg - 1], [bx, by] = pts[seg], l = Math.hypot(bx - ax, by - ay) || 1, f = Math.min(1, Math.max(0, (s - walked) / l));
    nodes.push({ x: ax + (bx - ax) * f, y: ay + (by - ay) * f, nx: -(by - ay) / l, ny: (bx - ax) / l });
  }
  // (?f=poduri: `shape.flat` keeps the top chord level, a Bailey panel or a pony truss; default as before)
  const top = (k: number) => (k === 0 || k === n ? 0 : shape.flat ? rise : rise * (0.35 + 0.65 * 4 * (k / n) * (1 - k / n)));
  const at = (k: number, side: number, z: number): P3 => [nodes[k].x + nodes[k].nx * side, nodes[k].y + nodes[k].ny * side, z];
  for (const side of [-width / 2, width / 2]) {
    for (let k = 0; k < n; k++) {
      out.push({ a: at(k, side, 0), b: at(k + 1, side, 0) });                     // the bottom chord
      out.push({ a: at(k, side, top(k)), b: at(k + 1, side, top(k + 1)) });       // the top chord (the end posts lean)
      if (k > 0) out.push({ a: at(k, side, 0), b: at(k, side, top(k)) });         // a post
      if (k > 0 && k < n - 1) out.push(k < n / 2 ? { a: at(k, side, top(k)), b: at(k + 1, side, 0) } : { a: at(k, side, 0), b: at(k + 1, side, top(k + 1)) }); // a diagonal
    }
  }
  if (shape.struts !== false) for (let k = 1; k < n; k++) out.push({ a: at(k, -width / 2, top(k)), b: at(k, width / 2, top(k)) }); // the struts across (none over a pony truss)
  return out;
}
