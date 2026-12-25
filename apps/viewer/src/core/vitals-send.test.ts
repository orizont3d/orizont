// The field Web Vitals leave the page only when the build has an endpoint URL; on at launch, `?f=vitals-off` stops it
// for a visit. Then once, by sendBeacon, with the path, a device class and four numbers (no id, no query, no cookie,
// no storage key).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Vitals } from './vitals';
import { deviceClass, pathOf, payloadOf, startVitalsBeacon, ttfbOf, VITALS_DEFAULT, VITALS_FLAG, VITALS_OFF_FLAG, vitalsEndpoint, vitalsSendOn } from './vitals-send';

const VITALS: Vitals = {
  lcp: { value: 1834.6, rating: 'good' }, inp: { value: 120, rating: 'good' }, cls: { value: 0.031234, rating: 'good' },
  interactions: 3, url: '/?place=cluj-napoca&story=25-cer&email=a@b.ro#x', supported: ['largest-contentful-paint', 'event', 'layout-shift'],
};

function fakeDoc() {
  const ls = new Set<() => void>();
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_t: string, f: () => void) => { ls.add(f); },
    removeEventListener: (_t: string, f: () => void) => { ls.delete(f); },
  };
  const hide = () => { doc.visibilityState = 'hidden'; for (const f of [...ls]) f(); };
  const show = () => { doc.visibilityState = 'visible'; for (const f of [...ls]) f(); };
  return { doc: doc as unknown as Document, hide, show, listeners: ls };
}

const env = (over: Partial<Parameters<typeof startVitalsBeacon>[0]> = {}) => {
  const d = fakeDoc();
  const send = vi.fn((_u: string, _b: string) => true);
  const stop = startVitalsBeacon({
    search: '?f=vitals', url: 'https://vitals.example.org/v', send, doc: d.doc, read: () => VITALS,
    nav: () => ({ responseStart: 412.7, activationStart: 0 }), path: () => '/', device: () => 'mobile', ...over,
  });
  return { ...d, send, stop };
};

