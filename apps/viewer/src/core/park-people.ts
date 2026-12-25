// Each walks back and forth between two places inside the footprint at a walking pace, with a short stop at each end.
// Illustrative: who walks there, how many and where is not data; said in the note. Pure: a walker's place at a time.
import { pointsIn, rnd, smooth } from './park-fx-common';

export interface ParkPeopleLook { enabled: boolean; count: number; /** Walking speed (m/s). */ speed: number; /** Dot size (m). */ size: number; colors: string[] }
export const PARK_PEOPLE: ParkPeopleLook = { enabled: false, count: 70, speed: 1.3, size: 3.2, colors: ['#ffe2b8', '#ff9f80', '#a8d8ff', '#f4f4f4', '#ffd166'] };

export interface Walker { a: [number, number]; b: [number, number]; len: number; phase: number; seed: number }

/** `n` walkers in the polygons (local metres), the same for the same seed. */
export function walkers(polys: number[][][][], n: number, seed = 8): Walker[] {
  const pts = pointsIn(polys, n * 2, seed);
  const out: Walker[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push({ a: pts[i], b: pts[i + 1], len: Math.max(1, Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])), phase: rnd(seed + i, 5), seed: seed + i });
  return out;
}

/** A walker's place at `t` seconds: there and back along a - b, eased at both ends (a stop of ~1.5 s). */
export function walkerAt(w: Walker, t: number, speed: number): [number, number] {
  const loop = (2 * w.len) / Math.max(0.1, speed) + 3;
  const u = ((t / loop + w.phase) % 1 + 1) % 1;
  const k = smooth(u < 0.5 ? u * 2 : 2 - u * 2);
  return [w.a[0] + (w.b[0] - w.a[0]) * k, w.a[1] + (w.b[1] - w.a[1]) * k];
}

/** Whether walker i of n is in the park at stage `hero` (they come in one by one as it grows, all by 1). */
export const walkerIn = (i: number, n: number, hero: number) => hero >= 0.35 + 0.6 * (i / Math.max(1, n));

export const parkPeopleNote = (lang: 'en' | 'ro') => lang === 'ro'
  ? 'Oamenii din parc sunt ilustrativi: nici numărul, nici drumurile lor nu sunt date.'
  : 'The people in the park are illustrative: neither their number nor their paths are data.';
