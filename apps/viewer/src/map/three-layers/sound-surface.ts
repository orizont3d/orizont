import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { wallClock } from '../../core/time';

/** The sound surface: the continuous translucent sheet with its isophones as a layer of its own
 *  (suprafata-sunet), off by default, beside the flat streets and the fog; the same ramp and legend. */
export const surfaceOf = new WeakMap<MLMap, { place: string; layer: import('../../three/sound-sea-layer').SoundSeaLayer }>();
export async function setSoundSurface(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const look = fxOf(theme).noiseVolume;
  const has = surfaceOf.get(m);
  const on = !!place.sources.noise && modules.some((x) => x.id === 'suprafata-sunet');
  if (has && (!on || has.place !== place.id)) { if (m.getLayer('three:sound-surface')) m.removeLayer('three:sound-surface'); surfaceOf.delete(m); }
  if (!on) return;
  const dark = theme.mode === 'dark';
  const again = surfaceOf.get(m);
  if (again) { again.layer.setLook(look, dark); if (!m.getLayer('three:sound-surface')) m.addLayer(again.layer, before); return; }
  const [{ SoundSeaLayer }, { loadNoiseGrid }] = await Promise.all([import('../../three/sound-sea-layer'), import('../noise-volume-data')]);
  const grid = await loadNoiseGrid(place.id);
  if (!grid || surfaceOf.get(m) || !m.getStyle()) return;
  const hourOf = () => {
    const t = latest(m).time;
    if (t && t.length >= 16) return Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60;
    const w = wallClock(new Date(), latest(m).place.timezone);
    return w.hours + w.minutes / 60;
  };
  const layer = new SoundSeaLayer(grid, place.center as [number, number], look, dark, hourOf, 'three:sound-surface');
  m.addLayer(layer, before);
  surfaceOf.set(m, { place: place.id, layer });
}
