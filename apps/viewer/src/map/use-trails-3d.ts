// The marked trails in 3D over the relief (three/trails-3d-layer.ts) while the module `trasee-tur` is on; the step's
// `fx.trailZone` widens its zone's trails. Rebuilt on the map's idle, so the lines sit on the terrain tiles loaded for
// the view (and so the export, which waits for idle on every frame, has them in place).
import { exporting } from '../core/anim-clock';
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Place } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import { onStyle } from './style-layers';
import { onTrailProgress } from './trail-progress';

export function useTrails3D(map: Ref<MLMap | null>, place: Place, themeId: string, on: boolean, zone: string, highlight: string[] = []) {
  const src = (place.sources as Record<string, { url?: string } | undefined>).hiking?.url;
  useEffect(() => {
    const m = map.current;
    if (!m || !on || !src) return;
    let gone = false;
    let layer: import('../three/trails-3d-layer').Trails3DLayer | null = null;
    let timer = 0;
    let offProgress = () => {};
    // 20:55 (the pack's idle gate): the lines are re-laid on the terrain once a view has loaded, not on every idle (a
    // rebuild asks for a frame, the frame ends in idle again: the map never rested on the zone steps)
    let laidFor = '';
    const idle = () => {
      const c = m.getCenter(), key = `${Math.round(m.getZoom() * 2)}:${c.lng.toFixed(2)}:${c.lat.toFixed(2)}:${Math.round(m.getPitch() / 10)}`;
      if (key === laidFor) return;
      window.clearTimeout(timer);
      if (exporting()) { laidFor = key; layer?.rebuild(); return; } // In an export, at once (the exporter waits for the next idle)
      timer = window.setTimeout(() => { laidFor = key; layer?.rebuild(); }, 120);
    };
    const ensure = () => {
      void import('./activity-icons').then(({ ensureActivityIcons, ensurePhotoBubbles }) => { void ensureActivityIcons(m); const ph = (place.sources as Record<string, { url?: string } | undefined>)['photos-chei']?.url; if (ph) void ensurePhotoBubbles(m, dataUrl(ph)); });
      // The tourist map's own pictograms, mark shields and place fonts (only for its theme).
      void Promise.all([import('./turistic/apply'), import('./style-layers')]).then(([{ applyTuristicStyle }, { zeroFades }]) => { applyTuristicStyle(m, themeId); /* 21:00 (the pack's idle gate): the labels' 300 ms fades flickered on and off where the terrain hides them at pitch, so the map never rested; no fades, as the export draws them */ zeroFades(m); /* 17:15: the places' names are the clip's (drawn over the mask); the base map's own city / town / village names off */ for (const l of m.getStyle()?.layers ?? []) if (/^label_(city|town|village)|^water_name|^waterway.*(label|name)|water.*label/.test(l.id)) m.setLayoutProperty(l.id, 'visibility', 'none'); /* 19:18: the base map's water names off too, in Story as in the clip (OSM has 'Inze' for the Inzel) */ });
      void Promise.all([import('../three/trails-3d-layer'), fetch(dataUrl(src)).then((r) => r.json())]).then(([{ Trails3DLayer }, fc]) => {
        if (gone || !m.isStyleLoaded() || m.getLayer('three:trails-3d')) return;
        layer = new Trails3DLayer();
        const trails = (fc.features as { properties: { mark?: string; zones?: string[] }; geometry: { type: string; coordinates: unknown } }[]).map((f) => ({
          color: f.properties.mark ?? '', zones: f.properties.zones ?? [], id: (f.properties as { id?: string }).id, main: (f.properties as { main?: boolean }).main, shape: (f.properties as { mark_shape?: string }).mark_shape,
          coords: f.geometry.type === 'LineString' ? [f.geometry.coordinates as [number, number][]] : (f.geometry.coordinates as [number, number][][]),
        }));
        layer.setTrails(trails, place.center as [number, number]);
        layer.setZone(zone);
        layer.setHighlight(highlight);
        // Under the modules' labels (the zone's name stays over the trails).
        const firstSym = m.getStyle().layers.find((l) => l.id.startsWith('od:') && l.type === 'symbol')?.id;
        m.addLayer(layer, firstSym);
        offProgress(); offProgress = onTrailProgress((p) => layer?.setProgress(p)); // The old subscription off first
      });
    };
    const undo = onStyle(m, ensure, true);
    m.on('idle', idle);
    return () => {
      gone = true; undo(); offProgress(); m.off('idle', idle); window.clearTimeout(timer);
      if (m.getLayer('three:trails-3d')) m.removeLayer('three:trails-3d');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, src, place.id, themeId]);
  const hk = highlight.join();
  useEffect(() => {
    const l = map.current?.getLayer('three:trails-3d') as unknown as { implementation?: { setZone?: (z: string) => void; setHighlight?: (ids: string[]) => void } } | undefined;
    l?.implementation?.setZone?.(zone);
    l?.implementation?.setHighlight?.(hk ? hk.split(',') : []);
  }, [zone, hk, map]);
}
