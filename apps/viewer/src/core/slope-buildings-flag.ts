// The buildings on a slope seated on their lowest ground (core/drape.ts seatOnSlope), the roofs on their walls, the
// TimeWalk walls down to the lowest ground. OFF for every visitor without `?f=cladiri-panta` (also in a list:
// `?f=cladiri-panta,other`) until it is reviewed in the browser. Off, the volumes, the roofs and the reveal stand on
// the ground as before the change: the highest sampled corner and MapLibre's 10 m basement, the roofs at the first
// vertex. The link is read once as the app loads (app/link-flags.ts sets `enabled`), before the app rewrites it.
export const SLOPE_BUILDINGS_FLAG_ID = 'cladiri-panta';
export const SLOPE_BUILDINGS_FLAG = { enabled: false };

/** True when the query string carries `f=cladiri-panta` (alone, repeated or in a comma list). */
export function slopeBuildingsOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(SLOPE_BUILDINGS_FLAG_ID);
}
