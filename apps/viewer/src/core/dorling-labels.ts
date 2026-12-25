// Cartography 5.8: the cartogram's labels placed, not stacked. A name that fits inside its circle stays at its centre;
// the others go beside their circle in Imhof's order (core/label-place.ts): never over another label, never over a
// circle, never out of the frame's safe area. No label is hidden; one that finds no free place keeps its centre and is
// reported (the test on the real data allows none). Pure: screen pixels in, screen pixels out; the map turns them back
// into places (map/floresti-look.ts).
import { IMHOF_ORDER, MIN_DATA_LABEL_PX, overlaps, type Rect, type Slot } from './label-place';

export interface BubbleLabel { id: string; text: string; /** the circle's centre and radius, screen px */ x: number; y: number; r: number; /** the label's type size, px */ size: number; /** the larger first */ weight: number }
export interface BubblePlaced { id: string; slot: Slot | 'centre'; /** the label's box */ box: Rect; /** its centre, where the map anchors the text */ cx: number; cy: number }

/** The label's type size by the circle's radius in metres: MIN_DATA_LABEL_PX for the smallest, 22 px for the largest. */
export const bubbleLabelSize = (rMetres: number) => Math.round(MIN_DATA_LABEL_PX + Math.max(0, Math.min(1, (rMetres - 1000) / 12000)) * (22 - MIN_DATA_LABEL_PX));
/** The size as a MapLibre expression on the feature's `r_m`. */
export const BUBBLE_LABEL_SIZE = ['interpolate', ['linear'], ['get', 'r_m'], 1000, bubbleLabelSize(1000), 13000, bubbleLabelSize(13000)];

/** A text's width when no canvas measures it: 0.56 em a character (Noto Sans, digits and capitals a little wider). */
export const estimateWidth = (text: string, size: number) => text.length * size * 0.56;

export function placeBubbleLabels(labels: BubbleLabel[], frame: Rect, measure: (text: string, size: number) => number = estimateWidth, gap = 4): { placed: BubblePlaced[]; left: string[] } {
  const boxOf = (l: BubbleLabel) => ({ w: measure(l.text, l.size), h: l.size * 1.25 });
  const centre = (l: BubbleLabel): BubblePlaced => { const b = boxOf(l); return { id: l.id, slot: 'centre', box: { x: l.x - b.w / 2, y: l.y - b.h / 2, w: b.w, h: b.h }, cx: l.x, cy: l.y }; };
  // inside its own circle: the box's corners within the radius (a little air kept)
  const fits = (l: BubbleLabel) => { const b = boxOf(l); return Math.hypot(b.w / 2, b.h / 2) <= l.r - 3; };
  const inside = labels.filter(fits), outside = labels.filter((l) => !fits(l));
  const placed: BubblePlaced[] = inside.map(centre);
  // the labels beside their circles: Imhof's order of places (IMHOF_ORDER), the more populous first; a place is refused when it leaves
  // the frame, touches another circle (as a circle, not its square) or meets a label already placed
  const taken: Rect[] = [];
  const hits = overlaps;
  const circleHit = (box: Rect, own: BubbleLabel) => labels.some((o) => { if (o.id === own.id) return false; const nx = Math.max(box.x, Math.min(o.x, box.x + box.w)), ny = Math.max(box.y, Math.min(o.y, box.y + box.h)); return Math.hypot(nx - o.x, ny - o.y) < o.r + 2; });
  const left: string[] = [];
  for (const l of [...outside].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))) {
    const b = boxOf(l), d = l.r * Math.SQRT1_2 + gap, far = l.r + gap;
    const at: Record<Slot, [number, number]> = { ne: [l.x + d, l.y - d - b.h], se: [l.x + d, l.y + d], nw: [l.x - d - b.w, l.y - d - b.h], sw: [l.x - d - b.w, l.y + d], e: [l.x + far, l.y - b.h / 2], w: [l.x - far - b.w, l.y - b.h / 2], n: [l.x - b.w / 2, l.y - far - b.h], s: [l.x - b.w / 2, l.y + far] };
    const slot = IMHOF_ORDER.find((s) => { const box = { x: at[s][0], y: at[s][1], w: b.w, h: b.h }; return box.x >= frame.x && box.y >= frame.y && box.x + box.w <= frame.x + frame.w && box.y + box.h <= frame.y + frame.h && !circleHit(box, l) && !taken.some((t) => hits(box, t, 3)) && !placed.some((p) => p.slot === 'centre' && hits(box, p.box, 3)); });
    if (!slot) { left.push(l.id); placed.push(centre(l)); continue; }
    const box = { x: at[slot][0], y: at[slot][1], w: b.w, h: b.h };
    taken.push(box);
    placed.push({ id: l.id, slot, box, cx: box.x + b.w / 2, cy: box.y + b.h / 2 });
  }
  return { placed, left };
}

// Web Mercator on the map's own frame (512 px tiles, north up, no tilt): a place to the frame's pixels and back.
const worldPx = (zoom: number) => 512 * 2 ** zoom;
const mx = (lng: number, zoom: number) => (worldPx(zoom) * (lng + 180)) / 360;
const my = (lat: number, zoom: number) => (worldPx(zoom) * (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI)) / 2;
export interface FlatCam { lng: number; lat: number; zoom: number; w: number; h: number }
export const toFrame = ([lng, lat]: [number, number], c: FlatCam): [number, number] => [mx(lng, c.zoom) - mx(c.lng, c.zoom) + c.w / 2, my(lat, c.zoom) - my(c.lat, c.zoom) + c.h / 2];
export const fromFrame = ([x, y]: [number, number], c: FlatCam): [number, number] => {
  const wx = x - c.w / 2 + mx(c.lng, c.zoom), wy = y - c.h / 2 + my(c.lat, c.zoom), n = Math.PI * (1 - (2 * wy) / worldPx(c.zoom));
  return [(wx / worldPx(c.zoom)) * 360 - 180, (Math.atan(Math.sinh(n)) * 180) / Math.PI];
};
/** Metres to the frame's pixels at a latitude and zoom. */
export const metresToPx = (m: number, lat: number, zoom: number) => m / ((40075016.686 * Math.cos((lat * Math.PI) / 180)) / worldPx(zoom));

export interface BubbleFeature { id: string; name: string; pop: number; r_m: number; centre: [number, number] }
/** Where each circle's label is anchored on the map (lng, lat) for a flat, north-up camera, inside `safe` (fractions of the frame). */
export function bubbleLabelPlaces(features: BubbleFeature[], cam: FlatCam, text: (f: BubbleFeature) => string, safe = { top: 0.06, right: 0.06, bottom: 0.14, left: 0.06 }, measure?: (text: string, size: number) => number): { at: Map<string, [number, number]>; left: string[]; placed: BubblePlaced[] } {
  const frame = { x: safe.left * cam.w, y: safe.top * cam.h, w: (1 - safe.left - safe.right) * cam.w, h: (1 - safe.top - safe.bottom) * cam.h };
  const labels = features.map((f) => { const [x, y] = toFrame(f.centre, cam); return { id: f.id, text: text(f), x, y, r: metresToPx(f.r_m, f.centre[1], cam.zoom), size: bubbleLabelSize(f.r_m), weight: f.pop }; });
  const { placed, left } = placeBubbleLabels(labels, frame, measure);
  return { at: new Map(placed.map((p) => [p.id, fromFrame([p.cx, p.cy], cam)])), left, placed };
}
