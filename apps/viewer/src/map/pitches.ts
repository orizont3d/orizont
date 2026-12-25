// The sports pitches as matte asphalt: the basemap's own landuse areas of class "pitch" (OSM leisure=pitch)
// filled flat and dark under the buildings, as courts read at dusk. Off unless fx.pitches is on.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';
import { vectorSource } from './streets';

const LAYER = 'fx:pitches';

export function setPitches(m: MLMap, theme: Theme) {
  const look = fxOf(theme).pitches;
  if (m.getLayer(LAYER)) m.removeLayer(LAYER);
  const src = vectorSource(m);
  if (!look.enabled || !src) return;
  const extr = m.getStyle().layers.find((l) => l.type === 'fill-extrusion')?.id;
  m.addLayer({ id: LAYER, type: 'fill', source: src, 'source-layer': 'landuse', filter: ['==', ['get', 'class'], 'pitch'], minzoom: 13,
    paint: { 'fill-color': look.color, 'fill-opacity': look.opacity } }, extr);
}
