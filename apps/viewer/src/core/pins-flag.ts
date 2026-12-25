// `?f=pini` (also in a list: `?f=a,pini`) turns them on for the visit: a small "Your pins" panel over the map, pins
// kept in this browser only (core/pins.ts, key `od:pins:<place>`), no account and no server. Without the flag
// nothing is shown, nothing is read from or written to the browser, and the panel's code is not even fetched (a lazy
// chunk).
export const PINS_FLAG = 'pini';

/** True when the query string carries `f=pini` (alone, repeated or in a comma list). */
export function pinsOn(search: string = typeof location !== 'undefined' ? location.search : ''): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).includes(PINS_FLAG);
}
