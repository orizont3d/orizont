// With no wind file they drift slowly east and the note says the wind is not known. Pure.
import { frac, rnd } from './park-fx-common';

export interface WindLeavesLook { enabled: boolean; count: number; /** The square they cross (m, side). */ reach: number; /** Fall height (m). */ height: number; /** The least drift (m/s) so a calm day still moves. */ minSpeed: number; size: number; colors: string[]; /** Shown on every stage (true) or with the park (false). */ always: boolean }
export const WIND_LEAVES: WindLeavesLook = { enabled: false, count: 140, reach: 260, height: 18, minSpeed: 0.8, size: 1.3, colors: ['#d9822b', '#b5541c', '#e3b23c', '#8c3b1a', '#c76b2a'], always: false };

/** The wind as the leaves take it: the unit vector it blows towards (x east, y north) from the direction it comes from
 *  (meteorological degrees) and the speed in m/s (never under minSpeed). */
export function windVector(fromDeg: number | null | undefined, kmh: number | null | undefined, minSpeed: number): { dir: [number, number]; speed: number; known: boolean } {
  if (fromDeg == null || !Number.isFinite(fromDeg)) return { dir: [1, 0], speed: minSpeed, known: false };
  const to = ((fromDeg + 180) * Math.PI) / 180;
  return { dir: [Math.sin(to), Math.cos(to)], speed: Math.max(minSpeed, (Number(kmh) || 0) / 3.6), known: true };
}

/** Leaf i at time t: x, y (m from the centre), z (m over the ground) and its spin (radians). */
export function leafAt(i: number, t: number, wind: { dir: [number, number]; speed: number }, look: Pick<WindLeavesLook, 'reach' | 'height'>): { x: number; y: number; z: number; spin: number } {
  const v = wind.speed * (0.7 + 0.6 * rnd(i + 1, 1));
  const u = frac(rnd(i + 1, 2) + (t * v) / look.reach);
  const along = (u - 0.5) * look.reach, across = (rnd(i + 1, 3) - 0.5) * look.reach + Math.sin(t * 1.3 + i) * 2.5;
  const z = look.height * (1 - frac(rnd(i + 1, 4) + t * 0.05 * (0.6 + rnd(i + 1, 5)))) + Math.sin(t * 2.1 + i * 0.7) * 0.8;
  return { x: wind.dir[0] * along - wind.dir[1] * across, y: wind.dir[1] * along + wind.dir[0] * across, z: Math.max(0.3, z), spin: t * (1.5 + 3 * rnd(i + 1, 6)) * (i % 2 ? 1 : -1) };
}

export const windLeavesNote = (lang: 'en' | 'ro', w: { known: boolean }, deg?: number, kmh?: number) => lang === 'ro'
  ? (w.known ? `Frunzele (ilustrative) zboară în vântul real din ${deg}° la ${String(kmh).replace('.', ',')} km/h (Open-Meteo, CC BY 4.0).` : 'Frunzele sunt ilustrative; vântul nu e cunoscut.')
  : (w.known ? `The leaves (illustrative) fly in the real wind from ${deg}° at ${kmh} km/h (Open-Meteo, CC BY 4.0).` : 'The leaves are illustrative; the wind is not known.');
