// The overlay of the technical clips: a title and one sentence top-left, the REAL frame rate top-right, measured in
// the browser as the clip is recorded on screen. A frame-exact export has no live frame rate, so there the corner
// says "export" instead of a made-up number.
/** `style`: 'glass' (dark glass boxes) or 'terminal'. */
export interface TechOverlayLook { enabled: boolean; title: string; sentence: string; style: 'glass' | 'terminal' }
export const TECH_OVERLAY: TechOverlayLook = { enabled: false, title: '', sentence: '', style: 'glass' };

/** Frames per second over the last frame times (ms, increasing); null until there are enough. */
export function fpsOf(times: number[]): number | null {
  if (times.length < 10) return null;
  const span = times[times.length - 1] - times[0];
  return span > 0 ? Math.round(((times.length - 1) * 1000) / span) : null;
}
