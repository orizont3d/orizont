// The circle claims nothing about the town's extent: it is the frame, the same one on the 1877 and the 1955 states,
// and on the last state it becomes the portal (core/portal.ts). Pure here: the look, the mask's geometry, the
// circle on the screen.
import { ringAround } from './viewshed-reveal';

export const SHEET_WINDOW = {
  enabled: false,
  /** The circle's centre [lng, lat] and radius (m). Between the old town and Mănăștur, both inside. */
  centre: [23.573, 46.763] as number[],
  radius: 2000,
  /** The mask outside the circle: the theme's paper ('' = the theme's background) and how opaque. */
  paper: '',
  opacity: 1,
  /** The ring at the circle's edge (px) and its opacity (0 = none). */
  ring: 1.5,
  ringOpacity: 0.85,
  /** Today's labels (the basemap's symbols) while the window stands: off on the sketch frames. */
  labels: false,
  /** How far the mask reaches around the centre (degrees): the frame never sees its edge. */
  reach: 1.5,
  fadeZoom: [] as number[],
};
export type SheetWindowLook = typeof SHEET_WINDOW;

/** The mask's fill opacity: the look's, or a zoom ramp from 0 at fadeZoom[0] to the look's at fadeZoom[1]. Pure. */
export function maskOpacity(look: Pick<SheetWindowLook, 'opacity' | 'fadeZoom'>): number | unknown[] {
  const f = look.fadeZoom;
  return Array.isArray(f) && f.length === 2 && f[0] < f[1] ? ['interpolate', ['linear'], ['zoom'], f[0], 0, f[1], look.opacity] : look.opacity;
}

type Ring = [number, number][];
/** The mask: a square of `reach` degrees around the centre with the circle cut out of it. */
export function windowMask(look: Pick<SheetWindowLook, 'centre' | 'radius' | 'reach'>): { outer: Ring; hole: Ring } {
  const [lng, lat] = look.centre, d = look.reach;
  const outer: Ring = [[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]];
  return { outer, hole: ringAround(lng, lat, look.radius / 1000) };
}
/** The circle's ring, [lng, lat] points. */
export const windowRing = (look: Pick<SheetWindowLook, 'centre' | 'radius'>): Ring => ringAround(look.centre[0], look.centre[1], look.radius / 1000);

/** Metres per screen pixel at `lat` and `zoom` (512 px tiles). */
export const metresPerPixel = (lat: number, zoom: number) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);

/** The circle on the screen: its centre projected, its radius in pixels at the view's zoom (a top-down view; the
 *  sketch frames are). */
export function windowOnScreen(project: (lngLat: [number, number]) => { x: number; y: number }, zoom: number, look: Pick<SheetWindowLook, 'centre' | 'radius' | 'enabled'>): { x: number; y: number; r: number } | null {
  if (!look.enabled) return null;
  const p = project([look.centre[0], look.centre[1]]);
  return { x: p.x, y: p.y, r: look.radius / metresPerPixel(look.centre[1], zoom) };
}
