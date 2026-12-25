export const SHEET_LIFE = {
  enabled: false,
  /** The place's sources (place.json) the mass and the marks come from. */
  mass: 'builtup-1955',
  marks: 'marks-1955',
  /** The mass's height (m, "estimated": a sheet has none), its opacity, its outline's width (px, 0 = none). */
  height: 8,
  opacity: 0.85,
  outline: 1,
  /** The marks' size (px) and opacity (0 = none). */
  markSize: 2.2,
  markOpacity: 0.85,
  style: 'ink' as 'ink' | 'engraving',
  /** The hatching's spacing (px of the pattern) and the ink's share in it. */
  hatch: 6,
  hatchInk: 0.55,
};
export type SheetLifeLook = typeof SHEET_LIFE;
