// County borders on every step and the communes' (UAT) only on the zone steps, as dash-dot gray lines with no band,
// so they never compete with the protected areas or the zone. ANCPI administrative units (CC BY 4.0), via pipeline
// step tour-boundaries.
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const limite: OdModule = {
  id: 'limite-admin',
  engine: 'g5-people',
  title: { ro: 'Limitele administrative', en: 'Administrative boundaries' },
  question: { ro: 'Unde sunt limitele județelor și ale comunelor?', en: 'Where are the county and commune borders?' },
  appliesTo: ['oras', 'zona'],
  requires: ['tour-admin'],
  credits: () => ['ancpi-uat'],
  layers: (t) => {
    const z = (t.fx as { trailZone?: string } | undefined)?.trailZone;
    return [
      ...(z ? [{ id: 'limite-uat', type: 'line', source: 'tour-admin', filter: ['==', ['get', 'kind'], 'uat'], paint: { 'line-color': '#a39a90', 'line-width': 0.7, 'line-opacity': 0.7, 'line-dasharray': [6, 2, 1, 2] } }] : []),
      { id: 'limite-judet', type: 'line', source: 'tour-admin', filter: ['==', ['get', 'kind'], 'county'], paint: { 'line-color': '#8a8178', 'line-width': 1.2, 'line-dasharray': [6, 2, 1, 2] } },
    ] as never;
  },
  legend: () => [{ label: { ro: 'limită de județ', en: 'county border' }, color: '#8a8178', kind: 'dashed' as const }],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Limite', en: 'Boundaries' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: limitele.` : `${p.name.en}: the boundaries.`),
};

export default limite;
