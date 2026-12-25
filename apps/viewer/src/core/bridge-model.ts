// A parametric bridge by type, from its OSM line and a few numbers. Prior art: OSM2World's BridgeModule (piers from
// bridge:support, else spaced along the line, a thin deck underside, no railing), Streets GL and blosm (the line with
// a road profile), CityEngine (CGA rules per bridge written by hand). The STANDARD part is OSM's: the line, `layer`,
// `bridge:structure`, `width`, `lanes`. The type, the spans, the deck's thickness, the railing and the lamps are a
// sheet per bridge (core/bridges-cluj.ts, each value with its tier: measured in OSM / from a photo / heuristic) or the
// heuristic below. The model is boxes only (one InstancedMesh draws them all, three/bridges-layer.ts): a box per deck
// segment, wall piers across the deck where the spans meet, abutments at the ends, a railing (posts and rails) or a
// solid parapet, arch ribs under or over the deck, truss members (core/bridges.ts trussMembers), lamp posts. Three
// detail levels (LOD) by zoom. Pure and deterministic; tested (core/bridge-model.test.ts).
import { along } from './drape';
import { trussMembers, type BridgeKind, type P3 } from './bridges';

export type BridgeType = 'beam' | 'deck-arch' | 'through-arch' | 'truss' | 'footbridge';
/** Where a value comes from: measured in OSM, read from a photo (level C), or the heuristic of this file. */
export type Tier = 'osm' | 'foto' | 'euristic';
export const TIER_KEYS = ['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps', 'sidewalks', 'width'] as const;
export type TierKey = typeof TIER_KEYS[number];
export type Part = 'deck' | 'concrete' | 'steel' | 'rail' | 'lamp';

export interface BridgeParams {
  type: BridgeType;
  /** Deck width (m), number of spans (piers = spans - 1), deck thickness (m). */
  width: number; spans: number; deckDepth: number;
  /** `railing`: posts and rails; `lattice`: a steel lattice railing; `solid`: a concrete parapet. */
  parapet: 'railing' | 'lattice' | 'solid'; railHeight: number;
  /** Lamp posts every `lampSpacing` m (0: none). */
  lampSpacing: number;
  /** Arch rise (m) for the arch types, truss height (m), camber of a footbridge deck at mid-span (m). */
  archRise?: number; trussHeight?: number; camber?: number;
  /** A truss with a level top chord (Bailey panels, a pony truss) and without the struts across its top (a pony truss). */
  trussFlat?: boolean; trussStruts?: boolean;
  /** The hangers of an arch over the deck: vertical, or a zigzag / network of diagonals. */
  hangers?: 'vertical' | 'diagonal';
  /** A bridge of its own beside a road bridge (an old bridge kept for walking): never taken in as the road's sidewalk. */
  standalone?: boolean;
  colors: Record<Part, string>;
  /** Pier shape: a wall across the deck, two columns, one column (default: columns under a footbridge, else a wall). */
  pierShape?: 'wall' | 'columns' | 'column';
  /** Raised sidewalks along the deck's edges (0, 1 on the left, 2), `sidewalkWidth` m each. */
  sidewalks?: number; sidewalkWidth?: number;
  /** Each attribute's tier. */
  tier: Record<TierKey, Tier>;
}

/** What the heuristic reads: the line's kind and length and the OSM tags the bridges file carries. */
export interface BridgeFacts { kind: BridgeKind; length: number; lanes?: string | number | null; tracks?: string | number | null; width?: string | number | null }

const num = (v: unknown): number | null => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) && n > 0 ? n : null; };
export const CONCRETE = '#a9a59c', STEEL = '#59616b', RAIL = '#3d4247', LAMP = '#34383d';

/** The heuristic sheet for a bridge OSM says little about. Width: OSM `width`, else lanes x 3.25 m plus two 2 m
 *  sidewalks (road), 3 m (path), 5 m a track (rail), 7 m (tram). Spans of about 35 m (a footbridge up to 60 m in one
 *  span). Deck thickness span / 20 (a footbridge span / 30). A railing on road and path decks, a solid parapet on rail
 *  decks; lamps every 25 m on road bridges longer than 30 m. */
