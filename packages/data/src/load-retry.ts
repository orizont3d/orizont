// A chunk that fails to load (a flaky network, or a deploy that replaced the files under an open tab) used to end in
// a blank panel. The dynamic import is tried again a few times, with a growing pause; only when every try fails does
// the error reach the nearest boundary, which says what stopped and offers the reload (ui/ErrorBoundary.tsx).
// Standard practice (the retry-then-surface pattern), not a heuristic of ours: no new behaviour when the first try works.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface RetryOptions { tries?: number; baseMs?: number; wait?: (ms: number) => Promise<void> }

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `load`; when it rejects, tries again after baseMs, 2 x baseMs, ... up to `tries` attempts in all (default 3). */
export async function withRetry<T>(load: () => Promise<T>, { tries = 3, baseMs = 400, wait = pause }: RetryOptions = {}): Promise<T> {
  let last: unknown;
  for (let i = 0; i < Math.max(1, tries); i++) {
    try { return await load(); } catch (e) { last = e; if (i < tries - 1) await wait(baseMs * 2 ** i); }
  }
  throw last;
}

/** React.lazy with the retry: a drop-in for `lazy`. */
// oxlint-disable-next-line typescript/no-explicit-any
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>, options?: RetryOptions): LazyExoticComponent<T> {
  return lazy(() => withRetry(load, options));
}
