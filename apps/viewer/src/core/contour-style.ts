// The contours' generalization by zoom as tokens of the theme, on the model of swisstopo's base map: only the index
// contours on the wide views, the intermediate ones from `indexOnlyBelow`, the heights written on the index contours
// from `labelsFrom`, and the intervals per zoom (`steps`) as the printed scales use them (1:200k 100 m, 1:50k 20 m,
// 1:25k 10 m). Every token is opt-in: a theme that sets none draws its contours as before. Pure; map/contour-lines.ts
// draws with it.
import { contourThresholds } from './relief-analysis';
import { ThemeTokenError } from './generalize';

export interface ContourZoomLook {
  opacity: number;
  /** [from, to] zoom: the lines at 0 below `from`, in by `to`. */
  fadeIn?: number[];
  /** The zoom from which the intermediate contours come in (over one level); below it only the index ones. 0 = off. */
  indexOnlyBelow?: number;
  /** The zoom from which the heights are written on the index contours. 0 = with the lines. */
  labelsFrom?: number;
  /** [tile zoom, interval m, index interval m] rows; empty = the raster contours' steps (core/relief-analysis.ts). */
  steps?: number[][];
}

const zoomOk = (z: unknown) => typeof z === 'number' && Number.isFinite(z) && z >= 0 && z <= 24;

/** The contour thresholds (maplibre-contour: tile zoom -> [interval, index interval]) of a look. A `steps` token that is
 *  set but broken (not rows of three positive numbers, an index that is not a multiple of its interval, zooms not
 *  ascending) is a visible error, never a silent fallback. */
export function contourThresholdsOf(look: Pick<ContourZoomLook, 'steps'>, interval = 0): Record<number, [number, number]> {
  if (interval > 0) return { 9: [interval, interval * 5] };
  const steps = look.steps ?? [];
  if (!steps.length) return contourThresholds();
  const out: Record<number, [number, number]> = {};
  let last = -1;
  for (const row of steps) {
    const [z, minor, index] = Array.isArray(row) ? row : [];
    if (!Array.isArray(row) || row.length !== 3 || !zoomOk(z) || !(minor > 0) || !(index > 0) || index % minor !== 0 || z <= last)
      throw new ThemeTokenError(`fx.contourLines.steps row ${JSON.stringify(row)}: [zoom ascending 0..24, interval m > 0, index m a multiple of it] is needed`);
    out[z] = [minor, index];
    last = z;
  }
  return out;
}

const zoomToken = (v: unknown, where: string): number => {
  if (v === undefined || v === null || v === 0) return 0;
  if (!zoomOk(v)) throw new ThemeTokenError(`fx.contourLines.${where} is ${JSON.stringify(v)}: a zoom 0..24 is needed`);
  return v as number;
};

/** The zoom from which the intermediate contours show (0 = always with the index ones). */
export const indexOnlyBelowOf = (look: Pick<ContourZoomLook, 'indexOnlyBelow'>) => Math.min(14, zoomToken(look.indexOnlyBelow, 'indexOnlyBelow'));
/** The minzoom of the contour labels (0 = none). */
export const labelsFromOf = (look: Pick<ContourZoomLook, 'labelsFrom'>) => zoomToken(look.labelsFrom, 'labelsFrom');

/** The line opacity by zoom: index (level 1) at `opacity`, the others at 0.55 of it; from z15 to z17 up to `close`.
 *  With `fadeIn`, 0 below its start; with `indexOnlyBelow`, the intermediate lines at 0 below it and in over one level. */
export function contourOpacityByZoom(look: ContourZoomLook): unknown {
  const op = look.opacity, close = Math.max(op, 0.75);
  const both = ['match', ['get', 'level'], 1, op, op * 0.55];
  const indexOnly = ['match', ['get', 'level'], 1, op, 0];
  const near = ['match', ['get', 'level'], 1, close, close * 0.55];
  const f = Array.isArray(look.fadeIn) && look.fadeIn.length === 2 && look.fadeIn[0] < look.fadeIn[1] && look.fadeIn[1] < 15 ? look.fadeIn : null;
  const z0 = indexOnlyBelowOf(look);
  const stops: [number, unknown][] = [];
  if (f) stops.push([f[0], 0], [f[1], z0 && f[1] < z0 ? indexOnly : both]);
  if (z0) {
    if (!f || f[1] < z0) stops.push([z0, indexOnly]);
    if (z0 + 1 < 15 && (!f || f[1] < z0 + 1)) stops.push([z0 + 1, both]);
  }
  stops.push([15, both], [17, near]);
  return ['interpolate', ['linear'], ['zoom'], ...stops.flat()];
}
