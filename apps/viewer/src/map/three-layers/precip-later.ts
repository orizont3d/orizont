import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { latest } from './road-effects';
import { precipLookAt } from './precip-look-at';
import { cloudSnapshots, loadCloudSnapshot } from './real-weather-flags';

/** Rain and snow: loaded only once a theme asks for it, or to take it away. With fx.precip.source 'real', the
 *  clock's hour of the place's snapshot decides (loaded first). */
export function precipLater(m: MLMap, theme: Theme, t?: string) {
  const fx = fxOf(theme).precip;
  const { place, time } = latest(m);
  const go = () => {
    const look = precipLookAt(theme, place, t ?? time);
    if (look.kind !== 'none' || m.getLayer('three:precip')) void import('../precip').then(({ setPrecip }) => setPrecip(m, look));
    // The drops on the lens follow the same real rain.
    const drops = fxOf(theme).lensDrops;
    if (drops.enabled || m.getLayer('three:lens-drops')) void import('../lens-drops').then((x) => x.setLensDrops(m, drops, look));
  };
  if (fx.source === 'real' && !cloudSnapshots.has(place.id)) void loadCloudSnapshot(place).then(go);
  else go();
}
