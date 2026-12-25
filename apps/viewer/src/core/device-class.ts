//  (1): the visitor from an app. The in-app browsers of Instagram, TikTok, LinkedIn and Facebook (by user agent)
// are told how to open the page in the phone's own browser, and a device with no WebGL or little memory is marked
// `lite` (the 2D, no-effects mode). Everything here is read from the browser and passed in, so it tests without one.
export type InApp = 'instagram' | 'tiktok' | 'linkedin' | 'facebook';
export type LiteReason = 'no-webgl' | 'low-memory' | 'save-data' | 'link' | 'few-cores' | 'small-texture' | 'software-gpu' | 'slow-frames' | 'user';

const IN_APP: [InApp, RegExp][] = [
  ['instagram', /Instagram/i],
  ['tiktok', /musical_ly|BytedanceWebview|TikTok|trill_|aweme/i],
  ['linkedin', /LinkedInApp/i],
  // FBAN / FBAV (Facebook for iOS), FB_IAB / FBAV (Android), FBIOS; Messenger's FB_IAB/MESSENGER counts as Facebook's.
  ['facebook', /FBAN|FBAV|FB_IAB|FBIOS|FB4A/],
];

export const inAppOf = (userAgent: string): InApp | null => IN_APP.find(([, re]) => re.test(userAgent))?.[0] ?? null;
export const isAndroid = (userAgent: string) => /Android/i.test(userAgent);

export interface DeviceEnv {
  userAgent: string;
  /** `?lite=1` forces the light mode, `?lite=0` keeps the full one. */
  liteParam?: string | null;
  deviceMemory?: number;
  saveData?: boolean;
  /** True when a WebGL context can be made (the probe is the caller's). */
  webgl: boolean;
}

export interface DeviceClass { inApp: InApp | null; android: boolean; lite: LiteReason | null }

/** GB at or below which the light mode starts (navigator.deviceMemory, Chromium only, rounded down to a power of two). */
export const LOW_MEMORY_GB = 2;

export function classify(env: DeviceEnv): DeviceClass {
  const inApp = inAppOf(env.userAgent);
  const reason: LiteReason | null = env.liteParam === '0' ? null
    : env.liteParam === '1' ? 'link'
    : !env.webgl ? 'no-webgl'
    : env.deviceMemory !== undefined && env.deviceMemory <= LOW_MEMORY_GB ? 'low-memory'
    : env.saveData ? 'save-data' : null;
  return { inApp, android: isAndroid(env.userAgent), lite: reason };
}

/** Android: Chrome's intent link opens the page in Chrome from a WebView. iOS has no such link: null (the caller copies the address). */
export function openInBrowserHref(url: string, userAgent: string): string | null {
  if (!isAndroid(userAgent)) return null;
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/** The browser's side of `classify`: the one place that reads navigator, the URL and a throwaway canvas. */
export function readEnv(win: Window): DeviceEnv {
  const nav = win.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  let webgl = false;
  try { const c = win.document.createElement('canvas'); const g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null; webgl = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { webgl = false; }
  return { userAgent: nav.userAgent, liteParam: new URLSearchParams(win.location.search).get('lite'), deviceMemory: nav.deviceMemory, saveData: nav.connection?.saveData === true, webgl };
}
