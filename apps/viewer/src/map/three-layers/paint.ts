import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The painterly look: its layer under the labels while fx.paint is on. */
const paintOf = new WeakMap<MLMap, import('../../three/paint-layer').PaintLayer>();
export async function setPaint(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).paint;
  const has = paintOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:paint')) m.removeLayer('three:paint'); paintOf.delete(m); return; }
  if (has) { has.setLook(look); if (!m.getLayer('three:paint') && m.getStyle()) m.addLayer(has, before); else if (m.getLayer('three:paint') && before) m.moveLayer('three:paint', before); return; }
  const { PaintLayer } = await import('../../three/paint-layer');
  if (paintOf.get(m) || !m.getStyle()) return;
  const layer = new PaintLayer(look);
  m.addLayer(layer, before);
  paintOf.set(m, layer);
}
