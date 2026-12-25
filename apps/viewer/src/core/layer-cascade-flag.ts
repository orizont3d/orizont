// The layer cascade (local / global / unavailable) as the public sees it: the third group of the layer panel ("Not
// from this place's files") and the global modules (canopy, land cover, growth) drawn on the map's copy of the place.
// On for every visitor at launch when LAYER_CASCADE_DEFAULT is true. With it false, `?f=cascada` (alone, repeated or
// in a comma list: `?f=cascada,other`) turns it on for the session, read once as the page opens (as core/content.ts
// reads `?f=acces`), and without it the public build behaves as before the cascade; the resolver (core/layer-cascade)
// stays, pure and tested, for the catalog and checks.
export const LAYER_CASCADE_ID = 'cascada';

/** True = the cascade for every visitor at launch; false = only with `?f=cascada`. */
export const LAYER_CASCADE_DEFAULT = true;

/** True when the cascade is on for this link: on at launch, else when the query string carries `f=cascada`. */
export function layerCascadeOn(search: string, byDefault: boolean = LAYER_CASCADE_DEFAULT): boolean {
  if (byDefault) return true;
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(LAYER_CASCADE_ID);
}

/** The visit's flag: on at launch; with the default false, `enabled` only when the page was opened with `?f=cascada`. */
export const LAYER_CASCADE_FLAG = { enabled: layerCascadeOn(typeof location !== 'undefined' ? location.search : '') } as const;
