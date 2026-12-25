import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const limite: OdModule = {
  id: 'limite-2011',
  engine: 'g5-people',
  title: { ro: 'Limitele rezervației, harta mea din 2011', en: 'The reserve limits, my 2011 map' },
  question: { ro: 'Unde se termină rezervația și zona tampon?', en: 'Where do the reserve and its buffer zone end?' },
  appliesTo: ['oras', 'zona'],
  requires: ['limite-2011'],
  credits: () => ['maptheclouds-map-2011'],
  limits: { ro: 'Liniile de pe harta mea din 2011, nu o limită oficială; limita oficială e cea a ministerului.', en: 'The lines of my 2011 map, not an official boundary; the official one is the ministry\'s.' },
  // 19:22: back to the raster (continuous lines; the vector trace had gaps)
  layers: () => [{ id: 'limite-2011', type: 'raster', source: 'limite-2011', paint: { 'raster-opacity': 1, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }] as never,
  legend: () => [{ label: { ro: 'Rezervația și zona tampon, harta mea din 2011', en: 'Reserve and buffer zone, my 2011 map' }, color: '#3f7d3a', kind: 'line' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Limite', en: 'Limits' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, _p, lang) => (lang === 'ro' ? 'Limitele rezervației de pe harta mea din 2011.' : 'The reserve limits from my 2011 map.'),
};

export default limite;
