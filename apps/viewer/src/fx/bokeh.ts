// #71 / #153: the mapped lamps out of focus, as a lens wide open at dusk draws them: a soft hexagon (a six-bladed
// aperture) with a brighter rim, its size the thin lens's circle of confusion for the lamp's depth against the focus
// (the view's centre). The lamps are OSM's (A); the lens is a drawing ('illustrative'). Pure: the size.
export interface BokehLook { enabled: boolean; /** Aperture: the circle's size, share of the frame's height at twice the focus distance. */ aperture: number; /** Largest disc (share of the frame's height). */ max: number; /** Discs smaller than this (px) are not drawn: the lamp is in focus. */ minPx: number; /** Brightness. */ gain: number; /** Aperture blades: 6 (a hexagon) or 0 (a circle). */ blades: number }
export const BOKEH: BokehLook = { enabled: false, aperture: 0.06, max: 0.09, minPx: 6, gain: 0.35, blades: 6 };

/** The disc's diameter in pixels for a lamp at depth `w` (clip w, the distance along the view) with the focus at
 *  `focusW`, on a frame `h` px high: aperture x |1 - focus / depth| x h (the thin lens's circle of confusion, up to a
 *  constant), clamped to `max`; 0 when under `minPx` (in focus). The shader does the same. */
export function cocPx(look: BokehLook, w: number, focusW: number, h: number): number {
  if (w <= 0 || focusW <= 0) return 0;
  const d = Math.min(look.max, look.aperture * Math.abs(1 - focusW / w)) * h;
  return d < look.minPx ? 0 : d;
}

/** Inside a regular hexagon of circumradius 1 (flat top)? Distance-like value, <= 1 inside; the fragment's shape. */
export const hexDist = (x: number, y: number) => Math.max(Math.abs(x) * 0.8660254 + Math.abs(y) * 0.5, Math.abs(y));
