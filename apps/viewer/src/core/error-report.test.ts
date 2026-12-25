// An error nobody caught leaves the page only when the build has VITE_VITALS_URL, as six fields (the privacy page:
// "the error message, the file and line, the page path, the browser and device type"), 5 per visit at most, each
// (message, file, line) once. These tests fail if anything else is sent.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { codeOf, refCode } from './error-code';
import { reportError } from './errors';
import { browserOf, deviceOf, ERRORS_PER_VISIT, errorsEndpoint, fileOf, firstFrame, installErrorReports, MESSAGE_MAX, messageText, type ReportEnv } from './error-report';

const APP = 'https://stories.maptheclouds.com';
const CHROME_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const KEYS = ['browser', 'device', 'file', 'line', 'message', 'path'];

function fakeWindow() {
  const ls = new Map<string, Set<(e: Event) => void>>();
  const target = {
    addEventListener: (t: string, f: (e: Event) => void) => { if (!ls.has(t)) ls.set(t, new Set()); ls.get(t)!.add(f); },
    removeEventListener: (t: string, f: (e: Event) => void) => { ls.get(t)?.delete(f); },
  };
  const fire = (e: Record<string, unknown>) => { for (const f of [...(ls.get(e.type as string) ?? [])]) f(e as unknown as Event); };
  const count = () => [...ls.values()].reduce((n, s) => n + s.size, 0);
  return { target: target as unknown as Window, fire, count };
}

const errorEvent = (message: string, filename: string, lineno: number, colno: number, error?: unknown) => ({ type: 'error', message, filename, lineno, colno, error });
const rejection = (reason: unknown) => ({ type: 'unhandledrejection', reason });

const kit = (over: Partial<ReportEnv> = {}) => {
  const w = fakeWindow();
  const send = vi.fn((_u: string, _b: string) => true);
  const stop = installErrorReports({ url: 'https://vitals.maptheclouds.com/', send, target: w.target, origin: () => APP,
    path: () => '/', ua: () => CHROME_MAC, ...over });
  const bodies = () => send.mock.calls.map((c) => JSON.parse(c[1]) as Record<string, unknown>);
  return { ...w, send, stop, bodies };
};

