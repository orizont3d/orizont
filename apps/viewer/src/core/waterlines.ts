// Waterlining: the engraver's lines in the water, parallel to the shore and sparser out towards open water, for the
// Editorial and Ink looks. The lines are computed once in the pipeline (`waterlines` step, three bands of spacing in
// metres); here the look: one layer per band at its zooms, each line fainter than the one before.

export interface WaterlinesLook { enabled: boolean; color: string; opacity: number; width: number; /** Opacity lost per line out from the shore. */ fade: number }

export const WATERLINES: WaterlinesLook = { enabled: false, color: '', opacity: 0.6, width: 0.7, fade: 0.11 };

/** The pipeline's bands: [band, min zoom, max zoom] (pipeline/sources/waterlines_osm.py, BANDS). */
export const WATERLINE_BANDS: [number, number, number][] = [[0, 10, 13], [1, 13, 15], [2, 15, 24]];

/** The line layers for a source, in the given colour. */
export function waterlineLayers(look: WaterlinesLook, source: string, color: string) {
  return WATERLINE_BANDS.map(([band, minzoom, maxzoom]) => ({
    id: `fx:waterlines-${band}`, type: 'line' as const, source, 'source-layer': 'waterlines', minzoom, maxzoom,
    filter: ['==', ['get', 'band'], band] as unknown[],
    layout: { 'line-join': 'round' as const, 'line-cap': 'round' as const },
    paint: {
      'line-color': color,
      'line-width': look.width,
      'line-opacity': ['max', 0.05, ['-', look.opacity, ['*', look.fade, ['get', 'k']]]] as unknown[],
    },
  }));
}
