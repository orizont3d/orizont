import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

export const RISES = ['1', '2', '3', '5', '8'];
const level = (variant?: string) => Number(variant && RISES.includes(variant) ? variant : '2');

const inundatie: OdModule = {
  id: 'inundatie',
  engine: 'p3-scenario',
  certainty: 'hypothetical',
  title: { ro: 'Daca apa ar urca', en: 'If the water rose' },
  question: { ro: 'Până unde ar ajunge râul dacă ar crește cu câțiva metri, și câte clădiri ar atinge?', en: 'How far would the river reach if it rose a few meters, and how many buildings would it touch?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['flood'],
  credits: (place) => [place.sources.flood?.credit ?? 'copernicus-dem', 'osm'],
  variants: RISES.map((r) => ({ id: r, label: { ro: `+${r} m`, en: `+${r} m` } })),
  limits: {
    ro: 'Ilustrativ, NU hartă de risc: apa urcă la fel peste tot, fără debit, diguri sau canalizare, pe un model de suprafață de 30 m (clădirile și copacii contează ca teren, deci în centrele dense apa e subestimată). Pentru risc: hărțile oficiale de hazard (ANAR, Directiva Inundații; FEMA la New York).',
    en: 'Illustrative, NOT a risk map: the water rises evenly, without flow, levees or sewers, on a 30 m surface model (buildings and trees count as ground, so in dense centers the water is underestimated). For risk: the official hazard maps (ANAR, the Floods Directive; FEMA in New York).',
  },
  simulation: {
    ro: ['Lasă deoparte debitul, digurile, canalizarea și timpul: apa e un nivel, nu o viitură.', 'Estimează înălțimea față de cel mai apropiat râu din altitudinile Copernicus de 30 m.', 'Nu e o hartă oficială și nu a fost comparată cu o inundație reală: referința sunt hărțile oficiale (ANAR în România, FEMA la New York).'],
    en: ['It leaves out flow, levees, sewers and time: the water is a level, not a flood wave.', 'It estimates the height above the nearest river from Copernicus 30 m heights.', 'It is not an official map and has not been checked against a real flood: the official maps are the reference (ANAR in Romania, FEMA in New York).'],
  },
  layers: (t, variant) => [
    { id: 'inundatie', type: 'fill', source: 'flood', 'source-layer': 'flood', filter: ['==', ['get', 'level'], level(variant)] as never, paint: { 'fill-color': t.mode === 'dark' ? '#4fa8e0' : '#2b7bbd', 'fill-opacity': 0.5 } },
    { id: 'inundatie-margine', type: 'line', source: 'flood', 'source-layer': 'flood', filter: ['==', ['get', 'level'], level(variant)] as never, paint: { 'line-color': t.mode === 'dark' ? '#bfe9fa' : '#14507f', 'line-width': 1, 'line-opacity': 0.8 } },
  ],
  legend: (t, variant) => [{ label: { ro: `apa la +${level(variant)} m (ilustrativ)`, en: `water at +${level(variant)} m (illustrative)` }, color: t.mode === 'dark' ? '#4fa8e0' : '#2b7bbd', kind: 'fill' }],
  rows: (features) => {
    const byLevel = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:inundatie') continue;
      const p = f.properties as Record<string, number>;
      byLevel.set(String(p.level), { id: String(p.level), level: p.level, km2: p.km2, buildings: p.buildings });
    }
    return [...byLevel.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Apa la nivelul ales, in tot locul (ilustrativ)', en: 'The water at the chosen level, over the whole place (illustrative)' },
    columns: [{ key: 'rise', label: { ro: 'Cresterea', en: 'Rise' } }, { key: 'km2', label: { ro: 'Suprafata acoperita (km2)', en: 'Area covered (km2)' } }, { key: 'buildings', label: { ro: 'Cladiri atinse', en: 'Buildings reached' }, format: 'number' }],
    rows: rows.map((r) => ({ id: r.id, rise: `+${r.level} m`, km2: r.km2, buildings: r.buildings })),
  }),
  stats: (rows, variant): Stat[] => {
    const r = rows.find((x) => Number(x.level) === level(variant)) ?? rows[0];
    return [
      { label: { ro: 'Cresterea apei', en: 'Water rise' }, value: level(variant), unit: 'm' },
      { label: { ro: 'Cladiri atinse (tot locul)', en: 'Buildings reached (whole place)' }, value: r ? Number(r.buildings) : null },
      { label: { ro: 'Suprafata acoperita (tot locul)', en: 'Area covered (whole place)' }, value: r ? Number(r.km2) : null, unit: 'km2' },
    ];
  },
  story: (s, p, lang) => (s[1].value === null ? '' : lang === 'ro'
    ? `${p.name.ro}, ilustrativ: dacă râul ar urca ${s[0].value} m, apa ar acoperi ${s[2].value} km2 și ar atinge ${s[1].value} clădiri. Nu e o hartă de risc.`
    : `${p.name.en}, illustrative: if the river rose ${s[0].value} m, the water would cover ${s[2].value} km2 and reach ${s[1].value} buildings. Not a risk map.`),
};

export default inundatie;
