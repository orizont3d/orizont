// Illustrative (there is no fountain in any plan); said in the note. Pure.
import { frac, rnd } from './park-fx-common';

export interface ParkFountainLook { enabled: boolean; drops: number; /** Jet speed (m/s) and spread (m/s sideways). */ jet: number; spread: number; /** Basin radius (m). */ basin: number; size: number; color: string; ringColor: string; /** The hero stage it starts at. */ from: number }
export const PARK_FOUNTAIN: ParkFountainLook = { enabled: false, drops: 260, jet: 9, spread: 1.4, basin: 9, size: 0.45, color: '#e6f4ff', ringColor: '#bfe3ff', from: 0.8 };

const G = 9.81;

/** Drop i at time t: x, y, z (m from the jet's foot) and its opacity (none below the basin's water). */
export function dropAt(i: number, t: number, look: Pick<ParkFountainLook, 'jet' | 'spread'>): { x: number; y: number; z: number; a: number } {
  const up = look.jet * (0.85 + 0.3 * rnd(i + 1, 1)), flight = (2 * up) / G;
  const s = frac(rnd(i + 1, 2) + t / flight) * flight;
  const ang = rnd(i + 1, 3) * Math.PI * 2, side = look.spread * Math.sqrt(rnd(i + 1, 4));
  const z = up * s - 0.5 * G * s * s;
  return { x: Math.cos(ang) * side * s, y: Math.sin(ang) * side * s, z: Math.max(0, z), a: z > 0 ? 0.85 : 0 };
}

/** The basin's ripple k of n at time t: radius (m) and opacity. */
export function basinRipple(k: number, n: number, t: number, basin: number): { r: number; a: number } {
  const u = frac(t / 2.4 + k / n);
  return { r: 0.6 + u * (basin - 0.6), a: 0.7 * (1 - u) };
}

export const parkFountainNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Fântâna e ilustrativă: nu e în niciun plan.' : 'The fountain is illustrative: it is in no plan.';
