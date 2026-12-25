// The scanner: a band (or a circle) sweeps the map and, inside it, the city
// shows what it is made of: x-ray (the blueprint of its buildings), the year each was built, or the historic map. The
// sweep follows the shared clock (frame-exact in an export); under reduced motion it stands still, half and half.

export interface ScanLook { enabled: boolean; inside: 'xray' | 'year' | 'historic'; shape: 'band' | 'circle'; width: number; period: number }
export const SCAN: ScanLook = { enabled: false, inside: 'year', shape: 'band', width: 0.24, period: 10 };

/** What the scanner shows inside: the mirror map's theme (null = the current one) and its modules. */
export const SCAN_INSIDE: Record<ScanLook['inside'], { theme: string | null; modules: string[]; label: { ro: string; en: string } }> = {
  xray: { theme: 'blueprint', modules: ['cladiri-3d'], label: { ro: 'RAZE X', en: 'X-RAY' } },
  year: { theme: null, modules: ['cladiri-an'], label: { ro: 'ANUL CONSTRUCȚIEI', en: 'YEAR BUILT' } },
  historic: { theme: null, modules: ['istorie'], label: { ro: 'HARTA VECHE', en: 'OLD MAP' } },
};

/** Where the sweep is at `t` seconds: 0 .. 1 and back over a period (a smooth ping-pong). */
export function scanAt(t: number, period: number): number {
  const p = ((t % period) + period) % period / period;
  const tri = p < 0.5 ? p * 2 : 2 - p * 2;
  return tri * tri * (3 - 2 * tri);
}

/** The CSS clip-path of the inside at position `pos` (0 .. 1): a vertical band of `width` (share of the width), or a
 *  circle around the centre whose radius grows with `pos`; `still` = the right half (reduced motion). */
export function scanClip(shape: ScanLook['shape'], pos: number, width: number, still = false): string {
  if (still) return 'inset(0 0 0 50%)';
  const pct = (v: number) => `${(Math.min(1, Math.max(0, v)) * 100).toFixed(2)}%`;
  if (shape === 'circle') return `circle(${pct(0.05 + pos * 0.65)} at 50% 50%)`;
  const centre = width / 2 + pos * (1 - width);
  return `inset(0 ${pct(1 - centre - width / 2)} 0 ${pct(centre - width / 2)})`;
}
