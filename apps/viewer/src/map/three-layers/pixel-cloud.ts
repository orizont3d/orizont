// The orthophoto's pixels as a 3D Tiles point cloud (three/pixel-cloud-layer.ts), while a step's fx.pixelCloud is
// on. Added ONCE, then only its look changes; the lift, the recolor and the boxes follow the clip's clock
// (core/pixel-cloud.ts). Registered with the export's frame wait (map/settle-wait.ts): no frame is drawn before its
// tiles are in.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import type { Theme } from '../../core/types';
import { fxOf } from '../../core/fx';
import { onPixelCloud, pixelCloudLook } from '../../core/pixel-cloud';
import { waitAlsoFor } from '../settle-wait';
import { styleTable, type TilesStyle } from '../../core/tiles-style';
import { STYLE_SOURCES } from '../../three/tiles-gl/point-look';

/** The style files read once per page (their colors evaluated per height_source and class). */
const styles = new Map<string, Promise<string[] | null>>();
function loadStyle(url: string): Promise<string[] | null> {
  let p = styles.get(url);
  if (!p) {
    p = fetch(dataUrl(url)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`)))).then((st: TilesStyle) =>
      styleTable(st, { name: 'height_source', values: Array.from({ length: STYLE_SOURCES }, (_, i) => i) }, { name: 'classification', values: [2, 6, 64, 5, 65, 66] }),
    ).catch((e) => { console.error(`pixel cloud: the style ${url} could not be read (${e instanceof Error ? e.message : e}); its colors are white`); return null; });
    styles.set(url, p);
  }
  return p;
}
import type { PixelCloudLayer } from '../../three/pixel-cloud-layer';

export const PIXEL_CLOUD_ID = 'tiles-gl-pixel-cloud';
const layerOf = new WeakMap<MLMap, { layer: PixelCloudLayer; off: () => void }>();

/** The map's 3D relief from the cloud's own ground tiles (GLO-30, terrain.pmtiles), exaggeration 1, so the ground
 *  points lie on the terrain; a discreet hillshade in the night tones on a source of its own (MapLibre's advice: the
 *  terrain and a hillshade never share one). Set again after a look change (the modules' step clears the terrain when
 *  no module asks for one). */
const DEM = 'pixel-cloud-dem', DEM_HS = 'pixel-cloud-dem-hs', HILLSHADE = 'fx:pixel-cloud-hillshade';
function setRelief(m: MLMap, t: { enabled: boolean; url: string; hillshade: number }) {
  if (!t.enabled || !t.url) {
    if (m.getTerrain()?.source === DEM) m.setTerrain(null);
    if (m.getLayer(HILLSHADE)) m.removeLayer(HILLSHADE);
    return;
  }
  const url = `pmtiles://${dataUrl(t.url)}`;
  if (!m.getSource(DEM)) m.addSource(DEM, { type: 'raster-dem', url, encoding: 'terrarium', tileSize: 512 });
  if (t.hillshade > 0 && !m.getLayer(HILLSHADE)) {
    if (!m.getSource(DEM_HS)) m.addSource(DEM_HS, { type: 'raster-dem', url, encoding: 'terrarium', tileSize: 512 });
    const first = m.getStyle()?.layers.find((l) => l.type !== 'background')?.id;
    m.addLayer({ id: HILLSHADE, type: 'hillshade', source: DEM_HS, paint: { 'hillshade-exaggeration': t.hillshade, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': '#3a4654', 'hillshade-accent-color': '#0b1016', 'hillshade-illumination-anchor': 'map' } }, first);
  }
  const cur = m.getTerrain();
  if (cur?.source !== DEM || cur.exaggeration !== 1) m.setTerrain({ source: DEM, exaggeration: 1 });
}

/** Only the cloud has volume: every fill-extrusion and every other custom 3D layer hidden, as a state (visibility),
 *  whenever the style changes while the cloud asks for it. */
const volumeWatch = new WeakMap<MLMap, () => void>();
function hideOtherVolumes(m: MLMap) {
  const st = m.getStyle();
  if (!st) return;
  for (const l of st.layers) {
    if (l.id === PIXEL_CLOUD_ID || (l.type !== 'fill-extrusion' && (l.type as string) !== 'custom')) continue;
    if (m.getLayoutProperty(l.id, 'visibility') !== 'none') m.setLayoutProperty(l.id, 'visibility', 'none');
  }
}
function onlyCloud(m: MLMap, on: boolean) {
  const off = volumeWatch.get(m);
  if (!on) { if (off) { off(); volumeWatch.delete(m); } return; }
  hideOtherVolumes(m);
  if (off) return;
  const f = () => hideOtherVolumes(m);
  m.on('styledata', f);
  volumeWatch.set(m, () => m.off('styledata', f));
}

export async function applyPixelCloud(m: MLMap, theme: Theme) {
  const look = pixelCloudLook(fxOf(theme).pixelCloud);
  if (m.getStyle()) onlyCloud(m, look.enabled && look.onlyCloud);
  if (m.getStyle()) setRelief(m, look.enabled ? look.terrain : { enabled: false, url: '', hillshade: 0 });
  const has = layerOf.get(m);
  if (!look.enabled || !look.url) {
    if (has) { if (m.getLayer(PIXEL_CLOUD_ID)) m.removeLayer(PIXEL_CLOUD_ID); has.off(); has.layer.dispose(); layerOf.delete(m); onPixelCloud(null); }
    return;
  }
  const url = dataUrl(look.url);
  if (has && has.layer.url === url) { has.layer.setLook(look); if (!m.getLayer(PIXEL_CLOUD_ID)) m.addLayer(has.layer); return; }
  if (has) { if (m.getLayer(PIXEL_CLOUD_ID)) m.removeLayer(PIXEL_CLOUD_ID); has.off(); has.layer.dispose(); layerOf.delete(m); }
  const { PixelCloudLayer } = await import('../../three/pixel-cloud-layer');
  if (layerOf.get(m) || !m.getStyle()) return;
  const layer = new PixelCloudLayer({
    id: 'pixel-cloud', kind: '3dtiles', url,
    provenance: { source: 'MApN orthophoto 1:5000 (2017-2020) pixels at modeled heights (GLO-30, buildings height cascade): pipeline/day29_particles.py' },
    license: { name: 'CC-BY-4.0 (photo); Copernicus (GLO-30); ODbL-1.0 (footprints)', tier: 'A' },
  }, look);
  m.addLayer(layer);
  // the export waits for the tiles and for the style's colors
  let styled = !look.style;
  if (look.style) void loadStyle(look.style).then((c) => { styled = true; if (c) layer.setStyleColors(c); });
  layerOf.set(m, { layer, off: waitAlsoFor(m, 'tiles3d:pixel-cloud', () => layer.pending() || !styled) });
  onPixelCloud(() => m.triggerRepaint());
}

/** The layer on map `m` (the perf line, the tests). */
export const pixelCloudOf = (m: MLMap) => layerOf.get(m)?.layer ?? null;
