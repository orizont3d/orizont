// The country's outline on the map in the ending's fly-out, so the
// clip says where Cluj is. Only Romania's outline (Natural Earth 1:50m Admin 0, public domain; no other border drawn,
// none disputed), with its name in the clip's language, on the map's globe; it comes in as the camera passes the
// country's scale and is gone before the hand-over (core/ending.ts HANDOVER), so the end card's globe is not touched
// and no second is added to the ending. Pure: the fly-out's progress and zooms in, the opacity out.
import { HANDOVER } from './ending';
import { places } from './config';

export const COUNTRY_BORDER = {
  /** Zoom under which it starts to show, and the zoom levels its fade-in takes. */
  inBelow: 7, inOver: 1.5,
  /** Zoom levels above the hand-over's start over which it fades out (0 at HANDOVER.from above the landing). */
  outOver: 0.8,
  /** The file, under the app's public folder. */
  url: 'geo/romania-ne50m.geojson',
};

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The outline's extent: west, south, east, north. */
const EXTENT = [20.2, 43.6, 29.8, 48.3] as const;
/** Whether a story's ending draws the outline: its place is in the country, unless the story turns it off
 *  (`clip.border: false`). */
export const drawsBorder = (s: { place?: string; clip?: { border?: boolean } }) => { const c = places[s.place ?? '']?.center; return !!c && s.clip?.border !== false && c[0] > EXTENT[0] && c[0] < EXTENT[2] && c[1] > EXTENT[1] && c[1] < EXTENT[3]; };

/** The outline's opacity at the fly-out's progress k (0..1) from zoom `fromZ` to the landing `landZ` on `ease`. */
export function borderAlpha(k: number, fromZ: number, landZ: number, ease: (x: number) => number): number {
  const e = ease(Math.min(1, Math.max(0, k))), above = Math.max(0, (fromZ - landZ) * (1 - e)), zoom = landZ + above;
  return smooth((COUNTRY_BORDER.inBelow - zoom) / COUNTRY_BORDER.inOver) * smooth((above - HANDOVER.from) / COUNTRY_BORDER.outOver);
}