export function heuristicParams(f: BridgeFacts): BridgeParams {
  const w = num(f.width);
  const lanes = num(f.lanes) ?? 2, tracks = num(f.tracks) ?? 1;
  const width = w ?? (f.kind === 'road' ? lanes * 3.25 + 4 : f.kind === 'path' ? 3 : f.kind === 'tram' ? 7 : 5 * tracks);
  const foot = f.kind === 'path';
  const spans = foot ? (f.length <= 60 ? 1 : Math.ceil(f.length / 40)) : (f.length <= 30 ? 1 : Math.min(12, Math.ceil(f.length / 35)));
  const span = f.length / spans;
  return {
    type: foot ? 'footbridge' : 'beam', width, spans,
    deckDepth: Math.max(foot ? 0.45 : 0.8, Math.min(3, span / (foot ? 30 : 20))),
    parapet: f.kind === 'rail' || f.kind === 'subway' ? 'solid' : 'railing', railHeight: f.kind === 'rail' ? 0.9 : 1.1,
    lampSpacing: f.kind === 'road' && f.length > 30 ? 25 : 0,
    colors: { deck: CONCRETE, concrete: CONCRETE, steel: STEEL, rail: RAIL, lamp: LAMP },
    sidewalks: f.kind === 'road' ? 2 : 0, sidewalkWidth: 2,
    tier: { type: 'euristic', spans: 'euristic', piers: 'euristic', deck: 'euristic', parapet: 'euristic', color: 'euristic', lamps: 'euristic', sidewalks: 'euristic', width: w ? 'osm' : 'euristic' },
  };
}

/** A box: centre, turn about z (yaw), slope along its length (pitch, rad, up positive), size (length, width, height). */
export interface Box { part: Part; c: P3; yaw: number; pitch: number; size: P3 }
/** A thin square member between two points, `t` m thick. */
export interface Beam { part: Part; a: P3; b: P3; t: number }
export interface BridgeParts { boxes: Box[]; beams: Beam[]; waiting: boolean }
/** By zoom: 0 (under 15): deck, piers, abutments, top rail, arches / truss; 1 (15-17): + pier caps, cornices, posts every 3 m, lamps, hangers;
 *  2: + posts every 1.5 m, a middle rail, spandrel columns. */
export type Lod = 0 | 1 | 2;
export const lodOfZoom = (zoom: number): Lod => (zoom >= 17 ? 2 : zoom >= 15 ? 1 : 0);

/** The line by distance: a point, its unit tangent and the deck's top there. */
export function lineSampler(pts: readonly (readonly [number, number])[], zs: readonly number[]) {
  const s = along(pts), L = s[s.length - 1];
  return {
    L,
    at(d: number): { x: number; y: number; z: number; tx: number; ty: number } {
      const dd = Math.min(L, Math.max(0, d));
      let i = 1;
      while (i < pts.length - 1 && s[i] < dd) i++;
      const seg = s[i] - s[i - 1], f = seg > 0 ? (dd - s[i - 1]) / seg : 0;
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay) || 1;
      return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, z: zs[i - 1] + (zs[i] - zs[i - 1]) * f, tx: (bx - ax) / l, ty: (by - ay) / l };
    },
    /** The distance along the line of the point on it nearest (x, y). */
    project(x: number, y: number): number {
      let best = Infinity, bd = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
        const e = (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2;
        if (e < best) { best = e; bd = s[i - 1] + t * Math.sqrt(l2); }
      }
      return bd;
    },
  };
}

/** The parts of one bridge. `pts` local metres, `zs` the deck's top at each vertex (the layer's profile), `ground` the
 *  terrain at a local point (null while its DEM tile is not in: that pier waits, `waiting` says so). */
