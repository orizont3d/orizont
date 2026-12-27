import type { OdModule } from '@orizont3d/viewer/core/module.ts';

export const DEPTHS: [number, string][] = [[-10000, '#020a16'], [-6000, '#06203a'], [-4000, '#0a3354'], [-2000, '#0f4a6e'], [-500, '#17668a'], [-120, '#2b8ca3'], [-20, '#5fb4bf']];

const batimetrie: OdModule = {
  id: 'batimetrie',
  engine: 'g3-terrain',
  title: { ro: 'Fundul oceanelor', en: 'The ocean floor' },
  question: { ro: 'Cum arată Pământul sub apă?', en: 'What does the Earth look like under the water?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['terrain'],
  credits: (place) => [place.sources.terrain?.credit ?? 'terrain'],
  limits: {
    ro: 'Adâncimile vin din dalele de teren deschise (ETOPO1 sub mare, ~1,8 km): munții și fosele mari se văd, detaliile de coastă nu. Uscatul rămâne al celorlalte straturi.',
    en: 'The depths come from the open terrain tiles (ETOPO1 under the sea, ~1.8 km): the great ridges and trenches show, the coastal detail does not. The land is left to the other layers.',
  },
  layers: () => [{
    id: 'batimetrie', type: 'color-relief', source: 'terrain', maxzoom: 11,
    paint: {
      'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...DEPTHS.flat(), -0.5, 'rgba(95,180,191,0.85)', 0, 'rgba(0,0,0,0)'] as never,
      'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 10.5, 0] as never,
    },
  }],
  legend: () => [
    { label: { ro: 'platforma continentală (0-120 m)', en: 'continental shelf (0-120 m)' }, color: '#2b8ca3', kind: 'fill' },
    { label: { ro: '2.000 m', en: '2,000 m' }, color: '#0f4a6e', kind: 'fill' },
    { label: { ro: '6.000 m și mai adânc', en: '6,000 m and deeper' }, color: '#06203a', kind: 'fill' },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Adâncimile nu au obiecte de listat; sursa e în credite', en: 'The depths have no objects to list; the source is in the credits' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: fundul oceanelor din dalele de teren deschise.` : `${p.name.en}: the ocean floor from the open terrain tiles.`),
};

export default batimetrie;
