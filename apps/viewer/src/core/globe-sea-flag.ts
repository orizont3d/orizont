// The sea on the dark face of the small globe (the end card, the clip's start / end disc, ui/mini-globe-draw.ts)
// coloured from the water mask (textures/earth-water.png), so the ocean reads as sea at night. Off, nothing changes:
// the mask is not requested and the globe is drawn exactly as before (skinColour's sea = 0). Read once as the app
// loads (app/link-flags.ts sets `enabled`), before the app rewrites the link.
export const GLOBE_SEA_FLAG_ID = 'mare-glob';
export const GLOBE_SEA_FLAG = { enabled: false };

/** True when the query string carries `f=mare-glob` (alone, repeated or in a comma list). */
export function globeSeaOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(GLOBE_SEA_FLAG_ID);
}
