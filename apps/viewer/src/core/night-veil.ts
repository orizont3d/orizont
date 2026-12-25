// A veil over the map in the clip's frame (Play and the export alike, under the cards) whose opacity follows the Sun
// at the clip's clock: none while the Sun stands `dayAbove` degrees or more over the horizon, the full `max` from
// `nightBelow` degrees under it, smooth between. The map's own colours stay; the frame darkens.
import { sunPlace } from './sun';
import type { Place } from './types';

export const NIGHT_VEIL = {
  enabled: false,
  /** The veil's colour (a deep night blue). */
  color: '#0b1230',
  /** Its opacity at full night, 0..1. */
  max: 0.45,
  /** The Sun's altitude (degrees) above which there is no veil, and below which the veil is full. */
  dayAbove: 2,
  nightBelow: -6,
};
export type NightVeilLook = typeof NIGHT_VEIL;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The veil's opacity for the Sun `altitudeDeg` degrees over the horizon (negative under it). */
export function nightVeilAlpha(altitudeDeg: number, look: NightVeilLook): number {
  if (!look.enabled || look.max <= 0) return 0;
  return look.max * smooth((look.dayAbove - altitudeDeg) / Math.max(1e-6, look.dayAbove - look.nightBelow));
}

/** The veil at a clip clock ('YYYY-MM-DDTHH:MM', the place's local time): its colour and opacity, or nothing (off, no
 *  clock). suncalc 2 gives the altitude in degrees. */
export function nightVeilAt(look: NightVeilLook | undefined, place: Place | undefined, clock: string | undefined): { color: string; alpha: number } | undefined {
  if (!look?.enabled || !place || !clock) return undefined;
  return { color: look.color, alpha: nightVeilAlpha(sunPlace(place, clock).altitude, look) };
}
