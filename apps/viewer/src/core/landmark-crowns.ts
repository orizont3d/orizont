// A decorative crown or spire on a few landmarks, over the footprint and the height
// the data has. A small registry by the building's id in our tiles (found by reading the tiles at the landmark's
// place), with the name and the position as a second key for when an id changes with a new release of the source.
// The crown is DECORATIVE: its shape is drawn after the building's well-known outline, sized from the footprint's own
// frame, not surveyed; the sources line says so. Rules:
// - nothing is drawn unless the building is found in the data (its id, or its name within 150 m of the position);
// - where the data already carries the building's own shape (OSM building parts, `parts` = 1, or a drawn roof), the
//   data wins and no crown is added (Manhattan's Chrysler, Empire State and One World Trade have their parts);
// - no code or asset of any other project is used; the primitives below are ours. Pure; no Three.js here.
import { drawnRoof } from './building-look';

export type CrownKind = 'chrysler' | 'empire' | 'wtc' | 'rock30' | 'st-michael' | 'orthodox' | 'theatre';
export interface LandmarkCrown { place: string; id: string; crown: CrownKind; name: { en: string; ro: string }; /** the name as the data may spell it */ match: RegExp; at: [number, number] }

export const LANDMARK_CROWNS: readonly LandmarkCrown[] = [
  { place: 'manhattan', id: 'bin/1036156', crown: 'chrysler', name: { en: 'Chrysler Building', ro: 'Chrysler Building' }, match: /chrysler building/i, at: [-73.97535, 40.75161] },
  { place: 'manhattan', id: 'bin/1015862', crown: 'empire', name: { en: 'Empire State Building', ro: 'Empire State Building' }, match: /empire state building/i, at: [-73.98566, 40.74844] },
  { place: 'manhattan', id: 'bin/1088469', crown: 'wtc', name: { en: 'One World Trade Center', ro: 'One World Trade Center' }, match: /one world trade/i, at: [-74.01338, 40.713] },
  { place: 'manhattan', id: 'bin/1076262', crown: 'rock30', name: { en: '30 Rockefeller Plaza', ro: '30 Rockefeller Plaza' }, match: /30 rockefeller|comcast building/i, at: [-73.97932, 40.75893] },
  { place: 'cluj-napoca', id: 'ov/2e0f42c1-603b-4666-8dc0-439e857ca9a7', crown: 'st-michael', name: { en: 'St Michael\'s Church', ro: 'Biserica Sfântul Mihail' }, match: /sf[aâ]ntul mihail/i, at: [23.58948, 46.76984] },
  { place: 'cluj-napoca', id: 'ov/359317e0-75d1-452d-bbe5-b66e428b86b6', crown: 'orthodox', name: { en: 'Orthodox Cathedral', ro: 'Catedrala Ortodoxă' }, match: /catedrala ortodox[aă].*adormirea/i, at: [23.5963, 46.77196] },
  { place: 'cluj-napoca', id: 'ov/3d2f83fd-6f2a-42a1-80b0-729c96fe0929', crown: 'theatre', name: { en: 'National Theatre', ro: 'Teatrul Național' }, match: /teatrul na[tț]ional/i, at: [23.5972, 46.77029] },
];

const metresBetween = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540);

/** The registry's entry for a building of the data, or null: by its id; else by its name within 150 m of the entry's
 *  position (`at` is any point of the footprint, lng / lat). Null where the data has the building's own shape (parts,
 *  a drawn roof): the data wins. */
export function crownFor(p: Record<string, unknown>, at: [number, number] | null): LandmarkCrown | null {
  if (p.parts === 1 || drawnRoof(p.roof)) return null;
  const id = typeof p.id === 'string' ? p.id : null, name = typeof p.name === 'string' ? p.name : null;
  for (const l of LANDMARK_CROWNS) {
    if (id !== null && id === l.id) return l;
    if (name !== null && at && l.match.test(name) && metresBetween(at, l.at) <= 150) return l;
  }
  return null;
}

export interface Tris { pos: number[]; nrm: number[] }
/** One part of a crown: its triangles (x, y in the layer's metres, dz above the roof) and its colour ('' = the
 *  building's own wall). */
export interface CrownPart { tris: Tris; colour: string }
type V3 = [number, number, number];

