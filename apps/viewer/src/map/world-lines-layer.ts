// Natural Earth's coastlines and borders outside Europe, in a source of their own loaded once (in the story's marks
// they made every step's data heavy and the city's outline came late, coarse). Shown on the steps whose marks draw the
// world's lines, under the story's own lines, as discreet as them.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { styleUsable } from './day-layers';

const SRC = 'day25-world-lines', LAYER = 'fx:world-lines';
let on = false;
export const setWorldLines = (v: boolean) => { on = v; };
export function ensureWorldLines(m: MLMap, place: string) {
  if (!styleUsable(m)) { window.setTimeout(() => ensureWorldLines(m, place), 100); return; }
  try {
    if (!on) { if (m.getLayer(LAYER)) m.setLayoutProperty(LAYER, 'visibility', 'none'); return; }
    if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: dataUrl(`data/${place}/natural-earth-world-25.geojson`) });
    const before = m.getLayer('fx:story-cworld') ? 'fx:story-cworld' : undefined;
    if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'line', source: SRC, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-opacity': 0.45 } }, before);
    else m.setLayoutProperty(LAYER, 'visibility', 'visible');
  } catch (e) { console.error('world lines: not added', e); }
}
