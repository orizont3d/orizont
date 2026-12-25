// Stained glass fill by distance from the edge: each polygon (a neighbourhood, a building) is coloured in
// bands by how far a point is from its boundary, like leaded glass. Pure: the distance from a point to a ring and the
// band colour. Rings are [x, y] in any planar unit (metres in a local frame).
export type Ring = [number, number][];

function segDist(px: number, py: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

/** Distance from (px, py) to the nearest edge of the ring (closed or not). Infinity for a ring under two points. */
export function edgeDistance(px: number, py: number, ring: Ring): number {
  let d = Infinity;
  for (let i = 1; i < ring.length; i++) d = Math.min(d, segDist(px, py, ring[i - 1], ring[i]));
  if (ring.length > 2 && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) d = Math.min(d, segDist(px, py, ring[ring.length - 1], ring[0]));
  return d;
}

/** Band index 0..bands-1 for a distance: bands of `width` units from the edge inward, the last band open-ended. */
export const glassBand = (distance: number, width: number, bands: number) => (Number.isFinite(distance) && width > 0 ? Math.min(bands - 1, Math.floor(distance / width)) : 0);

/** The band's colour from a list (edge colour first); an empty list gives null, never a guessed colour. */
export const glassColour = (colours: string[], band: number): string | null => (colours.length ? colours[Math.min(colours.length - 1, Math.max(0, band))] : null);

export function pointInRing(px: number, py: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** RGBA pixels (w x h, row 0 = north) of a polygon coloured in bands by distance from its edge; pixels outside it are
 *  transparent. `ring` is in lng/lat; `box` is its bounding box [w, s, e, n]; the distance is in metres (equirectangular
 *  around the box's middle latitude); `bandM` is each band's width in metres. */
export function glassPixels(ring: Ring, box: [number, number, number, number], w: number, h: number, bandM: number, colours: [number, number, number][]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  if (!colours.length || w < 1 || h < 1) return out;
  const mx = 111320 * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180), my = 110574;
  const metres: Ring = ring.map(([x, y]) => [(x - box[0]) * mx, (y - box[1]) * my]);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const lng = box[0] + ((c + 0.5) / w) * (box[2] - box[0]), lat = box[3] - ((r + 0.5) / h) * (box[3] - box[1]);
    const x = (lng - box[0]) * mx, y = (lat - box[1]) * my;
    if (!pointInRing(x, y, metres)) continue;
    const col = colours[Math.min(colours.length - 1, glassBand(edgeDistance(x, y, metres), bandM, colours.length))], i = (r * w + c) * 4;
    out[i] = col[0]; out[i + 1] = col[1]; out[i + 2] = col[2]; out[i + 3] = 255;
  }
  return out;
}

export interface GlassLook { enabled: boolean; /** GeoJSON of polygons (neighbourhoods, buildings), a data path or URL. */ src: string; bandM: number; opacity: number; /** Edge colour first, then inward; empty = the theme's ramp. */ colours: string[] }
export const GLASS: GlassLook = { enabled: false, src: '', bandM: 40, opacity: 0.85, colours: [] };

/** The look from a theme's fx block (`fx.stainedGlass`, own defaults, off), kept in range. */
export function glassOf(fx: unknown): GlassLook {
  const l = { ...GLASS, ...(((fx as { stainedGlass?: Partial<GlassLook> } | undefined)?.stainedGlass) ?? {}) };
  l.bandM = Math.max(2, Number(l.bandM) || GLASS.bandM);
  l.opacity = Math.min(1, Math.max(0, Number(l.opacity)));
  if (!Array.isArray(l.colours)) l.colours = [];
  return l;
}
