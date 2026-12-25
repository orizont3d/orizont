// A live viewshed: what is seen and what is hidden from a point, computed on the map's own terrain tiles
// (Terrarium) in a worker and draped on the 3D relief as two tones. Pure maths here: the tile grid around a point,
// the Terrarium decoding, the radial sweep with the Earth's curvature and refraction, the painting. The worker
// (map/viewshed-worker.ts) fetches and paints; the map shows the result as an image source.

import { parseHex } from './color';
import { VIEWSHED } from './viewshed-look';
export { VIEWSHED, viewshedVariant, parseViewshedVariant, type ViewshedLook } from './viewshed-look';

export const EARTH_RADIUS_M = 6371008.8;
export const TILE_PX = 256;
const MPP_EQUATOR_Z0 = 156543.03392804097; // 2 * PI * 6378137 / 256

/** Terrarium PNG: height = R * 256 + G + B / 256 - 32768 (m). */
export function terrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Fractional tile coordinates of a point at zoom z (Web Mercator). */
export function lngLatToTile(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n };
}

/** The north-west corner of tile x, y at zoom z, as lng / lat. */
export function tileToLngLat(x: number, y: number, z: number): [number, number] {
  const n = 2 ** z;
  const lng = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return [lng, lat];
}

/** Ground metres per pixel of a tile at zoom z around this latitude. */
export function metresPerPixel(lat: number, z: number): number {
  return (MPP_EQUATOR_Z0 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

export interface ViewshedGrid {
  z: number;
  /** Ground metres per pixel at the viewpoint's latitude (the grid is Mercator: the same in x and y). */
  mpp: number;
  /** The radius in pixels. */
  rPx: number;
  width: number;
  height: number;
  /** The viewpoint's pixel in the grid. */
  centre: { x: number; y: number };
  /** Tiles to fetch, with where each lands in the grid. */
  tiles: { x: number; y: number; z: number; col: number; row: number }[];
  /** The grid's corners as lng / lat: top-left, top-right, bottom-right, bottom-left (an image source's order). */
  corners: [[number, number], [number, number], [number, number], [number, number]];
}

/** The tiles around a point that cover `radiusKm`, at the finest zoom (up to maxZoom) that keeps the raster at most
 *  `maxPx` across. The grid is whole tiles, so the image lands exactly on the map's own terrain tiles. */
export function gridFor(lng: number, lat: number, radiusKm: number, maxPx = VIEWSHED.maxPx, maxZoom = 15): ViewshedGrid {
  let z = maxZoom;
  while (z > 0 && (2 * radiusKm * 1000) / metresPerPixel(lat, z) > maxPx) z--;
  const mpp = metresPerPixel(lat, z);
  const rPx = Math.max(1, Math.ceil((radiusKm * 1000) / mpp));
  const c = lngLatToTile(lng, lat, z);
  const cx = c.x * TILE_PX, cy = c.y * TILE_PX;
  const n = 2 ** z;
  const x0 = Math.floor((cx - rPx) / TILE_PX), x1 = Math.floor((cx + rPx) / TILE_PX);
  const y0 = Math.max(0, Math.floor((cy - rPx) / TILE_PX)), y1 = Math.min(n - 1, Math.floor((cy + rPx) / TILE_PX));
  const tiles: ViewshedGrid['tiles'] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push({ x: ((x % n) + n) % n, y, z, col: x - x0, row: y - y0 });
  return {
    z, mpp, rPx,
    width: (x1 - x0 + 1) * TILE_PX, height: (y1 - y0 + 1) * TILE_PX,
    centre: { x: Math.floor(cx - x0 * TILE_PX), y: Math.floor(cy - y0 * TILE_PX) },
    tiles,
    corners: [tileToLngLat(x0, y0, z), tileToLngLat(x1 + 1, y0, z), tileToLngLat(x1 + 1, y1 + 1, z), tileToLngLat(x0, y1 + 1, z)],
  };
}

export const OUTSIDE = 0, HIDDEN = 1, SEEN = 2;

export interface ViewshedResult {
  /** Per cell: 0 outside the radius, 1 hidden, 2 seen. */
  mask: Uint8Array;
  /** Cells seen and cells inside the radius. */
  seen: number;
  inside: number;
  /** Square kilometres seen (cells x the cell's ground area). */
  km2: number;
  /** The ground height under the viewpoint (m above the sea) and the eye's height above the sea. */
  ground: number;
  eye: number;
}

/** Seen / hidden from the cell (cx, cy) with the eye `eyeAbove` metres over the ground, within `rPx` cells: a ray to
 *  every cell of the radius' perimeter, and along a ray the running maximum of the elevation angle decides (R2
 *  sweep). Heights are lowered by the Earth's curvature (less the refraction) with the distance. A cell crossed by
 *  several rays is seen if any of them sees it, so the result is a little generous along ridges (a live preview,
 *  not a survey). Heights that are NaN (a tile that did not load) are treated as sea level. */
export function viewshed(heights: Float32Array, width: number, height: number, cx: number, cy: number, eyeAbove: number, mpp: number, rPx: number, refraction = VIEWSHED.refraction): ViewshedResult {
  const mask = new Uint8Array(width * height);
  const at = (x: number, y: number) => { const h = heights[y * width + x]; return Number.isNaN(h) ? 0 : h; };
  const ground = at(cx, cy);
  const eye = ground + eyeAbove;
  const drop = (1 - refraction) / (2 * EARTH_RADIUS_M);
  const r2 = rPx * rPx;
  const xa = Math.max(0, cx - rPx), xb = Math.min(width - 1, cx + rPx);
  const ya = Math.max(0, cy - rPx), yb = Math.min(height - 1, cy + rPx);
  const cast = (tx: number, ty: number) => {
    const dx = tx - cx, dy = ty - cy;
    const n = Math.max(Math.abs(dx), Math.abs(dy));
    if (n === 0) return;
    let maxAngle = -Infinity;
    for (let i = 1; i <= n; i++) {
      const px = Math.round(cx + (dx * i) / n), py = Math.round(cy + (dy * i) / n);
      const ddx = px - cx, ddy = py - cy;
      if (ddx * ddx + ddy * ddy > r2) break;
      const d = Math.sqrt(ddx * ddx + ddy * ddy) * mpp;
      const h = at(px, py) - d * d * drop;
      const angle = (h - eye) / d;
      const k = py * width + px;
      if (angle >= maxAngle) { maxAngle = angle; mask[k] = SEEN; } else if (mask[k] === OUTSIDE) mask[k] = HIDDEN;
    }
  };
  // The perimeter of the square of the radius: top and bottom rows, then the two columns.
  for (let x = xa; x <= xb; x++) { cast(x, ya); cast(x, yb); }
  for (let y = ya + 1; y < yb; y++) { cast(xa, y); cast(xb, y); }
  mask[cy * width + cx] = SEEN;
  let seen = 0, inside = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] !== OUTSIDE) { inside++; if (mask[i] === SEEN) seen++; }
  return { mask, seen, inside, km2: (seen * mpp * mpp) / 1e6, ground, eye };
}

/** '#rrggbb' (or '#rgb') to 0..255 channels; anything else = black. */
export function hexToRgb(hex: string): [number, number, number] {
  return parseHex(hex) ?? [0, 0, 0];
}

/** The mask as RGBA pixels: seen and hidden in their colours and opacities, outside transparent. */
export function paint(mask: Uint8Array, seen: [number, number, number], seenOpacity: number, hidden: [number, number, number], hiddenOpacity: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(mask.length * 4));
  const sa = Math.round(seenOpacity * 255), ha = Math.round(hiddenOpacity * 255);
  for (let i = 0; i < mask.length; i++) {
    const m = mask[i];
    if (m === OUTSIDE) continue;
    const c = m === SEEN ? seen : hidden;
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = m === SEEN ? sa : ha;
  }
  return out;
}
