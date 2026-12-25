// A polygon that crosses a vector tile's edge comes in pieces, each cut along the tile's clip line (the tile's bound
// plus its buffer). An outline drawn from such a piece would show that cut as a wall that is not there. Pure: two
// points of a ring and the piece's tile in, whether the segment between them lies on the tile's clip line out.
const BUFFER = 0.04;

/** The point's place in tile units at zoom z (x east, y south, the tile's own corner at integers). */
export function tileUnits(lng: number, lat: number, z: number): [number, number] {
  const n = 2 ** z, rad = (lat * Math.PI) / 180;
  return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n];
}

/** Whether the segment a-b of a piece from tile (z, x, y) runs along the tile's clip line: both ends at the same
 *  easting (or northing), within BUFFER of the tile's west or east (south or north) bound. A real wall standing
 *  exactly there, exactly north-south, is skipped too: a missing edge, never a false one. */
export function onTileCut(a: [number, number], b: [number, number], z: number, x: number, y: number): boolean {
  const [ax, ay] = tileUnits(a[0], a[1], z), [bx, by] = tileUnits(b[0], b[1], z);
  const nearBound = (v: number, from: number) => Math.abs(v - from) <= BUFFER || Math.abs(v - from - 1) <= BUFFER;
  if (Math.abs(ax - bx) < 1e-6 && nearBound(ax, x)) return true;
  if (Math.abs(ay - by) < 1e-6 && nearBound(ay, y)) return true;
  return false;
}
