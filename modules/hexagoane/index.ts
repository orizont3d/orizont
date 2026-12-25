import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';
import { fxOf } from '../../apps/viewer/src/core/fx.ts';

// Roughly the busiest cell of a city centre, for the colour ramps and heights of the single-variable views.
const SCALE = { trees: 120, pois: 80, buildings: 150 };

const FIELDS = { trees: { ro: 'copaci', en: 'trees', color: '#d2fa23' }, pois: { ro: 'servicii', en: 'services', color: '#ffd166' }, buildings: { ro: 'cladiri', en: 'buildings', color: '#4fd1f0' } };

/** The cells' opacity by zoom: whole up to fadeFrom, down to fadeMin by fadeTo (a constant when the range is empty). */
export function hexOpacity(h: { opacity: number; fadeFrom: number; fadeTo: number; fadeMin: number }): number | unknown[] {
  return h.fadeTo > h.fadeFrom ? ['interpolate', ['linear'], ['zoom'], h.fadeFrom, h.opacity, h.fadeTo, Math.min(h.opacity, h.fadeMin)] : h.opacity;
}

const hexagoane: OdModule = {
  id: 'hexagoane',
  engine: 'g5-people',
  title: { ro: 'Orasul pe hexagoane', en: 'The city on hexagons' },
  question: { ro: 'Unde e orașul cel mai dens, în copaci, servicii și clădiri?', en: 'Where is the city densest, in trees, services and buildings?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['hex'],
  credits: (place) => [place.sources.hex?.credit ?? 'osm'],
  // Sub-views: what dominates (default), or one variable at a time (colour and height from that count alone).
  variants: [
    { id: 'dominant', label: { ro: 'Ce domina', en: 'What dominates' } },
    { id: 'trees', label: { ro: 'Copaci', en: 'Trees' } },
    { id: 'pois', label: { ro: 'Servicii', en: 'Services' } },
    { id: 'buildings', label: { ro: 'Cladiri', en: 'Buildings' } },
  ],
  layers: (t, variant = 'dominant') => {
    const one = variant in FIELDS ? (variant as keyof typeof FIELDS) : null;
    const color = one
      ? ['interpolate', ['linear'], ['get', one], 0, t.palette.bg, 4, t.mode === 'dark' ? '#2a3550' : '#d8d4cb', SCALE[one], FIELDS[one].color]
      : ['case',
        ['>=', ['get', 'trees'], ['max', ['get', 'pois'], ['get', 'buildings']]], FIELDS.trees.color,
        ['>=', ['get', 'pois'], ['get', 'buildings']], FIELDS.pois.color,
        FIELDS.buildings.color];
    return [{
      id: 'hexagoane', type: 'fill-extrusion', source: 'hex', 'source-layer': 'hex',
      paint: {
        // Height = everything counted (or the chosen variable); colour = what dominates (or how much of it).
        // A floor of 12 m so empty cells still show their sides: the edges are the shaded faces, not lines.
        'fill-extrusion-height': ['+', fxOf(t).hex.floor, ['*', (one ? 600 / SCALE[one] : 2.5) * fxOf(t).hex.heightScale, ['get', one ?? 'total']]] as never,
        'fill-extrusion-color': color as never,
        //  closer in, the aggregate fades and the trees, services and buildings show through.
        'fill-extrusion-opacity': hexOpacity(fxOf(t).hex) as never, 'fill-extrusion-vertical-gradient': fxOf(t).extrusion.verticalGradient,
      },
    }];
  },
  legend: (t, variant = 'dominant') => {
    const one = variant in FIELDS ? (variant as keyof typeof FIELDS) : null;
    // Numbers at the ramp's stops, the height's rule and its floor, and the scale said to be the same in every city
    // (course audit, G11 / V4 / V10): a cell is ~0.1 km2.
    if (one) return [
      { label: { ro: `0 ${FIELDS[one].ro} pe celula`, en: `0 ${FIELDS[one].en} per cell` }, color: t.palette.bg },
      { label: { ro: `4 ${FIELDS[one].ro}`, en: `4 ${FIELDS[one].en}` }, color: t.mode === 'dark' ? '#2a3550' : '#d8d4cb' },
      { label: { ro: `${SCALE[one]} ${FIELDS[one].ro} și peste (aceeași scară în toate orașele)`, en: `${SCALE[one]} ${FIELDS[one].en} and more (the same scale in every city)` }, color: FIELDS[one].color },
      { label: { ro: `înălțimea: ${SCALE[one]} = 600 m, peste o podea de ${fxOf(t).hex.floor} m (și celulele goale)`, en: `height: ${SCALE[one]} = 600 m, over a ${fxOf(t).hex.floor} m floor (empty cells too)` }, color: FIELDS[one].color },
    ];
    return [
      ...Object.values(FIELDS).map((f) => ({ label: { ro: `domina ${f.ro}`, en: `${f.en} dominate` }, color: f.color })),
      { label: { ro: `înălțimea: totalul celulei, 1 = 2,5 m, peste o podea de ${fxOf(t).hex.floor} m`, en: `height: the cell's total, 1 = 2.5 m, over a ${fxOf(t).hex.floor} m floor` }, color: t.palette.ink },
    ];
  },
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number>;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), trees: Number(p.trees), pois: Number(p.pois), buildings: Number(p.buildings), total: Number(p.total) });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => ({
    caption: { ro: 'Cele mai dense hexagoane din zona vizibila (~0,1 km2 fiecare)', en: 'The densest hexagons in view (~0.1 km2 each)' },
    columns: [
      { key: 'id', label: { ro: 'Celula H3', en: 'H3 cell' } },
      { key: 'buildings', label: { ro: lang === 'ro' ? 'Cladiri' : 'Buildings', en: 'Buildings' }, format: 'number' },
      { key: 'trees', label: { ro: 'Copaci', en: 'Trees' }, format: 'number' },
      { key: 'pois', label: { ro: 'Servicii', en: 'Services' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.total) - Number(a.total)).slice(0, 30),
  }),
  stats: (rows): Stat[] => [
    { label: { ro: 'Hexagoane in zona', en: 'Hexagons in view' }, value: rows.length },
    { label: { ro: 'Copaci / servicii / clădiri', en: 'Trees / services / buildings' }, value: `${rows.reduce((a, r) => a + Number(r.trees), 0)} / ${rows.reduce((a, r) => a + Number(r.pois), 0)} / ${rows.reduce((a, r) => a + Number(r.buildings), 0)}` },
  ],
  distribution: (rows, _t, lang) => (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).map((k) => ({
    label: `${lang === 'ro' ? 'domina' : 'dominated by'} ${FIELDS[k][lang]}`,
    value: rows.filter((r) => Number(r[k]) >= Math.max(...(Object.keys(FIELDS) as (keyof typeof FIELDS)[]).map((o) => Number(r[o])))).length,
    color: FIELDS[k].color,
  })).filter((d) => d.value > 0),
  story: (s, p, lang) => lang === 'ro' ? `${p.name.ro}: ${s[0].value} hexagoane în zona vizibilă; copaci / servicii / clădiri: ${s[1].value}.` : `${p.name.en}: ${s[0].value} hexagons in view; trees / services / buildings: ${s[1].value}.`,
};

export default hexagoane;