export function bridgeParts(pts: readonly (readonly [number, number])[], zs0: readonly number[], ground: (x: number, y: number) => number | null, p: BridgeParams, lod: Lod): BridgeParts {
  const boxes: Box[] = [], beams: Beam[] = [];
  let waiting = false;
  const s0 = along(pts), L = s0[s0.length - 1];
  if (!(L > 1) || pts.length < 2) return { boxes, beams, waiting };
  // a footbridge's camber: a low arch in the deck itself
  const camber = p.camber ?? 0;
  const zs = zs0.map((z, i) => z + camber * 4 * (s0[i] / L) * (1 - s0[i] / L));
  const line = lineSampler(pts, zs);
  const w = p.width, dd = p.deckDepth, half = w / 2;
  const steelDeck = p.type === 'truss' || p.type === 'through-arch';
  // the deck, a box per segment, pitched by its slope; a cornice on both edges from LOD 1 (not on a steel deck)
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) continue;
    const za = zs[i - 1], zb = zs[i], zm = (za + zb) / 2, yaw = Math.atan2(by - ay, bx - ax), pitch = Math.atan2(zb - za, len), len3 = Math.hypot(len, zb - za) + 0.4;
    const cx = (ax + bx) / 2, cy = (ay + by) / 2, nx = -(by - ay) / len, ny = (bx - ax) / len;
    boxes.push({ part: 'deck', c: [cx, cy, zm - dd / 2], yaw, pitch, size: [len3, w, dd] });
    if (lod >= 1 && !steelDeck) for (const sd of [-1, 1]) boxes.push({ part: 'concrete', c: [cx + nx * sd * (half - 0.2), cy + ny * sd * (half - 0.2), zm - dd / 2 + 0.12], yaw, pitch, size: [len3, 0.45, dd + 0.25] });
    if (p.parapet === 'solid') for (const sd of [-1, 1]) boxes.push({ part: 'concrete', c: [cx + nx * sd * (half - 0.15), cy + ny * sd * (half - 0.15), zm + p.railHeight / 2], yaw, pitch, size: [len3, 0.3, p.railHeight] });
  }
  const off = (q: { x: number; y: number; tx: number; ty: number }, side: number, z: number): P3 => [q.x - q.ty * side, q.y + q.tx * side, z];
  // raised sidewalks along the edges (a kerb's height over the deck)
  const sw = p.sidewalkWidth ?? 2;
  if ((p.sidewalks ?? 0) > 0 && w > 2 * sw + 3) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
      if (len < 0.5) continue;
      const za = zs[i - 1], zb = zs[i], yaw = Math.atan2(by - ay, bx - ax), pitch = Math.atan2(zb - za, len), len3 = Math.hypot(len, zb - za) + 0.4;
      const nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (const sd of p.sidewalks === 1 ? [1] : [-1, 1]) {
        const o = sd * (half - sw / 2);
        boxes.push({ part: 'concrete', c: [(ax + bx) / 2 + nx * o, (ay + by) / 2 + ny * o, (za + zb) / 2 + 0.08], yaw, pitch, size: [len3, sw, 0.16] });
      }
    }
  }
  // the railing: a top rail on both edges, posts from LOD 1, a middle rail (or the lattice's diagonals) at LOD 2
  if (p.parapet !== 'solid') {
    const rh = p.railHeight, edge = half - 0.15;
    const step = lod === 2 ? 1.5 : 3, n = Math.max(1, Math.round(L / step));
    for (const sd of [-edge, edge]) {
      let prev = line.at(0);
      for (let k = 1; k <= n; k++) {
        const q = line.at((k / n) * L);
        beams.push({ part: 'rail', a: off(prev, sd, prev.z + rh), b: off(q, sd, q.z + rh), t: 0.09 });
        if (lod === 2) {
          if (p.parapet === 'lattice') beams.push({ part: 'rail', a: off(prev, sd, prev.z + 0.15), b: off(q, sd, q.z + rh - 0.1), t: 0.05 }, { part: 'rail', a: off(prev, sd, prev.z + rh - 0.1), b: off(q, sd, q.z + 0.15), t: 0.05 });
          else beams.push({ part: 'rail', a: off(prev, sd, prev.z + rh * 0.5), b: off(q, sd, q.z + rh * 0.5), t: 0.05 });
        }
        prev = q;
      }
      if (lod >= 1) for (let k = 0; k <= n; k++) { const q = line.at((k / n) * L); beams.push({ part: 'rail', a: off(q, sd, q.z), b: off(q, sd, q.z + rh), t: 0.07 }); }
    }
  }
  // piers where the spans meet: a wall across the deck (two columns under a footbridge), a cap from LOD 1
  const spans = Math.max(1, Math.round(p.spans)), span = L / spans;
  const archRise = (k0: number) => p.archRise ?? Math.min(span * (p.type === 'through-arch' ? 0.18 : 0.15), p.type === 'deck-arch' ? Math.max(1, k0) : 40);
  for (let k = 1; k < spans; k++) {
    const q = line.at(k * span), g = ground(q.x, q.y);
    if (g === null) { waiting = true; continue; }
    const top = q.z - dd, h = Math.max(0.5, top - g + 1), yaw = Math.atan2(q.ty, q.tx);
    const shape = p.pierShape ?? (p.type === 'footbridge' ? 'columns' : 'wall');
    if (shape === 'column') {
      boxes.push({ part: 'concrete', c: [q.x, q.y, top - h / 2], yaw, pitch: 0, size: [1.4, Math.min(3, w * 0.4), h] });
      if (lod >= 1) boxes.push({ part: 'concrete', c: [q.x, q.y, top - 0.4], yaw, pitch: 0, size: [2, w * 0.8, 0.8] });
    } else if (shape === 'columns') {
      for (const sd of [-w * 0.3, w * 0.3]) boxes.push({ part: 'concrete', c: off(q, sd, top - h / 2), yaw, pitch: 0, size: [0.7, 0.7, h] });
    } else {
      boxes.push({ part: 'concrete', c: [q.x, q.y, top - h / 2], yaw, pitch: 0, size: [Math.min(2.2, 1 + span / 40), w * 0.85, h] });
      if (lod >= 1) boxes.push({ part: 'concrete', c: [q.x, q.y, top - 0.4], yaw, pitch: 0, size: [2.6, w * 0.95, 0.8] });
    }
  }
  // the abutments: a block under each end, two metres into the bank
  for (const d of [0, L]) {
    const q = line.at(d), g = ground(q.x, q.y), top = q.z - dd, bottom = (g ?? top - 1) - 2, h = Math.max(1, top - bottom);
    boxes.push({ part: 'concrete', c: [q.x + q.tx * (d === 0 ? 1 : -1), q.y + q.ty * (d === 0 ? 1 : -1), top - h / 2], yaw: Math.atan2(q.ty, q.tx), pitch: 0, size: [3, w + 1, h] });
  }
  // arches: two ribs per span, under the deck (deck-arch, spandrel columns at LOD 2) or over it (through-arch, hangers
  // from LOD 1, a strut across the crown)
  if (p.type === 'deck-arch' || p.type === 'through-arch') {
    const SEG = 10, under = p.type === 'deck-arch';
    for (let k = 0; k < spans; k++) {
      const d0 = k * span, q0 = line.at(d0), g0 = ground(q0.x, q0.y);
      const rise = archRise(under ? (q0.z - dd - (g0 ?? q0.z - dd - 3)) * 0.8 : 0);
      const zAt = (t: number) => { const q = line.at(d0 + t * span); return under ? q.z - dd - rise + rise * 4 * t * (1 - t) : q.z + rise * 4 * t * (1 - t); };
      for (const sd of under ? [-w * 0.32, w * 0.32] : [-half + 0.3, half - 0.3]) {
        for (let i = 0; i < SEG; i++) {
          const a = line.at(d0 + (i / SEG) * span), b = line.at(d0 + ((i + 1) / SEG) * span);
          beams.push({ part: under ? 'concrete' : 'steel', a: off(a, sd, zAt(i / SEG)), b: off(b, sd, zAt((i + 1) / SEG)), t: under ? 0.9 : 0.7 });
        }
        const step = under ? 2 : 1;
        if (!under && p.hangers === 'diagonal' && lod >= 1) {
          // a zigzag between the deck and the arch, eight panels
          for (let i = 0; i < 8; i++) {
            const t0 = i / 8, t1 = (i + 1) / 8, q0 = line.at(d0 + t0 * span), q1 = line.at(d0 + t1 * span);
            const up = i % 2 === 0;
            beams.push({ part: 'steel', a: off(q0, sd, up ? q0.z : zAt(t0)), b: off(q1, sd, up ? zAt(t1) : q1.z), t: 0.25 });
          }
        } else if (lod >= step) for (let i = 1; i < 8; i++) {
          const t = i / 8, q = line.at(d0 + t * span), za = zAt(t), zd = under ? q.z - dd : q.z;
          if (Math.abs(za - zd) > 0.4) beams.push({ part: under ? 'concrete' : 'steel', a: off(q, sd, Math.min(za, zd)), b: off(q, sd, Math.max(za, zd)), t: under ? 0.45 : 0.12 });
        }
      }
      if (!under && rise > 4.5) { const q = line.at(d0 + span / 2); beams.push({ part: 'steel', a: off(q, -half + 0.3, q.z + rise), b: off(q, half - 0.3, q.z + rise), t: 0.4 }); }
    }
  }
  // a truss on each span (core/bridges.ts trussMembers), each member at the deck's height where it stands
  if (p.type === 'truss') {
    const h = p.trussHeight ?? Math.max(3, Math.min(12, span / 8));
    for (let k = 0; k < spans; k++) {
      const sub: [number, number][] = [];
      for (let i = 0; i <= 8; i++) { const q = line.at(k * span + (i / 8) * span); sub.push([q.x, q.y]); }
      for (const m of trussMembers(sub, w - 0.4, h, Math.max(2.5, Math.min(9, span / 8)), 60, { flat: p.trussFlat, struts: p.trussStruts })) {
        const za = line.at(line.project(m.a[0], m.a[1])).z, zb = line.at(line.project(m.b[0], m.b[1])).z;
        beams.push({ part: 'steel', a: [m.a[0], m.a[1], za + m.a[2]], b: [m.b[0], m.b[1], zb + m.b[2]], t: 0.4 });
      }
    }
  }
  // lamp posts from LOD 1: a pole, an arm over the deck, the head; alternating sides (both on a wide deck)
  if (lod >= 1 && p.lampSpacing > 0) {
    const both = w > 14;
    for (let d = p.lampSpacing / 2, k = 0; d < L; d += p.lampSpacing, k++) {
      const q = line.at(d);
      for (const sd of both ? [-1, 1] : [k % 2 ? 1 : -1]) {
        const e = sd * (half - 0.4), top = q.z + 8;
        beams.push({ part: 'lamp', a: off(q, e, q.z), b: off(q, e, top), t: 0.18 }, { part: 'lamp', a: off(q, e, top), b: off(q, e - sd * 1.6, top), t: 0.1 }, { part: 'lamp', a: off(q, e - sd * 1.3, top - 0.15), b: off(q, e - sd * 1.9, top - 0.15), t: 0.3 });
      }
    }
  }
  return { boxes, beams, waiting };
}

