// Conifers in miniature: little cones standing in the basemap's real woods, one per cell of a grid fixed to the
// ground (so they do not swim when the map pans), jittered and sized from the cell's own seed; each with a short
// cartographic shadow of fixed length laid away from the real Sun, faded, gone at night. Where the woods are is
// OSM's (the basemap's landcover); the trees themselves are drawn, not counted.

export interface ConesLook {
  enabled: boolean;
  /** Metres between trees (one per grid cell). */
  spacing: number;
  /** Height and base radius of an average cone, m. */
  height: number; radius: number;
  color: string;
  /** Shadow darkness (0 = none) and its length in cone radii. */
  shadow: number; shadowLength: number;
  /** At most this many cones, nearest the view's centre first. */
  max: number;
  /** The tree's form ('cone' a conifer, 'round' a faceted low-poly crown) and where trees cannot stand: above
   *  `maxAltitude` metres (the tree line) or on ground steeper than `maxSlope` degrees (cliffs, gorge walls), both
   *  read from the real terrain; 0 = no limit. */
  shape: 'cone' | 'round';
  maxAltitude: number;
  maxSlope: number;
}

export const CONES: ConesLook = { enabled: false, spacing: 24, height: 14, radius: 3.4, color: '#3f6a3a', shadow: 0.32, shadowLength: 1.8, max: 14000, shape: 'cone', maxAltitude: 0, maxSlope: 0 };

const K_LAT = 110540;
const kx = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** A stable pseudo-random number in [0, 1) for a grid cell and a channel. */
export function cellRand(i: number, j: number, k = 0): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function inRing(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export interface Cone { lng: number; lat: number; scale: number }

/** One cone per `spacing` cell inside the polygons (outer ring minus holes), jittered within its cell; the grid is in
 *  metres from the meridian and the equator at `lat0`, the same for every tile, so a tree keeps its place. */
export function scatter(polygons: number[][][][], spacing: number, lat0: number, keep?: (lng: number, lat: number) => boolean): Cone[] {
  const sx = kx(lat0), seen = new Set<string>(), out: Cone[] = [];
  for (const poly of polygons) {
    const outer = poly[0];
    if (!outer || outer.length < 4) continue;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of outer) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    for (let i = Math.floor((w * sx) / spacing); i <= Math.floor((e * sx) / spacing); i++) {
      for (let j = Math.floor((s * K_LAT) / spacing); j <= Math.floor((n * K_LAT) / spacing); j++) {
        const lng = ((i + 0.15 + 0.7 * cellRand(i, j, 0)) * spacing) / sx, lat = ((j + 0.15 + 0.7 * cellRand(i, j, 1)) * spacing) / K_LAT;
        if (!inRing(lng, lat, outer) || poly.slice(1).some((hole) => inRing(lng, lat, hole))) continue;
        if (keep && !keep(lng, lat)) continue;
        const key = `${i}/${j}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ lng, lat, scale: 0.7 + 0.6 * cellRand(i, j, 2) });
      }
    }
  }
  return out;
}

/** Where a cone's shadow falls, in metres east / north of its foot: `length` away from the Sun's azimuth (degrees
 *  clockwise from north); the strength fades in as the Sun clears the horizon and is 0 at night. */
export function shadowOf(azimuth: number, altitude: number, length: number): { dx: number; dy: number; strength: number } {
  const a = ((azimuth + 180) * Math.PI) / 180;
  const strength = Math.max(0, Math.min(1, altitude / 6));
  return { dx: Math.sin(a) * length, dy: Math.cos(a) * length, strength };
}

/** Can a tree stand here? Not above the tree line nor on ground steeper than the limit (0 = no limit), from the ground's
 *  height at the spot and at two neighbours `step` metres east and north. */
export function treeAllowed(h: number, hEast: number, hNorth: number, step: number, look: Pick<ConesLook, 'maxAltitude' | 'maxSlope'>): boolean {
  if (look.maxAltitude > 0 && h > look.maxAltitude) return false;
  if (look.maxSlope > 0) {
    const slope = (Math.atan(Math.hypot(hEast - h, hNorth - h) / step) * 180) / Math.PI;
    if (slope > look.maxSlope) return false;
  }
  return true;
}
