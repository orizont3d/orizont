import { type Map as MLMap } from 'maplibre-gl';
import { type Theme } from '../../core/types';
import { latest } from './road-effects';
import { fxOf } from '../../core/fx';
import { cloudLookAt, loadCloudSnapshot } from './real-weather-flags';
import { cloudsOf } from './chosen-edges';
import { sunAt } from '../atmosphere';
import { cloudTint } from './cloud-tint';
import { fogFloor } from './fog-floor';

/** Clouds: flat sprites at cloud height with their shadows, a custom layer under the fog and the labels. */
export async function setClouds(m: MLMap, theme: Theme, before?: string) {
  const { place, time } = latest(m);
  if (fxOf(theme).clouds.source === 'real' || fxOf(theme).clouds.source === 'auto') await loadCloudSnapshot(place);
  const look = cloudLookAt(theme, place, time);
  const has = cloudsOf.get(m);
  if (look.mode === 'off') { if (has && m.getLayer('three:clouds')) m.removeLayer('three:clouds'); cloudsOf.delete(m); return; }
  const sun = sunAt(place, time);
  if (has) { has.setLook(look, cloudTint(theme, sun)); return; }
  const { CloudLayer } = await import('../../three/cloud-layer');
  if (cloudsOf.get(m) || !m.getStyle()) return;
  const layer = new CloudLayer(look, cloudTint(theme, sun));
  layer.setSun(sun.azimuth, sun.altitude, cloudTint(theme, sun));
  m.addLayer(layer, before);
  cloudsOf.set(m, layer);
  fogFloor(m);
}
