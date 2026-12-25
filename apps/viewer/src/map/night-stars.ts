// The real stars over the city at dusk and at night, from the theme (fx.stars), on the ground sky's own
// layer (three/ground-sky-layer.ts: the catalogue's stars, the Moon and the planets in their real directions at the
// clock's moment, as many as the place's light lets through). Added when the Sun is under fx.stars.from and the look is
// on, faded by the dusk's share; taken away by day. The moment is the scene's clock, so the export's frame decides.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { starsShare } from '../core/night-stars';
import type { Place, Theme } from '../core/types';
import { sunAt } from './atmosphere';

const ID = 'three:night-stars';
type Layer = import('../three/ground-sky-layer').GroundSkyLayer;
const layerOf = new WeakMap<MLMap, { layer: Layer; key: string }>();

export async function setNightStars(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = fxOf(theme).stars;
  const t = timeOf();
  const sun = sunAt(place, t);
  const share = look.enabled ? starsShare(sun.altitude, look) : 0;
  const has = layerOf.get(m);
  if (share <= 0) { if (has && m.getLayer(ID)) m.removeLayer(ID); layerOf.delete(m); return; }
  const c = m.getCenter();
  const when = t ? new Date(t) : new Date();
  // the sky is rebuilt only when the spot or the hour moves (the dome turns slowly; a minute is nothing on screen)
  const key = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${Math.floor(when.getTime() / 60000)},${look.glow}`;
  if (has) {
    has.layer.setMoonDisc(look.moonDisc !== false);
    has.layer.setGlint(!!look.glint, look.boost ?? 1, look.twinkle ?? 0.15, !!(look as { realistic?: boolean }).realistic);
    has.layer.setLabels(fxOf(theme).skyLabels.enabled ? fxOf(theme).skyLabels : null); has.layer.setFigures(!!look.figures);
    if (has.key !== key) { has.layer.setMoment(when, c.lng, c.lat, look.glow); has.key = key; }
    has.layer.setDusk(share);
    if (!m.getLayer(ID)) m.addLayer(has.layer, before);
    return;
  }
  const { GroundSkyLayer } = await import('../three/ground-sky-layer');
  if (layerOf.get(m) || !m.getStyle()) return;
  const layer = new GroundSkyLayer(theme.ui?.['accent-secondary'] ?? '#8fb8e0', ID); // its own id: the ground-sky mode keeps 'three:ground-sky'
  layer.setMoonDisc(look.moonDisc !== false);
  layer.setGlint(!!look.glint, look.boost ?? 1, look.twinkle ?? 0.15, !!(look as { realistic?: boolean }).realistic);
  layer.setMoment(when, c.lng, c.lat, look.glow);
  layer.setFigures(!!look.figures);
  layer.setLabels(fxOf(theme).skyLabels.enabled ? fxOf(theme).skyLabels : null);
  layer.setDusk(share);
  m.addLayer(layer, before);
  layerOf.set(m, { layer, key });
}
