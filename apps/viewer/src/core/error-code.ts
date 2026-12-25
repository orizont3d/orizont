// The visitor never reads a raw error, only a calm sentence and a short reference code ("Code: A7K2Q").
//          CODE_ALPHABET (5 bits each, the highest bits first)
// where message, file and line are the report's own fields (messageText, fileOf, the first frame's line, below).
// The alphabet has no 0 / O and no 1 / I, so a code read aloud or typed back is never ambiguous.
// The pure parts of the report (the message closed, the file, the first frame) live here, so the page can compute the
// code without the reporter itself, which stays out of a build without VITE_VITALS_URL.

/** The message is cut to this many characters. */
export const MESSAGE_MAX = 200;
/** 32 symbols: the digits 2 to 9 and the letters without I and O. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;

/** The message of anything thrown or rejected. */
export function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === 'string') return e;
  try { return JSON.stringify(e) ?? String(e); } catch { return String(e); }
}

/** The message, closed: no control characters, whitespace folded, URLs cut to their path, email-like words blanked. */
export function messageText(raw: string): string {
  const s = raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"`()<>]*/gi, (u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return u.replace(/[?#].*$/, ''); } })
    .replace(/[^\s'"`()<>@]+@[^\s'"`()<>@]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, MESSAGE_MAX).join('');
}

/** A script URL as its path on the app's own origin; "other" for any other origin, "" when there is none. */
export function fileOf(url: string | undefined, origin: string): string {
  if (!url) return '';
  try {
    const u = new URL(url, origin);
    if (u.origin !== origin) return 'other';
    return /^\/[A-Za-z0-9/._-]{0,127}$/.test(u.pathname) ? u.pathname : 'other';
  } catch { return ''; }
}

export const whole = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(10_000_000, Math.floor(n)) : 0);

/** The first frame of a stack (Chrome "at f (url:1:2)", Firefox and Safari "f@url:1:2"): its URL, line, column. */
export function firstFrame(stack: unknown): { url: string; line: number; col: number } | null {
  if (typeof stack !== 'string') return null;
  const m = /([a-z][a-z0-9+.-]*:\/\/[^\s()]*?):(\d+):(\d+)/i.exec(stack);
  return m ? { url: m[1], line: whole(Number(m[2])), col: whole(Number(m[3])) } : null;
}

/** What is known of an error before it is closed into a report. */
export interface Seen { message: string; url?: string; line?: number; col?: number; stack?: unknown }

/** Anything thrown (a rejected promise, an error a boundary caught), read the way a rejection is reported. */
export function seenOfThrown(e: unknown): Seen {
  return e instanceof Error ? { message: `${e.name}: ${e.message}`, stack: e.stack } : { message: messageOf(e) };
}

/** What an `error` or `unhandledrejection` event says, read without trusting its shape. */
export function seenOf(ev: Event): Seen | null {
  if (ev.type === 'unhandledrejection') return seenOfThrown((ev as PromiseRejectionEvent).reason);
  const e = ev as ErrorEvent;
  const err = e.error as unknown;
  return { message: e.message || messageOf(err), url: e.filename || undefined, line: e.lineno, col: e.colno, stack: err instanceof Error ? err.stack : undefined };
}

export interface CodeFields { message: string; file: string; line: number }

/** The three fields of the report the code is computed from. */
export function fieldsOf(e: Seen, origin: string): CodeFields {
  const frame = e.url ? { url: e.url, line: whole(e.line) } : firstFrame(e.stack);
  return { message: messageText(e.message), file: fileOf(frame?.url, origin), line: frame?.line ?? 0 };
}

/** The reference code of a report row: the same fields give the same code, in the page and on the server. Pure. */
export function refCode({ message, file, line }: CodeFields): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(`${message}\n${file}\n${line}`)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[(h >>> (27 - 5 * i)) & 31];
  return out;
}

const pageOrigin = () => (typeof location !== 'undefined' ? location.origin : '');
/** The code of what the page saw (its origin decides the report's `file`). */
export const codeOf = (e: Seen, origin = pageOrigin()) => refCode(fieldsOf(e, origin));
