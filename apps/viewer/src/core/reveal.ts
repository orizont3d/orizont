// The reveal by year: buildings rise in their build year while a big counter runs through the years; the newest
// interval stands out hatched, buildings without a year stay low and grey. Pure maths here; the Three layer
// (three/reveal-layer.ts) draws it and the clip's clock drives it.

/** fx.reveal.*: the look and the pace. Colours empty = from the theme / the module. */
export const REVEAL = {
  /** Years a building takes to rise to its full height. */
  rise: 3,
  /** The counter's pace, years per second (live and in a clip). */
  yearsPerSecond: 8,
  /** Buildings younger than this (years) are "new": their colour and hatch. */
  newSince: 10,
  newColor: '',
  hatchNew: true,
  /** Buildings without a year: their colour (empty = the module's "unknown" grey) and their low height, m. */
  unknown: '',
  unknownHeight: 6,
  /** The counter's size, % of the frame height; 0 hides it. */
  counterSize: 9,
  /** Seconds the last year holds before everything shows (the end of a reveal). */
  hold: 1.5,
  style: '' as '' | 'timewalk',
  /** In the TimeWalk style, the year the undated buildings appear (0 = there from the start). */
  unknownAt: 0,
  /** In the TimeWalk style, the years a risen building stays thick glass before its colour fills in (0 = none). */
  glassYears: 0,
  /** 'realism' = after the glass the building is drawn by the realistic volumes (cladiri-3d), not filled with its era colour. */
  fill: '' as '' | 'realism',
};
export type RevealLook = typeof REVEAL;
/** The reveal's year shared with the realistic volumes (three/volumes-layer.ts), so a dated building
 *  shows in maximum realism only from its year + `gate` (after its glass); 1e9 = no reveal running, everything shows. */
/** The mapped trees that stand by a dated building, each with that building's year: a tree comes in after its building has risen and taken its colour (three/ez-trees-layer.ts reads it; empty = every tree always shown). */
export const treeSince: { lng: number; lat: number; year: number }[] = [];
export const revealClock = { year: 1e9, gate: 0, onlyDated: false };

/** How much of its height a building built in `year` has at the counter's `now`: 0 before, 1 after `rise` years. */
export function riseFactor(year: number, now: number, rise: number): number {
  if (!Number.isFinite(year)) return 1;
  if (rise <= 0) return now >= year ? 1 : 0;
  return Math.min(1, Math.max(0, (now - year) / rise));
}

/** The counter's year `seconds` into a run from `from` to `to` at `yearsPerSecond`; stays at `to` after. */
export function yearAfter(from: number, to: number, yearsPerSecond: number, seconds: number): number {
  if (to <= from || yearsPerSecond <= 0) return to;
  return Math.min(to, from + yearsPerSecond * Math.max(0, seconds));
}

/** Seconds a run from `from` to `to` takes, plus the hold at the end. */
export function revealSeconds(from: number, to: number, yearsPerSecond: number, hold: number): number {
  return (to > from && yearsPerSecond > 0 ? (to - from) / yearsPerSecond : 0) + Math.max(0, hold);
}
