// The per-building pastels (fx.palettePerBuilding) and the per-building window grid (fx.windows.vary). Pure.

const frac = (x: number) => x - Math.floor(x);

/** The photo palette of the square's facades: cream, straw yellow, salmon, ochre, beige, white stucco, light pink, sand. */
export const CLUJ_PASTELS = ['#e6dcc4', '#e3cf8e', '#e2b39a', '#cfa461', '#ddd0b6', '#efe9dc', '#e6c8a6', '#d9bf8f'] as const;

/** The pastel of a building, stable by its seed; null when the list is empty. */
export function pastelOf(seed: number, colors: readonly string[]): string | null {
  if (!colors.length) return null;
  return colors[Math.floor(frac(seed * 0.6180339887 + 0.137) * colors.length) % colors.length];
}

/** Whether the pastel paints a building. Only the data's own colour (building:colour), glass and a place of worship
 *  keep theirs; a decorative plaster (fx.realFacade.typeMix, fx.buildingDetail's decorative) gives way to it, so the
 *  pastels show on every plastered building, not only on the few the type mix left without a colour. */
export function pastelWins(o: { enabled: boolean; colors: number; tagged: boolean; glass: boolean; worship: boolean; dataColour: boolean }): boolean {
  return o.enabled && o.colors > 0 && !o.tagged && !o.dataColour && !o.glass && !o.worship;
}

/** The storey height (m) a building's windows follow with fx.windows.vary (0..1): the recorded one when OSM has
 *  building:levels, else the theme's storey varied by the building's seed (+-18 % times vary), the old (pre-1900)
 *  buildings 12 % taller (their high ceilings). vary 0 = the old behaviour (0: the shader's own storey). */
export function storeyOf(o: { recorded: number; base: number; seed: number; historic: boolean; vary: number }): number {
  if (o.recorded > 0) return o.recorded;
  if (!(o.vary > 0)) return 0;
  const k = 1 + Math.min(1, o.vary) * 0.18 * (2 * frac(o.seed * 7.77 + 0.31) - 1);
  return o.base * k * (o.historic ? 1.12 : 1);
}
