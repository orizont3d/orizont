// The board itself is the Three layer (fx.hexBoard, ?f=zi20-tabla); this module is its panel (legend, numbers, the
// accessible table). The board's first version (the walk to a park) keeps its own module, tabla-hex. Shown only
// where a story names it.
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { boardBands, boardDensity, boardTable, LOWPOLY_TINTS, WATER_LAYER } from '../../apps/viewer/src/core/hex-board.ts';

const MATERIAL = { en: ['Dark soil', 'Sand', 'Grass', 'Soil', 'Stone'], ro: ['Pământ închis', 'Nisip', 'Iarbă', 'Pământ', 'Piatră'] };
const fmt = (n: number, lang: 'en' | 'ro') => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');
/** Five classes from four ascending cuts: "under a", "a-b" ..., "d+" (the unit after). */
const ranges = (cuts: number[], unit: string, lang: 'en' | 'ro') => [0, 1, 2, 3, 4].map((k) => (k === 0 ? `${lang === 'ro' ? 'sub' : 'under'} ${fmt(cuts[0], lang)}${unit}` : k === 4 ? `${fmt(cuts[3], lang)}+${unit}` : `${fmt(cuts[k - 1], lang)}-${fmt(cuts[k], lang)}${unit}`));

const tablaHexStil: OdModule = {
  id: 'tabla-hex-stil',
  engine: 'g5-people',
  group: 'acces-parc',
  title: { ro: 'Tabla de hexagoane: terenul și oamenii', en: 'The hex board: ground and people' },
  question: { ro: 'Ce se schimbă când aceleași hexagoane nu mai eșantionează terenul și încep să numere oameni?', en: 'What changes when the same hexagons stop sampling the ground and start counting people?' },
  appliesTo: ['oras'],
  requires: ['play'],
  optional: ['hex', 'terrain'],
  credits: () => ['terrain', 'osm', 'ghsl-pop', 'lowpoly-textures'],
  certainty: 'likely',
  counted: false,
  simulation: {
    ro: ['Terenul: media înălțimii în fiecare hexagon de 0,11 km2, de trei ori mai mare; materialele sunt desenate, pe benzi stabilite din înălțimile orașului (cuantilele 5 / 25 / 70 / 93 %).', 'Oamenii: locuitorii estimați (JRC GHS-POP 2025, celule de 100 m) pe aria reală a fiecărei celule; aceleași cinci materiale, pe cincimile celulelor locuite.', 'Apa e acolo unde râul sau lacul ocupă cel puțin două celule (generalizare); copacii și pietrele sunt simboluri desenate.'],
    en: ['The ground: the mean height in each hexagon of 0.11 km2, three times taller; the materials are drawn, on bands set from the city\'s own heights (the 5 / 25 / 70 / 93 % quantiles).', 'The people: the estimated residents (JRC GHS-POP 2025, 100 m cells) on each cell\'s own area; the same five materials, on the fifths of the populated cells.', 'Water is where the river or a lake spans at least two cells (a generalization); the trees and stones are drawn symbols.'],
  },
  limits: {
    ro: 'Locuitorii sunt o estimare pe celule de 100 m, nu un recensământ pe clădiri. Hexagoanele din afara limitei orașului nu au date despre locuitori și nu apar pe tava oamenilor; o celulă din oraș fără locuitori e gri.',
    en: 'The residents are an estimate on 100 m cells, not a census by building. The hexagons outside the city limit have no data on residents and are left off the people\'s tray; a city cell without residents is gray.',
  },
  // The board is the map: the module draws nothing of its own under it.
  layers: () => [],
  legend: () => {
    const b = boardBands(), d = boardDensity(), out: { label: { ro: string; en: string }; color: string; kind: 'fill' }[] = [];
    const m = b ? ranges(b.edges, ' m', 'en') : null, mr = b ? ranges(b.edges, ' m', 'ro') : null;
    const p = d ? ranges(d, ' per km2', 'en') : null, pr = d ? ranges(d, ' pe km2', 'ro') : null;
    for (let k = 4; k >= 0; k -= 1) out.push({ label: { en: `Ground: ${MATERIAL.en[k]}${m ? `, ${m[k]}` : ''}`, ro: `Teren: ${MATERIAL.ro[k]}${mr ? `, ${mr[k]}` : ''}` }, color: LOWPOLY_TINTS[k], kind: 'fill' });
    out.push({ label: { en: 'Water: the river and the lakes (OpenStreetMap)', ro: 'Apă: râul și lacurile (OpenStreetMap)' }, color: LOWPOLY_TINTS[WATER_LAYER], kind: 'fill' });
    for (let k = 4; k >= 0; k -= 1) out.push({ label: { en: `People: ${MATERIAL.en[k]}${p ? `, ${p[k]}` : ''}`, ro: `Oameni: ${MATERIAL.ro[k]}${pr ? `, ${pr[k]}` : ''}` }, color: LOWPOLY_TINTS[k], kind: 'fill' });
    out.push({ label: { en: 'No residents or no value: dark soil under the water', ro: 'Fără locuitori sau fără valoare: pământ închis sub apă' }, color: LOWPOLY_TINTS[0], kind: 'fill' });
    out.push({ label: { en: 'Height: the ground x3, or the residents per km2 (the densest cell as tall as the highest ground)', ro: 'Înălțimea: terenul x3, sau locuitorii pe km2 (celula cea mai densă cât terenul cel mai înalt)' }, color: '#b6ac9e', kind: 'fill' });
    return out;
  },
  rows: () => [],
  listView: (_rows, lang) => {
    const t = boardTable();
    const list: Row[] = t ? t.rows[lang].map((r) => ({ id: r.id, pop: r.pop, elev_m: r.elev_m, height_m: r.height_m })) : [];
    return {
      caption: {
        ro: `Celulele de 0,11 km2, cele mai locuite întâi: locuitori (estimat), înălțimea terenului și înălțimea desenată a prismei${t ? '' : ' (tabla nu e pornită)'}.`,
        en: `Cells of 0.11 km2, most residents first: residents (estimated), the terrain's height and the prism's drawn height${t ? '' : ' (the board is off)'}.`,
      },
      columns: [
        { key: 'id', label: { ro: 'Celula H3', en: 'H3 cell' } },
        { key: 'pop', label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, format: 'number' },
        { key: 'elev_m', label: { ro: 'Teren, media (m)', en: 'Terrain, mean (m)' }, format: 'm' },
        { key: 'height_m', label: { ro: 'Prisma desenată (m)', en: 'Prism as drawn (m)' }, format: 'm' },
      ],
      rows: [...list].sort((a, b) => Number(b.pop ?? 0) - Number(a.pop ?? 0)).slice(0, 40),
    };
  },
  stats: (): Stat[] => {
    const t = boardTable(), list = t ? t.rows.en : [];
    const people = list.reduce((a, r) => a + Number(r.pop ?? 0), 0);
    return [
      { label: { ro: 'Celule', en: 'Cells' }, value: list.length || null },
      { label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, value: list.length ? Math.round(people) : null },
      { label: { ro: 'Celule fără locuitori', en: 'Cells without residents' }, value: list.length ? list.filter((r) => !(Number(r.pop) > 0)).length : null },
    ];
  },
  story: (s, p, lang) => (lang === 'ro'
    ? `${p.name.ro}: aceleași ${s[0].value ?? '-'} de hexagoane eșantionează terenul, apoi numără ${s[1].value ?? '-'} de locuitori (estimat).`
    : `${p.name.en}: the same ${s[0].value ?? '-'} hexagons sample the ground, then count ${s[1].value ?? '-'} residents (estimated).`),
};

export default tablaHexStil;
