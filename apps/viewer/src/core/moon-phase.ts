// The Moon's phase for the sky's card, apart from sky-moment so the entry does not carry it.
import { moonLit } from './sky-moment';

const RAD = Math.PI / 180;

/** The synodic month, new Moon to new Moon (days). */
export const SYNODIC_DAYS = 29.530589;

export const PHASE_NAMES = {
  ro: ['luna nouă', 'semiluna în creștere', 'primul pătrar', 'luna gibbosă în creștere', 'luna plină', 'luna gibbosă în descreștere', 'ultimul pătrar', 'semiluna în descreștere'],
  en: ['new Moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full Moon', 'waning gibbous', 'last quarter', 'waning crescent'],
};

/** The Moon's phase: its age since the new Moon (days, from the elongation, waxing while it grows) and which of
 *  the eight named phases that is (0 new .. 4 full .. 7 waning crescent). */
export function moonPhase(date: Date): { lit: number; waxing: boolean; age: number; index: number } {
  const lit = moonLit(date);
  const waxing = moonLit(new Date(date.getTime() + 3600_000)) >= lit;
  const angle = Math.acos(1 - 2 * lit) / RAD; // 0 .. 180
  const age = ((waxing ? angle : 360 - angle) / 360) * SYNODIC_DAYS;
  return { lit, waxing, age, index: Math.round((age / SYNODIC_DAYS) * 8) % 8 };
}