describe('Web Vitals sender', () => {
  it('on at launch: on without a parameter, off with ?f=vitals-off (alone, in a list, repeated)', () => {
    expect(VITALS_DEFAULT).toBe(true);
    expect(VITALS_FLAG).toBe('vitals');
    expect(VITALS_OFF_FLAG).toBe('vitals-off');
    expect(vitalsSendOn('')).toBe(true);
    expect(vitalsSendOn('?place=cluj-napoca')).toBe(true);
    expect(vitalsSendOn('?f=vitals-off')).toBe(false);
    expect(vitalsSendOn('?f=howto,vitals-off')).toBe(false);
    expect(vitalsSendOn('?f=vitals&f=VITALS-OFF')).toBe(false);
  });

  it('the way back (VITALS_DEFAULT false): off without the parameter, on with ?f=vitals alone, in a list or repeated', () => {
    expect(vitalsSendOn('', false)).toBe(false);
    expect(vitalsSendOn('?place=cluj-napoca', false)).toBe(false);
    expect(vitalsSendOn('?f=howto', false)).toBe(false);
    expect(vitalsSendOn('?vitals=1', false)).toBe(false); // the console switch of core/vitals.ts sends nothing
    expect(vitalsSendOn('?f=vitals', false)).toBe(true);
    expect(vitalsSendOn('?f=howto,vitals', false)).toBe(true);
    expect(vitalsSendOn('?f=howto&f=VITALS', false)).toBe(true);
    expect(vitalsSendOn('?f=vitals,vitals-off', false)).toBe(false);
  });

  it('the endpoint: https only (http for localhost), anything else is no endpoint', () => {
    expect(vitalsEndpoint(undefined)).toBeNull();
    expect(vitalsEndpoint('')).toBeNull();
    expect(vitalsEndpoint('vitals.maptheclouds.com')).toBeNull();
    expect(vitalsEndpoint('http://vitals.example.org/v')).toBeNull();
    expect(vitalsEndpoint('javascript:alert(1)')).toBeNull();
    expect(vitalsEndpoint('https://vitals.example.org/v')).toBe('https://vitals.example.org/v');
    expect(vitalsEndpoint('http://localhost:8787/v')).toBe('http://localhost:8787/v');
  });

  it('sends NOTHING with ?f=vitals-off, or with the default off and no ?f=vitals, even with a URL', () => {
    for (const over of [{ search: '?f=vitals-off' }, { search: '', byDefault: false }]) {
      const e = env(over);
      expect(e.stop).toBeNull();
      expect(e.listeners.size).toBe(0);
      e.hide();
      expect(e.send).not.toHaveBeenCalled();
    }
  });

  it('on at launch: a plain visit (no parameter) sends once', () => {
    const e = env({ search: '?place=cluj-napoca' });
    e.hide();
    expect(e.send).toHaveBeenCalledTimes(1);
  });

  it('sends NOTHING without a URL (or with a bad one), even with the flag on', () => {
    for (const url of [undefined, '', 'not a url', 'http://vitals.example.org/v']) {
      const e = env({ url });
      expect(e.stop).toBeNull();
      e.hide();
      expect(e.send).not.toHaveBeenCalled();
    }
  });

  it('uses navigator.sendBeacon by default, once, on the first hidden', () => {
    const d = fakeDoc();
    const beacon = vi.fn(() => true);
    const fetchSpy = vi.fn();
    vi.stubGlobal('navigator', { sendBeacon: beacon });
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const stop = startVitalsBeacon({ search: '?f=vitals', url: 'https://vitals.example.org/v', doc: d.doc, read: () => VITALS,
        nav: () => ({ responseStart: 300 }), path: () => '/', device: () => 'desktop' });
      expect(stop).toBeTypeOf('function');
      expect(beacon).not.toHaveBeenCalled(); // nothing while the page is visible
      d.hide(); d.show(); d.hide();
      expect(beacon).toHaveBeenCalledTimes(1);
      const [url, body] = beacon.mock.calls[0] as unknown as [string, string];
      expect(url).toBe('https://vitals.example.org/v');
      expect(typeof body).toBe('string'); // text/plain: a simple request, no preflight
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it('without sendBeacon in the browser it does not start (no fetch fallback)', () => {
    const d = fakeDoc();
    vi.stubGlobal('navigator', {});
    try { expect(startVitalsBeacon({ search: '?f=vitals', url: 'https://vitals.example.org/v', doc: d.doc })).toBeNull(); }
    finally { vi.unstubAllGlobals(); }
  });

  it('the payload: seven fields, no identifier, no query, no hash, no time stamp', () => {
    const e = env({ path: () => '/' });
    e.hide();
    const body = JSON.parse(e.send.mock.calls[0][1]);
    expect(Object.keys(body).sort()).toEqual(['cls', 'device', 'inp', 'lcp', 'path', 'ttfb', 'v']);
    expect(body).toEqual({ v: 1, path: '/', device: 'mobile', lcp: 1835, inp: 120, cls: 0.0312, ttfb: 413 });
    const raw = e.send.mock.calls[0][1];
    for (const bad of ['place', 'story', 'email', '@', '?', '#', 'id', 'session', 'user', 'agent', 'time', 'url']) expect(raw).not.toContain(bad);
  });

  it('a path outside the closed shape is sent as /other; nulls stay null (not measured, never 0)', () => {
    expect(pathOf('/')).toBe('/');
    expect(pathOf('/privacy.html')).toBe('/privacy.html');
    expect(pathOf('/Ana.Pop@x.ro')).toBe('/other');
    expect(pathOf(`/${'a'.repeat(80)}`)).toBe('/other');
    const p = payloadOf(null, null, '/', 'desktop');
    expect(p).toEqual({ v: 1, path: '/', device: 'desktop', lcp: null, inp: null, cls: null, ttfb: null });
  });

  it('device class from the pointer and the width only; TTFB from the navigation entry', () => {
    expect(deviceClass(false, 400)).toBe('desktop');
    expect(deviceClass(true, 400)).toBe('mobile');
    expect(deviceClass(true, 1024)).toBe('tablet');
    expect(ttfbOf(undefined)).toBeNull();
    expect(ttfbOf({ responseStart: 0 })).toBeNull();
    expect(ttfbOf({ responseStart: 250.4 })).toBe(250);
    expect(ttfbOf({ responseStart: 900, activationStart: 700 })).toBe(200);
  });

  it('adds no cookie and no storage key', () => {
    const src = readFileSync(resolve(__dirname, 'vitals-send.ts'), 'utf8');
    expect(src).not.toMatch(/document\.cookie|localStorage|sessionStorage|indexedDB/);
  });

  it('main.tsx loads it only behind VITE_VITALS_URL (the public build without the URL has no sender)', () => {
    const main = readFileSync(resolve(__dirname, '../main.tsx'), 'utf8');
    expect(main).toMatch(/if \(VITALS_URL\) \{[^\n]*import\('\.\/core\/vitals-send'\)/);
    expect(main).not.toMatch(/^import[^\n]*vitals-send/m);
  });
});
