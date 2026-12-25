// The light 2D mode for phones. One pure module decides between the flat map ('2d') and the full one ('3d') from
// what the device says about itself; every threshold is here, by name. The order of who decides: an export never
// (it always draws the full map), then the link (`?mode=2d|3d`, or the older `?lite=1|0`), then the visitor's own
// choice (kept in localStorage), then the device's signals. A script-driven browser (captures, checks) is never
// switched by its signals. Everything is read by the caller and passed in, so it tests without a browser.

import { gpuNameOf, SOFTWARE_GPU } from './gpu-tier';

export type MapMode = '2d' | '3d';
import type { LiteReason } from './device-class';
export type { LiteReason };
export type ModeSource = 'export' | 'link' | 'user' | 'auto';
export interface ModeDecision { mode: MapMode; reason: LiteReason | null; source: ModeSource }

export interface LiteSignals {
  /** A WebGL context can be made. */
  webgl: boolean;
  /** navigator.deviceMemory in GB (Chromium only, a power of two up to 8); undefined elsewhere. */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency; undefined when the browser hides it. */
  cores?: number;
  /** gl.MAX_TEXTURE_SIZE of the probe context. */
  maxTextureSize?: number;
  /** The unmasked renderer string (WEBGL_debug_renderer_info), when the browser gives it. */
  renderer?: string;
  /** navigator.connection.saveData, or the `prefers-reduced-data: reduce` media query. */
  saveData?: boolean;
  /** A phone or a tablet (touch first, by user agent or userAgentData.mobile). */
  mobile?: boolean;
  /** An earlier visit measured slow frames in 3D on this device (kept in localStorage). */
  slowBefore?: boolean;
  /** navigator.webdriver, or a capture / measuring link: the device's signals decide nothing. */
  automation?: boolean;
}

/** The thresholds, in one place. */
export const LITE = {
  /** GB at or below which any device goes light. */
  lowMemoryGb: 2,
  /** GB at or below which a phone goes light (a desktop with as much keeps the 3D and is measured). Chromium rounds
   *  the memory to a power of two, so 4 is every phone from about 3 to 6 GB: the 3D's layers can run a tab of that
   *  size out of memory, which a frame-rate measure would not see coming. */
  lowMemoryMobileGb: 4,
  /** Logical cores at or below which the device goes light. */
  fewCores: 2,
  /** A max texture side below this cannot hold the 3D layers' atlases and targets. */
  minTextureSize: 4096,
  /** Software rasterizers: the 3D draws on the CPU (the same pattern as the GPU tier's, core/gpu-tier.ts). */
  softwareRenderer: SOFTWARE_GPU,
} as const;

/** The device's own verdict: the reason it goes light, or null for the full map. */
export function decideLite(s: LiteSignals): LiteReason | null {
  // No WebGL is not a preference: there is no 3D to keep, even for a driven browser.
  if (!s.webgl) return 'no-webgl';
  if (s.automation) return null;
  if (s.saveData) return 'save-data';
  if (s.deviceMemory !== undefined && s.deviceMemory <= LITE.lowMemoryGb) return 'low-memory';
  if (s.mobile && s.deviceMemory !== undefined && s.deviceMemory <= LITE.lowMemoryMobileGb) return 'low-memory';
  if (s.cores !== undefined && s.cores > 0 && s.cores <= LITE.fewCores) return 'few-cores';
  if (s.maxTextureSize !== undefined && s.maxTextureSize > 0 && s.maxTextureSize < LITE.minTextureSize) return 'small-texture';
  if (s.renderer && LITE.softwareRenderer.test(s.renderer)) return 'software-gpu';
  if (s.slowBefore) return 'slow-frames';
  return null;
}

/** `?mode=2d|3d` (the link may also carry the story's own `mode=scroll|slides`: every value is looked at), or the
 *  older `?lite=1|0`. Null when the link says nothing. */
export function modeParam(search: string): MapMode | null {
  const q = new URLSearchParams(search);
  const named = q.getAll('mode').map((v) => v.toLowerCase()).find((v) => v === '2d' || v === '3d');
  if (named) return named as MapMode;
  const lite = q.get('lite');
  return lite === '1' ? '2d' : lite === '0' ? '3d' : null;
}

/** The links that are an export or a cut: these always draw the full map. */
export const isExportLink = (search: string) => { const q = new URLSearchParams(search); return q.has('export') || q.has('cut'); };
/** The links of the capture and measuring scripts: the device's signals decide nothing on them. */
export const isCaptureLink = (search: string) => { const q = new URLSearchParams(search); return ['perf', 'glcensus', 'bench', 'clipAt', 'hide', 'fxoff'].some((k) => q.has(k)); };

