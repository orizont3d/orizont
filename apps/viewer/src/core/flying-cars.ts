// A separate effect with its own switch in the story (fx.flyingCars.enabled, off by default): on a follow step (the
// ride) N cars fly along the step's own line, in both directions, beside and above it (heights in metres above the
// ground), as functions of the clip's clock, so every render is the same (N7). Pure here; map/flying-cars.ts +
// three/flying-cars-layer.ts draw them.
import { carAlong } from './follow';
import type { Story } from './stories';

export interface FlyingCarsLook {
  enabled: boolean;
  /** How many cars. */
  count?: number;
  /** Their heights above the ground, metres [low, high] (spread evenly over the cars). */
  height?: [number, number];
  /** Their pace, m/s. */
  speed?: number;
  /** How far beside the line they fly, metres (alternating sides). */
  lateral?: number;
  /** A line of their own on a step without a
   *  follow line ([lng, lat], in a direction of travel); a follow step's own line otherwise. */
  line?: [number, number][];
  /** The cars' size over their real one (a wide view needs them larger to read; illustrative anyway). */
  scale?: number;
}
export const FLYING_CARS: FlyingCarsLook = { enabled: false, count: 6, height: [22, 55], speed: 28, lateral: 18 };

export interface FlyingCar { lng: number; lat: number; alt: number; bearing: number; scale?: number }

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const lengthOf = (line: [number, number][]) => { let s = 0; for (let i = 1; i < line.length; i++) s += Math.hypot((line[i][0] - line[i - 1][0]) * mLng(line[i][1]), (line[i][1] - line[i - 1][1]) * M_LAT); return s; };

/** The cars `t` seconds into the clip; null on a step without `fx.flyingCars.enabled` or without a follow line. */
export function flyingCarsAt(s: Pick<Story, 'steps'>, t: number): FlyingCar[] | null {
  let start = 0;
  for (const st of s.steps) {
    if (t < start + st.duration || st === s.steps[s.steps.length - 1]) {
      const f = (st.fx as { flyingCars?: FlyingCarsLook } | undefined)?.flyingCars;
      const line = f?.line ?? st.follow?.line;
      if (!f?.enabled || !line || line.length < 2) return null;
      const n = f.count ?? FLYING_CARS.count!, [lo, hi] = f.height ?? FLYING_CARS.height!, v = f.speed ?? FLYING_CARS.speed!, lat = f.lateral ?? FLYING_CARS.lateral!;
      const L = lengthOf(line), u = Math.max(0, t - start);
      const cars: FlyingCar[] = [];
      for (let i = 0; i < n; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        // spread along the line, moving; wrapping round the line's length
        const s0 = ((i + 0.5) / n) * L, along = (((s0 + dir * v * u) % L) + L) % L;
        const p = carAlong(line, along);
        const b = (p.bearing * Math.PI) / 180, side = (i % 4 < 2 ? 1 : -1) * lat * (0.6 + 0.4 * ((i * 7) % 5) / 4);
        const alt = lo + (hi - lo) * (n > 1 ? i / (n - 1) : 0.5) + 1.2 * Math.sin(u * 1.3 + i);
        cars.push({ lng: p.lng + (Math.cos(b) * side) / mLng(p.lat), lat: p.lat - (Math.sin(b) * side) / M_LAT, alt, bearing: dir === 1 ? p.bearing : (p.bearing + 180) % 360, ...(f.scale && f.scale !== 1 ? { scale: f.scale } : {}) });
      }
      return cars;
    }
    start += st.duration;
  }
  return null;
}

let current: FlyingCar[] | null = null;
let listener: ((r: FlyingCar[] | null) => void) | null = null;
export function setFlyingCars(r: FlyingCar[] | null) { current = r; listener?.(r); }
export function onFlyingCars(fn: ((r: FlyingCar[] | null) => void) | null) { listener = fn; if (fn) fn(current); }

