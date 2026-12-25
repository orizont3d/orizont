// The graticule an atlas draws, finer as one comes closer: 15 deg on the globe (the morph's own), then 5 deg and 1 deg
// at the regional scale, then 10' and 5' at the city. Each line belongs to the coarsest level it is on (a 15 deg
// meridian is not drawn again at 5 deg), so the coarse lines stay and the new ones come in between, thinner. Pure; lng
// / lat in degrees.

/** The levels, coarse to fine: the step in minutes of arc and the zooms over which the level fades in. */
export const GRATICULE_LEVELS = [
  { minutes: 900, fade: null },
  { minutes: 300, fade: [3.4, 4.4] },
  { minutes: 60, fade: [5.8, 6.8] },
  { minutes: 10, fade: [8.8, 9.8] },
  { minutes: 5, fade: [10.8, 11.8] },
] as const;

type Feature = { type: 'Feature'; properties: { level: number }; geometry: { type: 'LineString'; coordinates: [number, number][] } };

/** The level of a value in minutes: the first (coarsest) whose step divides it. */
export const levelOf = (minutes: number): number => GRATICULE_LEVELS.findIndex((l) => Math.abs(minutes % l.minutes) < 1e-6);

/** The lines, as GeoJSON: the coarse three over the whole Earth, the fine two (10' and 5') only in `box` [w, s, e, n],
 *  where the city is. Parallels and meridians are sampled every `sample` degrees (the globe bends them). */
export function graticuleLines(box: [number, number, number, number], maxLat = 85): { type: 'FeatureCollection'; features: Feature[] } {
  const out: Feature[] = [];
  const add = (level: number, coords: [number, number][]) => out.push({ type: 'Feature', properties: { level }, geometry: { type: 'LineString', coordinates: coords } });
  const range = (a: number, b: number, s: number) => { const r: number[] = []; for (let x = a; x <= b + 1e-9; x += s) r.push(+x.toFixed(6)); return r; };
  // the whole Earth: 15, 5 and 1 degrees
  for (let m = -180 * 60; m < 180 * 60; m += 60) {
    const level = levelOf(Math.abs(m)); if (level < 0 || level > 2) continue;
    add(level, range(-maxLat, maxLat, 1).map((lat) => [m / 60, lat]));
  }
  for (let m = -maxLat * 60; m <= maxLat * 60; m += 60) {
    const level = levelOf(Math.abs(m)); if (level < 0 || level > 2) continue;
    add(level, range(-180, 180, 1).map((lng) => [lng, m / 60]));
  }
  // the city: 10' and 5' in the box
  const [w, s, e, n] = box;
  const fine = (a: number, b: number) => { const r: number[] = []; for (let m = Math.ceil(a * 12) * 5; m <= b * 60 + 1e-9; m += 5) r.push(m); return r; };
  for (const m of fine(w, e)) { const level = levelOf(Math.abs(m)); if (level >= 3) add(level, range(s, n, 0.05).map((lat) => [m / 60, lat])); }
  for (const m of fine(s, n)) { const level = levelOf(Math.abs(m)); if (level >= 3) add(level, range(w, e, 0.05).map((lng) => [lng, m / 60])); }
  return { type: 'FeatureCollection', features: out };
}

/** Where one grid is drawn in full (Stereo 70), the other shows only as small crosses at its intersections, as on a
 *  topographic sheet; here the 5' graticule's crosses in `box`, each two short arms of `arm` degrees of latitude (the
 *  longitude arm scaled by 1 / cos(lat), so both look the same length on the map). */
export function graticuleCrosses(box: [number, number, number, number], minutes = 5, arm = 0.0035): { type: 'FeatureCollection'; features: Feature[] } {
  const [w, s, e, n] = box, out: Feature[] = [];
  for (let my = Math.ceil((s * 60) / minutes) * minutes; my <= n * 60 + 1e-9; my += minutes) {
    const lat = my / 60, ax = arm / Math.cos((lat * Math.PI) / 180);
    for (let mx = Math.ceil((w * 60) / minutes) * minutes; mx <= e * 60 + 1e-9; mx += minutes) {
      const lng = mx / 60;
      out.push({ type: 'Feature', properties: { level: 4 }, geometry: { type: 'LineString', coordinates: [[lng - ax, lat], [lng + ax, lat]] } });
      out.push({ type: 'Feature', properties: { level: 4 }, geometry: { type: 'LineString', coordinates: [[lng, lat - arm], [lng, lat + arm]] } });
    }
  }
  return { type: 'FeatureCollection', features: out };
}
