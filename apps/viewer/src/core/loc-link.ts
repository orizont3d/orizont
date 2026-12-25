// `?loc=<lat>,<lon>`: the shareable link of a point with no place of its own. Nothing else is in the link and
// nothing is sent to a server. Pure.

export interface Loc { lat: number; lon: number }
export const LOC_DECIMALS = 4;

const round = (v: number) => { const r = Number(v.toFixed(LOC_DECIMALS)); return r === 0 ? 0 : r; };

export function locOf(lat: number, lon: number): Loc | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: round(lat), lon: round(lon) };
}

/** The point of a `loc=` value: two plain decimal numbers with a comma between ("46.7712,23.5923"), else null.
 *  No exponent, no sign other than a leading minus, no third number: a link that is not a point is not guessed at. */
export function parseLoc(value: string | null | undefined): Loc | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d{1,12})?)\s*,\s*(-?\d{1,3}(?:\.\d{1,12})?)\s*$/.exec(value ?? '');
  return m ? locOf(Number(m[1]), Number(m[2])) : null;
}

export const formatLoc = (loc: Loc): string => `${round(loc.lat).toFixed(LOC_DECIMALS)},${round(loc.lon).toFixed(LOC_DECIMALS)}`;

/** "46.7712° N, 23.5923° E": the point as words, for a place that has no name. */
export function locText(loc: Loc): string {
  return `${Math.abs(loc.lat).toFixed(LOC_DECIMALS)}° ${loc.lat < 0 ? 'S' : 'N'}, ${Math.abs(loc.lon).toFixed(LOC_DECIMALS)}° ${loc.lon < 0 ? 'W' : 'E'}`;
}
