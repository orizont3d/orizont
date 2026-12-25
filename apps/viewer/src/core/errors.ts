// Errors the app did not catch (the course audit, F2): a script error or a rejected promise anywhere is kept here, a
// few at most, for the notice over the map; nothing leaves the browser from here (the short report a build with
// VITE_VITALS_URL sends is core/error-report.ts, which also listens to reportError below). The noise the browsers raise for harmless reasons (a ResizeObserver
// loop, an aborted fetch) is not kept.

// Background (a city's data asked on the globe, a layer the visitor may not have turned on, a file fetched ahead of
// time): never kept here, only the console and the report. Partial (something the visitor asked for did not load):
// kept, the notice shows one at a time, a calm sentence and a reference code (core/error-code.ts), never the message.
// Blocking (a part that threw while drawing): ui/ErrorBoundary.tsx. A part of the code that a new version replaced
// reloads the page once instead (core/chunk-error.ts reloadAfterUpdate).

import { isChunkError, reloadAfterUpdate } from './chunk-error';
import { codeOf, type Seen } from './error-code';
import { dataUnavailable, type DataFail } from '@orizont3d/data/get-data';

/** Where an error came from: a data file that did not arrive (`data unavailable:...`, @orizont3d/data/get-data), a lazy
 *  part of the code that did not load (core/chunk-error.ts), or anything else the page threw. */
export type ErrorSource = 'data' | 'chunk' | 'script';
/** `code` is the reference code shown to the visitor; `message` stays in this store and the console, never on screen. */
export interface CaughtError { message: string; at: number; source: ErrorSource; code: string }
/** The route the notice belongs to: the start globe, a city, a story playing. */
export type ErrorRoute = 'home' | 'city' | 'story';

export const sourceOf = (message: string): ErrorSource =>
  /^data unavailable: /.test(message) ? 'data' : isChunkError(message) || /unable to preload css/i.test(message) ? 'chunk' : 'script';
/** A missing data file only informs (the map goes on): the notice closes by itself. A part that did not load or a script
 *  error asks for a reload: that notice stays until it is closed. */
export const informative = (e: CaughtError) => e.source === 'data';
/** On the start globe a city's data and the lazy parts fetched ahead of time are not the visitor's concern: they are
 *  not kept there. */
const shownOn = (route: ErrorRoute | null, source: ErrorSource) => route !== 'home' || source === 'script';

const IGNORE = [/ResizeObserver loop/i, /AbortError/i, /The user aborted a request/i];
/** The browsers' harmless noise: neither kept here nor reported (core/error-report.ts). */
export const isNoise = (message: string) => IGNORE.some((r) => r.test(message));
let list: CaughtError[] = [];
let routeKey: string | null = null;
let route: ErrorRoute | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** Keeps an error (the last three, no repeats of the same message); `at` is the caller's clock. `seen` is what the report
 *  reads of the same error (core/error-code.ts), so the code matches its report row; without it, the message alone. */
export function keepError(message: string, at: number, seen?: Seen) {
  if (!message || isNoise(message) || list.some((e) => e.message === message)) return;
  const source = sourceOf(message);
  if (!shownOn(route, source)) return;
  list = [...list, { message, at, source, code: codeOf(seen ?? { message }) }].slice(-3);
  tell();
}

// The errors the page handles itself (a data file that did not arrive, a part a boundary caught) never reach the window's
// `error` event: they are passed to the report here (core/error-report.ts listens when the build reports at all).
const reported = new Set<(s: Seen) => void>();
export function reportError(seen: Seen) { reported.forEach((l) => { try { l(seen); } catch { /* never breaks the page */ } }); }
export function onReported(l: (s: Seen) => void) { reported.add(l); return () => { reported.delete(l); }; }

/** The app says where the visitor is: `key` names the route (the globe, a city, a story), `kind` its type. A new route
 *  empties the notice: an error of the page left behind is not this page's. The first call (the app's start) keeps only
 *  what the route shows. */
export function setErrorRoute(key: string, kind: ErrorRoute) {
  if (key === routeKey) return;
  const first = routeKey === null;
  routeKey = key; route = kind;
  const kept = first ? list.filter((e) => shownOn(kind, e.source)) : [];
  if (kept.length !== list.length) { list = kept; tell(); }
}
export function dismissErrors() { list = []; tell(); }
/** For the tests: forget the route as well (the app's start again). */
export function resetErrors() { list = []; routeKey = null; route = null; tell(); }
export const caughtErrors = () => list;
export function onErrors(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export { messageOf } from './error-code';

/** An error event of the window (core/error-code.ts seenOf): a part of the code a new version replaced reloads the page
 *  once (core/chunk-error.ts), anything else is kept for the notice. */
export function takeError(seen: Seen | null, at: number) {
  if (!seen?.message) return;
  if (sourceOf(seen.message) === 'chunk' && reloadAfterUpdate()) return;
  keepError(seen.message, at, seen);
}

/** A data file that did not arrive (@orizont3d/data/get-data): reported in a build that reports; in the notice only when the
 *  visitor asked for it (a layer's file, `background`, stays in the console and the report). */
export function takeDataFail(f: DataFail, at: number) {
  const seen = { message: dataUnavailable(f) };
  reportError(seen);
  if (!f.background) keepError(seen.message, at, seen);
}
