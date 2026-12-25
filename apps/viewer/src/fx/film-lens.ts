// A look, not data ('illustrative'). Pure: the fringe's offset and the grain's seed.
export interface FilmLensLook { enabled: boolean; /** Lateral aberration at the corners, share of the frame's diagonal. */ fringe: number; /** Grain strength, 0..1. */ grain: number; /** Grain frames per second (the export's clock). */ grainFps: number }
export const FILM_LENS: FilmLensLook = { enabled: false, fringe: 0.004, grain: 0.06, grainFps: 24 };

/** The red channel's offset (uv) at uv (0..1): radial, growing with the square of the distance from the centre;
 *  blue takes the opposite, green none. */
export function fringeAt(look: FilmLensLook, u: number, v: number): [number, number] {
  const x = u - 0.5, y = v - 0.5, r2 = (x * x + y * y) / 0.5;
  return [x * look.fringe * r2 * 2, y * look.fringe * r2 * 2];
}

/** The grain's frame at clip time t: an integer that changes `grainFps` times a second, 0 under reduced motion. */
export const grainFrame = (look: FilmLensLook, t: number, reduced = false) => (reduced ? 0 : Math.floor(t * look.grainFps));
