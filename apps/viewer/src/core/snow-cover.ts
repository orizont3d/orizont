// Snow on roofs and ground by the real weather: a mask on the surface normal so only faces
// pointing up take snow, scaled by the snow depth from the weather snapshot. Pure (the twin of the GLSL below) and the
// GLSL chunk a building material can include. Depth comes from the data (Open-Meteo snow_depth, tier B): with no
// depth there is no snow, never a guess.

/** Share 0..1 of a surface covered: `normalY` is the unit normal's up component (1 = a flat roof), `depthCm` the snow
 *  depth. Walls (normalY < 0.35) stay bare; a steep roof holds less; 5 cm covers a flat surface fully. */
export function snowCoverAmount(normalY: number, depthCm: number | null | undefined): number {
  if (depthCm === null || depthCm === undefined || !Number.isFinite(depthCm) || depthCm <= 0) return 0;
  const up = Math.min(1, Math.max(0, (normalY - 0.35) / 0.55)), depth = Math.min(1, depthCm / 5);
  return up * depth;
}

/** The same in GLSL: `snowCover(vec3 normal, float depthCm)` returns the share 0..1. */
export const SNOW_COVER_GLSL = /* glsl */ `
float snowCover(vec3 nrm, float depthCm) {
  float upFace = clamp((nrm.y - 0.35) / 0.55, 0.0, 1.0);
  float deep = clamp(depthCm / 5.0, 0.0, 1.0);
  return upFace * deep * step(0.0001, depthCm);
}
`;
