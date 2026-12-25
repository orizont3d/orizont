// Street lamps from OSM: each mapped lamp drawn as one of four low-poly families (a modern pole with an arm, an
// ornamental post with a lantern, a short park lamp, a wall bracket), its head lit at night in its own light when
// the data says it (LED / warm / cold white, sodium), else in the look's street-light colour. Only mapped lamps.
export type LampFamily = 'arm' | 'ornamental' | 'park' | 'wall';
export type LampLight = 'led' | 'warm' | 'cold' | 'sodium' | null;

/** `source` 'osm' draws only the mapped lamps; 'uniform' (ILLUSTRATIVE, not data) one lamp every `spacing` m
 *  along the streets in view, so a map that uses it must say so in its source line. */
/** `lit` 0..1 lights the lamps whatever the sun says (a
 *  foggy winter morning); `halo` 'disc' draws the light as a flat opaque disc and pool that read on a LIGHT paper (the additive
 *  glow of the night look adds nothing to white). */
export interface StreetLampsLook { enabled: boolean; scale: number; glow: number; source?: 'osm' | 'uniform'; spacing?: number; lit?: number; halo?: 'glow' | 'disc'; /** DRAWN lamps at these [lng, lat] (a scene's own, said as drawn in its key): they replace the mapped ones */ points?: [number, number][]; /** the light's color for every lamp ('' / absent: each lamp's own, or the theme's) */ color?: string }
export const STREET_LAMPS: StreetLampsLook = { enabled: false, scale: 1, glow: 1, source: 'osm', spacing: 32 };

/** Pole height and head height (m), arm reach (m) by family. */
export const LAMP_SHAPE: Record<LampFamily, { pole: number; head: number; arm: number }> = {
  arm: { pole: 9, head: 8.6, arm: 1.8 },
  ornamental: { pole: 4.2, head: 4.4, arm: 0 },
  park: { pole: 3.2, head: 3.3, arm: 0 },
  wall: { pole: 0, head: 4.5, arm: 0.6 },
};

/** The head's light: the data's, else the look's street light (`fallback`, e.g. sodium in the sodium preset). */
export function lampColour(light: LampLight, fallback: string): string {
  if (light === 'led' || light === 'cold') return '#eef2ff';
  if (light === 'warm') return '#ffd9a0';
  if (light === 'sodium') return '#e8a040';
  return fallback;
}
