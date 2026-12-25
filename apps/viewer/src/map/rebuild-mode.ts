// How the map takes a new step. The switch back without a revert: `?rebuild=legacy` on the link, or REBUILD_DEFAULT
// below for every page (the export too).
export type RebuildMode = 'state' | 'legacy';

export const REBUILD_DEFAULT: RebuildMode = 'state';

/** The mode of a page: `?rebuild=legacy` or `?rebuild=state`, else the default. */
export function rebuildModeOf(search: string, fallback: RebuildMode = REBUILD_DEFAULT): RebuildMode {
  const q = new URLSearchParams(search).get('rebuild');
  return q === 'legacy' || q === 'state' ? q : fallback;
}
