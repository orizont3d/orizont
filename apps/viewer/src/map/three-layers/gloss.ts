import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The day's points as glossy spheres: while fx.gloss is on, over the active layers' circles. */
export const glossOf = new WeakMap<MLMap, import('../../three/gloss-layer').GlossLayer>();
export async function setGloss(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).gloss;
  const has = glossOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:gloss')) m.removeLayer('three:gloss'); glossOf.delete(m); return; }
  const color = look.color || theme.palette.accent;
  if (has) { has.setLook(look, color); if (!m.getLayer('three:gloss')) m.addLayer(has, before); return; }
  const { GlossLayer } = await import('../../three/gloss-layer');
  if (glossOf.get(m) || !m.getStyle()) return;
  const layer = new GlossLayer(look, color, () => m.getStyle().layers.filter((l) => l.type === 'circle' && l.id.startsWith('od:')).map((l) => l.id));
  m.addLayer(layer, before);
  glossOf.set(m, layer);
}
