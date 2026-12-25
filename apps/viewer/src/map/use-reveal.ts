// The reveal by year (MapView, M3).
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place, Theme } from '../core/types';
import type { OdModule } from '../core/module';
import type { RevealLayer } from '../three/reveal-layer';
import { fxOf } from '../core/fx';
import { dataUrl } from '@orizont3d/data/data';
import { sunLocal } from '../core/ink';
import { firstLabel } from './streets';
import { sunAt } from './atmosphere';
import { orderThree } from './three-layers';
import { moduleLayerHidden, onStyleLoad } from './style-layers';

/** The reveal's end: the map's own extrusions back, except those of a module that left meanwhile (held hidden by the
 *  module plan, style-layers.ts reconcileModules). */
export function showExtrusions(m: MLMap, ids: string[]) {
  for (const id of ids) if (!moduleLayerHidden(m, id)) m.setLayoutProperty(id, 'visibility', 'visible');
}

// The reveal by year (M3): a Three layer of rising walls and roofs over the buildings source while the counter runs;
// the map's own extrusions step aside meanwhile (the city layer's windows and edges stay).
export function useReveal(map: Ref<MLMap | null>, latest: Ref<{ theme: Theme; place: Place; time?: string }>, revealLayer: Ref<RevealLayer | null>, reveal: { year: number; mod: OdModule } | null | undefined, place: Place, theme: Theme) {
  const revealKey = reveal ? `${reveal.mod.id}|${place.id}|${theme.id}|${JSON.stringify(fxOf(theme).reveal)}` : '';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let gone = false;
    const extrusions = () => m.getStyle()?.layers.filter((l) => l.type === 'fill-extrusion' && l.id.startsWith('od:')).map((l) => l.id) ?? [];
    if (!reveal) {
      if (revealLayer.current && m.getLayer('three:reveal')) m.removeLayer('three:reveal');
      revealLayer.current = null;
      showExtrusions(m, extrusions());
      return;
    }
    const palette = () => {
      const t = latest.current.theme;
      return { eras: reveal.mod.epochs?.eras ?? [], colors: t.palette.ramp, unknown: t.mode === 'dark' ? '#4a5162' : '#c9ccd1', accent: t.palette.accent };
    };
    const ensure = async () => {
      if (!revealLayer.current) {
        const { RevealLayer } = await import('../three/reveal-layer');
        if (gone || !m.getStyle()) return;
        if (!m.getLayer('three:reveal')) {
          // The GHSL epochs stand in where buildings have no year (striped, said in the legend).
          const growth = place.sources.growth?.kind === 'pmtiles' ? `pmtiles://${dataUrl(place.sources.growth.url)}` : undefined;
          // The dated buildings' whole footprints, where the pipeline made them (district_sources)
          const dated = reveal.mod.id === 'cladiri-timewalk' ? dataUrl(`data/${place.id}/dated-buildings.geojson`) : undefined;
          const layer = new RevealLayer(`${place.id}/${reveal.mod.requires[0]}`, fxOf(latest.current.theme).reveal, palette(), growth, dated);
          m.addLayer(layer, firstLabel(m));
          orderThree(m, firstLabel(m));
          revealLayer.current = layer;
        }
      } else revealLayer.current.setLook(fxOf(latest.current.theme).reveal, palette());
      const sun = sunAt(latest.current.place, latest.current.time);
      revealLayer.current?.setSun(sunLocal(sun.azimuth, sun.altitude));
      for (const id of extrusions()) m.setLayoutProperty(id, 'visibility', 'none');
    };
    const undo = onStyleLoad(m, () => void ensure());
    return () => { gone = true; undo(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (reveal) revealLayer.current?.setYear(reveal.year); }, [reveal?.year, reveal]);
}
