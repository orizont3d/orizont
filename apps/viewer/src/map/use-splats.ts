// The monuments in 3D on the map.
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import type { SplatEntry } from '../core/splats';
import { dataUrl as sourceUrl } from '@orizont3d/data/data';
import { onStyle } from './style-layers';

// Monuments in 3D on the map: the splat layer, and a pin per capture (its state while it loads). A click on a
// pin flies close enough for the capture to load.
export function useSplats(map: Ref<MLMap | null>, latest: Ref<{ theme: Theme; reducedMotion: boolean }>, splats: SplatEntry[] | undefined) {
  const splatKey = (splats ?? []).map((e) => `${e.id}|${e.url}`).join();
  useEffect(() => {
    const m = map.current;
    if (!m || !splats?.length) return;
    let gone = false;
    let layer: import('./splat-layer').SplatLayer | null = null;
    const state = new Map<string, string>();
    const pins = () => ({ type: 'FeatureCollection' as const, features: splats.map((e) => ({ type: 'Feature' as const, properties: { id: e.id, state: state.get(e.id) ?? 'idle' }, geometry: { type: 'Point' as const, coordinates: [e.lon, e.lat] } })) });
    const ensure = () => {
      void import('./splat-layer').then(({ SplatLayer }) => {
        if (gone || !m.isStyleLoaded()) return;
        const warm = latest.current.theme.ui?.sun ?? '#ffd166';
        if (!m.getSource('splat-pins')) m.addSource('splat-pins', { type: 'geojson', data: pins() });
        if (!m.getLayer('fx:splat-pin')) {
          m.addLayer({ id: 'fx:splat-pin', type: 'circle', source: 'splat-pins', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 7, 18, 4], 'circle-color': ['match', ['get', 'state'], 'loading', '#ffffff', 'error', '#ff6a00', warm], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-pitch-alignment': 'map' } });
        }
        if (!m.getLayer('three:splats')) {
          layer = new SplatLayer(sourceUrl);
          layer.onState = (id, st) => { state.set(id, st); (m.getSource('splat-pins') as import('maplibre-gl').GeoJSONSource | undefined)?.setData(pins()); };
          layer.setEntries(splats);
          m.addLayer(layer);
        }
      });
    };
    const click = (ev: import('maplibre-gl').MapMouseEvent) => {
      const f = m.queryRenderedFeatures(ev.point, { layers: ['fx:splat-pin'] })[0];
      if (!f) return;
      const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates;
      m.flyTo({ center: [lng, lat], zoom: 18.4, pitch: 60, duration: latest.current.reducedMotion ? 0 : 2200, essential: true });
    };
    const undo = onStyle(m, ensure, true);
    m.on('click', click);
    return () => {
      gone = true;
      undo();
      m.off('click', click);
      if (m.getLayer('three:splats')) m.removeLayer('three:splats');
      if (m.getLayer('fx:splat-pin')) m.removeLayer('fx:splat-pin');
      if (m.getSource('splat-pins')) m.removeSource('splat-pins');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splatKey]);
}