describe('error reports', () => {
  it('sends NOTHING without a URL (or with a bad one): nothing is even listened to', () => {
    for (const url of [undefined, null, '', 'not a url', 'http://vitals.example.org/']) {
      const k = kit({ url });
      expect(k.stop).toBeNull();
      expect(k.count()).toBe(0);
      k.fire(errorEvent('Uncaught TypeError: x is undefined', `${APP}/assets/index-abc.js`, 1, 2));
      expect(k.send).not.toHaveBeenCalled();
    }
  });

  it('goes to /errors on the vitals origin', () => {
    expect(errorsEndpoint('https://vitals.maptheclouds.com/')).toBe('https://vitals.maptheclouds.com/errors');
    expect(errorsEndpoint('https://staging.example.invalid/v')).toBe('https://staging.example.invalid/errors');
    expect(errorsEndpoint('http://localhost:8787/')).toBe('http://localhost:8787/errors');
    expect(errorsEndpoint('')).toBeNull();
    const k = kit();
    k.fire(errorEvent('boom', `${APP}/assets/a.js`, 3, 4));
    expect(k.send.mock.calls[0][0]).toBe('https://vitals.maptheclouds.com/errors');
  });

  it('the payload: exactly six keys, the file as a path, the page path without query or hash', () => {
    const k = kit({ path: () => '/' });
    k.fire(errorEvent('Uncaught TypeError: x is undefined', `${APP}/assets/index-AbC12.js?v=3#frag`, 12, 3456));
    expect(k.bodies()).toEqual([{ message: 'Uncaught TypeError: x is undefined', file: '/assets/index-AbC12.js', line: 12,
      path: '/', browser: 'chrome', device: 'desktop' }]);
    expect(Object.keys(k.bodies()[0]).sort()).toEqual(KEYS);
  });

  it('a page URL with ?query and #hash gives only its pathname', () => {
    // location.pathname never has them; the reporter is given only that, and pathOf closes the shape anyway
    const k = kit({ path: () => new URL(`${APP}/privacy.html?place=cluj-napoca&story=25-cer&email=a@b.ro#step-3`).pathname });
    k.fire(errorEvent('boom', `${APP}/assets/a.js`, 1, 1));
    const raw = k.send.mock.calls[0][1];
    expect(JSON.parse(raw).path).toBe('/privacy.html');
    for (const bad of ['place', 'cluj', 'story', 'email', '?', '#', 'step-3']) expect(raw).not.toContain(bad);
  });

  it('a stack trace gives only the first frame\'s file:line (and column), nothing of the rest', () => {
    const err = new Error('Cannot read properties of undefined (reading \'x\')');
    err.stack = `TypeError: Cannot read properties of undefined (reading 'x')\n    at draw (${APP}/assets/map-9f8e.js?t=1:7:1201)\n`
      + `    at secretFunctionName (${APP}/assets/other-1a2b.js:99:5)\n    at https://evil.example/inject.js:1:1`;
    const k = kit();
    k.fire(rejection(err));
    const [b] = k.bodies();
    expect(Object.keys(b).sort()).toEqual(KEYS);
    expect(b).toMatchObject({ file: '/assets/map-9f8e.js', line: 7 });
    const raw = k.send.mock.calls[0][1];
    for (const bad of ['secretFunctionName', 'other-1a2b', 'evil', 'draw', 't=1', '\\n']) expect(raw).not.toContain(bad);
    // Firefox and Safari frames
    expect(firstFrame(`draw@${APP}/assets/map.js:7:12\nnext@${APP}/assets/b.js:1:1`)).toEqual({ url: `${APP}/assets/map.js`, line: 7, col: 12 });
    expect(firstFrame('no frame here')).toBeNull();
    expect(firstFrame(undefined)).toBeNull();
  });

  it('a message that carries typed text is still only the message field: no extra field, no query, no email', () => {
    const typed = 'Invalid search "Strada Memorandumului 28, Ana Pop ana.pop@example.ro" at https://stories.maptheclouds.com/?q=ana%20pop#x';
    const k = kit();
    k.fire(errorEvent(typed, `${APP}/assets/a.js`, 1, 1));
    const [b] = k.bodies();
    expect(Object.keys(b).sort()).toEqual(KEYS);
    expect(b.message).toBe('Invalid search "Strada Memorandumului 28, Ana Pop [email]" at https://stories.maptheclouds.com/');
    expect(k.send.mock.calls[0][1]).not.toMatch(/ana\.pop@|q=|ana%20pop|#x/);
  });

  it('the message is cut to MESSAGE_MAX characters, control characters folded', () => {
    expect(MESSAGE_MAX).toBe(200);
    expect(messageText('a\n\tb\u0000c   d')).toBe('a b c d');
    expect(Array.from(messageText('é'.repeat(500)))).toHaveLength(MESSAGE_MAX);
    expect(messageText('😀'.repeat(300))).toBe('😀'.repeat(MESSAGE_MAX)); // never half a character
  });

  it('a file on another origin is "other"; no file is ""', () => {
    expect(fileOf('chrome-extension://abcdef/content.js', APP)).toBe('other');
    expect(fileOf('https://cdn.example.org/lib.js?k=1', APP)).toBe('other');
    expect(fileOf(`${APP}/assets/a.js#x`, APP)).toBe('/assets/a.js');
    expect(fileOf(`${APP}/${'a'.repeat(200)}.js`, APP)).toBe('other');
    expect(fileOf(undefined, APP)).toBe('');
    expect(fileOf('', APP)).toBe('');
  });

  it(`at most ${ERRORS_PER_VISIT} per visit, each (message, file, line) once`, () => {
    expect(ERRORS_PER_VISIT).toBe(5);
    const k = kit();
    const e = errorEvent('same', `${APP}/assets/a.js`, 10, 1);
    k.fire(e); k.fire(e); k.fire(errorEvent('same', `${APP}/assets/a.js`, 10, 99)); // same message, file and line: once
    expect(k.send).toHaveBeenCalledTimes(1);
    k.fire(errorEvent('same', `${APP}/assets/a.js`, 11, 1)); // another line: a new report
    expect(k.send).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 20; i++) k.fire(errorEvent(`error ${i}`, `${APP}/assets/a.js`, i, 1));
    expect(k.send).toHaveBeenCalledTimes(ERRORS_PER_VISIT);
  });

  it('the browsers\' noise is not reported', () => {
    const k = kit();
    k.fire(errorEvent('ResizeObserver loop completed with undelivered notifications.', '', 0, 0));
    k.fire(rejection(new DOMException('The operation was aborted.', 'AbortError')));
    expect(k.send).not.toHaveBeenCalled();
  });

  it('never throws: a send that throws, odd reasons, odd events', () => {
    const k = kit({ send: () => { throw new Error('beacon refused'); } });
    expect(() => k.fire(errorEvent('boom', `${APP}/a.js`, 1, 1))).not.toThrow();
    const k2 = kit();
    for (const reason of [undefined, null, 42, { status: 500 }, Object.create(null)]) expect(() => k2.fire(rejection(reason))).not.toThrow();
    expect(() => k2.fire({ type: 'error' })).not.toThrow();
    for (const b of k2.bodies()) expect(Object.keys(b).sort()).toEqual(KEYS);
  });

  it('the stop function removes both listeners', () => {
    const k = kit();
    expect(k.count()).toBe(2);
    k.stop!();
    expect(k.count()).toBe(0);
  });

  it('uses navigator.sendBeacon by default (text/plain, no fetch fallback); without it, it does not start', () => {
    const w = fakeWindow();
    const beacon = vi.fn(() => true);
    const fetchSpy = vi.fn();
    vi.stubGlobal('navigator', { sendBeacon: beacon, userAgent: CHROME_MAC });
    vi.stubGlobal('fetch', fetchSpy);
    try {
      installErrorReports({ url: 'https://vitals.maptheclouds.com/', target: w.target, origin: () => APP, path: () => '/' });
      w.fire(errorEvent('boom', `${APP}/a.js`, 1, 1));
      expect(beacon).toHaveBeenCalledTimes(1);
      expect(typeof (beacon.mock.calls[0] as unknown as [string, string])[1]).toBe('string');
      expect(fetchSpy).not.toHaveBeenCalled();
      vi.stubGlobal('navigator', {});
      expect(installErrorReports({ url: 'https://vitals.maptheclouds.com/', target: fakeWindow().target })).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('browser and device: coarse classes from the user agent, the user agent itself never sent', () => {
    const UA = {
      chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      tabAndroid: 'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ipad: 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
      firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
      edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
    };
    expect(browserOf(UA.chromeAndroid)).toBe('chrome'); expect(deviceOf(UA.chromeAndroid)).toBe('mobile');
    expect(browserOf(UA.tabAndroid)).toBe('chrome'); expect(deviceOf(UA.tabAndroid)).toBe('tablet');
    expect(browserOf(UA.iphone)).toBe('safari'); expect(deviceOf(UA.iphone)).toBe('mobile');
    expect(browserOf(UA.ipad)).toBe('safari'); expect(deviceOf(UA.ipad)).toBe('tablet');
    expect(browserOf(UA.firefox)).toBe('firefox'); expect(deviceOf(UA.firefox)).toBe('desktop');
    expect(browserOf(UA.edge)).toBe('chrome');
    expect(browserOf(UA.chromeIos)).toBe('chrome');
    expect(browserOf('curl/8.5')).toBe('other'); expect(deviceOf('')).toBe('desktop');
    const k = kit({ ua: () => UA.iphone });
    k.fire(errorEvent('boom', `${APP}/a.js`, 1, 1));
    const raw = k.send.mock.calls[0][1];
    expect(JSON.parse(raw)).toMatchObject({ browser: 'safari', device: 'mobile' });
    for (const bad of ['Mozilla', 'iPhone', 'AppleWebKit', '18_1']) expect(raw).not.toContain(bad);
  });

  it('adds no cookie, no storage key, no time stamp (nor does the code it shares with the page)', () => {
    for (const f of ['error-report.ts', 'error-code.ts']) {
      const src = readFileSync(resolve(__dirname, f), 'utf8');
      expect(src, f).not.toMatch(/document\.cookie|localStorage|sessionStorage|indexedDB|Date\.now|new Date|performance\.now/);
    }
  });

  // The code the visitor reads is computed from the row's message, file and line; nothing is added to the row.
  it('the reference code: the same for the same report fields, computable from a row, the row unchanged', () => {
    const k = kit();
    k.fire(errorEvent('Uncaught TypeError: x is undefined', `${APP}/assets/index-abc.js`, 12, 4));
    const row = k.bodies()[0] as { message: string; file: string; line: number };
    expect(Object.keys(row).sort()).toEqual(KEYS);
    const seen = { message: 'Uncaught TypeError: x is undefined', url: `${APP}/assets/index-abc.js`, line: 12, col: 4 };
    expect(codeOf(seen, APP)).toBe(refCode(row));
    expect(refCode(row)).toBe(refCode({ ...row }));
    expect(refCode(row)).toMatch(/^[2-9A-HJ-NP-Z]{5}$/);
    // the column, the page path, the browser and the device do not change it; the message, the file or the line do
    expect(codeOf({ ...seen, col: 99 }, APP)).toBe(refCode(row));
    expect(refCode({ ...row, line: 13 })).not.toBe(refCode(row));
    expect(refCode({ ...row, file: '/assets/other.js' })).not.toBe(refCode(row));
    expect(refCode({ ...row, message: 'boom' })).not.toBe(refCode(row));
    // a fixed vector, so a script on the server computes the same: FNV-1a 32 over UTF-8, the first 25 bits
    expect(refCode({ message: '', file: '', line: 0 })).toBe('PGLEX');
    k.stop!();
  });

  it('the errors the page handles itself (a data file, a boundary) are reported the same way, once', () => {
    const k = kit();
    reportError({ message: 'data unavailable: https://data.example/v1/data/x/manifest.json?k=1 (network error)' });
    reportError({ message: 'data unavailable: https://data.example/v1/data/x/manifest.json?k=1 (network error)' });
    expect(k.bodies()).toHaveLength(1);
    expect(k.bodies()[0]).toEqual({ message: 'data unavailable: https://data.example/v1/data/x/manifest.json (network error)', file: '', line: 0, path: '/', browser: 'chrome', device: 'desktop' });
    k.stop!();
    reportError({ message: 'after stop' });
    expect(k.bodies()).toHaveLength(1);
  });

  it('main.tsx loads it only behind VITE_VITALS_URL (the public build without the URL has no reporter)', () => {
    const main = readFileSync(resolve(__dirname, '../main.tsx'), 'utf8');
    expect(main).toMatch(/if \(VITALS_URL\)[^\n]*import\('\.\/core\/error-report'\)/);
    expect(main).not.toMatch(/^import[^\n]*error-report/m);
  });
});
