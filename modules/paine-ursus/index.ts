// "You smell it before you taste it". The bakeries and pastry shops of OpenStreetMap, and the former Ursus brewery as
// a hollow ring, from the smells source (the same file as the miros module, narrowed to bread and malt). They are
// places a smell COULD come from, assumed, not measured: no smell was measured anywhere.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { TASTE_BREAD } from '../../apps/viewer/src/core/taste-palette.ts';

// The bread on the light themes in the taste ramp's paprika (core/taste-palette.ts), the same color as the bread
// chart's bars.
const BREAD = { light: TASTE_BREAD as string, dark: '#ffb454' };
const MALT = { light: '#5b3d1f', dark: '#f2d29b' };
const KEEP: unknown = ['all', ['==', ['geometry-type'], 'Point'], ['in', ['get', 'family'], ['literal', ['bread', 'malt']]]];

const paineUrsus: OdModule = {
  id: 'paine-ursus',
  engine: 'g4-environment',
  title: { ro: 'Mirosul pâinii și al berii', en: 'The smell of bread and beer' },
  question: { ro: 'De unde ar putea veni mirosul de paine proaspata?', en: 'Where could the smell of fresh bread come from?' },
  appliesTo: ['oras'],
  requires: ['smells'],
  credits: () => ['osm'],
  limits: {
    ro: 'Brutăriile și cofetăriile sunt locuri cartate în OpenStreetMap, nu surse măsurate de miros: nu știm care coace pe loc la ora cutare, iar nicio măsurătoare de miros nu există. Ursus e istoric (producția s-a mutat în 2010), din presă.',
    en: 'The bakeries and pastry shops are places mapped in OpenStreetMap, not measured sources of smell: we do not know which one bakes on site at a given hour, and no smell was measured. Ursus is historic (production moved in 2010), from press reports.',
  },
  cartoucheNote: { ro: 'Surse posibile de miros (presupuse, nemasurate)', en: 'Possible sources of smell (assumed, not measured)' },
  certainty: 'hypothetical',
  layers: (t) => [
    { id: 'paine-ursus-halo', type: 'circle', source: 'smells', filter: KEEP as never, paint: { 'circle-color': BREAD[t.mode], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 12] as never, 'circle-blur': 1, 'circle-opacity': 0.35 } },
    { id: 'paine-ursus', type: 'circle', source: 'smells', filter: KEEP as never,
      paint: { 'circle-color': ['match', ['get', 'family'], 'malt', 'rgba(0,0,0,0)', BREAD[t.mode]] as never, // `zoom` only at the top of the expression (MapLibre's rule; the match inside each stop): the malt point stays 11 px.
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'family'], 'malt', 11, 1.8], 16, ['match', ['get', 'family'], 'malt', 11, 5]] as never,
        'circle-stroke-color': ['match', ['get', 'family'], 'malt', MALT[t.mode], t.palette.bg] as never, 'circle-stroke-width': ['match', ['get', 'family'], 'malt', 2, 0.6] as never } },
  ],
  legend: (t) => [
    { label: { ro: 'brutarie sau cofetarie cartata (sursa posibila)', en: 'bakery or pastry shop mapped (a possible source)' }, color: BREAD[t.mode], kind: 'point' },
    { label: { ro: 'fosta fabrică Ursus, până în 2010 (istoric)', en: 'the former Ursus brewery, until 2010 (historic)' }, color: MALT[t.mode], kind: 'point' },
    { label: { ro: 'presupus, nemasurat', en: 'assumed, not measured' }, color: t.palette.ink, kind: 'point' },
  ],
  rows: (features) => {
    const out = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      if (f.layer.id === 'od:paine-ursus' && !out.has(String(p.id))) out.set(String(p.id), { id: String(p.id), family: String(p.family), name: (p.name_en as string) ?? null });
    }
    return [...out.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Locurile din zona vizibila de unde ar putea veni mirosul (presupuse)', en: 'Places in view a smell could come from (assumed)' },
    columns: [{ key: 'name', label: { ro: 'Loc', en: 'Place' } }, { key: 'family', label: { ro: 'Tip', en: 'Kind' } }],
    rows: rows.map((r): Row => ({ ...r, family: r.family === 'malt' ? (lang === 'ro' ? 'istoric' : 'historic') : (lang === 'ro' ? 'brutarie / cofetarie' : 'bakery / pastry shop'), name: r.name ?? (lang === 'ro' ? 'fara nume' : 'unnamed') })),
  }),
  stats: (rows): Stat[] => [{ label: { ro: 'Brutării și cofetării în zona vizibilă', en: 'Bakeries and pastry shops in view' }, value: rows.filter((r) => r.family === 'bread').length }],
  story: (s, p, lang) => (lang === 'ro' ? `${p.name.ro}: ${s[0].value} brutării și cofetării cartate în zona vizibilă, surse posibile de miros (presupuse).` : `${p.name.en}: ${s[0].value} bakeries and pastry shops mapped in view, possible sources of smell (assumed).`),
};

export default paineUrsus;
