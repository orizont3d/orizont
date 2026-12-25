import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { loadCanal } from '../../core/canal';

/** The terrain block cut along a line, with the canal's tube (three/section-block-layer.ts).: the canal's route
 *  (data/<place>/canal.geojson) is handed to the layer once it is in, for the whole route and for the covered
 *  stretch the line crosses when the step gives no points of its own. */
export const sectionBlockOf = new WeakMap<MLMap, import('../../three/section-block-layer').SectionBlockLayer>();
export async function setSectionBlock(m: MLMap, place: Pick<Place, 'id'>, theme: Theme, before?: string) {
  const look = fxOf(theme).sectionBlock;
  const has = sectionBlockOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:section-block')) m.removeLayer('three:section-block'); sectionBlockOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:section-block')) m.addLayer(has, before); void loadCanal(place.id).then((route) => { if (sectionBlockOf.get(m) === has) has.setCanal(route); }); return; }
  const { SectionBlockLayer } = await import('../../three/section-block-layer');
  const layer = new SectionBlockLayer(look);
  m.addLayer(layer, before);
  sectionBlockOf.set(m, layer);
  void loadCanal(place.id).then((route) => { if (sectionBlockOf.get(m) === layer) layer.setCanal(route); });
}
