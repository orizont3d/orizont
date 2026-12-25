// Smoke in the real wind: puffs rising from every chimney mapped in OSM (man_made=chimney; none invented),
// carried downwind by the wind at 10 m of the clock's hour, on the animation clock (the same live and in a clip).
// Whether a chimney smokes at that hour is not known: a look, said so in the credits. A chimney without a tagged
// height gets a modelled one.

export const CHIMNEYS = {
  enabled: false,
  /** Puffs per chimney in flight at once. */
  puffs: 10,
  /** Seconds a puff lives. */
  life: 9,
  /** A chimney's height when OSM has none, m (a model). */
  height: 25,
  /** The smoke's colour ('' = a light warm grey). */
  color: '',
};
export type ChimneysLook = typeof CHIMNEYS;

/** Where a puff is at `age` (0..1 of its life), relative to the chimney's top: it rises fast then slows, is carried
 *  downwind more the stronger the wind, and swells; `kmh` null = still air (straight up). Metres and opacity. */
export function puffAt(age: number, kmh: number | null, lifeS: number): { rise: number; drift: number; size: number; alpha: number } {
  const a = Math.min(1, Math.max(0, age));
  const ms = Math.max(0, kmh ?? 0) / 3.6;
  const rise = 14 * (1 - Math.exp(-3 * a)) / (1 + ms * 0.15); // a strong wind bends the plume down
  const drift = ms * lifeS * a * 0.8;
  const size = 2 + 10 * a;
  const alpha = Math.min(1, a * 8) * (1 - a) * (1 - a);
  return { rise, drift, size, alpha };
}
