// The MApN 1:5000 orthophoto (1.5 m, flown 2017-2020, CC BY 4.0), read live from its INSPIRE OI_View export, faded
// in over one zoom level as the camera comes close, only on the focus steps; the terrain map stays under it further
// out.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const FROM = 11.8;

const ortofotoLin: OdModule = {
  id: 'ortofoto-lin',
  engine: 'g3-terrain',
  title: { ro: 'Ortofoto MApN, de aproape', en: 'MApN orthophoto, close in' },
  question: { ro: 'Cum arată traseul din aer?', en: 'What does the trail look like from the air?' },
  appliesTo: ['oras', 'zona'],
  requires: ['ortho-mapn'],
  credits: () => ['mapn-ortho'],
  layers: () => [{ id: 'ortofoto-lin', type: 'raster', source: 'ortho-mapn', minzoom: FROM,
    paint: { 'raster-fade-duration': 300, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], FROM, 0, FROM + 1, 1], 'raster-saturation': -0.1 } }] as never,
  legend: () => [{ label: { ro: 'ortofoto MApN 1:5000 (1,5 m, 2017-2020)', en: 'MApN 1:5000 orthophoto (1.5 m, 2017-2020)' }, color: '#5a7a4a', kind: 'fill' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Imaginea nu are obiecte de listat', en: 'The image has no objects to list' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro} din aer.` : `${p.name.en} from the air.`),
};

export default ortofotoLin;
