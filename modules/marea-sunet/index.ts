// The sea of sound as a layer of its own: a continuous translucent surface over the ground, as high as the estimated
// noise (three/sound-sea-layer.ts, drawn while this layer is on), switched in the layer list apart from the flat
// streets and kept in the link. It reads the same estimate, the same legend and the same table as the street noise
// layer; its own MapLibre layer is an invisible line on the streets, so the table counts them.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import zgomot from '../zgomot/index.ts';

const marea: OdModule = {
  ...zgomot,
  id: 'marea-sunet',
  engine: 'g4-environment',
  title: { ro: 'Marea de sunet (estimat)', en: 'Sea of sound (estimated)' },
  question: { ro: 'Cât de înalt e zgomotul orașului, oră cu oră?', en: 'How high does the city\'s noise rise, hour by hour?' },
  subunit: undefined,
  simulation: {
    ro: ['Nu include ecranarea de către clădiri, relieful și vântul; străzile nu se aud dincolo de 200 m.', 'Nivelul fiecărei străzi e estimat după clasa ei (OSM) și scade cu 3 dB la dublarea distanței; drumurile scad după un profil orar ilustrativ, nu numărători de trafic.', 'O estimare, nu harta oficiala de zgomot.'],
    en: ['It leaves out the screening by buildings, the terrain and the wind; streets are not heard beyond 200 m.', 'Each street\'s level is estimated from its class (OSM) and falls by 3 dB per doubling of distance; the roads fall with an illustrative hourly profile, not traffic counts.', 'An estimate, not the official noise map.'],
  },
  certainty: 'foreseeable',
  layers: () => [
    { id: 'marea-sunet', type: 'line', source: 'noise', 'source-layer': 'noise', paint: { 'line-opacity': 0, 'line-width': 6 } },
  ],
  rows: (features) => zgomot.rows(features.map((f) => (f.layer.id === 'od:marea-sunet' ? ({ ...f, layer: { ...f.layer, id: 'od:zgomot' } } as typeof f) : f))),
};

export default marea;
