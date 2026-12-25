// Ribbons along the roads for the traffic model (cars by day, streams of light at night): each road becomes a strip in local
// metres with u = distance along it and v = -1..1 across it, so a shader can move lights along the two directions.
// Pure geometry and the hourly model; tested.

export interface RoadLine { coords: [number, number][]; width: number; seed: number; /** The ground's height at each point (3D terrain), 0 without. */ z?: number[] }
export interface RibbonBuffers { positions: Float32Array; uvs: Float32Array; seeds: Float32Array; widths: Float32Array; count: number }

export function buildRibbons(lines: RoadLine[]): RibbonBuffers {
  const pos: number[] = [], uv: number[] = [], seed: number[] = [], width: number[] = [];
  for (const line of lines) {
    const c = line.coords;
    let along = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 0.5) continue;
      const nx = (-dy / len) * line.width / 2, ny = (dx / len) * line.width / 2;
      const a = [x0 + nx, y0 + ny, along, 1], b = [x0 - nx, y0 - ny, along, -1];
      const e = [x1 + nx, y1 + ny, along + len, 1], f = [x1 - nx, y1 - ny, along + len, -1];
      const z0 = (line.z?.[i] ?? 0) + 0.4, z1 = (line.z?.[i + 1] ?? 0) + 0.4;
      for (const [x, y, u, v] of [a, b, e, e, b, f]) { pos.push(x, y, u > along ? z1 : z0); uv.push(u, v); seed.push(line.seed); width.push(line.width); }
      along += len;
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), seeds: new Float32Array(seed), widths: new Float32Array(width), count: pos.length / 3 };
}

/** The carriageway of a road class in metres, both directions (typical Romanian urban streets: a 2 x 2 arterial, a
 *  2-lane secondary, a residential street with parking on one side, a service lane). The vector tiles carry no width
 *  or lane count, so the class decides; a model, tunable. */
export const ROAD_METRES: Record<string, number> = { motorway: 14, trunk: 12, primary: 12, secondary: 8, tertiary: 7, minor: 5.5, service: 3.5 };
/** The lanes of one side of a road `halfWidth` metres wide: after half the 1 m median, as many lanes of at least
 *  2.75 m as fit (at least one), sharing the rest equally, so every car stays on the asphalt. The traffic shader draws
 *  the same layout (LANES_GLSL); the driven car keeps the middle of the first one. */
export const MEDIAN_METRES = 1;
export const MIN_LANE_METRES = 2.75;
export function laneLayout(halfWidth: number): { count: number; width: number; first: number } {
  const room = Math.max(0, halfWidth - MEDIAN_METRES / 2);
  const count = Math.max(1, Math.floor(room / MIN_LANE_METRES));
  const width = room / count;
  return { count, width, first: MEDIAN_METRES / 2 + width / 2 };
}

/** The footway on each side of a street, metres (added to the carriageway for the drawn street). */
export const FOOTWAY_METRES = 2;

/** Width of a road class in metres (the ribbon carries both directions); service lanes carry no traffic streams. */
export function roadWidth(cls: string): number {
  return cls === 'service' ? 0 : ROAD_METRES[cls] ?? 0;
}

/** Share of the road occupied by moving lights at a local hour: morning and evening peaks, a quiet night (a model). */
export function trafficShare(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const peak = (c: number, w: number) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  return Math.min(0.9, 0.06 + 0.55 * peak(8, 1.3) + 0.6 * peak(17.5, 1.6) + 0.25 * peak(13, 2.5));
}

/** How the traffic share sets the flow (a model): free flow when the roads are quiet, slow and bumper to bumper at the
 *  peak. `pace` multiplies the cars' own speed; `slot` is the metres of lane per car, a 4.4 m car plus its gap. */
export function trafficFlow(share: number): { pace: number; slot: number } {
  const t = Math.min(1, Math.max(0, (share - 0.2) / 0.6));
  const jam = t * t * (3 - 2 * t);
  return { pace: 1 - 0.8 * jam, slot: 18 - 10 * jam };
}

export interface LampBuffers { positions: Float32Array; corners: Float32Array; kinds: Float32Array; seeds: Float32Array; lamps: number }

/** Street lamps along the roads (a model, not a lamp inventory): one every `spacing` metres beside the carriageway,
 *  on both sides of the wide roads and alternating sides on the narrow ones, with a seeded start so neighbouring roads
 *  do not line up. Each lamp is two flat quads in local metres: a pool of light on the ground and the lamp head. */
export function lampPoints(lines: RoadLine[], spacing = 30, cap = 12000): { x: number; y: number; seed: number; z?: number }[] {
  const out: { x: number; y: number; seed: number; z?: number }[] = [];
  for (const line of lines) {
    const c = line.coords;
    const both = line.width >= 10;
    const off = line.width / 2 + 1.5;
    let next = line.seed * spacing, along = 0, n = 0;
    for (let i = 0; i < c.length - 1 && out.length < cap; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.5) continue;
      const tx = (x1 - x0) / len, ty = (y1 - y0) / len;
      while (next <= along + len && out.length < cap) {
        const d = next - along;
        const px = x0 + tx * d, py = y0 + ty * d;
        const pz = line.z ? (line.z[i] ?? 0) + ((line.z[i + 1] ?? 0) - (line.z[i] ?? 0)) * (d / len) : 0;
        const sides = both ? [1, -1] : [n % 2 ? -1 : 1];
        for (const side of sides) out.push({ x: px - ty * off * side, y: py + tx * off * side, seed: ((line.seed * 997 + n * 0.618 + side) % 1 + 1) % 1, z: pz });
        n++;
        next += spacing;
      }
      along += len;
    }
  }
  return out;
}

export function buildLamps(points: { x: number; y: number; seed: number; z?: number }[], poolRadius = 14, headRadius = 1.4, headHeight = 8): LampBuffers {
  const n = points.length * 12;
  const positions = new Float32Array(n * 3), corners = new Float32Array(n * 2), kinds = new Float32Array(n), seeds = new Float32Array(n);
  const quad: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
  let v = 0;
  for (const p of points) {
    for (const [kind, r, z] of [[0, poolRadius, 0.3], [1, headRadius, headHeight]] as const) {
      for (const [cx, cy] of quad) {
        positions.set([p.x + cx * r, p.y + cy * r, z + (p.z ?? 0)], v * 3);
        corners.set([cx, cy], v * 2);
        kinds[v] = kind;
        seeds[v] = p.seed;
        v++;
      }
    }
  }
  return { positions, corners, kinds, seeds, lamps: points.length };
}
