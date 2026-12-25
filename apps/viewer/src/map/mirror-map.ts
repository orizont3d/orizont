// A second map that mirrors the main one (the two-years comparison, the scanner): the same basemap and overrides and
// the main map's camera at every move, its own theme and modules' layers, non-interactive, inside a host element
// clipped by the caller. The main map keeps every interaction.
import { Map as MLMap, type ExpressionSpecification } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { applyOverrides, firstLabel } from './streets';
import { addHillshade } from './terrain-look';

/** Adds the modules' sources and layers to a map (`filter` narrows a module's layers, e.g. an epoch cut). */
export function addModuleLayers(m: MLMap, place: Place, theme: Theme, mods: OdModule[], filter?: (mod: OdModule) => ExpressionSpecification | undefined) {
  const before = firstLabel(m);
  for (const mod of mods) {
    for (const id of [...mod.requires, ...(mod.optional ?? [])]) {
      const src = place.sources[id];
      if (!src || m.getSource(`${place.id}/${id}`)) continue;
      if (src.kind === 'pmtiles') m.addSource(`${place.id}/${id}`, { type: 'vector', url: `pmtiles://${dataUrl(src.url)}` });
      else if (src.kind === 'geojson') m.addSource(`${place.id}/${id}`, { type: 'geojson', data: dataUrl(src.url) });
    }
    const cut = filter?.(mod);
    for (const layer of mod.layers(theme)) {
      const source = 'source' in layer && typeof layer.source === 'string' ? `${place.id}/${layer.source}` : undefined;
      if (source && !m.getSource(source)) continue;
      if (m.getLayer(`od:${layer.id}`)) continue;
      const spec = { ...layer, ...(source ? { source } : {}), id: `od:${layer.id}` } as typeof layer & { filter?: ExpressionSpecification };
      if (cut) spec.filter = spec.filter ? ['all', spec.filter, cut] : cut;
      m.addLayer(spec, before);
    }
  }
}

/** The mirror map in `host`, following `main`'s camera; `onLoad` adds what it shows. Returns the map and its undo. */
export function mirrorMap(host: HTMLElement, main: MLMap, place: Place, theme: Theme, onLoad: (m: MLMap) => void): { map: MLMap; dispose: () => void } {
  const m = new MLMap({ container: host, style: theme.basemap.style, center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch(), maxPitch: 85, interactive: false, attributionControl: false });
  const sync = () => {
    // The field of view too: in plan mode the main map narrows it.
    if (m.getVerticalFieldOfView() !== main.getVerticalFieldOfView()) m.setVerticalFieldOfView(main.getVerticalFieldOfView());
    m.jumpTo({ center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch() });
  };
  const resize = () => m.resize();
  m.on('load', () => {
    applyOverrides(m, theme);
    addHillshade(m, place, theme);
    onLoad(m);
    sync();
  });
  main.on('move', sync);
  main.on('resize', resize);
  return { map: m, dispose: () => { main.off('move', sync); main.off('resize', resize); m.remove(); } };
}
