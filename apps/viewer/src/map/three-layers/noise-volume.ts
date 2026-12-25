import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { wallClock } from '../../core/time';
import { sunAt } from '../atmosphere';

/** The sea of sound: while its own layer (marea-sunet) is on, or fx.noiseVolume with the street noise layer, and the
 *  place has its noise grid; the map's clock (or the place's now) sets the hour of the key states. */
type VolumeLayer = import('../../three/noise-volume-layer').NoiseVolumeLayer | import('../../three/sound-sea-layer').SoundSeaLayer | import('../../three/sound-fog-layer').SoundFogLayer | import('../../three/sound-cloud-layer').SoundCloudLayer | import('../../three/sound-cumulus-layer').SoundCumulusLayer | import('../../three/sound-blanket-layer').SoundBlanketLayer;
export const volumeOf = new WeakMap<MLMap, { place: string; form: string; layer: VolumeLayer }>();
export async function setNoiseVolume(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const look = fxOf(theme).noiseVolume;
  const has = volumeOf.get(m);
  // While the relief of the estimate is on (fx.soundRelief, map/sound-relief.ts), it is the sea; the cloud stands
  // down.
  const on = !!place.sources.noise && !fxOf(theme).soundRelief.enabled && (modules.some((x) => x.id === 'marea-sunet') || (look.enabled && modules.some((x) => x.id === 'zgomot')));
  if (has && (!on || has.place !== place.id || has.form !== look.form)) { if (m.getLayer('three:noise-volume')) m.removeLayer('three:noise-volume'); volumeOf.delete(m); }
  if (!on) return;
  const dark = theme.mode === 'dark';
  const again = volumeOf.get(m);
  if (again) { again.layer.setLook(look, dark); if (!m.getLayer('three:noise-volume')) m.addLayer(again.layer, before); return; }
  const [{ NoiseVolumeLayer }, { SoundSeaLayer }, { SoundFogLayer }, { SoundCloudLayer }, { SoundCumulusLayer }, { SoundBlanketLayer }, { loadNoiseGrid }] = await Promise.all([import('../../three/noise-volume-layer'), import('../../three/sound-sea-layer'), import('../../three/sound-fog-layer'), import('../../three/sound-cloud-layer'), import('../../three/sound-cumulus-layer'), import('../../three/sound-blanket-layer'), import('../noise-volume-data')]);
  const grid = await loadNoiseGrid(place.id);
  if (!grid || volumeOf.get(m) || !m.getStyle()) return;
  const hourOf = () => {
    const t = latest(m).time;
    if (t && t.length >= 16) return Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60;
    const w = wallClock(new Date(), latest(m).place.timezone);
    return w.hours + w.minutes / 60;
  };
  const at = place.center as [number, number];
  const layer = look.form === 'columns' ? new NoiseVolumeLayer(grid, at, look, dark, hourOf) : look.form === 'surface' ? new SoundSeaLayer(grid, at, look, dark, hourOf) : look.form === 'fog' ? new SoundFogLayer(grid, at, look, dark, hourOf) : look.form === 'blanket' ? new SoundBlanketLayer(grid, at, look, dark, hourOf) : look.form === 'cloud-flat' ? new SoundCloudLayer(grid, at, look, dark, hourOf) : new SoundCumulusLayer(grid, at, look, dark, hourOf);
  if (layer instanceof SoundCumulusLayer) { const sun = sunAt(place, latest(m).time); layer.setSun(sun.azimuth, sun.altitude); }
  m.addLayer(layer, before);
  volumeOf.set(m, { place: place.id, form: look.form, layer });
}
