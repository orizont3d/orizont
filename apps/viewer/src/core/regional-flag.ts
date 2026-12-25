// The one reversible switch is REGIONAL_PUBLIC.
//   - public build (VITE_PUBLIC=1): the page does not mount and its chunk is not built; a visitor with `?regional=1`
//     gets the normal app, no error. The city profile's links to the page are not drawn either.
// To open it in public: set REGIONAL_PUBLIC = true (and publish data/ro/regional/ on the data host, gap G2).
import { lazy } from 'react';
import { isRegionalRoute } from './regional/route';

export const REGIONAL_PUBLIC = false;

export function regionalMounts(isPublic: boolean, publicOn: boolean = REGIONAL_PUBLIC): boolean {
  return !isPublic || publicOn;
}

/** This build's answer, a compile-time constant (Vite replaces import.meta.env), so the public build drops the page's chunk. */
export const REGIONAL_ON: boolean = import.meta.env.VITE_PUBLIC !== '1' || REGIONAL_PUBLIC;

/** The page opens for this link in this build: the route asked (`?regional=1`) and the build mounts it. */
export function regionalRoute(search: string, on: boolean = REGIONAL_ON): boolean {
  return on && isRegionalRoute(search);
}

/** The page itself, a lazy chunk; null where it does not mount. Declared HERE, next to the switch, on purpose: with the
 *  condition written in this module the public build drops the chunk (RegionalView-*.js / .css). The same condition
 *  read through an imported constant in main.tsx left the chunk in dist-public, unreferenced. */
export const RegionalAnalysis = (import.meta.env.VITE_PUBLIC !== '1' || REGIONAL_PUBLIC)
  ? lazy(() => import('../ui/RegionalView').then((m) => ({ default: m.RegionalAnalysis })))
  : null;
