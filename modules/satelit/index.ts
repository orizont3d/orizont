// M - the region from the air: a true-color Sentinel-2 mosaic (Copernicus, summer 2025, 20 m) draped on the relief,
// under the MApN orthophoto where both are on. The scenes differ a little in color between dates: the seams show, as
// they are.
import type { OdModule, Stat } from '../../apps/viewer/src/core/module.ts';
import { fxOf } from '../../apps/viewer/src/core/fx.ts';
import { photoSaturation } from '../_shared/photo-saturation.ts';

const satelit: OdModule = {
  id: 'satelit',
  engine: 'g3-terrain',
  title: { ro: 'Regiunea din satelit', en: 'The region from a satellite' },
  question: { ro: 'Cum arată regiunea de sus, pe relieful ei real?', en: 'What does the region look like from above, on its real relief?' },
  appliesTo: ['zona', 'oras', 'comuna'],
  requires: ['s2', 'terrain'],
  credits: () => ['copernicus-s2'],
  terrain: 1.5,
  layers: (t) => [
    { id: 'satelit', type: 'raster', source: 's2', paint: { 'raster-opacity': 1, 'raster-fade-duration': 200, 'raster-contrast': fxOf(t).imagery.contrast, 'raster-saturation': photoSaturation(fxOf(t).imagery) as never, 'raster-brightness-max': fxOf(t).imagery.brightnessMax } },
  ],
  legend: () => [{ label: { ro: 'Sentinel-2 culori reale (Copernicus, vara 2025, 20 m) drapat pe relief, fără exagerare', en: 'Sentinel-2 true color (Copernicus, summer 2025, 20 m) draped on the relief, no exaggeration' }, color: '#5a7a4a', kind: 'fill' }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Imaginea nu are obiecte de listat; sursa si datele scenelor sunt in credite', en: 'The image has no objects to list; the source and the scene dates are in the credits' }, columns: [], rows: [] }),
  stats: (): Stat[] => [{ label: { ro: 'Rezolutia la sol', en: 'Ground resolution' }, value: 20, unit: 'm' }],
  story: (_s, p, lang) => (lang === 'ro' ? `Regiunea din jurul ${p.name.ro} din satelit, pe relieful real.` : `The region round ${p.name.en} from a satellite, on the real relief.`),
};

export default satelit;
