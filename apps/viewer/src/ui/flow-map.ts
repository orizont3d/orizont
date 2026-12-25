// The flow arrows on the map: one GeoJSON source of points and a symbol layer whose icon is turned to each point's
// bearing, flat on the map. The two arrow images are drawn here as plain pixels (a light or an amber arrow with a
// dark outline, so one of the two tones holds 3:1 on a light and on a dark basemap); no text on the map, so no
// glyphs are needed: the words are in the panel's table. The map is taken structurally, so a test can pass a fake
// (the same source / layer pattern as ui/pins-map.ts).
import type { FlowArrow } from '../core/flood-flow';

export interface FlowImage { width: number; height: number; data: Uint8Array }
export interface FlowMapLike {
  /** `styledata` (a new style, after a theme change) is only a signal. */
  on(type: 'styledata', cb: () => void): unknown;
  off(type: 'styledata', cb: () => void): unknown;
  getSource(id: string): { setData(d: unknown): void } | undefined;
  addSource(id: string, s: unknown): unknown;
  getLayer(id: string): unknown;
  addLayer(l: unknown): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  hasImage(id: string): boolean;
  addImage(id: string, img: FlowImage, opts?: { pixelRatio?: number }): unknown;
}

export const FLOW_SOURCE = 'od-flow';
export const FLOW_LAYER = 'od-flow-arrows';
export const FLOW_ICON = { with: 'od-flow-with', against: 'od-flow-against', cell: 'od-flow-cell' } as const;
/** The arrows' tones: the outline, the fill of an arrow that goes the way the river is mapped, and of one against it. */
export const FLOW_INK = { outline: '#0b2545', with: '#ffffff', against: '#ffb000' } as const;

const hex = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
/** The arrow as a polygon in the unit square (y down), pointing up: north, before the layer turns it. */
const SHAPE: [number, number][] = [[0.5, 0.06], [0.9, 0.92], [0.5, 0.7], [0.1, 0.92]];

/** An arrow of `size` px: `fill` inside the polygon, the outline `edge` px round it, clear elsewhere. */
export function arrowImage(fill: string, outline: string = FLOW_INK.outline, size = 44, edge = 3): FlowImage {
  const data = new Uint8Array(size * size * 4), f = hex(fill), o = hex(outline);
  const pts = SHAPE.map(([x, y]) => [x * size, y * size] as [number, number]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x + 0.5, py = y + 0.5;
    let inside = false, near = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
      if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
      near = Math.min(near, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    const c = near <= edge / 2 || (!inside && near <= edge) ? o : inside ? f : null;
    if (c) data.set([c[0], c[1], c[2], 255], (y * size + x) * 4);
  }
  return { width: size, height: size, data };
}

export interface CellArrow { lng: number; lat: number; bearing: number }
export const flowCollection = (arrows: readonly FlowArrow[], cells: readonly CellArrow[] = []) => ({
  type: 'FeatureCollection',
  features: [
    ...cells.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lng, c.lat] }, properties: { bearing: c.bearing, icon: FLOW_ICON.cell, size: 0.6 } })),
    ...arrows.map((a) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [a.lng, a.lat] }, properties: { bearing: a.bearing, icon: FLOW_ICON[a.sense], size: 1 } })),
  ],
});

export function drawFlow(map: FlowMapLike, arrows: readonly FlowArrow[], cells: readonly CellArrow[] = []): void {
  try {
    if (!map.hasImage(FLOW_ICON.with)) map.addImage(FLOW_ICON.with, arrowImage(FLOW_INK.with), { pixelRatio: 2 });
    if (!map.hasImage(FLOW_ICON.against)) map.addImage(FLOW_ICON.against, arrowImage(FLOW_INK.against), { pixelRatio: 2 });
    if (cells.length && !map.hasImage(FLOW_ICON.cell)) map.addImage(FLOW_ICON.cell, arrowImage('#8a94a3'), { pixelRatio: 2 });
    if (!map.getSource(FLOW_SOURCE)) {
      map.addSource(FLOW_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: FLOW_LAYER, type: 'symbol', source: FLOW_SOURCE,
        layout: { 'icon-image': ['get', 'icon'], 'icon-size': ['get', 'size'], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    }
    map.getSource(FLOW_SOURCE)?.setData(flowCollection(arrows, cells));
  } catch { /* the style is changing: the next draw adds them again */ }
}

export function clearFlow(map: FlowMapLike): void {
  try { if (map.getLayer(FLOW_LAYER)) map.removeLayer(FLOW_LAYER); if (map.getSource(FLOW_SOURCE)) map.removeSource(FLOW_SOURCE); } catch { /* map gone */ }
}
