// The light 2D mode put on the map from the app's shell (App.tsx), so MapView stays as it is. The net
// (map/lite-map.ts) goes on once per map, never on an export's; the mode is applied in a layout effect, so it
// runs before MapView's own effects of the same render (its look change sets the modules and the effects again
// for the flat theme, core/lite-fx.ts, and must find the map already flat, or already given back its 3D).
import { useLayoutEffect } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { applyLite, installLite } from './lite-map';

export function useLiteMap(map: MLMap | null, lite: boolean, exportLink: boolean) {
  useLayoutEffect(() => {
    if (!map || exportLink) return;
    installLite(map);
    applyLite(map, lite);
  }, [map, lite, exportLink]);
}
