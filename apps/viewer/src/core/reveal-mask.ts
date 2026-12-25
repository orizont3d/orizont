// The reveal's mask, pure (the worker draws the polygons, this turns the drawing into the arrays the reveal
// reads): the box in Web Mercator round a viewpoint, a polygon point's pixel, and from the drawing's alpha the 0/1
// mask with each pixel's distance (km) and bearing (degrees) from the viewpoint.
export type Poly = [number, number][][];
export const mercX = (lng: number) => (lng + 180) / 360;
export const mercY = (lat: number) => { const r = (lat * Math.PI) / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
export const lngOf = (x: number) => x * 360 - 180;
export const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

export interface MaskJob { lng: number; lat: number; side: number; box: [number, number, number, number]; polys: Poly[] }

/** The Mercator box (x0, y0, x1, y1) round (lng, lat) taking `radiusKm` and a margin. */
export function maskBox(lng: number, lat: number, radiusKm: number): [number, number, number, number] {
  const pad = radiusKm * 1.05 + 0.05, dLat = pad / 110.574, dLng = pad / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [mercX(lng - dLng), mercY(lat + dLat), mercX(lng + dLng), mercY(lat - dLat)];
}
/** A point's pixel in the job's drawing. */
export const pxOf = (job: Pick<MaskJob, 'box' | 'side'>, lng: number, lat: number): [number, number] => {
  const [x0, y0, x1, y1] = job.box;
  return [((mercX(lng) - x0) / (x1 - x0)) * job.side, ((mercY(lat) - y0) / (y1 - y0)) * job.side];
};

/** From the drawing's RGBA (any alpha above 0 inside: no seams where a tile cut a polygon) the mask's arrays. */
export function maskArrays(job: Omit<MaskJob, 'polys'>, rgba: Uint8ClampedArray | Uint8Array) {
  const { side, lng, lat } = job, [x0, y0, x1, y1] = job.box, n = side * side;
  const inside = new Uint8Array(n), km = new Float32Array(n), deg = new Float32Array(n);
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.574;
  for (let j = 0; j < side; j++) {
    const dy = (latOf(y0 + ((j + 0.5) / side) * (y1 - y0)) - lat) * ky;
    for (let i = 0; i < side; i++) {
      const o = j * side + i;
      inside[o] = rgba[o * 4 + 3] > 0 ? 1 : 0;
      const dx = (lngOf(x0 + ((i + 0.5) / side) * (x1 - x0)) - lng) * kx;
      km[o] = Math.hypot(dx, dy);
      deg[o] = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
    }
  }
  return { box: [lngOf(x0), latOf(y0), lngOf(x1), latOf(y1)] as [number, number, number, number], inside, km, deg };
}
