import type { Story } from './stories';

export const SHEET_FADE = { seconds: 0, delay: 0, from: 0, to: 0.92 } as const;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The sheet's opacity at `t` seconds into the clip, null on a step without the fade (the layer's own opacity). */
export function sheetFadeAt(s: Pick<Story, 'steps'>, t: number): number | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { sheetFade?: Partial<typeof SHEET_FADE> } | undefined)?.sheetFade;
      if (!f || !(f.seconds! > 0)) return null;
      const k = smooth((t - start - (f.delay ?? 0)) / f.seconds!);
      return (f.from ?? SHEET_FADE.from) + ((f.to ?? SHEET_FADE.to) - (f.from ?? SHEET_FADE.from)) * k;
    }
    start += st.duration;
  }
  return null;
}
let current: number | null = null;
let listener: ((k: number | null) => void) | null = null;
export function setSheetFade(k: number | null) { if (k === current) return; current = k; listener?.(k); }
export function onSheetFade(fn: ((k: number | null) => void) | null) { listener = fn; if (fn) fn(current); }
