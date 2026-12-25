// The visitor's pins drawn on the map: one GeoJSON source and a circle layer (no text on the map, so no glyphs are
// needed; the names are in the panel's list). The map is taken structurally (the few MapLibre methods used), so a test
// can pass a fake.
import { LABEL_HALO, PALETTE } from '@orizont3d/core/annotations/model';
import type { Pin } from '../core/pins';

export interface PinsMapLike {
  getCenter(): { lng: number; lat: number };
  /** `click` gives the point; `styledata` (a new style, after a theme change) is only a signal. */
  on(type: 'click' | 'styledata', cb: (e: { lngLat: { lng: number; lat: number } }) => void): unknown;
  off(type: 'click' | 'styledata', cb: (e: { lngLat: { lng: number; lat: number } }) => void): unknown;
  getSource(id: string): { setData(d: unknown): void } | undefined;
  addSource(id: string, s: unknown): unknown;
  getLayer(id: string): unknown;
  addLayer(l: unknown): unknown;
  removeLayer(id: string): unknown;
  removeSource(id: string): unknown;
  getCanvas?(): { style: { cursor: string } };
}

export const PINS_SOURCE = 'od-pins';
export const PINS_LAYER = 'od-pins-dot';

export const pinsCollection = (pins: readonly Pin[], selected: string | null) => ({
  type: 'FeatureCollection',
  features: pins.map((p) => ({ type: 'Feature', geometry: p.geometry, properties: { id: p.id, selected: p.id === selected ? 1 : 0 } })),
});

export function drawPins(map: PinsMapLike, pins: readonly Pin[], selected: string | null): void {
  try {
    if (!map.getSource(PINS_SOURCE)) {
      map.addSource(PINS_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      // the orange holds 3:1 against the light and the dark basemaps (core/annotations/model.ts), with a white ring
      map.addLayer({ id: PINS_LAYER, type: 'circle', source: PINS_SOURCE,
        paint: { 'circle-color': PALETTE.orange, 'circle-radius': ['+', 7, ['*', 3, ['get', 'selected']]], 'circle-stroke-color': LABEL_HALO, 'circle-stroke-width': 2 } });
    }
    map.getSource(PINS_SOURCE)?.setData(pinsCollection(pins, selected));
  } catch { /* the style is changing: the next draw adds them again */ }
}

export function clearPins(map: PinsMapLike): void {
  try { if (map.getLayer(PINS_LAYER)) map.removeLayer(PINS_LAYER); if (map.getSource(PINS_SOURCE)) map.removeSource(PINS_SOURCE); } catch { /* map gone */ }
}

/** The next click on the map, once; returns the way to stop waiting. */
export function nextClick(map: PinsMapLike, cb: (lng: number, lat: number) => void): () => void {
  const c = map.getCanvas?.();
  const h = (e: { lngLat: { lng: number; lat: number } }) => { stop(); cb(e.lngLat.lng, e.lngLat.lat); };
  const stop = () => { map.off('click', h); if (c) c.style.cursor = ''; };
  map.on('click', h);
  if (c) c.style.cursor = 'crosshair';
  return stop;
}
