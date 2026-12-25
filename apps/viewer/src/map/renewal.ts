// The renatured Somes banks (fx.riverBanks) and the rain gardens (fx.rainGardens), one
// layer (three/renewal-layer.ts, core/renewal.ts), added the first time a step turns either on, updated on the next
// steps, taken away when a step turns both off; its code loads only then. Placed just after W6's street surface
// (before the basemap street's paint), so the gardens lie over its asphalt. Illustrative: "Rain gardens and river
// banks are illustrative"; the water line and the streets are the basemap's own (OSM).
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { rainGardensLook, riverBanksLook } from '../core/renewal';
import { vectorSource } from './streets';

const ID = 'three:renewal';
const PAINT = /^fx:street:(centre|lane|edge):/;
export const renewalOf = new WeakMap<MLMap, import('../three/renewal-layer').RenewalLayer>();

export async function setRenewal(m: MLMap, theme: Pick<Theme, 'fx'>, fallbackBefore?: string) {
  const fx = theme.fx as Record<string, unknown> | undefined;
  const banks = riverBanksLook(fx), gardens = rainGardensLook(fx);
  const has = renewalOf.get(m);
  if (!banks.enabled && !gardens.enabled) { if (m.getLayer(ID)) m.removeLayer(ID); renewalOf.delete(m); return; }
  const source = vectorSource(m);
  if (!source) return;
  const before = m.getStyle().layers.find((l) => PAINT.test(l.id))?.id ?? fallbackBefore;
  if (has) { has.setLook(banks, gardens); if (!m.getLayer(ID)) m.addLayer(has, before); return; }
  const { RenewalLayer } = await import('../three/renewal-layer');
  if (renewalOf.get(m) || !m.getStyle()) return;
  const layer = new RenewalLayer(source, banks, gardens);
  m.addLayer(layer, before);
  renewalOf.set(m, layer);
}
