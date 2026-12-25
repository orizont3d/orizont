// A fine grid on the floor: straight lines every `spacing` metres over the view, fixed to the world (a line stays
// on its metre as the map moves), under the buildings. A drawing aid, no data.
/** `mode` 'dots' (finish F13): points at the crossings instead of lines, a scale that keeps reading at a steep tilt
 *  (lines crowd into a moire near the horizon; dots flatten with the ground). */
export interface GridFloorLook { enabled: boolean; spacing: number; color: string; opacity: number; width: number; mode: 'lines' | 'dots' }
export const GRID_FLOOR: GridFloorLook = { enabled: false, spacing: 25, color: '#eff0f2', opacity: 1, width: 1, mode: 'lines' };

/** The grid's lines over a box (west, south, east, north), world-fixed on multiples of the spacing; when the box would
 *  need more than `max` lines a side, the spacing doubles until it fits (null when the view is too wide to bother). */
export function gridLines(box: [number, number, number, number], spacing: number, max = 160): [number, number][][] | null {
  const lat0 = (box[1] + box[3]) / 2;
  const dLat = spacing / 110574, dLng = spacing / (111320 * Math.cos((lat0 * Math.PI) / 180));
  let k = 1;
  while (((box[2] - box[0]) / (dLng * k) > max || (box[3] - box[1]) / (dLat * k) > max) && k < 64) k *= 2;
  if ((box[2] - box[0]) / (dLng * k) > max) return null;
  const sx = dLng * k, sy = dLat * k, out: [number, number][][] = [];
  for (let x = Math.ceil(box[0] / sx) * sx; x <= box[2]; x += sx) out.push([[x, box[1]], [x, box[3]]]);
  for (let y = Math.ceil(box[1] / sy) * sy; y <= box[3]; y += sy) out.push([[box[0], y], [box[2], y]]);
  return out;
}

/** The grid's crossings as points (finish F13), on the same world-fixed spacing as gridLines (null when too wide). */
export function gridDots(box: [number, number, number, number], spacing: number, max = 120): [number, number][] | null {
  const lines = gridLines(box, spacing, max);
  if (!lines) return null;
  const xs = lines.filter((l) => l[0][0] === l[1][0]).map((l) => l[0][0]), ys = lines.filter((l) => l[0][1] === l[1][1]).map((l) => l[0][1]);
  return xs.flatMap((x) => ys.map((y) => [x, y] as [number, number]));
}
