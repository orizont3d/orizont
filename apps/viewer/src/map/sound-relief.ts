// While it is on, the cloud of the sea of sound stands down (three-layers.ts setNoiseVolume): the relief is the sea.
// On the clip's clock frame by frame (video-timeline.ts soundReliefAt), on the browser's from the step's arrival
// otherwise.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { onSoundRelief, soundReliefLook } from '../core/sound-relief';
import type { Place, Theme } from '../core/types';

export const SOUND_RELIEF_LAYER = 'three:sound-relief';
const layers = new WeakMap<MLMap, { place: string; layer: import('../three/sound-relief-layer').SoundReliefLayer }>();
const tokens = new WeakMap<MLMap, object>();

/** The local hour (decimal) of a story time 'YYYY-MM-DDTHH:MM', or null. */
const hourOfTime = (t?: string): number | null => (t && t.length >= 16 ? Number(t.slice(11, 13)) + Number(t.slice(14, 16)) / 60 : null);

export async function applySoundRelief(m: MLMap, place: Place, theme: Theme, timeOf: () => string | undefined, before?: string) {
  const look = soundReliefLook(theme);
  const token = {};
  tokens.set(m, token);
  const has = layers.get(m);
  const on = look.enabled && !!place.sources?.noise;
  if (has && (!on || has.place !== place.id)) { if (m.getLayer(SOUND_RELIEF_LAYER)) m.removeLayer(SOUND_RELIEF_LAYER); layers.delete(m); onSoundRelief(null); }
  if (!on) return;
  const dark = theme.mode === 'dark';
  const anim = fxOf(theme).noiseVolume.anim ?? null;
  const again = layers.get(m);
  if (again) { again.layer.setLook(look, dark, anim); if (!m.getLayer(SOUND_RELIEF_LAYER)) { again.layer.restart(); m.addLayer(again.layer, before && m.getLayer(before) ? before : undefined); } return; }
  const [{ SoundReliefLayer }, { loadNoiseGrid }] = await Promise.all([import('../three/sound-relief-layer'), import('./noise-volume-data')]);
  const grid = await loadNoiseGrid(place.id);
  // One line in the console, so a relief that does not show can be told apart from one that is not there.
  console.info(`sound relief: ${place.id}, grid ${grid ? `${grid.count} cells of ${grid.cell} m` : 'MISSING'}, ${look.height} m at ${look.topDb} dB, flat up to ${look.floorDb} dB`);
  if (!grid || tokens.get(m) !== token || layers.get(m) || !m.getStyle()) return;
  const layer = new SoundReliefLayer(grid, place.center as [number, number], look, dark, anim, () => hourOfTime(timeOf()));
  m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
  layers.set(m, { place: place.id, layer });
  // A clip's frame (the Play preview, paused or not, and the export) repaints the map.
  onSoundRelief(() => m.triggerRepaint());
}
