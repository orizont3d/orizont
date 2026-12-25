// The crows' flock over the city. Deterministic: seeded (mulberry32) and stepped at a fixed 1/30 s on the export
// clock, so a frame is a function of its time and two renders give the same clip; a jump back in time starts again
// from the seed. Where GBIF has rook / jackdaw records (Corvus frugilegus, Coloeus (Corvus) monedula in a hex's top
// five species, species-hex-a / species-hex) the flock is drawn to those places in turn, heaviest first; with none it
// roams the centre and the note says "decorative" (null over wrong). The birds, their number and their motion are
// illustrative, never a count; said in the note.
import type { Lang } from './types';

export interface CrowsLook {
  enabled: boolean;
  /** Birds (CPU v1: a few hundred). */
  count: number;
  seed: number;
  /** Cruise and top speed (m/s). */
  speed: number; maxSpeed: number;
  /** The band they fly in, metres over the ground at the flock's home. */
  minHeight: number; maxHeight: number;
  /** How far from home (or from the anchor of the moment) they may roam before turning back (m). */
  radius: number;
  /** Neighbourhood and personal space (m). */
  perception: number; spacing: number;
  /** The three rules' weights and the pull towards the anchor. */
  separation: number; alignment: number; cohesion: number; pull: number;
  /** Seconds the flock spends over each anchor before moving to the next. */
  leg: number;
  /** Only the anchors within this distance of home are visited (m): a flock does not cross the city in one leg. */
  reach: number;
  /** The cursor as a predator (live only: never in an export, never with reduced motion), its reach (m). */
  predator: boolean; predatorRadius: number;
  /** The bird's wingspan as drawn (m; real rooks ~0.9 m, drawn larger to read from above), its colour, wing beats/s. */
  size: number; color: string; flapHz: number;
  /** Where the anchors come from: 'gbif-a' (species-hex-a, the commercial-safe level), 'gbif-b' (species-hex), 'none'. */
  anchors: 'gbif-a' | 'gbif-b' | 'none';
  minZoom: number;
}

export const CROWS: CrowsLook = { enabled: false, count: 320, seed: 16, speed: 11, maxSpeed: 17, minHeight: 45, maxHeight: 150, radius: 700, perception: 28, spacing: 9,
  separation: 1.6, alignment: 1, cohesion: 0.8, pull: 0.5, leg: 25, reach: 1500, predator: true, predatorRadius: 110, size: 4, color: '#14161b', flapHz: 3.2, anchors: 'gbif-a', minZoom: 12.5 };

export function crowsLook(theme?: { fx?: unknown }): CrowsLook {
  const over = (theme?.fx as Record<string, unknown> | undefined)?.crows;
  return over && typeof over === 'object' && !Array.isArray(over) ? { ...CROWS, ...(over as Partial<CrowsLook>) } : { ...CROWS };
}

/** mulberry32: a small seeded generator, the same numbers for the same seed everywhere. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A place the flock is drawn to (local metres) and its weight (records of the two species). */
export interface Anchor { x: number; y: number; w: number }

const CROW_NAMES = /(Corvus frugilegus|Coloeus monedula|Corvus monedula) \((\d+)\)/g;
/** The rook and jackdaw records in a hex's `top` ("Corvus frugilegus (19); Culex pipiens (13); ..."). */
export function crowRecords(top: unknown): number {
  if (typeof top !== 'string') return 0;
  let n = 0;
  for (const m of top.matchAll(CROW_NAMES)) n += Number(m[2]);
  return n;
}

type Ring = [number, number][];
interface HexFeature { geometry?: { type: string; coordinates: unknown } | null; properties?: Record<string, unknown> | null }
/** The anchors from the species hexes: the centroid (vertex mean) of each hex with records, heaviest first. */
export function crowAnchors(features: HexFeature[], toLocal: (lng: number, lat: number) => [number, number]): Anchor[] {
  const out: Anchor[] = [];
  for (const f of features) {
    const w = crowRecords(f.properties?.top);
    if (!w || f.geometry?.type !== 'Polygon') continue;
    const ring = (f.geometry.coordinates as Ring[])[0];
    if (!ring?.length) continue;
    const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
    const lng = pts.reduce((a, p) => a + p[0], 0) / pts.length, lat = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const [x, y] = toLocal(lng, lat);
    out.push({ x, y, w });
  }
  return out.sort((a, b) => b.w - a.w || a.x - b.x);
}

