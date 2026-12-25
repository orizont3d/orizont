// A place's `visible` flag in its place.json: false keeps it off the start globe and the panel's list (and out of
// the globe's "· N" groups) until its day comes; it stays reachable by a direct link, a story or the tour. Missing
// = true, so nothing changes for a place that does not say.
import type { Place } from './types';
export const shownOnHome = (p: Pick<Place, 'visible'> | undefined) => !!p && p.visible !== false;
