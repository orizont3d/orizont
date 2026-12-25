// The city of letters: the finished frame turned into characters, one per cell, picked by the cell's brightness from
// a ramp of glyphs from sparse to dense, in terminal green on black. The same data, another rendering; for a poster
// or a one-day clip. Off by default (fx.ascii).
export interface AsciiLook { enabled: boolean; cell: number; color: string }
export const ASCII: AsciiLook = { enabled: false, cell: 10, color: '#39ff6a' };
export const RAMP = ' .:-=+*#%@';

/** The glyph for a brightness 0..1 (WCAG luminance of the cell's mean colour). */
export function glyphOf(luma: number): string {
  const i = Math.max(0, Math.min(RAMP.length - 1, Math.round(luma * (RAMP.length - 1))));
  return RAMP[i];
}