/** The anchors within `reach` m of home (0, 0), heaviest first. */
export const nearAnchors = (anchors: Anchor[], reach: number) => anchors.filter((a) => Math.hypot(a.x, a.y) <= reach);

/** The anchor of the moment: the anchors in turn, `leg` seconds each, heaviest first; home (0, 0) with none. */
export function anchorAt(anchors: Anchor[], seconds: number, leg: number): [number, number] {
  if (!anchors.length) return [0, 0];
  const a = anchors[Math.floor(Math.max(0, seconds) / Math.max(1, leg)) % anchors.length];
  return [a.x, a.y];
}

export interface Flock { n: number; pos: Float32Array; vel: Float32Array; t: number; steps: number }
export const STEP = 1 / 30;

/** The flock at time 0: a loose ball round the first anchor (or home), headings from the seed. */
export function createFlock(look: Pick<CrowsLook, 'count' | 'seed' | 'speed' | 'minHeight' | 'maxHeight'>, anchors: Anchor[]): Flock {
  const r = mulberry32(look.seed), n = Math.max(0, Math.floor(look.count));
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const [ax, ay] = anchorAt(anchors, 0, 1);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 120, h = r() * Math.PI * 2;
    pos[i * 3] = ax + Math.cos(a) * d; pos[i * 3 + 1] = ay + Math.sin(a) * d;
    pos[i * 3 + 2] = look.minHeight + r() * (look.maxHeight - look.minHeight);
    vel[i * 3] = Math.cos(h) * look.speed; vel[i * 3 + 1] = Math.sin(h) * look.speed; vel[i * 3 + 2] = (r() - 0.5) * 2;
  }
  return { n, pos, vel, t: 0, steps: 0 };
}

/** One fixed step: the three rules among neighbours (a uniform grid, cells of `perception`), the pull to the anchor
 *  of the moment, the walls of the height band and of the roaming radius, the predator; speed kept between 0.6 x
 *  cruise and the top speed. Pure in its inputs: the same flock, anchors and predator give the same next flock. */
