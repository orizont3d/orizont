// The debug switches of the link (`?fxdebug=1`, `?space=skin|halo|flat`, `?tearDebug=1`) read in ONE place, and
// never in the public build (VITE_PUBLIC=1): a visitor's link cannot turn on a debug view. The test
// (debug-public.test.ts) fails on a debug switch read anywhere else, and on a debug helper outside the lab pages.
import { PUBLIC } from './public-build';

export function debugParam(name: string, search = typeof window !== 'undefined' ? window.location?.search ?? '' : ''): string | null {
  if (PUBLIC) return null;
  return new URLSearchParams(search).get(name);
}
