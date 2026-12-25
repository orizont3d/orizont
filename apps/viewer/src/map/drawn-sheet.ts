import type { Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { addSource } from './style-layers';

export const DRAWN_SHEET = 'fx:drawn-sheet';
export type Corners = [[number, number], [number, number], [number, number], [number, number]];

/** The layer the sheet goes under. The sheet now goes under the basemap's own buildings and streets, drawn by the map
 *  in the theme's ink and patch grey at the perspective's own resolution; the paper, the greens and the water stay on
 *  the sheet; the relief's shading and contours above. */
export function sheetUnderId(layers: { id: string; type: string }[]): string | undefined {
  const b = layers.find((l) => /^building$/.test(l.id) || /^(highway|road|tunnel|bridge)_/.test(l.id) || l.type === 'hillshade' || /^fx:contour/.test(l.id) || /^cladiri-3d/.test(l.id) || l.type === 'fill-extrusion');
  if (b) return b.id;
  const base = layers.filter((l) => !l.id.startsWith('od:') && !l.id.startsWith('fx:'));
  const lastShape = base.map((l) => l.type !== 'symbol').lastIndexOf(true);
  return base[lastShape + 1]?.id;
}
function under(m: MLMap): string | undefined { return sheetUnderId(m.getStyle()?.layers ?? []); }

/** Lays `canvas` (the drawing, top-left first) over the ground between `corners` (top-left, top-right, bottom-right,
 *  bottom-left, [lng, lat]); laid again when called again. */
export const FEATHER = 0.12;
export function featherCanvas(c: HTMLCanvasElement) {
  const g = c.getContext('2d'); if (!g) return;
  const w = c.width, h = c.height, fx = w * FEATHER, fy = h * FEATHER;
  g.save(); g.globalCompositeOperation = 'destination-in';
  const lin = (x0: number, y0: number, x1: number, y1: number) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); return gr; };
  g.fillStyle = lin(0, 0, fx, 0); g.fillRect(0, 0, fx, h);
  g.fillStyle = lin(w, 0, w - fx, 0); g.fillRect(w - fx, 0, fx, h);
  g.fillStyle = lin(0, 0, 0, fy); g.fillRect(0, 0, w, fy);
  g.fillStyle = lin(0, h, 0, h - fy); g.fillRect(0, h - fy, w, fy);
  g.restore();
}
export function drapeDrawnSheet(m: MLMap, canvas: HTMLCanvasElement, corners: Corners) {
  if (!m.getStyle()) return;
  featherCanvas(canvas);
  // What the perspective then shows of the map's own buildings (the pack's log; numbers only).
  m.once('idle', () => { try { const f = m.getLayer('building') ? m.queryRenderedFeatures({ layers: ['building'] }) : []; console.info(`export: after the drape, ${f.length} basemap buildings drawn (zoom ${m.getZoom().toFixed(1)}, pitch ${m.getPitch().toFixed(0)}); the sheet ${canvas.width} x ${canvas.height} px, its edges feathered ${Math.round(FEATHER * 100)} %`); } catch { /* the style is changing */ } });
  undrapeDrawnSheet(m);
  m.addSource(DRAWN_SHEET, { type: 'canvas', canvas, coordinates: corners, animate: false });
  m.addLayer({ id: DRAWN_SHEET, type: 'raster', source: DRAWN_SHEET, paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, under(m));
  m.triggerRepaint();
}

/** The pack's log counted 3 basemap buildings drawn in the perspective; the
 *  city's own footprints (the place's buildings source, z12-z16 over the city's box) are laid over the draped sheet
 *  as flat patches in the drawing's grey, drawn by the map at the perspective's own resolution. */
export const SHEET_BUILDINGS = 'fx:drawn-sheet-buildings';
export function sheetBuildings(m: MLMap, place: Place) {
  if (!m.getStyle() || !place.sources.buildings || m.getLayer(SHEET_BUILDINGS)) return;
  addSource(m, place, 'buildings');
  const key = `${place.id}/buildings`; if (!m.getSource(key)) return;
  const above = m.getStyle()!.layers.findIndex((l) => l.id === DRAWN_SHEET), next = m.getStyle()!.layers[above + 1]?.id;
  m.addLayer({ id: SHEET_BUILDINGS, type: 'fill', source: key, 'source-layer': 'buildings', paint: { 'fill-color': '#8f8878', 'fill-opacity': 0.95, 'fill-antialias': true } }, next);
  // Counted at idle and 1 s / 3 s later (real time): the basemap's count of 3 came at an idle right after the step's camera jump.
  const count = (when: string) => { try { if (!m.getLayer(SHEET_BUILDINGS)) return; const own = m.queryRenderedFeatures({ layers: [SHEET_BUILDINGS] }).length, base = m.getLayer('building') ? m.queryRenderedFeatures({ layers: ['building'] }).length : 0; console.info(`export: buildings drawn ${when}: ${own} of the city's own footprints, ${base} of the basemap's (zoom ${m.getZoom().toFixed(1)}, pitch ${m.getPitch().toFixed(0)}, tiles ${m.areTilesLoaded() ? 'in' : 'loading'})`); } catch { /* the style is changing */ } };
  m.once('idle', () => count('at idle')); window.setTimeout(() => count('1 s after'), 1000); window.setTimeout(() => count('3 s after'), 3000);
}
export function undrapeDrawnSheet(m: MLMap) {
  if (!m.getStyle()) return;
  if (m.getLayer(SHEET_BUILDINGS)) m.removeLayer(SHEET_BUILDINGS);
  if (m.getLayer(DRAWN_SHEET)) m.removeLayer(DRAWN_SHEET);
  if (m.getSource(DRAWN_SHEET)) m.removeSource(DRAWN_SHEET);
}

/** Keeps the sheet under the buildings after the layers are built again (the chain re-adds the modules' layers). */
export function keepDrawnSheetUnder(m: MLMap) {
  if (!m.getStyle() || !m.getLayer(DRAWN_SHEET)) return;
  const at = under(m);
  if (at && at !== DRAWN_SHEET) m.moveLayer(DRAWN_SHEET, at);
}
