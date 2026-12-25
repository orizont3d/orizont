// The Landsat epochs on the map (core/satellite-epochs.ts): one image source per epoch at the manifest's corners (Web
// Mercator, 30 m), stacked oldest under newest, each raster layer's opacity on the clip's clock, under the map's roads
// and labels; the year's label is drawn on the clip's frame (ui/clip-overlay.ts drawCornerTag), not here.
import type { Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { onSatellite } from '../core/satellite-epochs';

const PREFIX = 'fx:landsat-';

/** The first layer drawn over the land: the roads, the buildings or the labels (the satellite goes under them). */
function under(m: MLMap): string | undefined {
  return m.getStyle()?.layers?.find((l) => l.type === 'line' || l.type === 'symbol' || l.type === 'fill-extrusion')?.id;
}

export function wireSatellite(m: MLMap, placeOf: () => Place | undefined) {
  // A frame that comes before the style is there is applied once the map is idle, never dropped.
  let pending = false;
  const apply = (r: Parameters<Parameters<typeof onSatellite>[0] & object>[0]) => {
    const place = placeOf();
    if (!place) return;
    if (!m.getStyle()) { if (!pending) { pending = true; m.once('idle', () => { pending = false; apply(last); }); } return; }
    const mine = (m.getStyle()?.layers ?? []).filter((l) => l.id.startsWith(PREFIX)).map((l) => l.id);
    if (!r) { for (const id of mine) m.setLayoutProperty(id, 'visibility', 'none'); return; }
    for (const l of r.layers) {
      const id = `${PREFIX}${l.year}`;
      if (!m.getSource(id)) m.addSource(id, { type: 'image', url: dataUrl(`data/${place.id}/${l.file}`), coordinates: l.corners as [[number, number], [number, number], [number, number], [number, number]] });
      if (!m.getLayer(id)) m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, under(m));
      m.setLayoutProperty(id, 'visibility', 'visible');
      m.setPaintProperty(id, 'raster-opacity', l.opacity);
    }
    for (const id of mine) if (!r.layers.some((l) => `${PREFIX}${l.year}` === id)) m.setLayoutProperty(id, 'visibility', 'none');
  };
  let last: Parameters<typeof apply>[0] = null;
  onSatellite((r) => { last = r; apply(r); });
}
