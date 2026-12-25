import { MercatorCoordinate, type Map as MLMap } from 'maplibre-gl';
import { mapTransform } from './map-transform';

/** A place on the ground as shares of the map's width and height (MapLibre's projection), null when
 *  it is off the view or the map has no size. */
/** The map's size in CSS pixels. */
export const mapSizeOf = (m: MLMap): [number, number] => [m.getContainer().clientWidth, m.getContainer().clientHeight];

export function projectShare(m: MLMap, p: [number, number]): [number, number] | null {
  const c = m.getContainer(), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return null;
  const q = m.project(p);
  if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) return null;
  return [q.x / w, q.y / h];
}

/** Where the foot and the top of a prism of `hMetres` standing at `p` show
 *  in the map NOW, as shares of the map's width and height, perspective and pitch included (the transform's own pixel matrix, the one the extrusions are drawn with).
 *  The elevation is passed in METERS: MapLibre's pixel matrix already scales z by its pixels per meter (mercator_transform.ts, `mat4.scale(m, m, [1, 1, pixelPerMeter])`),
 *  so the earlier conversion to world pixels made every prism about ten times too short on the mercator steps (the legend then fell back to its formula, and the mark of the
 *  largest value stood at the foot of its hexagon). The globe's transform has no such matrix: null there, and null when off the view. */
export function projectPrism(m: MLMap, p: [number, number], hMetres: number): { base: [number, number]; top: [number, number] } | null {
  const c = m.getContainer(), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return null;
  // coordinatePoint is the Mercator transform's own (not in ITransform): the globe's has none, null there
  const tr = mapTransform(m) as unknown as { coordinatePoint?: (c: MercatorCoordinate, elevation?: number) => { x: number; y: number } };
  if (typeof tr.coordinatePoint !== 'function') return null;
  const mc = MercatorCoordinate.fromLngLat(p, 0);
  const a = tr.coordinatePoint(mc, 0), b = tr.coordinatePoint(mc, hMetres);
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return null;
  return { base: [a.x / w, a.y / h], top: [b.x / w, b.y / h] };
}
