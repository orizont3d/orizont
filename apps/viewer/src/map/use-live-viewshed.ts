// The live viewshed on the map (MapView, N9).
import { useEffect, useRef, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import type { LiveViewshed, ViewshedInfo, ViewshedSpot } from './viewshed-layer';
import { onStyleLoad } from './style-layers';

// The live viewshed (N9): from the spot asked, with the theme's colours; the worker runs it, the map drapes it.
export function useLiveViewshed(map: Ref<MLMap | null>, latest: Ref<{ theme: Theme }>, liveViewshed: Ref<LiveViewshed | null>, viewshed: ViewshedSpot | null | undefined, onViewshed: ((info: ViewshedInfo | null) => void) | undefined, theme: Theme) {
  const onViewshedRef = useRef(onViewshed);
  useEffect(() => { onViewshedRef.current = onViewshed; });
  const viewshedKey = viewshed ? [viewshed.lng, viewshed.lat, viewshed.eye, viewshed.label, viewshed.tiles, theme.id, JSON.stringify(fxOf(theme).viewshed)].join('|') : '';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!viewshed) { liveViewshed.current?.clear(); return; }
    let gone = false;
    const ask = async () => {
      if (!liveViewshed.current) {
        const { LiveViewshed } = await import('./viewshed-layer');
        if (gone) return;
        if (!liveViewshed.current) liveViewshed.current = new LiveViewshed(m, (info) => onViewshedRef.current?.(info));
      }
      if (!gone) liveViewshed.current.request(viewshed, latest.current.theme);
    };
    const undo = onStyleLoad(m, () => void ask());
    return () => { gone = true; undo(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewshedKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => { liveViewshed.current?.dispose(); liveViewshed.current = null; }, []);
}
