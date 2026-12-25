// The density of the city's places as a relief, the hero of the day. The pipeline's kernel density grid
// (pipeline/sources/service_density.py, data/<place>/density-grid.json) lifted from the flat map: a front runs out
// from the densest point (the centre) to the whole city, the surface rising behind it, so the knots stand up as
// peaks; then the three lines that hold 25 / 50 / 75 % of the places fade in. Pure timing here, as the hectares'
// rise: the clip sets the step's seconds frame by frame (video-timeline.ts densityAt), the live map runs its own
// clock (map/density-relief.ts).

export const DENSITY_RELIEF = {
  enabled: false,
  /** Seconds the flat map holds before the rise starts (the points alone). */
  delay: 1,
  /** Seconds the front takes from the peak to `reach` (0 = standing at once). */
  seconds: 6,
  /** The front's last radius from the peak (m): the whole city. */
  reach: 8500,
  /** The width of the front (m): the ground rises over it, not at a step. */
  band: 1500,
  /** The relief's height at the densest point (m). */
  height: 900,
  /** Seconds into the step when the 25 / 50 / 75 % lines fade in (0 = never). */
  linesAt: 5.2,
  /** Seconds the lines take to fade in. */
  linesFade: 0.8,
  opacity: 0.9,
};
export type DensityReliefLook = typeof DENSITY_RELIEF;

/** The grid the pipeline writes (row by row, south to north, west to east; places per km2, estimated). */
export interface DensityGrid {
  origin: [number, number];
  kx: number;
  ky: number;
  cell: number;
  cols: number;
  rows: number;
  max: number;
  peak: [number, number];
  levels: Record<string, number>;
  bandwidth_m: number;
  places: number;
  v: number[];
}

export interface DensityState {
  /** The front's radius from the peak (m). */
  front: number;
  /** The lines' opacity factor 0..1. */
  lines: number;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** The relief u seconds into its step. The front eases at both ends
 *  and starts a band behind the peak, so the centre is still flat at the rise's first frame. */
export function densityState(u: number, look: DensityReliefLook): DensityState {
  const k = look.seconds > 0 ? clamp((u - look.delay) / look.seconds) : u >= look.delay ? 1 : 0;
  const e = k * k * k * (k * (6 * k - 15) + 10);
  const front = k <= 0 ? 0 : -look.band + e * (look.reach + 2 * look.band);
  const lines = look.linesAt > 0 ? smooth((u - look.linesAt) / Math.max(0.01, look.linesFade)) : 0;
  return { front, lines };
}

/** The farthest
 *  place-bearing cell from the peak (m), so the front reaches the whole grid wherever the city is longer than Cluj. */
export function gridReach(g: DensityGrid): number {
  let far = 0;
  const [px, py] = g.peak;
  for (let i = 0; i < g.v.length; i++) {
    if (!(g.v[i] > 0.5)) continue;
    const x = g.origin[0] + ((i % g.cols) + 0.5) * g.cell / g.kx, y = g.origin[1] + (Math.floor(i / g.cols) + 0.5) * g.cell / g.ky;
    far = Math.max(far, Math.hypot((x - px) * g.kx, (y - py) * g.ky));
  }
  return far;
}

/** The look for a grid: its front reaches the farthest place (never less than the look's own reach; Cluj's 8.5 km
 *  already covers its 8.1 km, so Cluj is unchanged). */
export const lookForGrid = (look: DensityReliefLook, g: DensityGrid): DensityReliefLook => ({ ...look, reach: Math.max(look.reach, Math.ceil(gridReach(g))) });

/** The seconds the whole sequence takes (the live clock runs until then). */
export const densityEnd = (look: DensityReliefLook) => Math.max(look.delay + look.seconds, look.linesAt > 0 ? look.linesAt + look.linesFade : 0);

/** How far a point at `d` m from the peak has risen (0..1) behind a front at `front` m: the shader's formula. */
export const riseAtDistance = (d: number, front: number, band: number) => 1 - smooth((d - front + band) / band);

let current: number | null = null;
let listener: ((u: number) => void) | null = null;
/** The seconds into the relief's step (null: no clip is driving it). */
export function setDensity(u: number | null) { if (u === current) return; current = u; if (u !== null) listener?.(u); }
export const densityNow = () => current;
export function onDensity(fn: ((u: number) => void) | null) { listener = fn; }
