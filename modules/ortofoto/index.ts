// M - the place as seen from the air: the MApN 1:5000 orthophoto (1.5 m, flown 2017-2020, CC BY 4.0) draped on the 3D
// relief (the 0.5 m LiDAR terrain where there is one), at its true height (no exaggeration). The seams between
// flights show in colour, as they are.
import type { OdModule, Stat } from '../../apps/viewer/src/core/module.ts';
import { fxOf } from '../../apps/viewer/src/core/fx.ts';
import { photoSaturation } from '../_shared/photo-saturation.ts';

export { photoSaturation };

const ortofoto: OdModule = {
  id: 'ortofoto',
  engine: 'g3-terrain',
  title: { ro: 'Din aer: ortofoto pe relief', en: 'From the air: orthophoto on the relief' },
  question: { ro: 'Cum arată locul de sus, pe relieful lui real?', en: 'What does the place look like from above, on its real relief?' },
  appliesTo: ['zona', 'oras', 'comuna'],
  requires: ['ortho', 'terrain'],
  credits: () => ['mapn-ortho'],
  terrain: 1,
  layers: (t) => [
    { id: 'ortofoto', type: 'raster', source: 'ortho', paint: { 'raster-opacity': 1, 'raster-fade-duration': 200, 'raster-contrast': fxOf(t).imagery.contrast, 'raster-saturation': photoSaturation(fxOf(t).imagery) as never, 'raster-brightness-max': fxOf(t).imagery.brightnessMax } },
  ],
  legend: () => [{ label: { ro: 'ortofoto MApN 1:5000 (1,5 m, 2017-2020) drapat pe relief, fără exagerare', en: 'MApN 1:5000 orthophoto (1.5 m, 2017-2020) draped on the relief, no exaggeration' }, color: '#5a7a4a', kind: 'fill' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Imaginea nu are obiecte de listat; sursa si data zborului sunt in credite', en: 'The image has no objects to list; the source and the flight dates are in the credits' }, columns: [], rows: [] }),
  stats: (): Stat[] => [{ label: { ro: 'Rezolutia la sol', en: 'Ground resolution' }, value: 1.5, unit: 'm' }],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro} de sus: ortofoto la 1,5 m pe relieful real.` : `${p.name.en} from above: a 1.5 m orthophoto on the real relief.`),
};

export default ortofoto;