// One smooth pod,
// pearl silver by day with the sky in its paint, smoked canopy, a cyan light line round its waist, an orange tail,
// cyan hover pads under it, and on the ground under each car its soft shadow by day and its cyan hover glow (stronger
// in the evening). The numbers and the pure parts here; three/flying-car-model.ts builds and shades it.
export const FLYING_CAR_LOOK = {
  /** Metres: nose to tail along +x, across y, the hull lofted through `stations` sections of `ring` points. */
  length: 4.6, halfWidth: 1.0, stations: 40, ring: 32,
  /** Triangle budget of the hull (one instanced mesh for every car). */
  minTriangles: 1500, maxTriangles: 3000,
  /** Same palette as Cirrus: #1B2430 / #22D3EE / #FF8A3D, plus the pearl silver of the paint. */
  color: { paint: '#D3DAE2', pearl: '#BFD8EA', glass: '#1B2430', cyan: '#22D3EE', orange: '#FF8A3D' },
  emissive: { band: [0.9, 1.45], tail: [1.1, 1.8], under: [0.6, 1.3] } as Record<'band' | 'tail' | 'under', [number, number]>,
  /** The hover glow on the ground (additive, not on the bloom layer): peak [day, night], radius at 0 m (m), and the
   *  height (m) at which it is half as strong; it spreads with the height. */
  glow: { peak: [0.10, 0.42] as [number, number], radius: 2.6, halfAt: 14 },
  /** The soft shadow on the ground by day: darkness under a low car, softening and fading with height (half at
   *  `halfAt` m), cast along the Sun (at most `reach` m away from under the car). */
  shadow: { strength: 0.42, halfAt: 28, reach: 14 },
  /** The ground quad's half size (m): the glow plus the shadow's reach. */
  groundHalf: 18,
} as const;

/** How lit the cars' lights are, 0 by day .. 1 at night: the night weight, plus half the golden hour (the evening). */
export const carLightsOn = (night: number, golden = 0) => Math.min(1, Math.max(0, night + 0.5 * golden));
/** A light's multiplier at `lit` (carLightsOn). */
export const carEmissive = (pair: readonly [number, number], lit: number) => pair[0] + (pair[1] - pair[0]) * lit;

// The hull's long section, u 0 at the nose .. 1 at the tail: half width over halfWidth, top and belly heights (m,
// the car's origin at 0.75 m above its belly line). A low wedge nose, the cabin's bump over 0.3..0.6, a cut tail.
const KNOTS_U = [0, 0.04, 0.12, 0.25, 0.42, 0.6, 0.78, 0.92, 1];
const KNOTS_W = [0.0, 0.48, 0.80, 0.95, 1.0, 0.98, 0.90, 0.76, 0.66];
const KNOTS_T = [0.50, 0.62, 0.72, 0.92, 1.38, 1.30, 1.06, 0.96, 0.92];
const KNOTS_B = [0.50, 0.36, 0.24, 0.16, 0.14, 0.14, 0.18, 0.26, 0.34];
const smooth = (ks: number[], u: number) => {
  let i = 0;
  while (i < KNOTS_U.length - 2 && u > KNOTS_U[i + 1]) i++;
  const t = Math.min(1, Math.max(0, (u - KNOTS_U[i]) / (KNOTS_U[i + 1] - KNOTS_U[i])));
  // Hermite with Catmull-Rom tangents: smooth through the knots, no overshoot to speak of at these spacings.
  const p0 = ks[Math.max(0, i - 1)], p1 = ks[i], p2 = ks[i + 1], p3 = ks[Math.min(ks.length - 1, i + 2)];
  const h = KNOTS_U[i + 1] - KNOTS_U[i];
  const m1 = ((p2 - p0) / (KNOTS_U[Math.min(KNOTS_U.length - 1, i + 1)] - KNOTS_U[Math.max(0, i - 1)])) * h;
  const m2 = ((p3 - p1) / (KNOTS_U[Math.min(KNOTS_U.length - 1, i + 2)] - KNOTS_U[i])) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
};
/** The section at u: half width (m), top and belly (m above the belly line's origin, centred at 0.75 m). */
export function carSection(u: number): { w: number; top: number; bottom: number } {
  const L = FLYING_CAR_LOOK;
  // the nose rounds as sqrt so the hull meets its tip head-on, not as a needle
  const w = u < 0.04 ? KNOTS_W[1] * Math.sqrt(Math.max(0, u) / 0.04) : smooth(KNOTS_W, u);
  return { w: w * L.halfWidth, top: smooth(KNOTS_T, u) - 0.75, bottom: smooth(KNOTS_B, u) - 0.75 };
}
/** Station u's of the loft, 0..1: 0.65 s + 0.175 (1 - cos pi s), about twice as dense at the nose and the tail
 *  (where the shape turns) as in the middle; monotonic. */
export function carStations(n: number = FLYING_CAR_LOOK.stations): number[] {
  return Array.from({ length: n }, (_, i) => { const s = i / (n - 1); return Math.min(1, 0.65 * s + 0.175 * (1 - Math.cos(Math.PI * s))); });
}