const tri = (out: Tris, a: V3, b: V3, c: V3) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
  if (l < 1e-9) return; // a degenerate triangle (the apex of a cone)
  for (const q of [a, b, c]) { out.pos.push(q[0], q[1], q[2]); out.nrm.push(nx / l, ny / l, nz / l); }
};

/** A ring of `n` points round (cx, cy): half sizes rx, ry along the frame's axes turned by `angle`, `phase` a turn of
 *  the ring in its own plane (radians). n = 4 with phase pi / 4 is the rectangle of half sides rx / sqrt 2. */
const ring = (cx: number, cy: number, rx: number, ry: number, angle: number, n: number, phase: number, z: number): V3[] => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * 2 * Math.PI, u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    return [cx + u * c - v * s, cy + u * s + v * c, z] as V3;
  });
};
/** The band between two rings of the same count (counter-clockwise seen from above, the lower first), faces outward;
 *  `cap` closes the top. A top ring of radius 0 makes a cone. */
function band(out: Tris, lo: V3[], hi: V3[], cap = false) {
  const n = lo.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(out, lo[i], lo[j], hi[j]); tri(out, lo[i], hi[j], hi[i]);
  }
  if (cap) for (let i = 1; i < n - 1; i++) tri(out, hi[0], hi[i], hi[i + 1]);
}
const SQ = Math.SQRT2, Q = Math.PI / 4;
/** A rectangular tier w x d at the bottom, w1 x d1 at the top, from z0 to z1, closed on top. */
const tier = (out: Tris, cx: number, cy: number, angle: number, w: number, d: number, w1: number, d1: number, z0: number, z1: number) =>
  band(out, ring(cx, cy, (w / 2) * SQ, (d / 2) * SQ, angle, 4, Q, z0), ring(cx, cy, (w1 / 2) * SQ, (d1 / 2) * SQ, angle, 4, Q, z1), true);
/** A round (n-sided) taper from radius r0 at z0 to r1 at z1; r1 = 0 is a cone. */
const taper = (out: Tris, cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, n = 8, phase = 0) =>
  band(out, ring(cx, cy, r0, r0, 0, n, phase, z0), ring(cx, cy, r1, r1, 0, n, phase, z1), r1 > 0);
/** A dome of radius r and height h on z0: `rings` bands along a quarter ellipse, closed by a small cap. */
function dome(out: Tris, cx: number, cy: number, r: number, h: number, z0: number, n = 10, rings = 4) {
  for (let k = 0; k < rings; k++) {
    const a0 = (k / rings) * (Math.PI / 2), a1 = ((k + 1) / rings) * (Math.PI / 2);
    const r1 = k === rings - 1 ? 0 : r * Math.cos(a1);
    band(out, ring(cx, cy, r * Math.cos(a0), r * Math.cos(a0), 0, n, 0, z0 + h * Math.sin(a0)), ring(cx, cy, r1, r1, 0, n, 0, z0 + h * Math.sin(a1)));
  }
}
const part = (colour: string, build: (t: Tris) => void): CrownPart => { const tris: Tris = { pos: [], nrm: [] }; build(tris); return { tris, colour }; };

export const CROWN_COLOURS = { steel: '#b9c0c6', dark: '#2f343b', stone: '#b8ad98', slate: '#4a4f55', lead: '#8d9296', copper: '#6f8f86' } as const;

/** The crown's parts over a roof whose frame is `frame` (core/facade-real.ts buildingFrame: the corner, the angle and
 *  the sides of the footprint's rectangle, metres). Sized from the frame's short side `s`, so the crown follows the
 *  footprint the data has; heights are conventions after the building's known outline. Deterministic. */
