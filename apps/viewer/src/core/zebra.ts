// Zebra crossings: white stripes parallel to the traffic, in a row across the road, centred on the OSM crossing
// node. The road's direction is the basemap road the node sits on; the sizes are the usual ones (a drawing).
const M = 111320;

/** The stripes' polygons (lng, lat) for a crossing at (lng, lat) on a road running at `roadBearing` degrees. */
export function zebraStripes(lng: number, lat: number, roadBearing: number, width = 8, depth = 3, stripe = 0.5, gap = 0.6): [number, number][][][] {
  const k = M * Math.cos((lat * Math.PI) / 180);
  const b = (roadBearing * Math.PI) / 180;
  const along: [number, number] = [Math.sin(b), Math.cos(b)], across: [number, number] = [Math.cos(b), -Math.sin(b)];
  const at = (u: number, v: number): [number, number] => [lng + (along[0] * u + across[0] * v) / k, lat + (along[1] * u + across[1] * v) / M];
  const out: [number, number][][][] = [];
  const n = Math.floor((width + gap) / (stripe + gap));
  const start = -((n * stripe + (n - 1) * gap) / 2);
  for (let i = 0; i < n; i++) {
    const v0 = start + i * (stripe + gap), v1 = v0 + stripe;
    out.push([[at(-depth / 2, v0), at(depth / 2, v0), at(depth / 2, v1), at(-depth / 2, v1), at(-depth / 2, v0)]]);
  }
  return out;
}
