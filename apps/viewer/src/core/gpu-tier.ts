// The ONE place that picks the quality tier from the GPU. An export always draws at level 0 (map/quality.ts), so the
// clips do not change.
//
// The order: `?gpu=low|mid|high`, then the light mode (no WebGL, little memory, data saver) and the app browsers,
// then the GPU's name (WEBGL_debug_renderer_info; Firefox and Safari give a generic but still telling name), and when
// the name says nothing, a short frame-rate measure while the map draws. Everything here is pure (the browser's side
// is map/quality.ts useGpuTier), so the table is tested without a GPU.

export type GpuTier = 'low' | 'mid' | 'high';
export type TierSource = 'link' | 'lite' | 'app-browser' | 'gpu' | 'measure';

/** The quality level each tier never goes under (map/quality.ts: 1 = pixel ratio 1.5 and the cheap bloom, 2 = pixel
 *  ratio 1, no paint pass, half the clouds, trees and petals at their level-2 counts, no cloud shadows, small sun
 *  shadows; 3 = also no clouds, fog, rain, god rays, bloom). */
export const TIER_FLOOR: Record<GpuTier, 0 | 1 | 2> = { low: 2, mid: 1, high: 0 };

/** The most device pixels per CSS pixel the map draws at, per tier (the same numbers pixelRatioAt gives at the floor). */
export const TIER_MAX_DPR: Record<GpuTier, number> = { low: 1, mid: 1.5, high: 2 };

/** GPU names, first match wins. Integrated and mobile GPUs are `low` (the 610M, Intel UHD / Iris Xe, the APUs' "AMD
 *  Radeon Graphics", phones, software renderers); Apple silicon, Intel Arc and older or small discrete cards `mid`;
 *  current discrete cards `high`. */
/** Software rasterizers: no GPU at all (the 3D draws on the CPU; core/lite-mode.ts sends these to the 2D map). */
export const SOFTWARE_GPU = /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i;

export const GPU_TABLE: [RegExp, GpuTier][] = [
  // software: no GPU at all
  [SOFTWARE_GPU, 'low'],
  // phones and tablets
  [/Mali|Adreno|PowerVR|Apple A\d|Tegra|Vivante|VideoCore|Immortalis|Xclipse/i, 'low'],
  // Intel: Arc is discrete (mid); every other Intel is integrated
  [/Intel.*\bArc\b/i, 'mid'],
  [/Intel/i, 'low'],
  // AMD integrated (Ryzen APUs): "AMD Radeon(TM) Graphics", "AMD Radeon 610M / 660M / 680M / 780M", Vega 3-11
  [/Radeon(?:\(TM\))?\s+(?:\d{3}M\b|Vega\s*\d{1,2}\b|Graphics\b|R[2-7]\s+Graphics)|AMD Custom GPU/i, 'low'],
  // Firefox's generic names ("..., or similar"; provisional: the frame rate may still lower them)
  [/Radeon HD 3200 Graphics/i, 'low'],
  [/Radeon R9 200 Series|GeForce GTX 480/i, 'mid'],
  [/GeForce GTX 980/i, 'high'],
  [/Apple M\d|Apple/i, 'mid'],
  // NVIDIA: laptop MX and old cards mid, GTX 10xx and newer, RTX high
  [/GeForce\s*(?:MX|GT\s|GTX\s*(?:[4-9]\d0\b|7\d{2}\b))|Quadro\s*(?:K|P[1-6]\d{2}\b)|NVS/i, 'mid'],
  [/RTX|GeForce|Quadro|NVIDIA|Tesla/i, 'high'],
  // AMD discrete
  [/Radeon.*\bRX\s*(?:4\d0|5\d0)\b|Radeon\s*(?:HD|R[579])\b/i, 'mid'],
  [/Radeon|AMD|ATI/i, 'high'],
];

/** The tier of a GPU name; null when the name is missing or unknown (then the frame rate decides). */
export function tierOfGpu(name: string | null | undefined): GpuTier | null {
  if (!name) return null;
  for (const [re, tier] of GPU_TABLE) if (re.test(name)) return tier;
  return null;
}

/** `?gpu=low|mid|high` from a query string (anything else: null). */
export function gpuParam(search: string): GpuTier | null {
  const v = new URLSearchParams(search).get('gpu');
  return v === 'low' || v === 'mid' || v === 'high' ? v : null;
}

/** The tier from frames a second measured while the map draws (not while it rests). */
export const tierOfFps = (fps: number): GpuTier => (fps < 30 ? 'low' : fps < 50 ? 'mid' : 'high');

