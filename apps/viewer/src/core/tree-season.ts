// Trees by the real season: the clock's date decides the colour of the broadleaved trees (green in summer,
// golden-rust from mid-October, bare from late November to March, fresh green in April); the evergreen conifers stay
// green; the species comes from the data where it is known (NYC street tree census: almost all), otherwise the tree
// takes the generic broadleaved season, said in the attribution. A drawing of the season, not a survey of each tree.
export type Season = 'spring' | 'summer' | 'autumn' | 'bare';

/** The season of the broadleaved trees on a date (YYYY-MM-DD), in the northern temperate city. */
export function seasonOf(date: string): Season {
  const m = Number(date.slice(5, 7)), d = Number(date.slice(8, 10)), md = m * 100 + d;
  if (md >= 415 && md < 515) return 'spring';
  if (md >= 515 && md < 1010) return 'summer';
  if (md >= 1010 && md < 1125) return 'autumn';
  return md >= 401 && md < 415 ? 'spring' : 'bare';
}

export const SEASON_COLOUR: Record<Season, string> = { spring: '#9bd36a', summer: '#3f8f4a', autumn: '#d08a2e', bare: '#8a7a68' };
export const CONIFER = '#2f5d3a';
/** Evergreen conifer genera, by the start of the species' Latin name. */
export const EVERGREEN = ['pinus', 'picea', 'abies', 'thuja', 'juniperus', 'taxus', 'cedrus', 'pseudotsuga', 'tsuga', 'chamaecyparis', 'cupressus', 'sequoia'];

/** The MapLibre colour of a tree on a date: green for an evergreen genus, the season's colour otherwise. */
export function treeColourExpression(date: string): unknown {
  const genus = ['downcase', ['coalesce', ['get', 'species'], '']];
  return ['case', ['any', ...EVERGREEN.map((g) => ['==', ['index-of', g, genus], 0])], CONIFER, SEASON_COLOUR[seasonOf(date)]];
}
