// Here on bare ground (Terrain Tiles), with the first sample that breaks the line when one does. Pure: a height
// function in, the verdict out.

export const SIGHT = { curvature: 0.85714, earthR: 6_371_000, step: 15, targetClear: 45 } as const;

export interface SightResult {
  seen: boolean;
  /** Metres from the eye to the first sample above the line; null when seen. */
  blockedAt: number | null;
  /** The whole distance, metres. */
  dist: number;
}

/** Local metres east / north of (lng0, lat0) (the line is a few km: an equirectangular plane is enough). */
export const metresOf = (lng: number, lat: number, lng0: number, lat0: number): [number, number] => [(lng - lng0) * 111_320 * Math.cos((lat0 * Math.PI) / 180), (lat - lat0) * 110_574];

/** Whether a point `target` m above the ground at `to` is seen from an eye `eye` m above `from` ([lng, lat]);
 *  `heightAt(lng, lat)` the ground in metres. */
export function lineOfSight(heightAt: (lng: number, lat: number) => number, from: [number, number], eye: number, to: [number, number], target: number): SightResult {
  const [tx, ty] = metresOf(to[0], to[1], from[0], from[1]), dist = Math.hypot(tx, ty);
  if (dist <= SIGHT.step) return { seen: true, blockedAt: null, dist };
  const drop = (d: number) => (SIGHT.curvature * d * d) / (2 * SIGHT.earthR);
  const oz = heightAt(from[0], from[1]) + eye;
  const goal = (heightAt(to[0], to[1]) + target - drop(dist) - oz) / dist;
  const n = Math.floor((dist - SIGHT.targetClear) / SIGHT.step);
  for (let i = 1; i <= n; i++) {
    const d = i * SIGHT.step, f = d / dist;
    const lng = from[0] + (to[0] - from[0]) * f, lat = from[1] + (to[1] - from[1]) * f;
    if ((heightAt(lng, lat) - drop(d) - oz) / d > goal) return { seen: false, blockedAt: d, dist };
  }
  return { seen: true, blockedAt: null, dist };
}

/** A Terrarium pixel's height, metres (R * 256 + G + B / 256 - 32768). */
export const terrarium = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;
