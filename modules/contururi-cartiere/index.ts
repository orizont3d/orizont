// The districts' outlines as OpenStreetMap maps
// them (polygons only, pipeline/sources/districts_osm.py), thin and quiet, their names the basemap's own. Never the
// Voronoi areas of the choropleth (`cartiere`), which are drawn from points.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const contururiCartiere: OdModule = {
  id: 'contururi-cartiere',
  engine: 'g5-people',
  title: { ro: 'Contururile cartierelor', en: 'The districts\' outlines' },
  question: { ro: 'Unde începe și unde se termină fiecare cartier, așa cum e cartat?', en: 'Where does each district begin and end, as mapped?' },
  appliesTo: ['oras'],
  requires: ['districts'],
  credits: () => ['osm'],
  limits: {
    ro: 'Doar cartierele pe care OpenStreetMap le are ca poligoane; cele cartate doar ca punct nu au contur aici.',
    en: 'Only the districts OpenStreetMap maps as polygons; those mapped as a point alone have no outline here.',
  },
  layers: (t) => [
    { id: 'contururi-cartiere', type: 'line', source: 'districts',
      paint: { 'line-color': t.palette.ink, 'line-opacity': 0.45, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 14, 1.6] as never, 'line-dasharray': [3, 2] } },
  ],
  legend: (t) => [{ label: { ro: 'contur de cartier (OSM)', en: 'district outline (OSM)' }, color: t.palette.ink, kind: 'line' }],
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      if (!f.layer.id.startsWith('od:contururi-cartiere')) continue;
      const name = String((f.properties as Record<string, unknown>).name ?? '');
      if (name && !out.has(name)) out.set(name, { id: name, name });
    }
    return [...out.values()];
  },
  listView: (rows) => ({ caption: { ro: 'Cartierele din zona vizibila', en: 'Districts in view' }, columns: [{ key: 'name', label: { ro: 'Nume', en: 'Name' } }], rows }),
  stats: (rows): Stat[] => [{ label: { ro: 'Cartiere in zona vizibila', en: 'Districts in view' }, value: rows.length }],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} cartiere in zona vizibila.` : `${p.name.en}: ${s[0].value} districts in view.`),
};

export default contururiCartiere;