const RANK: Record<GpuTier, number> = { low: 0, mid: 1, high: 2 };

/** A provisional tier after the measure: an unknown GPU takes the measured tier; a named one (Firefox's family name)
 *  only goes down, never up (a busy first second must not lift a weak GPU). */
export function settleTier(choice: TierChoice, fps: number): TierChoice {
  if (!choice.provisional) return choice;
  const measured = tierOfFps(fps);
  const tier = choice.source === 'measure' || RANK[measured] < RANK[choice.tier] ? measured : choice.tier;
  return { tier, source: choice.source === 'measure' ? 'measure' : choice.source, provisional: false };
}

export interface TierEnv {
  /** `?gpu=` read once at load. */
  param?: GpuTier | null;
  /** core/device-class.ts: the light mode's reason, if any. */
  lite?: string | null;
  /** core/device-class.ts: an app's browser (Instagram, TikTok, ...). */
  inApp?: string | null;
  /** The GPU name from WEBGL_debug_renderer_info (or the plain RENDERER string). */
  gpu?: string | null;
}

export interface TierChoice { tier: GpuTier; source: TierSource; /** True until a frame-rate measure settles it. */ provisional: boolean }

/** The tier, and why. Unknown GPU: `mid` until the measure (map/quality.ts) says otherwise. */
export function chooseTier(env: TierEnv): TierChoice {
  if (env.param) return { tier: env.param, source: 'link', provisional: false };
  if (env.lite) return { tier: 'low', source: 'lite', provisional: false };
  const byName = tierOfGpu(env.gpu);
  if (env.inApp) return { tier: byName === 'low' ? 'low' : 'mid', source: 'app-browser', provisional: false };
  // Firefox gives a generic name ("Radeon R9 200 Series, or similar") for a whole family, Safari "Apple GPU" for every
  // Apple device: the measure may lower them
  if (byName) return { tier: byName, source: 'gpu', provisional: /or similar|^Apple GPU$/i.test(env.gpu ?? '') };
  return { tier: 'mid', source: 'measure', provisional: true };
}

/** The share of clouds (and other countable things without a count of their own) drawn at a quality level. */
export const densityAt = (level: number): number => (level >= 3 ? 0 : level >= 2 ? 0.5 : level >= 1 ? 0.75 : 1);

/** About `share` of the items, chosen by their own stable 0..1 seed (a cloud's cell hash), so the same ones stay
 *  from frame to frame while the list itself changes (clouds drifting in and out): no flicker. */
export function thin<T extends { seed: number }>(list: readonly T[], share: number): T[] {
  if (share >= 1) return list as T[];
  return list.filter((x) => x.seed < share);
}

/** The sun shadows' canvas side in pixels at a quality level (at most 4096 at level 0). */
export const shadowSizeAt = (level: number, size: number): number => Math.min(size, level >= 2 ? 1024 : level >= 1 ? 2048 : 4096);

/** The procedural trees' level of detail at a quality level. Level 0 gives the look back as it is (the same object);
 *  from level 1 the far trees become cards (three/trees/tree-lod.ts) under 80 CSS pixels across, from level 2 under
 *  120. A look that is already coarser (cards only, `fullPx` Infinity) keeps its own threshold. */
export function treeLodAt<T extends { enabled: boolean; fullPx: number }>(level: number, lod: T): T {
  if (level < 1) return lod;
  return { ...lod, enabled: true, fullPx: Math.max(lod.fullPx, level >= 2 ? 120 : 80) };
}

/** The live water mirror's share of the frame at a quality level: as given at level 0, at most 1/5 at level 1, at
 *  most 1/6 from level 2 (an export does not ask: it keeps its own share). */
export const mirrorShareAt = (level: number, share: number): number => (level >= 2 ? Math.min(share, 1 / 6) : level >= 1 ? Math.min(share, 0.2) : share);

type GlLike = { getExtension(name: string): unknown; getParameter(p: number): unknown; RENDERER: number };

const isFirefox = (): boolean => typeof navigator !== 'undefined' && /\bFirefox\//.test(navigator.userAgent);

/** The GPU name of a context: the unmasked renderer when the browser gives it, else the plain RENDERER string (in
 *  Firefox always the plain one, which holds the name there). */
export function gpuNameOf(gl: GlLike | null | undefined, firefox: boolean = isFirefox()): string | null {
  if (!gl) return null;
  try {
    const ext = firefox ? null : (gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null);
    const v = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return typeof v === 'string' && v ? v : null;
  } catch { return null; }
}
