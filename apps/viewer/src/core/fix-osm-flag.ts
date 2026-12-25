// "Fix on OSM" on the public building card. Off, the card keeps its old "Correct it in OpenStreetMap" link at the
// place. Read once as the app loads (app/link-flags.ts sets `enabled`), before the app rewrites the link.
export const FIX_OSM_FLAG_ID = 'osm';

/** True = "Fix on OSM" on for every visitor at launch; false = only with `?f=osm`. */
export const FIX_OSM_DEFAULT = true;
export const FIX_OSM_FLAG = { enabled: FIX_OSM_DEFAULT };

/** True when "Fix on OSM" is on for this link: on at launch, else when the query string carries `f=osm`. */
export function fixOsmOn(search: string, byDefault: boolean = FIX_OSM_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(FIX_OSM_FLAG_ID);
}

/** `placement`: where the public button sits ('card' = the building card; 'none' = nowhere, even with the flag).
 *  `phone`: what a narrow screen gets first ('note-first' = the OSM note, then iD; 'note-only' = only the note; 'same'
 *  = as on a computer). A phone is the scale's compact class (under 600 px, core/breakpoints.ts). */
export const FIX_OSM_UI: { placement: 'card' | 'none'; phone: 'note-first' | 'note-only' | 'same' } = { placement: 'card', phone: 'note-first' };
