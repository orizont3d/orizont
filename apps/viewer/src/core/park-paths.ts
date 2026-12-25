// Gentle curves between places inside the footprint, kept inside it. Illustrative (no design exists); said in the
// note. Pure.
import { inPolygon, pointsIn, rnd } from './park-fx-common';

export interface ParkPathsLook { enabled: boolean; paths: number; /** Dot step and size along a path (m). */ step: number; size: number; color: string; from: number; to: number }
export const PARK_PATHS: ParkPathsLook = { enabled: false, paths: 4, step: 1.4, size: 2.2, color: '#e8dcc0', from: 0.05, to: 0.5 };

/** The paths' dots (local metres) in drawing order, each with its share of the drawing (0..1, path by path, along). */
export function pathDots(polys: number[][][][], look: Pick<ParkPathsLook, 'paths' | 'step'>, seed = 3): { x: number; y: number; at: number }[] {
  const ends = pointsIn(polys, look.paths * 2, seed);
  const out: { x: number; y: number; at: number }[] = [];
  const n = Math.floor(ends.length / 2);
  for (let p = 0; p < n; p++) {
    const a = ends[p * 2], b = ends[p * 2 + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bend = (rnd(seed + p, 9) - 0.5) * 0.5 * len;
    const c: [number, number] = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / Math.max(1, len)) * bend, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / Math.max(1, len)) * bend];
    const steps = Math.max(2, Math.ceil(len / look.step));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, x = (1 - u) ** 2 * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], y = (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1];
      if (polys.some((q) => inPolygon(x, y, q))) out.push({ x, y, at: (p + u) / n });
    }
  }
  return out;
}

export const parkPathsNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Aleile sunt ilustrative: nu există un proiect al parcului.' : 'The paths are illustrative: there is no design for the park.';
