// A small pond in the new park, a rain garden, its edge drawn and drops landing on it, each spreading a ring.
// Illustrative (the pond is not in any plan, its rain not the real rain); said in the note. Pure.
import { frac, rnd } from './park-fx-common';

export interface PondRipplesLook { enabled: boolean; /** Pond radius (m) and its offset from the park's centre (m, east / north). */ radius: number; offset: [number, number]; drops: number; /** A ring's largest radius (m) and life (s). */ ring: number; life: number; color: string; edgeColor: string; from: number }
export const POND_RIPPLES: PondRipplesLook = { enabled: false, radius: 22, offset: [45, 30], drops: 12, ring: 4.5, life: 2.2, color: '#d6ecff', edgeColor: '#7fb6d9', from: 0.7 };

/** Drop k's ring at time t: its centre (m from the pond's centre, inside the pond), radius and opacity; each drop
 *  lands at its own place every cycle. */
export function pondRing(k: number, t: number, look: Pick<PondRipplesLook, 'radius' | 'ring' | 'life'>): { x: number; y: number; r: number; a: number } {
  const cyc = t / look.life + rnd(k + 1, 1), n = Math.floor(cyc), u = frac(cyc);
  const ang = rnd(k * 31 + n, 2) * Math.PI * 2, rr = (look.radius - look.ring) * Math.sqrt(rnd(k * 31 + n, 3));
  return { x: Math.cos(ang) * rr, y: Math.sin(ang) * rr, r: 0.2 + u * look.ring, a: 0.75 * Math.pow(1 - u, 1.5) };
}

export const pondRipplesNote = (lang: 'en' | 'ro') => lang === 'ro' ? 'Iazul (o grădină de ploaie) și picăturile sunt ilustrative.' : 'The pond (a rain garden) and its drops are illustrative.';
