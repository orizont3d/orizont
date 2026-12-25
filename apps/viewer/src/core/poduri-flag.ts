// The bridges of Cluj-Napoca drawn by type (core/bridge-model.ts, core/bridges-cluj.ts): piers in the river,
// abutments, the deck's thickness, a railing or a solid parapet, arches and trusses where the bridge has them, lamp
// posts. Off, the bridges layer builds exactly what it built before (three/bridges-layer-off.test.ts). Read once as
// the app loads (app/link-flags.ts sets `enabled`), before the app rewrites the link.
export const PODURI_FLAG_ID = 'poduri';
export const PODURI_FLAG = { enabled: false };

/** True when the query string carries `f=poduri` (alone, repeated or in a comma list). */
export function poduriOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim()).includes(PODURI_FLAG_ID);
}
