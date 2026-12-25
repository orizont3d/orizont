// The ride on the map.
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { cumulative, progressAtIndex } from '../core/route';
import type { CameraRig } from './rig';
import { rideSink, type RideFrame } from './ride-sink';
import { putGeoJson } from './geojson-source';
import { firstLabel } from './streets';
import { figureLayer, onGround, setFigure } from './figures';

// The ride: the route, the stretch already ridden and the rider, and a chase camera behind and above.
export function useRide(map: Ref<MLMap | null>, rig: Ref<CameraRig | null>, latest: Ref<{ theme: Theme; reducedMotion: boolean }>) {
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let routeKey = '';
    let rideCum: number[] = [];
    rideSink.current = (f: RideFrame | null) => {
      const ids = ['fx:ride-glow', 'fx:ride-rider'];
      if (!f) {
        setFigure(m, 'walker', null);
        for (const id of ids) if (m.getLayer(id)) m.removeLayer(id);
        void import('./route-ribbon').then(({ clearRoute }) => clearRoute(m, 'ride'));
        rig.current?.stop();
        routeKey = '';
        rideCum = [];
        return;
      }
      if (!m.isStyleLoaded()) return;
      // The ribbon: the route, the part ridden in the warm colour, chevrons; the share done from the vertex index.
      const k = `${f.route.length}:${f.route[0]?.join(',')}`;
      if (routeKey !== k) { routeKey = k; rideCum = cumulative(f.route); for (const id of ids) if (m.getLayer(id)) m.removeLayer(id); }
      const progress = progressAtIndex(rideCum, f.done);
      void import('./route-ribbon').then(({ setRoute }) => setRoute(m, 'ride', f.route, progress, fxOf(latest.current.theme).route, latest.current.theme, firstLabel(m)));
      const data = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { kind: 'rider' }, geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] } }] };
      putGeoJson(m, 'ride', data);
      if (!m.getLayer('fx:ride-rider')) {
        const warm = latest.current.theme.ui?.sun ?? '#ffd166';
        m.addLayer({ id: 'fx:ride-glow', type: 'circle', source: 'ride', paint: { 'circle-color': warm, 'circle-radius': 18, 'circle-blur': 1, 'circle-opacity': 0.6, 'circle-pitch-alignment': 'map' } });
        m.addLayer({ id: 'fx:ride-rider', type: 'circle', source: 'ride', paint: { 'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': warm, 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } });
      }
      // The walker: a person on the route instead of only a dot, striding with the distance.
      const fig = fxOf(latest.current.theme).figure;
      if (fig.walker) void figureLayer(m, fig.color || latest.current.theme.ui?.['accent-graphic'] || latest.current.theme.palette.accent).then(() => setFigure(m, 'walker', onGround(m, f.lng, f.lat, f.bearing, f.d ?? 0)));
      else setFigure(m, 'walker', null);
      if (f.follow) rig.current?.follow({ lng: f.lng, lat: f.lat, zoom: 16, bearing: f.bearing, pitch: 60 }, latest.current.reducedMotion ? 60 : 3);
    };
    return () => { rideSink.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
