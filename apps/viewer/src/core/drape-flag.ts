// The roads, the paving, the bridges and the sidewalks seated on the 3D terrain (core/drape.ts). OFF for every visitor
// without `?f=drapare` (also in a list: `?f=drapare,other`) until it is reviewed in the browser. Off, every layer
// draws as before the change: the sidewalks and kerbs extruded, the bridge decks level at the mean of their two ends,
// the paving at 0.03 m, the tunnel lines as the basemap draws them. The link is read once as the app loads
// (app/link-flags.ts sets `enabled`), before the app rewrites it.
export const DRAPE_FLAG_ID = 'drapare';
export const DRAPE_FLAG = { enabled: false };

/** True when the query string carries `f=drapare` (alone, repeated or in a comma list). */
export function drapeOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(DRAPE_FLAG_ID);
}
