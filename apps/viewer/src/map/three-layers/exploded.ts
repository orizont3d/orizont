import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';

/** The city in layers: while fx.exploded is on, the view's data as sheets rising over the map. */
const explodedOf = new WeakMap<MLMap, import('../../three/exploded-layer').ExplodedLayer>();
export async function setExploded(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).exploded;
  const has = explodedOf.get(m);
  if (!look.enabled) { if (has && m.getLayer('three:exploded')) m.removeLayer('three:exploded'); explodedOf.delete(m); return; }
  const credit = place.sources.buildings?.credit ? place.credits[place.sources.buildings.credit]?.text ?? '' : '';
  const colors = {
    water: '#6fa8dc', green: '#7fb069', road: theme.palette.ink, ramp: theme.palette.ramp,
    plate: theme.ui?.['accent-secondary'] ?? theme.palette.accent, ink: theme.palette.ink, lang: (document.documentElement.lang === 'ro' ? 'ro' : 'en') as 'ro' | 'en', buildingsSource: credit,
  };
  if (has) { has.setLook(look, colors); if (!m.getLayer('three:exploded')) m.addLayer(has, before); return; }
  const { ExplodedLayer } = await import('../../three/exploded-layer');
  if (explodedOf.get(m) || !m.getStyle()) return;
  const layer = new ExplodedLayer(place.id, look, colors);
  m.addLayer(layer, before);
  explodedOf.set(m, layer);
}
