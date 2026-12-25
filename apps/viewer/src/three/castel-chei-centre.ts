// The castle's anchor on the map (the centre of its main body's footprint), from the OpenStreetMap footprints alone: no
// three.js here, so the map's label of the castle (map/use-castel-chei.ts) can place itself before the model loads.
import { CASTEL_PARTS, type CastelPart } from './castel-chei-data';

export type XY = [number, number];

/** The centre of a ring's bounding box (lng, lat). */
export function ringCentre(ring: XY[]): XY {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

/** The model's anchor on the map: the centre of the main body. */
export function castelCentre(parts: CastelPart[] = CASTEL_PARTS): XY {
  const body = parts.find((p) => p.role === 'body');
  if (!body) throw new Error('The castle has no body footprint');
  return ringCentre(body.ring);
}
