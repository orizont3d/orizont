// "The missing trees". Street segments colored by a priority score: little canopy along the street, few mapped trees,
// and a lot of direct summer midday sun left by the buildings, ranked against the city's OWN streets (quantile
// classes, never fixed numbers). The method, the sources and the limits are in the manifest entry `missing-trees` and
// in the score is a model, not a measurement and not an official list.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

// Five classes by quantile of the place's own scores: the lowest 40 %, then 20 %, 20 %, 10 %, the highest 10 %. A
// sequential ramp of one family (sand to red on light, dim to pale yellow on dark): lightness runs one way, so it
// reads in every kind of color vision; the width grows with the class too (the color is never the only cue). Three
// classes shown, not five. The score's quantile classes (cls 0-4) stay in the data; with the ties (many streets share
// one score) classes 2 and 3 are empty, so the map, the key and the chart show 0 as "lower", 1-3 as "middle" and 4
// (the top class, unchanged) as "top". The general method waits.
const SHOWN = [0, 1, 1, 1, 2];
const RAMP = {
  light: ['#d9c9a8', '#e8743b', '#7f0000'],
  dark: ['#4b4a52', '#c8693a', '#ffd27a'],
};
const WIDTH = [1.2, 2.6, 4.4];
const CLASS_LABEL = [
  { ro: 'prioritate mai mica (scor sub 40,6)', en: 'lower priority (score under 40.6)' },
  { ro: 'prioritate medie', en: 'middle priority' },
  { ro: 'clasa de sus (scorul cel mai mare, cu egalitatile)', en: 'the top class (the highest score, ties included)' },
];
/** A MapLibre `match` on the segment's quantile class, three values for the five classes (SHOWN). */
const byCls = (v: (string | number)[]) => ['match', ['get', 'cls'], 0, v[SHOWN[0]], 1, v[SHOWN[1]], 2, v[SHOWN[2]], 3, v[SHOWN[3]], 4, v[SHOWN[4]], v[0]];
const HIGHWAY: Record<string, { ro: string; en: string }> = {
  residential: { ro: 'strada rezidentiala', en: 'residential street' },
  tertiary: { ro: 'strada terta', en: 'tertiary road' },
  secondary: { ro: 'strada secundara', en: 'secondary road' },
  primary: { ro: 'strada principala', en: 'primary road' },
  pedestrian: { ro: 'pietonala', en: 'pedestrian street' },
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[s.length >> 1];
}

