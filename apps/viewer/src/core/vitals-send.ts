// ON for every visitor of a build that has VITE_VITALS_URL (VITALS_DEFAULT). Without the URL nothing is sent and this
// module is not even in the bundle (main.tsx imports it lazily behind the URL). `?f=vitals-off` (alone, repeated or in
// a comma list) stops it for the visit; `?f=vitals` turns it on for a visit when VITALS_DEFAULT is false (the way
// back: VITALS_DEFAULT = false, then the gate). What leaves the page, once, on the first `visibilitychange: hidden`
// (the moment web.dev and the web-vitals library report at): the page path (no query, no hash), a coarse device class
// and four numbers (LCP, INP, CLS from core/vitals.ts, TTFB from the navigation entry). No cookie, no storage key, no
// id, no time stamp, no user agent. Sent with navigator.sendBeacon as text/plain (a "simple" request: no CORS
// preflight, nothing read back).
import { vitalsNow, type Vitals } from './vitals';
import { isBelow } from './breakpoints';

export const VITALS_FLAG = 'vitals';
export const VITALS_OFF_FLAG = 'vitals-off';
/** On at launch. False = back to "only with ?f=vitals". */
export const VITALS_DEFAULT = true;

/** Whether this visit sends: never with `f=vitals-off`; else the default, or `f=vitals` when the default is off. */
export function vitalsSendOn(search: string, byDefault: boolean = VITALS_DEFAULT): boolean {
  const asked = new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase());
  if (asked.includes(VITALS_OFF_FLAG)) return false;
  return byDefault || asked.includes(VITALS_FLAG);
}

/** The endpoint, only an absolute https URL; anything else is null. */
export function vitalsEndpoint(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))) return u.href;
  } catch { /* not a URL */ }
  return null;
}

export type Device = 'mobile' | 'tablet' | 'desktop';
/** Three classes only, from the pointer and the viewport width (never the user agent). */
export function deviceClass(coarse: boolean, width: number): Device {
  if (!coarse) return 'desktop';
  return isBelow(width, 'medium') ? 'mobile' : 'tablet';
}

/** The page path, cut to a closed shape: lowercase letters, digits, `/ . _ -`, at most 64 characters; else "/other". */
export function pathOf(pathname: string): string {
  return /^\/[a-z0-9/._-]{0,63}$/.test(pathname) ? pathname : '/other';
}

/** TTFB as web.dev measures it: responseStart of the navigation, from the activation for a prerendered page. */
export function ttfbOf(nav: { responseStart?: number; activationStart?: number } | undefined): number | null {
  if (!nav || !(typeof nav.responseStart === 'number') || nav.responseStart <= 0) return null;
  return Math.max(0, Math.round(nav.responseStart - (nav.activationStart ?? 0)));
}

export interface Payload { v: 1; path: string; device: Device; lcp: number | null; inp: number | null; cls: number | null; ttfb: number | null }
const num = (x: number | null | undefined, d = 0) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Number(x.toFixed(d)) : null);

/** The one object that is sent: these seven fields and nothing else. */
export function payloadOf(v: Vitals | null, ttfb: number | null, path: string, device: Device): Payload {
  return { v: 1, path: pathOf(path), device, lcp: num(v?.lcp.value), inp: num(v?.inp.value), cls: num(v?.cls.value, 4), ttfb: num(ttfb) };
}

export interface BeaconEnv {
  search: string;
  /** VITALS_DEFAULT unless given (the tests pass false for the off path). */
  byDefault?: boolean;
  url: string | null | undefined;
  send?: (url: string, body: string) => boolean;
  read?: () => Vitals | null;
  nav?: () => { responseStart?: number; activationStart?: number } | undefined;
  path?: () => string;
  device?: () => Device;
  doc?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
}

/** Starts the sender (main.tsx calls it once). Returns a stop function, or null when it does not start (vitals-off, no
 *  URL, no sendBeacon): then nothing is listened to and nothing is ever sent. */
export function startVitalsBeacon(env: BeaconEnv): (() => void) | null {
  const url = vitalsEndpoint(env.url);
  if (!url || !vitalsSendOn(env.search, env.byDefault ?? VITALS_DEFAULT)) return null;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const send = env.send ?? (nav && typeof nav.sendBeacon === 'function' ? (u: string, b: string) => nav.sendBeacon(u, b) : undefined);
  const doc = env.doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!send || !doc) return null;
  const read = env.read ?? vitalsNow;
  const navEntry = env.nav ?? (() => (typeof performance !== 'undefined' ? (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined) : undefined));
  const path = env.path ?? (() => (typeof location !== 'undefined' ? location.pathname : '/'));
  const device = env.device ?? (() => deviceClass(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, typeof innerWidth === 'number' ? innerWidth : 1280));
  let sent = false;
  const onHidden = () => {
    if (sent || doc.visibilityState !== 'hidden') return;
    sent = true;
    try { send(url, JSON.stringify(payloadOf(read(), ttfbOf(navEntry()), path(), device()))); } catch { /* a refused beacon is dropped, never retried */ }
    stop();
  };
  const stop = () => doc.removeEventListener('visibilitychange', onHidden);
  doc.addEventListener('visibilitychange', onHidden);
  return stop;
}
