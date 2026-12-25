// Flags in the real wind: a cloth on
// every flagpole mapped in OSM (none invented), waving with the wind at 10 m of the clock's hour from the place's
// Open-Meteo snapshot, blowing downwind; a pole without a tagged height is drawn at a modelled one, said in the
// legend; which flag flies is not drawn (OSM rarely says it). Without wind data the cloths hang still.

export const FLAGS = {
  enabled: false,
  /** Size of the cloth over life size (a real flag, ~1.5 m, is a dot at city zoom). */
  size: 3,
  /** A pole's height when OSM has none, m (a model). */
  pole: 10,
  /** The cloth's colour ('' = the theme's accent): one colour for all, as which flag flies is unknown. */
  color: '',
};
export type FlagsLook = typeof FLAGS;

/** How the cloth behaves in a wind of `kmh`: how far it stands out (0 hanging .. 1 straight), how much it ripples,
 *  how fast (waves a second). */
export function flutter(kmh: number | null): { stand: number; ripple: number; speed: number } {
  if (kmh === null || kmh <= 0.5) return { stand: 0, ripple: 0, speed: 0 };
  const k = Math.min(1, kmh / 30);
  return { stand: Math.min(1, kmh / 15), ripple: 0.25 + 0.55 * k, speed: 1.2 + 3 * k };
}

/** The way the wind blows TO, as an angle in a local frame (x east, y north), radians; Open-Meteo gives where it blows FROM. */
export const downwind = (fromDeg: number) => { const to = ((fromDeg + 180) * Math.PI) / 180; return Math.atan2(Math.cos(to), Math.sin(to)); };
