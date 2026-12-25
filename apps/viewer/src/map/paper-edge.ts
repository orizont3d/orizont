// fx.paperEdge: the paper over the live map outside a ragged edge, mounted over everything while a
// step's look or a preset asks; its layer loads only then.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { paperEdgeOf } from '../core/paper-edge';
import { fxOff } from './fx-off';

const ID = 'three:paper-edge';
const layers = new WeakMap<MLMap, import('../three/paper-edge-layer').PaperEdgeLayer>();

/** `placeId` joins the look's seed as the watercolour's does (`<place>:<seed>`), so the two share one sheet and edge. */
export async function setPaperEdge(m: MLMap, theme: Theme, placeId: string) {
  const look = { ...paperEdgeOf(theme.fx) };
  look.seed = `${placeId}:${look.seed}`;
  const has = layers.get(m);
  if (!look.enabled || fxOff('paper')) { if (has && m.getLayer(ID)) m.removeLayer(ID); layers.delete(m); return; }
  if (has) { has.set(look); if (!m.getLayer(ID)) m.addLayer(has); return; }
  const { PaperEdgeLayer } = await import('../three/paper-edge-layer');
  if (layers.get(m) || !m.getStyle()) return;
  const layer = new PaperEdgeLayer(look);
  m.addLayer(layer);
  layers.set(m, layer);
}
