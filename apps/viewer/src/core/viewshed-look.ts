// The live viewshed's defaults and its URL variant: the small part the entry bundle needs (fx tokens, App); the sweep
// itself lives in viewshed.ts and loads with the worker and the layer.

/** The look and the reach of the live viewshed (fx.viewshed.*). `seen` empty = the theme's accent. */
export const VIEWSHED = {
  /** Observer height above the ground at a clicked point, m (a named viewpoint brings its own). */
  eye: 1.7,
  radiusKm: 15,
  /** The raster is at most this many pixels across: the zoom of the terrain tiles follows. */
  maxPx: 1024,
  seen: '',
  seenOpacity: 0.42,
  unseen: '#0b0e18',
  unseenOpacity: 0.4,
  /** Atmospheric refraction lifts the horizon a little: the usual 0.13 of the curvature drop. */
  refraction: 0.13,
};
export type ViewshedLook = typeof VIEWSHED;

/** The point a click picked, as the Sight module's variant in the URL (`v=vedere:23.5806_46.7762`). */
export function viewshedVariant(lng: number, lat: number): string {
  return `${lng.toFixed(4)}_${lat.toFixed(4)}`;
}

export function parseViewshedVariant(v: string | undefined): { lng: number; lat: number } | undefined {
  const m = /^(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)$/.exec(v ?? '');
  if (!m) return undefined;
  const lng = Number(m[1]), lat = Number(m[2]);
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 85 ? { lng, lat } : undefined;
}
