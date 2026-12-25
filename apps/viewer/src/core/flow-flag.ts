// The direction the flood water would move, as a layer of its own. Off, nothing changes: no panel, no request for the
// file, no credit. Read once as the app loads (app/link-flags.ts sets `enabled`).
//
// What the layer says is ESTIMATED from the slope of the water surface (pipeline/sources/flood_flow.py: Copernicus DEM
// GLO-30 + the official ANAR depth, scenario F100), so every place it is shown carries FLOW_LABEL.
import type { Lang } from './types';

export const FLOW_FLAG_ID = 'curgere';
export const FLOW_FLAG = { enabled: false };

/** Only Cluj-Napoca has the file. */
export const FLOW_PLACE = 'cluj-napoca';
export const FLOW_FILE = 'flood-flow.geojson';
/** The manifest key the pipeline step writes. */
export const FLOW_KEY = 'flood-flow';
/** The one scenario shown: 1 in 100 years. */
export const FLOW_RP = 100;

/** The honesty label, the same words as the pipeline's (flood_flow.LABEL). */
export const FLOW_LABEL: Record<Lang, string> = {
  en: 'direction estimated from the water surface slope, not an official product',
  ro: 'direcție estimată din panta suprafeței apei, nu un produs oficial',
};
export const FLOW_HONESTY = 'modelled';
export const FLOW_TIER = 'A';
/** The place credits behind the layer: the surface model, the official depth, the river lines. */
export const FLOW_CREDITS = ['copernicus-dem', 'anar-depth', 'osm'];

/** The per-cell arrows, each with its own computed angle. The median angle between the estimate and the river line
 *  is 37.6 degrees: a single arrow is rough, so the layer shows only the SENSE along the river. True draws the
 *  per-cell arrows as well, to compare the two; never on for a visitor. */
export const FLOW_CELL_ARROWS = false;

/** True when the query string carries `f=curgere` (alone, repeated or in a comma list). */
export function flowOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(FLOW_FLAG_ID);
}
