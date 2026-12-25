import { isNoise, onReported } from './errors';
import { fieldsOf, seenOf, type Seen } from './error-code';
import { pathOf, vitalsEndpoint } from './vitals-send';

export { MESSAGE_MAX, messageText, fileOf, firstFrame, seenOf, type Seen } from './error-code';

/** At most this many reports leave one page visit. */
export const ERRORS_PER_VISIT = 5;
/** The route of the vitals Worker that takes the reports (edge/vitals/src/handler.ts). */
export const ERRORS_PATH = '/errors';

export type Browser = 'chrome' | 'firefox' | 'safari' | 'other';
export type Device = 'mobile' | 'tablet' | 'desktop';
export interface ErrorReport { message: string; file: string; line: number; path: string; browser: Browser; device: Device }

/** The reports' endpoint: the vitals endpoint's origin with ERRORS_PATH; null when there is no vitals endpoint. */
export function errorsEndpoint(raw: string | undefined | null): string | null {
  const base = vitalsEndpoint(raw);
  return base ? new URL(ERRORS_PATH, base).href : null;
}

/** Four families from the user agent (Edge, Opera and the other Chromium browsers count as chrome). */
export function browserOf(ua: string): Browser {
  if (/Firefox\/|FxiOS\//.test(ua)) return 'firefox';
  if (/Chrome\/|CriOS\/|Chromium\//.test(ua)) return 'chrome';
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'safari';
  return 'other';
}

/** Three classes from the user agent (an iPad that says it is a Mac counts as desktop). */
export function deviceOf(ua: string): Device {
  if (/iPad|Tablet|PlayBook|Silk\//.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/.test(ua)) return 'mobile';
  return 'desktop';
}

/** The one object that is sent: these six fields and nothing else. */
export function reportOf(e: Seen, at: { origin: string; path: string; ua: string }): ErrorReport {
  return { ...fieldsOf(e, at.origin), path: pathOf(at.path), browser: browserOf(at.ua), device: deviceOf(at.ua) };
}

export interface ReportEnv {
  url: string | null | undefined;
  send?: (url: string, body: string) => boolean;
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  origin?: () => string;
  path?: () => string;
  ua?: () => string;
}

/** Installs the reporter (main.tsx calls it once). Returns a stop function, or null when it does not start (no URL, no
 *  sendBeacon): then nothing is listened to and nothing is ever sent. */
export function installErrorReports(env: ReportEnv): (() => void) | null {
  const url = errorsEndpoint(env.url);
  if (!url) return null;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const send = env.send ?? (nav && typeof nav.sendBeacon === 'function' ? (u: string, b: string) => nav.sendBeacon(u, b) : undefined);
  const target = env.target ?? (typeof window !== 'undefined' ? window : undefined);
  if (!send || !target) return null;
  const origin = env.origin ?? (() => location.origin);
  const path = env.path ?? (() => location.pathname);
  const ua = env.ua ?? (() => (nav ? nav.userAgent : ''));
  const sent = new Set<string>();
  const onSeen = (seen: Seen | null) => {
    try {
      if (sent.size >= ERRORS_PER_VISIT) return;
      if (!seen || !seen.message || isNoise(seen.message)) return;
      const r = reportOf(seen, { origin: origin(), path: path(), ua: ua() });
      const key = `${r.message}\n${r.file}\n${r.line}`;
      if (!r.message || sent.has(key)) return;
      sent.add(key);
      send(url, JSON.stringify(r));
    } catch { /* the reporter never throws; a report that fails is dropped, never retried */ }
  };
  const onError = (ev: Event) => { try { onSeen(seenOf(ev)); } catch { /* never throws */ } };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onError);
  const stopReported = onReported(onSeen);
  return () => { target.removeEventListener('error', onError); target.removeEventListener('unhandledrejection', onError); stopReported(); };
}
