// When the chips of the places next door show: on a city view, not on the globe where every village at the edge
// ("POPESTI · 1 KM") would stack up. Wide views need a floor too: below it the frame holds half a country, not a
// neighbourhood.
export const EDGE_CHIPS_MAX_ZOOM = 13.6;
export const EDGE_CHIPS_MIN_ZOOM = 5;

export function edgeChipsShown(zoom: number | undefined, globe: boolean): boolean {
  return zoom !== undefined && !globe && zoom <= EDGE_CHIPS_MAX_ZOOM && zoom >= EDGE_CHIPS_MIN_ZOOM;
}

// In the new layout (`?f=panouri-pliabile` / `?f=panouri-noi`) the direction chips are off by default; `?f=directii`
// brings them back. The old layout keeps them as they were.
export const EDGE_CHIPS_FLAG = 'directii';
const flagsOf = (search: string) => new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase());
export function edgeChipsWanted(search: string): boolean {
  const f = flagsOf(search);
  if (f.includes(EDGE_CHIPS_FLAG)) return true;
  return !(f.includes('panouri-pliabile') || f.includes('panouri-noi'));
}
