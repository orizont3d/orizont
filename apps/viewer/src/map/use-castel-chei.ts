// "Castelul" in Cheile Aiudului (a former garrison) on the tourist map: the 3D model (three/castel-chei-layer.ts), its
// label in the map's faces and a "built" pictogram (the rounded square `act-castle`) for the overview. Off unless the
// caller turns it on. Nothing here moves with time, so a clip's frames are identical.
import { useEffect, type RefObject as Ref } from 'react';
import type { Map as MLMap, SymbolLayerSpecification } from 'maplibre-gl';
import { onStyle } from './style-layers';
import { TURISTIC_FONTS } from './turistic/glyphs';
import { castelCentre } from '../three/castel-chei-centre';
import { CASTEL_SOURCE } from '../three/castel-chei-data';

export const CASTEL_LABEL = { en: 'Castelul (former garrison)', ro: 'Castelul (fostă garnizoană)' } as const;
export const CASTEL_CREDIT = CASTEL_SOURCE.credit;
export const CASTEL_SOURCE_ID = 'castel-chei';
export const CASTEL_LABEL_LAYER = 'od:castel-chei-label';

/** The label's point feature (the body's centre). */
export function castelFeature(lang: 'en' | 'ro') {
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: { name: CASTEL_LABEL[lang], kind: 'castle' }, geometry: { type: 'Point' as const, coordinates: castelCentre() } }] };
}

/** The label layer: ink on a cream halo, the pictogram from afar and with the name once the model shows. */
export function castelLabelLayer(): SymbolLayerSpecification {
  return {
    id: CASTEL_LABEL_LAYER, type: 'symbol', source: CASTEL_SOURCE_ID, minzoom: 10.5,
    layout: {
      'icon-image': 'act-castle', 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 14, 0.9], 'icon-allow-overlap': true,
      'text-field': ['step', ['zoom'], '', 12, ['get', 'name']], 'text-font': [TURISTIC_FONTS.text], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 12, 15, 15],
      'text-anchor': 'top', 'text-offset': [0, 1.3], 'text-optional': true, 'text-max-width': 9,
    },
    paint: { 'text-color': '#2b2420', 'text-halo-color': '#fbf6ea', 'text-halo-width': 2, 'text-halo-blur': 0.5 },
  };
}

export function useCastelChei(map: Ref<MLMap | null>, on: boolean, lang: 'en' | 'ro' = 'en') {
  useEffect(() => {
    const m = map.current;
    if (!m || !on) return;
    let gone = false;
    let layer: import('../three/castel-chei-layer').CastelCheiLayer | null = null;
    let timer = 0;
    const idle = () => { window.clearTimeout(timer); timer = window.setTimeout(() => layer?.rebuild(), 120); };
    const ensure = () => {
      if (!m.getSource(CASTEL_SOURCE_ID)) m.addSource(CASTEL_SOURCE_ID, { type: 'geojson', data: castelFeature(lang), attribution: CASTEL_CREDIT });
      if (!m.getLayer(CASTEL_LABEL_LAYER)) m.addLayer(castelLabelLayer());
      void import('../three/castel-chei-layer').then(({ CastelCheiLayer, CASTEL_LAYER_ID }) => {
        if (gone || m.getLayer(CASTEL_LAYER_ID)) return;
        layer = new CastelCheiLayer();
        // Under the label (and every other symbol of ours), over the relief and the trails' ground.
        m.addLayer(layer, m.getLayer(CASTEL_LABEL_LAYER) ? CASTEL_LABEL_LAYER : undefined);
      });
    };
    const undo = onStyle(m, ensure, true);
    m.on('idle', idle);
    return () => {
      gone = true; undo(); m.off('idle', idle); window.clearTimeout(timer);
      for (const id of ['three:castel-chei', CASTEL_LABEL_LAYER]) if (m.getLayer(id)) m.removeLayer(id);
      if (m.getSource(CASTEL_SOURCE_ID)) m.removeSource(CASTEL_SOURCE_ID);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, lang]);
}
