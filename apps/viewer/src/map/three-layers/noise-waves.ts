import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { wallClock } from '../../core/time';

/** The sound waves: while fx.noiseWaves is on and the street noise layer (zgomot) is shown. One layer per place's
 *  noise source; the hour of the map's clock (or the place's now) lowers the roads' waves at night. */
export const wavesOf = new WeakMap<MLMap, { source: string; layer: import('../../three/noise-waves-layer').NoiseWavesLayer }>();
export async function setNoiseWaves(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const look = fxOf(theme).noiseWaves;
  const source = `${place.id}/noise`;
  const has = wavesOf.get(m);
  const on = look.enabled && !!place.sources.noise && modules.some((x) => x.id === 'zgomot');
  if (has && (!on || has.source !== source)) { if (m.getLayer('three:noise-waves')) m.removeLayer('three:noise-waves'); wavesOf.delete(m); }
  if (!on) return;
  const dark = theme.mode === 'dark';
  const again = wavesOf.get(m);
  if (again) { again.layer.setLook(look, dark); if (!m.getLayer('three:noise-waves')) m.addLayer(again.layer, before); return; }
  const { NoiseWavesLayer } = await import('../../three/noise-waves-layer');
  if (wavesOf.get(m) || !m.getStyle()) return;
  const hourOf = () => {
    const t = latest(m).time;
    if (t && t.length >= 16) return Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60;
    const w = wallClock(new Date(), latest(m).place.timezone);
    return w.hours + w.minutes / 60;
  };
  const layer = new NoiseWavesLayer(source, look, dark, hourOf);
  m.addLayer(layer, before);
  wavesOf.set(m, { source, layer });
}
