import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { classify, inAppOf, openInBrowserHref, LOW_MEMORY_GB } from './device-class';
import { LiteNotice } from '../ui/LiteNotice';

const IG_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 330.0.0.20.113 (iPhone14,5; iOS 17_5; en_US)';
const FB_ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TQ3A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0]';
const TT_ANDROID = 'Mozilla/5.0 (Linux; Android 12; SM-A525F) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 musical_ly_2022 BytedanceWebview/d8a21c6';
const LI_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LinkedInApp';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const CHROME = 'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

describe('inAppOf', () => {
  it('names the four apps by their user agents, and nothing else', () => {
    expect(inAppOf(IG_IOS)).toBe('instagram');
    expect(inAppOf(FB_ANDROID)).toBe('facebook');
    expect(inAppOf(TT_ANDROID)).toBe('tiktok');
    expect(inAppOf(LI_IOS)).toBe('linkedin');
    expect(inAppOf(SAFARI)).toBeNull();
    expect(inAppOf(CHROME)).toBeNull();
  });
});

describe('classify', () => {
  const ok = { userAgent: CHROME, webgl: true };
  it('a normal phone browser is neither in an app nor light', () => {
    expect(classify(ok)).toEqual({ inApp: null, android: true, lite: null });
  });
  it('an app browser with WebGL is told, but not made light', () => {
    expect(classify({ ...ok, userAgent: IG_IOS })).toMatchObject({ inApp: 'instagram', android: false, lite: null });
  });
  it('light for no WebGL, low memory, data saver, in that order', () => {
    expect(classify({ ...ok, webgl: false, deviceMemory: 1 }).lite).toBe('no-webgl');
    expect(classify({ ...ok, deviceMemory: LOW_MEMORY_GB }).lite).toBe('low-memory');
    expect(classify({ ...ok, deviceMemory: LOW_MEMORY_GB * 2 }).lite).toBeNull();
    expect(classify({ ...ok, saveData: true }).lite).toBe('save-data');
    expect(classify(ok).lite).toBeNull();
  });
  it('a missing deviceMemory (iOS, Firefox) is not low memory', () => {
    expect(classify({ userAgent: SAFARI, webgl: true }).lite).toBeNull();
  });
  it('?lite=1 forces it, ?lite=0 keeps the full one', () => {
    expect(classify({ ...ok, liteParam: '1' }).lite).toBe('link');
    expect(classify({ ...ok, webgl: false, liteParam: '0' }).lite).toBeNull();
  });
});

describe('openInBrowserHref', () => {
  it("is Chrome's intent link on Android, with the page as the fallback, and null on iOS", () => {
    const h = openInBrowserHref('https://example.org/app/?story=01-copacii-cluj&s=2', FB_ANDROID)!;
    expect(h.startsWith('intent://example.org/app/?story=01-copacii-cluj&s=2#Intent;scheme=https;package=com.android.chrome;')).toBe(true);
    expect(h).toContain(`S.browser_fallback_url=${encodeURIComponent('https://example.org/app/?story=01-copacii-cluj&s=2')}`);
    expect(openInBrowserHref('https://example.org/', IG_IOS)).toBeNull();
  });
});

describe('LiteNotice', () => {
  const props = { href: 'https://example.org/?story=x', lang: 'en' as const };
  it('an Android app browser gets the open link; an iOS one the copy button', () => {
    const a = renderToStaticMarkup(createElement(LiteNotice, { ...props, device: classify({ userAgent: FB_ANDROID, webgl: true }), userAgent: FB_ANDROID }));
    expect(a).toContain('Facebook');
    expect(a).toContain('href="intent://');
    const i = renderToStaticMarkup(createElement(LiteNotice, { ...props, device: classify({ userAgent: IG_IOS, webgl: true }), userAgent: IG_IOS }));
    expect(i).toContain('Copy the address');
    expect(i).not.toContain('intent://');
  });
  it('says why it is light, in Romanian too, and draws nothing for a normal browser', () => {
    const ro = renderToStaticMarkup(createElement(LiteNotice, { href: 'https://x.org/', lang: 'ro', device: classify({ userAgent: CHROME, webgl: false }), userAgent: CHROME }));
    expect(ro).toContain('nu poate desena 3D');
    expect(renderToStaticMarkup(createElement(LiteNotice, { ...props, device: classify({ userAgent: CHROME, webgl: true }), userAgent: CHROME }))).toBe('');
  });
});
