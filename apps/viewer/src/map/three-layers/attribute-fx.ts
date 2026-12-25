import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The effects' own sources in the map's attribution line (core/fx-sources.ts): an empty GeoJSON source per credit, with
 *  an invisible layer so the attribution control counts it; removed when the effect is off. */
export async function attributeFx(m: MLMap, place: Place, theme: Theme) {
  // The effects' sources load on demand (out of the entry).
  const { fxSources } = await import('../../core/fx-sources');
  if (!m.getStyle()) return;
  const want = new Map(fxSources(fxOf(theme), place).map((s) => [`fx:attr:${s.credit}`, s.credit]));
  for (const l of m.getStyle()?.layers ?? []) if (l.id.startsWith('fx:attr:') && !want.has(l.id)) { m.removeLayer(l.id); if (m.getSource(l.id)) m.removeSource(l.id); }
  for (const [id, credit] of want) {
    if (m.getSource(id)) continue;
    const c = place.credits[credit];
    if (!c) continue;
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    m.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.text)}</a>` : esc(c.text) });
    m.addLayer({ id, type: 'circle', source: id, paint: { 'circle-opacity': 0, 'circle-radius': 0 } });
  }
}