/** The path and tram ways OSM maps beside a road bridge (its sidewalks, cycle tracks, tram tracks as their own ways)
 *  are the same bridge: they are taken in by the nearest road bridge running along them, which widens to cover them.
 *  A companion: a path or tram way, its ends and middle within the road's half width + 5 m of the road's line, parallel
 *  (cos > 0.9), not marked standalone. Returns per item whether it is taken in and the width each road ends with. */
export function absorbCompanions(items: readonly { pts: readonly (readonly [number, number])[]; kind: BridgeKind; width: number; standalone?: boolean }[]): { absorbed: boolean[]; width: number[] } {
  const absorbed = items.map(() => false), width = items.map((it) => it.width);
  const dirOf = (pts: readonly (readonly [number, number])[]) => { const a = pts[0], b = pts[pts.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const distTo = (pts: readonly (readonly [number, number])[], x: number, y: number) => {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
    }
    return best;
  };
  items.forEach((c, ci) => {
    if (c.standalone || !(c.kind === 'path' || c.kind === 'tram') || c.pts.length < 2) return;
    const [cx, cy] = dirOf(c.pts), mid = c.pts[Math.floor(c.pts.length / 2)], probes = [c.pts[0], mid, c.pts[c.pts.length - 1]];
    let bestRoad = -1, bestD = Infinity;
    items.forEach((r, ri) => {
      if (ri === ci || r.kind !== 'road' || r.standalone || r.pts.length < 2) return;
      const [rx, ry] = dirOf(r.pts);
      if (Math.abs(cx * rx + cy * ry) < 0.9) return;
      const d = Math.max(...probes.map(([x, y]) => distTo(r.pts, x, y)));
      if (d <= r.width / 2 + 5 && d < bestD) { bestD = d; bestRoad = ri; }
    });
    if (bestRoad < 0) return;
    absorbed[ci] = true;
    width[bestRoad] = Math.max(width[bestRoad], 2 * (bestD + c.width / 2));
  });
  return { absorbed, width };
}