const copaciLipsa: OdModule = {
  id: 'copaci-lipsa',
  engine: 'p3-scenario',
  title: { ro: 'Copacii care lipsesc (explorator)', en: 'The missing trees (exploratory)' },
  question: { ro: 'Pe ce străzi lipsesc cel mai mult copacii, unde soarele de vară bate cel mai tare?', en: 'On which streets are trees missing the most, where the summer sun is strongest?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['missing-trees'],
  // The sources the score rests on, each with its tier in place.json (the "verify the source" card lists them).
  credits: () => ['osm', 'chm', 'esa-worldcover', 'overture'],   // WorldCover 2021, the second look at the trees
  certainty: 'foreseeable',
  notice: {
    ro: 'EXPLORATORIU: o harta de prioritati de cercetat, nu o decizie si nu o lista oficiala. Scorul compara strazile orasului intre ele (clasa de sus pe cuantile, nu un prag fix; cu egalitatile, clasa de sus are 43% din lungimea strazilor, nu 10%) si combina coronamentul vazut din satelit (2018-2020, imagini aproape toate de iarna, fara frunze: coroanele par mai mici decat vara), copacii cartografiati si soarele de vara pe la amiaza lasat de cladiri. O strada cu scor mic poate avea totusi nevoie de copaci; spatiul de sub strada (retele, parcari) nu e cunoscut.',
    en: 'EXPLORATORY: a map of priorities to look into, not a decision and not an official list. The score ranks the city\'s streets against each other (the top class by quantile, not a fixed threshold; with the ties, the top class holds 43% of the street length, not 10%) and combines the canopy seen from space (2018-2020, imagery almost all from winter, leaves off: the crowns look smaller than in summer), the mapped trees and the summer midday sun the buildings leave. A street with a low score may still need trees; the space under the street (utilities, parking) is not known.',
  },
  simulation: {
    ro: [
      'Nu include: umbra copacilor (soarele e doar ce lasă clădirile, ca umbra lor să nu se numere de două ori), copertinele, mobilierul stradal, spațiul de plantare de sub stradă, proprietarul trotuarului, vârsta și specia copacilor.',
      'Estimează: ponderea coronamentului în 15 m de o parte și de alta a străzii (înălțime de cel puțin 5 m, fără acoperișuri), copacii cartografiați la 100 m, ponderea străzii în soare direct pe 15 iulie între 11:00 și 16:00 (test de umbră pe clădirile cu înălțimea lor, 9 m când e necunoscută) și un scor ca medie geometrică a rangurilor; ponderile sunt o alegere de proiectare.',
      'Nu e o listă oficială și nu spune unde se poate planta: e un loc de unde să începi verificarea pe teren.',
    ],
    en: [
      'Left out: the trees\' own shade (the sun is only what the buildings leave, so their shade never counts twice), awnings, street furniture, the planting space under the street, who owns the sidewalk, the age and the species of the trees.',
      'Estimated: the share of the 15 m on each side of the street under canopy of at least 5 m (roofs left out), the mapped trees per 100 m, the share of the street in direct sun on 15 July between 11:00 and 16:00 (a shadow test on the buildings with their heights, 9 m when unknown) and a score as the geometric mean of ranks; the weights are a design choice.',
      'Not an official list, and it does not say where one can plant: it is where to start checking on the ground.',
    ],
  },
  limits: {
    ro: 'Coronamentul e un model al imaginilor Maxar din 2018-2020 (Meta și WRI, 1 m): copacii tăiați sau plantați după aceea lipsesc. Copacii din OSM sunt cei cartografiați de oameni, deci incompleți (un zero poate fi un copac necartografiat; de aceea cantitatea de coronament contează de trei ori mai mult). Înălțimile clădirilor vin în cascadă: înălțimea sau etajele din OSM, altfel Urban Atlas Building Block Height 2021, altfel 3D-GloBFP (încă nelegat), altfel 9 m; în Cluj-Napoca cam 28% din clădiri sunt luate de 9 m. Doar străzile cu nume din cinci clase (rezidențiale, terțe, secundare, principale, pietonale).',
    en: 'The canopy is a model of the Maxar imagery of 2018-2020 (Meta and WRI, 1 m): trees cut or planted since are missing. The OSM trees are the ones people mapped, so incomplete (a zero may be an unmapped tree; that is why the canopy counts three times as much). Building heights come in a cascade: the OSM height or levels, else Urban Atlas Building Block Height 2021, else 3D-GloBFP (not linked yet), else 9 m; in Cluj-Napoca about 28% of the buildings are taken as 9 m. Only named streets of five classes (residential, tertiary, secondary, primary, pedestrian).',
  },
  layers: (t) => {
    const colors = RAMP[t.mode];
    return [
      {
        id: 'copaci-lipsa-casing', type: 'line', source: 'missing-trees', 'source-layer': 'segments', minzoom: 11,
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'cls'] },
        paint: { 'line-color': t.palette.bg, 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 16, ['+', 3, byCls(WIDTH)]] as never },
      },
      {
        id: 'copaci-lipsa', type: 'line', source: 'missing-trees', 'source-layer': 'segments', minzoom: 11,
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'cls'] },
        paint: {
          'line-color': byCls(colors) as never,
          'line-opacity': ['match', ['get', 'cls'], 0, 0.7, 1] as never,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['*', 0.6, byCls(WIDTH)], 16, ['+', 1, byCls(WIDTH)]] as never,
        },
      },
    ];
  },
  legend: (t) => RAMP[t.mode].map((color, i) => ({ label: CLASS_LABEL[i], color, kind: 'line' as const, layers: ['copaci-lipsa'] })),
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      if (f.layer.id !== 'od:copaci-lipsa') continue; // the casing draws the same segments
      const p = f.properties as Record<string, string | number | null>;
      const id = String(p.id);
      if (!byId.has(id)) byId.set(id, { id, name: p.name ?? null, hw: p.hw ?? null, len: p.len ?? null, canopy: p.canopy ?? null, trees: p.trees ?? null, sun: p.sun ?? null, score: p.score ?? null, cls: p.cls ?? null, pr: p.pr ?? null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: {
      ro: 'Segmentele de stradă din zona vizibilă, de la scorul cel mai mare (explorator; scor 0-100 față de străzile orașului)',
      en: 'Street segments in view, highest score first (exploratory; score 0-100 against the city\'s streets)',
    },
    columns: [
      { key: 'label', label: { ro: 'Strada', en: 'Street' } },
      { key: 'kind', label: { ro: 'Clasa', en: 'Class' } },
      { key: 'score', label: { ro: 'Scor', en: 'Score' }, format: 'number' },
      { key: 'canopy', label: { ro: 'Coronament (%)', en: 'Canopy (%)' }, format: 'number' },
      { key: 'trees', label: { ro: 'Copaci carto. / 100 m', en: 'Mapped trees / 100 m' }, format: 'number' },
      { key: 'sun', label: { ro: 'Soare direct (%)', en: 'Direct sun (%)' }, format: 'number' },
      { key: 'len', label: { ro: 'Lungime', en: 'Length' }, format: 'm' },
    ],
    rows: [...rows]
      .sort((a, b) => (num(b.score) ?? -1) - (num(a.score) ?? -1))
      .slice(0, 40)
      .map((r) => ({ id: r.id, label: r.name ? String(r.name) : (lang === 'ro' ? 'fara nume' : 'unnamed'), kind: HIGHWAY[String(r.hw)]?.[lang] ?? String(r.hw ?? ''), score: num(r.score), canopy: num(r.canopy), trees: num(r.trees), sun: num(r.sun), len: num(r.len) })),
  }),
  // The city-wide table: every named street with its mean score (the step writes it next to the layer; CSV in the inspector).
  fullList: {
    file: 'missing-trees-list.json',
    caption: { ro: 'Toate străzile cu nume, de la scorul cel mai mare (explorator)', en: 'Every named street, highest score first (exploratory)' },
    columns: [
      { key: 'name', label: { ro: 'Strada', en: 'Street' } },
      { key: 'score', label: { ro: 'Scor mediu (0-100)', en: 'Mean score (0-100)' }, format: 'number' },
      { key: 'worst', label: { ro: 'Cel mai mare segment', en: 'Highest segment' }, format: 'number' },
      { key: 'canopy', label: { ro: 'Coronament (%)', en: 'Canopy (%)' }, format: 'number' },
      { key: 'trees', label: { ro: 'Copaci carto. / 100 m', en: 'Mapped trees / 100 m' }, format: 'number' },
      { key: 'sun', label: { ro: 'Soare direct (%)', en: 'Direct sun (%)' }, format: 'number' },
      { key: 'km', label: { ro: 'Lungime (km)', en: 'Length (km)' }, format: 'number' },
    ],
    row: (r) => ({ ...r }),
  },
  stats: (rows): Stat[] => {
    const top = rows.filter((r) => r.cls === 4);
    const km = (rs: Row[]) => Math.round(rs.reduce((a, r) => a + (num(r.len) ?? 0), 0) / 100) / 10;
    return [
      { label: { ro: 'Segmente in zona vizibila', en: 'Segments in view' }, value: rows.length },
      { label: { ro: 'Lungime', en: 'Length' }, value: km(rows), unit: 'km' },
      { label: { ro: 'In clasa de sus (scorul cel mai mare, cu egalitatile)', en: 'In the top class (the highest score, ties included)' }, value: km(top), unit: 'km' },
      { label: { ro: 'Coronament median', en: 'Median canopy' }, value: median(rows.map((r) => num(r.canopy)).filter((v): v is number => v !== null)), unit: '%' },
      { label: { ro: 'Soare direct median', en: 'Median direct sun' }, value: median(rows.map((r) => num(r.sun)).filter((v): v is number => v !== null)), unit: '%' },
    ];
  },
  distribution: (rows, t, lang) => {
    const km = [0, 0, 0];
    for (const r of rows) if (typeof r.cls === 'number' && r.cls >= 0 && r.cls <= 4) km[SHOWN[r.cls]] += num(r.len) ?? 0;
    return km.map((v, i) => ({ label: CLASS_LABEL[i][lang], value: v, color: RAMP[t.mode][i] })).filter((d) => d.value > 0);
  },
  story: (s, p, lang) => {
    const [n, km, top, canopy, sun] = s.map((x) => x.value);
    return lang === 'ro'
      ? `${p.name.ro}, explorator: ${n} segmente de stradă (${km} km) în zona vizibilă, dintre care ${top} km în clasa de sus a orașului după lipsa de copaci și soarele de vară; coronament median ${canopy}%, soare direct ${sun}%. Un loc de verificat pe teren, nu o decizie.`
      : `${p.name.en}, exploratory: ${n} street segments (${km} km) in view, ${top} km of them in the city's top class for missing trees and summer sun; median canopy ${canopy}%, direct sun ${sun}%. A place to check on the ground, not a decision.`;
  },
};

export default copaciLipsa;