/** A link that opens a story (or a place's tour) on its steps. */
export const isStoryLink = (search: string) => { const q = new URLSearchParams(search); return q.has('story') || q.has('tour'); };

export interface ModeInput {
  search: string; stored: MapMode | null; signals: LiteSignals;
  /** The device's signals may switch to 2D (core/lite-auto-flag.ts); false keeps the 3D unless the link or the visitor
   *  asks for the 2D. Unset = true (the module's own behaviour). */
  auto?: boolean;
}

export function resolveMode({ search, stored, signals, auto = true }: ModeInput): ModeDecision {
  if (isExportLink(search)) return { mode: '3d', reason: null, source: 'export' };
  // Without WebGL nothing can draw the 3D (the link's `mode=3d` or a kept choice included): the 2D mode with its
  // notice, never a page that stops.
  if (!signals.webgl) return { mode: '2d', reason: 'no-webgl', source: 'auto' };
  const link = modeParam(search);
  if (link) return { mode: link, reason: link === '2d' ? 'link' : null, source: 'link' };
  // A story's link opens on the story's own camera, so a 2D kept from an earlier visit does not flatten it (the stored
  // choice is not changed; the link's own `mode=2d` and the device's own verdict still decide).
  if (stored && !(stored === '2d' && isStoryLink(search))) return { mode: stored, reason: stored === '2d' ? 'user' : null, source: 'user' };
  if (!auto) return { mode: '3d', reason: null, source: 'auto' };
  const reason = decideLite({ ...signals, automation: signals.automation || isCaptureLink(search) });
  return { mode: reason ? '2d' : '3d', reason, source: 'auto' };
}

export function slowAfterMeasure(decision: ModeDecision, tier: { tier: string; source: string; provisional: boolean }, mobile: boolean, auto = true): boolean {
  return auto && decision.source === 'auto' && decision.mode === '3d' && mobile && !tier.provisional && tier.source === 'measure' && tier.tier === 'low';
}

const MODE_KEY = 'od:map-mode', SLOW_KEY = 'od:map-slow';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const store = (): Store | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

/** The visitor's own choice, kept across visits; null when none or when the storage is closed (private windows). */
export function storedMode(s: Store | null = store()): MapMode | null {
  try { const v = s?.getItem(MODE_KEY); return v === '2d' || v === '3d' ? v : null; } catch { return null; }
}
export function storeMode(mode: MapMode | null, s: Store | null = store()): void {
  try { if (mode) s?.setItem(MODE_KEY, mode); else s?.removeItem(MODE_KEY); } catch { /* the choice lasts for this visit only */ }
}
export function storedSlow(s: Store | null = store()): boolean {
  try { return s?.getItem(SLOW_KEY) === '1'; } catch { return false; }
}
export function storeSlow(slow: boolean, s: Store | null = store()): void {
  try { if (slow) s?.setItem(SLOW_KEY, '1'); else s?.removeItem(SLOW_KEY); } catch { /* measured again next visit */ }
}

/** The browser's side: the one place that reads navigator, the media queries and a throwaway canvas. */
export function readSignals(win: Window): LiteSignals {
  const nav = win.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean }; userAgentData?: { mobile?: boolean } };
  let webgl = false, maxTextureSize: number | undefined, renderer: string | undefined;
  try {
    const c = win.document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      webgl = true;
      maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      renderer = gpuNameOf(gl) ?? undefined;
      // The probe's context given back at once (browsers keep only a few alive).
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { webgl = false; }
  let reducedData = false;
  try { reducedData = win.matchMedia?.('(prefers-reduced-data: reduce)').matches === true; } catch { reducedData = false; }
  const mobile = nav.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent);
  return {
    webgl, maxTextureSize, renderer, mobile,
    deviceMemory: nav.deviceMemory,
    // WebKit on iOS has reported a clamped core count (2) whatever the phone: not a signal there.
    cores: /iPhone|iPad|iPod/i.test(nav.userAgent) ? undefined : nav.hardwareConcurrency || undefined,
    saveData: nav.connection?.saveData === true || reducedData,
    slowBefore: storedSlow(),
    automation: nav.webdriver === true,
  };
}

// The mode the page runs in now: set by the app's shell, read by the map (map/lite-map.ts). False until set, so an
// export, a test or a tool that never sets it draws the full map.
let on = false;
export const liteOn = () => on;
export function setLiteOn(v: boolean) { on = v; }

/** The link's own word, read once before the app rewrites the address (the same as map/fx-off.ts). */
const firstSearch = typeof location !== 'undefined' ? location.search : '';
export const firstLink = () => firstSearch;
