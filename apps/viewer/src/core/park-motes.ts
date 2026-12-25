// Small warm lights rising slowly out of the new grass at the blue hour and fading as they climb, more of them as
// the park grows (core/park-grow.ts `hero`). Illustrative (not insects, not a count); a close-up detail. Pure: a
// mote's height and glow at a time.
import { frac, rnd } from './park-fx-common';

export interface ParkMotesLook { enabled: boolean; count: number; /** The height they fade out at (m). */ height: number; /** Rising speed (m/s). */ rise: number; size: number; color: string }
export const PARK_MOTES: ParkMotesLook = { enabled: false, count: 160, height: 16, rise: 0.45, size: 1.4, color: '#ffe7a3' };

/** Mote i at time t: its height (m), a small drift (m) and its glow (0..1: in at the grass, out at the top, a flicker). */
export function moteAt(i: number, t: number, look: Pick<ParkMotesLook, 'height' | 'rise'>): { z: number; dx: number; dy: number; glow: number } {
  const u = frac(rnd(i + 1, 1) + (t * look.rise * (0.6 + 0.8 * rnd(i + 1, 2))) / look.height);
  const glow = Math.min(1, u * 6) * Math.pow(1 - u, 1.5) * (0.7 + 0.3 * Math.sin(t * (2 + 3 * rnd(i + 1, 3)) + i));
  return { z: 0.5 + u * look.height, dx: Math.sin(t * 0.5 + i) * 1.5 * u, dy: Math.cos(t * 0.37 + i * 1.3) * 1.5 * u, glow: Math.max(0, glow) };
}

/** How many of `count` show at stage `hero` (none before half grown, all once grown). */
export const motesShown = (count: number, hero: number) => Math.round(count * Math.max(0, Math.min(1, (hero - 0.5) / 0.5)));

export const parkMotesNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Luminile care urcă din iarbă sunt ilustrative.' : 'The lights rising from the grass are illustrative.';
