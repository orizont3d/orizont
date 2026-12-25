import type { OdModule } from '../../apps/viewer/src/core/module.ts';

export function historicModule(id: string, source: string, title: { ro: string; en: string }, question: { ro: string; en: string }): OdModule {
  return {
    id,
    engine: 'g5-people',
    group: 'istorie',
    title,
    question,
    appliesTo: ['oras', 'comuna', 'zona'],
    requires: [source],
    credits: (place) => [place.sources[source]?.credit ?? 'osm'],
    layers: () => [{
      id, type: 'raster', source,
      paint: { 'raster-opacity': 0.92, 'raster-fade-duration': 300, 'raster-saturation': -0.1 },
    }],
    legend: () => [{ label: { ro: 'harta veche, pe relieful de azi', en: 'the old map, on today\'s terrain' }, color: '#d9c9a3' }],
    rows: () => [],
    listView: () => ({
      caption: { ro: 'O harta scanata nu are tabel; sursa si anul sunt in credite si in poveste.', en: 'A scanned map has no table; the source and year are in the credits and the story.' },
      columns: [{ key: 'label', label: { ro: '-', en: '-' } }],
      rows: [],
    }),
    stats: (_rows) => [],
    story: (_s, p, lang) => {
      const src = p.sources[source];
      const t = src?.title?.[lang] ?? (lang === 'ro' ? 'harta veche' : 'old map');
      return lang === 'ro' ? `${p.name.ro}: ${t}, ${src?.year ?? ''}, asezata pe relieful de azi.` : `${p.name.en}: ${t}, ${src?.year ?? ''}, laid over today's terrain.`;
    },
  };
}

export default historicModule('istorie', 'historic',
  { ro: 'Harta veche', en: 'The old map' },
  { ro: 'Cum arată orașul pe harta de atunci?', en: 'What did the city look like on the map of its time?' });
