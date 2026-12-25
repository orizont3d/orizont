// `?f=glob-f2` (also in a list: `?f=howto,glob-f2`) turns three things on for the visit:
//   1. beside "N map stories", the count of places where a story could be made (core/start-possible.ts);
//   2. a plain visit opens on the last zone seen, kept in this browser only (core/last-zone.ts);
//   3. a hover state on the globe's place points, the same as their keyboard focus, on 44 px targets (start-globe.css).
// Without the flag nothing changes: no request, nothing written to or read from the browser storage, the same labels.
// Read once as the app loads (app/link-flags.ts sets `enabled`), before the app rewrites the link.
export const GLOBE_F2_FLAG_ID = 'glob-f2';
export const GLOBE_F2_FLAG = { enabled: false };

/** True when the query string carries `f=glob-f2` (alone, repeated or in a comma list). */
export function globeF2On(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(GLOBE_F2_FLAG_ID);
}

/** `possibleFrom`: what "places where one could be made" counts. 'geonames' = the rows of the place name index the
 *  search reads (data/geonames/index.json, GeoNames cities500); 'places' = the places this build ships that have no
 *  story yet (no request at all). `byIp`: opening on the visitor's approximate place from the address. Kept here as
 *  the one switch a later build would read. `keepAfterGlobe`: "Back to the globe" does not forget the last zone (the
 *  next plain visit still opens on it). */
export const GLOBE_F2: { possibleFrom: 'geonames' | 'places'; byIp: false; keepAfterGlobe: boolean } = { possibleFrom: 'geonames', byIp: false, keepAfterGlobe: true };
