// #169: warm light bounced between the facades, the street's lamps lighting the walls' feet: a warm glaze on every
// wall that falls off with the height (half at `band` x ln 2 m), only at night, through the same haze as the windows
// (three/city-shaders.ts WINDOW_FRAG, uBounce). Drawn on the windows' wall mesh, so only where the windows are drawn.
// Illustrative: no light is traced. Pure: the strength at a height; the layer reads the current look per frame.
export interface BounceLook { enabled: boolean; /** Strength at the foot of the wall, 0..1. */ strength: number; /** Fall-off height (m). */ band: number; /** Colour (empty = the theme's warm light). */ color: string }
export const BOUNCE: BounceLook = { enabled: false, strength: 0.22, band: 9, color: '' };

/** The glaze's strength `h` metres up a wall at night weight `night` (the shader's formula). */
export function bounceAt(look: BounceLook, h: number, night: number): number {
  if (!look.enabled) return 0;
  return look.strength * Math.max(0, Math.min(1, night)) * Math.exp(-Math.max(0, h) / Math.max(0.1, look.band));
}

// The look the city layer reads every frame: none until the lot sets it (fx/apply.ts).
let current: { strength: number; band: number; color: string | null } = { strength: 0, band: 9, color: null };
export const bounceNow = () => current;
export function setBounce(look: BounceLook) { current = { strength: look.enabled ? look.strength : 0, band: look.band, color: look.color || null }; }
