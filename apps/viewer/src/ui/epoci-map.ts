// The old sheet on the map: one raster source from the pipeline's PMTiles and one raster layer. MapLibre drapes a
// raster layer on the 3D terrain by itself, so the sheet follows the relief. It goes under the first label layer, so
// the names of today stay readable over it. The map is taken structurally, so a test can pass a fake (as
// ui/flow-map.ts).
export interface EpociMapLike {
  on(type: 'styledata', cb: () => void): unknown;
  off(type: 'styledata', cb: () => void): unknown;
  getSource(id: string): unknown;
  addSource(id: string, s: unknown): unknown;
  getLayer(id: string): unknown;
  addLayer(l: unknown, before?: string): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  setPaintProperty(layer: string, name: string, value: unknown): unknown;
  getStyle(): { layers?: { id: string; type: string }[] } | undefined;
}

export const EPOCI_SOURCE = 'od-epoci';
export const EPOCI_LAYER = 'od-epoci-sheet';

export interface EpociDraw { tilesUrl: string; bounds: [number, number, number, number]; maxzoom: number; opacity: number; attribution: string }

export function drawEpoci(map: EpociMapLike, d: EpociDraw): void {
  try {
    if (!map.getSource(EPOCI_SOURCE)) {
      map.addSource(EPOCI_SOURCE, { type: 'raster', url: `pmtiles://${d.tilesUrl}`, tileSize: 256, bounds: d.bounds, maxzoom: d.maxzoom, attribution: d.attribution });
    }
    if (!map.getLayer(EPOCI_LAYER)) {
      const firstLabel = map.getStyle()?.layers?.find((l) => l.type === 'symbol')?.id;
      map.addLayer({ id: EPOCI_LAYER, type: 'raster', source: EPOCI_SOURCE, paint: { 'raster-opacity': d.opacity, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, firstLabel);
    } else map.setPaintProperty(EPOCI_LAYER, 'raster-opacity', d.opacity);
  } catch { /* the style is changing: the next draw adds them again */ }
}

export function clearEpoci(map: EpociMapLike): void {
  try { if (map.getLayer(EPOCI_LAYER)) map.removeLayer(EPOCI_LAYER); if (map.getSource(EPOCI_SOURCE)) map.removeSource(EPOCI_SOURCE); } catch { /* map gone */ }
}

export const EPOCI_MASS_SOURCE = 'od-epoci-mass';
export const EPOCI_MASS_LAYER = 'od-epoci-mass-3d';
/** The mass's tone: a sepia of the sheet's ink, so it reads as drawn from the map, not as today's buildings. */
export const EPOCI_MASS_INK = '#8a6a48';

/** The era's built-up mass as extrusions, each polygon to its `height_m` (the type table's, illustrative). */
export function drawMass(map: EpociMapLike, data: unknown, attribution: string): void {
  try {
    if (!map.getSource(EPOCI_MASS_SOURCE)) map.addSource(EPOCI_MASS_SOURCE, { type: 'geojson', data, attribution });
    if (!map.getLayer(EPOCI_MASS_LAYER)) {
      const firstLabel = map.getStyle()?.layers?.find((l) => l.type === 'symbol')?.id;
      map.addLayer({ id: EPOCI_MASS_LAYER, type: 'fill-extrusion', source: EPOCI_MASS_SOURCE,
        paint: { 'fill-extrusion-color': EPOCI_MASS_INK, 'fill-extrusion-height': ['get', 'height_m'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.8 } }, firstLabel);
    }
  } catch { /* the style is changing: the next draw adds them again */ }
}

export function clearMass(map: EpociMapLike): void {
  try { if (map.getLayer(EPOCI_MASS_LAYER)) map.removeLayer(EPOCI_MASS_LAYER); if (map.getSource(EPOCI_MASS_SOURCE)) map.removeSource(EPOCI_MASS_SOURCE); } catch { /* map gone */ }
}
