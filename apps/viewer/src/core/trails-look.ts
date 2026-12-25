// The light trails' defaults and the clock's seconds: the small part the entry bundle needs (fx tokens, the map's
// clock); the tracks' reader lives in flights.ts and loads with the flights' loader.

/** fx.trails.*: the comets' look. Colours empty = the theme's ramp by altitude. */
export const TRAILS = {
  /** Seconds of track behind the head. */
  trail: 900,
  /** How fast the tail dies: 1 linear, 2 quick. */
  fade: 1.6,
  /** Width of the trail at the head, px. */
  width: 3,
  /** The head's extra brightness (0 = none). */
  headGlow: 1,
  /** Seconds the head stays bright. */
  headSeconds: 40,
  /** Altitude range of the colour ramp, m above the airport. */
  altMin: 0,
  altMax: 11000,
  /** Vertical exaggeration of the altitude. */
  exaggeration: 1,
  opacity: 0.85,
  /** General aviation trails (anonymous points in the source) drawn too. */
  generalAviation: true,
};
export type TrailsLook = typeof TRAILS;

/** Seconds since midnight of a 'YYYY-MM-DDTHH:MM' clock (the place's local time); null = now is not a clock. */
export function secondsOfDay(iso: string | undefined): number | null {
  const m = /T(\d{2}):(\d{2})/.exec(iso ?? '');
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null;
}