export function stepFlock(f: Flock, look: CrowsLook, anchors: Anchor[], predator: [number, number] | null = null): Flock {
  const { n, pos, vel } = f, dt = STEP, P = look.perception, P2 = P * P, S2 = look.spacing * look.spacing;
  const cells = new Map<number, number[]>();
  const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(pos[i * 3] / P), Math.floor(pos[i * 3 + 1] / P));
    const c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]);
  }
  const [ax, ay] = anchorAt(anchors, f.t, look.leg);
  const midH = (look.minHeight + look.maxHeight) / 2;
  const nv = new Float32Array(vel);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let sx = 0, sy = 0, sz = 0, axs = 0, ays = 0, azs = 0, cxs = 0, cys = 0, czs = 0, cnt = 0;
    const gx = Math.floor(x / P), gy = Math.floor(y / P);
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const c = cells.get(key(gx + ox, gy + oy)); if (!c) continue;
      for (const j of c) {
        if (j === i) continue;
        const dx = pos[j * 3] - x, dy = pos[j * 3 + 1] - y, dz = pos[j * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > P2) continue;
        cnt++;
        axs += vel[j * 3]; ays += vel[j * 3 + 1]; azs += vel[j * 3 + 2];
        cxs += dx; cys += dy; czs += dz;
        if (d2 < S2 && d2 > 1e-6) { const k = 1 / d2; sx -= dx * k; sy -= dy * k; sz -= dz * k; }
      }
    }
    let fx = 0, fy = 0, fz = 0;
    if (cnt) {
      fx += look.separation * sx * 40 + look.alignment * (axs / cnt - vel[i * 3]) * 0.6 + look.cohesion * (cxs / cnt) * 0.08;
      fy += look.separation * sy * 40 + look.alignment * (ays / cnt - vel[i * 3 + 1]) * 0.6 + look.cohesion * (cys / cnt) * 0.08;
      fz += look.separation * sz * 40 + look.alignment * (azs / cnt - vel[i * 3 + 2]) * 0.6 + look.cohesion * (czs / cnt) * 0.08;
    }
    // The anchor: a pull growing with the distance, strong past the roaming radius.
    const tx = ax - x, ty = ay - y, td = Math.hypot(tx, ty);
    if (td > 1e-3) { const k = look.pull * (td > look.radius ? 3 : td / look.radius); fx += (tx / td) * k * 2; fy += (ty / td) * k * 2; }
    // The height band: soft walls, a faint drift to its middle.
    if (z < look.minHeight) fz += (look.minHeight - z) * 0.5; else if (z > look.maxHeight) fz -= (z - look.maxHeight) * 0.5;
    fz += (midH - z) * 0.004;
    if (predator) {
      const px = x - predator[0], py = y - predator[1], pd = Math.hypot(px, py);
      if (pd < look.predatorRadius && pd > 1e-3) { const k = (1 - pd / look.predatorRadius) * 30; fx += (px / pd) * k; fy += (py / pd) * k; fz += k * 0.3; }
    }
    let vx = vel[i * 3] + fx * dt, vy = vel[i * 3 + 1] + fy * dt, vz = (vel[i * 3 + 2] + fz * dt) * 0.98;
    const sp = Math.hypot(vx, vy, vz), lo = look.speed * 0.6;
    if (sp > look.maxSpeed) { const k = look.maxSpeed / sp; vx *= k; vy *= k; vz *= k; } else if (sp < lo && sp > 1e-6) { const k = lo / sp; vx *= k; vy *= k; vz *= k; }
    nv[i * 3] = vx; nv[i * 3 + 1] = vy; nv[i * 3 + 2] = vz;
  }
  const np = new Float32Array(pos);
  for (let i = 0; i < n * 3; i++) np[i] += nv[i] * dt;
  return { n, pos: np, vel: nv, t: f.t + dt, steps: f.steps + 1 };
}

/** The flock at `seconds`, from `from` when it is not later (incremental), else from the seed: the same answer either
 *  way. The predator is used only on steps taken in this call (live); pass null in an export. */
export function flockAt(look: CrowsLook, anchors: Anchor[], seconds: number, from?: Flock | null, predator: [number, number] | null = null): Flock {
  const target = Math.max(0, Math.floor(seconds / STEP + 1e-6));
  let f = from && from.steps <= target && from.n === Math.floor(look.count) ? from : createFlock(look, anchors);
  // A long jump (a seek in an export) is still exact, at a cost: capped at ten minutes of flight.
  const end = Math.min(target, f.steps + 18000);
  while (f.steps < end) f = stepFlock(f, look, anchors, predator);
  return f;
}

/** What the flock is and is not (the panel, the clip's credit line). */
export function crowsNote(lang: Lang, anchors: Anchor[]): string {
  const ro = lang === 'ro';
  if (!anchors.length) return ro ? 'Stolul e decorativ: nicio observație GBIF de cioară de semănătură sau stâncuță aici.' : 'The flock is decorative: no GBIF rook or jackdaw records here.';
  const n = anchors.reduce((a, x) => a + x.w, 0);
  return ro
    ? `Stol ilustrativ: păsările și zborul lor nu sunt o numărătoare. Se adună peste ${anchors.length} hexagoane cu ${n} observații GBIF de cioară de semănătură și stâncuță (în primele 5 specii ale hexagonului, orice anotimp).`
    : `An illustrative flock: the birds and their flight are not a count. It gathers over ${anchors.length} hexes with ${n} GBIF rook and jackdaw records (among the hex's top 5 species, any season).`;
}
