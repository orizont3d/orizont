// Helipads: a thin white ring, as painted on a pad, on the roof of the building under the OSM helipad (its
// height from the buildings layer), or on the ground when there is none (a pier). The ring's polygon here.
const M = 111320;

/** A ring (outer and inner circle, metres) around a point, as a GeoJSON polygon with a hole. */
export function ringPolygon(lng: number, lat: number, outer: number, inner: number, steps = 48): [number, number][][] {
  const k = M * Math.cos((lat * Math.PI) / 180);
  const circle = (r: number, dir: 1 | -1) => Array.from({ length: steps + 1 }, (_, i) => {
    const a = (dir * 2 * Math.PI * i) / steps;
    return [lng + (Math.cos(a) * r) / k, lat + (Math.sin(a) * r) / M] as [number, number];
  });
  return [circle(outer, 1), circle(inner, -1)];
}