export function crownParts(kind: CrownKind, frame: { angle: number; origin: [number, number]; size: [number, number] }): CrownPart[] {
  const [su, sv] = frame.size, s = Math.min(su, sv), a = frame.angle, ca = Math.cos(a), sa = Math.sin(a);
  if (!(s >= 4)) return [];
  const at = (u: number, v: number): [number, number] => [frame.origin[0] + u * su * ca - v * sv * sa, frame.origin[1] + u * su * sa + v * sv * ca];
  const [mx, my] = at(0.5, 0.5);
  const C = CROWN_COLOURS;
  switch (kind) {
    case 'chrysler': {
      // seven shrinking steel tiers, a dark chevron on each face of each (its triangular windows), a needle
      const tiers = 7, h = 8.5, out: CrownPart[] = [];
      let w = 0.36 * s, z = 0;
      const chev: Tris = { pos: [], nrm: [] };
      const body = part(C.steel, (t) => {
        for (let k = 0; k < tiers; k++) {
          const w1 = w * 0.78;
          tier(t, mx, my, a, w, w, w1, w1, z, z + h);
          const lo = ring(mx, my, (w / 2) * SQ * 1.01, (w / 2) * SQ * 1.01, a, 4, Q, z + 0.4), hi = ring(mx, my, (w1 / 2) * SQ * 1.01, (w1 / 2) * SQ * 1.01, a, 4, Q, z + h - 0.4);
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4, mid = (p: V3, q: V3, f: number): V3 => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
            tri(chev, mid(lo[i], lo[j], 0.22), mid(lo[i], lo[j], 0.78), mid(hi[i], hi[j], 0.5));
          }
          w = w1; z += h;
        }
        taper(t, mx, my, w * 0.32, 0, z, z + 38, 6);
      });
      out.push(body, { tris: chev, colour: C.dark });
      return out;
    }
    case 'empire':
      // two setbacks, the mast, the antenna
      return [part('', (t) => { tier(t, mx, my, a, 0.42 * su, 0.36 * sv, 0.42 * su, 0.36 * sv, 0, 20); tier(t, mx, my, a, 0.26 * su, 0.24 * sv, 0.26 * su, 0.24 * sv, 20, 34); }),
        part(C.steel, (t) => { taper(t, mx, my, 0.07 * s, 0.045 * s, 34, 80, 8); taper(t, mx, my, 0.9, 0.3, 80, 142, 6); })];
    case 'wtc':
      // a chamfered cap (the square turned an eighth as it narrows), the ring, the spire
      return [part('', (t) => band(t, ring(mx, my, 0.5 * s * SQ * 0.98, 0.5 * s * SQ * 0.98, a, 4, Q, 0), ring(mx, my, 0.36 * s * SQ, 0.36 * s * SQ, a, 4, 0, 16), true)),
        part(C.steel, (t) => { taper(t, mx, my, 0.16 * s, 0.16 * s, 16, 19, 12); taper(t, mx, my, 2.4, 0.4, 19, 140, 6); })];
    case 'rock30':
      // two slab setbacks along the footprint's long side
      return [part('', (t) => { const long = su >= sv; tier(t, mx, my, a, (long ? 0.78 : 0.34) * su, (long ? 0.34 : 0.78) * sv, (long ? 0.78 : 0.34) * su, (long ? 0.34 : 0.78) * sv, 0, 12); tier(t, mx, my, a, (long ? 0.5 : 0.24) * su, (long ? 0.24 : 0.5) * sv, (long ? 0.5 : 0.24) * su, (long ? 0.24 : 0.5) * sv, 12, 22); })];
    case 'st-michael': {
      // a square tower at the west end of the long side, an eight-sided spire
      const long = su >= sv, side = Math.min(0.32 * s, 11), [tx, ty] = long ? at(Math.cos(a) >= 0 ? 0.1 : 0.9, 0.5) : at(0.5, Math.sin(a) <= 0 ? 0.1 : 0.9);
      return [part(C.stone, (t) => tier(t, tx, ty, a, side, side, side, side, 0, 30)),
        part(C.slate, (t) => taper(t, tx, ty, (side / 2) * 1.05, 0, 30, 56, 8, Math.PI / 8))];
    }
    case 'orthodox': {
      // a drum and a dome over the crossing, four small domes round it
      const r = 0.22 * s, out = [part('', (t) => taper(t, mx, my, r, r, 0, 7, 12)), part(C.lead, (t) => dome(t, mx, my, r * 1.05, r * 0.95, 7, 12))];
      for (const [u, v] of [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]) { const [x, y] = at(u, v); out.push(part('', (t) => taper(t, x, y, 0.08 * s, 0.08 * s, 0, 4, 8)), part(C.lead, (t) => dome(t, x, y, 0.085 * s, 0.08 * s, 4, 8, 3))); }
      return out;
    }
    case 'theatre':
      // a low drum and a dome over the hall
      return [part('', (t) => taper(t, mx, my, 0.24 * s, 0.24 * s, 0, 3, 12)), part(C.copper, (t) => dome(t, mx, my, 0.25 * s, 0.17 * s, 3, 12))];
  }
}
