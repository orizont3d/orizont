// Pre-publication switches. Everything here is removed in one place at launch.
export { LAUNCH_AT, isLaunched } from './launch';

/** The tuning panel reachable from a button on the page, not only via?tune=1. */
import { PUBLIC } from './public-build';
export const PRELAUNCH_TUNE_BUTTON = !PUBLIC;   // Off in the public build (VITE_PUBLIC=1)
