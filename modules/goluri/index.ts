// How many of the eight kinds of service the residents of each hexagon (~0.1 km2) reach within a 10-minute walk
// (pipeline/sources/service_reach.py). One hue, lighter as more kinds are near; the opacity is the number of
// residents (value by alpha), so a cell where nobody lives stays clear instead of reading as a gap. A model: OSM
// places, the OSM walking network at 4.5 km/h, residents modelled on 100 m cells (GHS-POP 2025).
import type { OdModule, Row, Stat } from '../../apps/viewer/src/core/module.ts';

const N = 8;
// k = 0 .. 8 kinds within 10 minutes: one hue, from dim to bright (dark themes) or pale to deep (light themes).
const RAMP = { dark: ['#1d2b45', '#7fd6ff'], light: ['#dbe9f4', '#0b4f7a'] };
const color = (mode: 'dark' | 'light') => ['interpolate', ['linear'], ['coalesce', ['get', 'k'], 0], 0, RAMP[mode][0], N, RAMP[mode][1]];

const goluri: OdModule = {
  id: 'goluri',
  engine: 'g5-people',
  title: { ro: 'Serviciile la 10 minute pe jos', en: 'Services within a 10-minute walk' },
  question: { ro: 'Câte tipuri de servicii au oamenii la 10 minute de mers, și unde sunt golurile?', en: 'How many kinds of service do people have within a 10-minute walk, and where are the gaps?' },
  appliesTo: ['oras'],
  requires: ['reach'],
  credits: () => ['osm', 'ghsl-pop'],
  certainty: 'likely',
  simulation: {
    ro: ['Nu include pantele, programul de funcționare și trecerile reale de pietoni.', 'Serviciile sunt locurile cartate în OpenStreetMap (mai complet în centru decât la periferie), locuitorii sunt estimați pe celule de 100 m (GHSL 2025), mersul la 4,5 km/h pe rețeaua OSM.', 'O estimare, nu o harta oficiala de accesibilitate.'],
    en: ['It leaves out slopes, opening hours and the real crossings.', 'The services are the places mapped in OpenStreetMap (more complete in the center than at the edges), the residents are estimated on 100 m cells (GHSL 2025), walking at 4.5 km/h on the OSM network.', 'An estimate, not an official accessibility map.'],
  },
  limits: {
    ro: 'Un tip "ajuns" înseamnă cel puțin un loc cartat de acel tip la 10 minute, nu că e deschis, bun sau destul. Piețele sunt puține și rar aproape, de aceea 8 din 8 e mai rar decât 7 din 8.',
    en: 'A kind "reached" means at least one mapped place of that kind within 10 minutes, not that it is open, good or enough. Markets are few and seldom near, which is why 8 of 8 is rarer than 7 of 8.',
  },
  layers: (t) => [
    { id: 'goluri', type: 'fill', source: 'reach', filter: ['>', ['get', 'pop'], 0],
      paint: {
        'fill-color': color(t.mode) as never,
        'fill-opacity': ['interpolate', ['linear'], ['get', 'pop'], 0, 0, 40, 0.2, 400, 0.55, 2000, 0.85] as never,
        'fill-outline-color': 'rgba(0,0,0,0)',
      } },
  ],
  legend: (t) => [
    { label: { ro: '0 tipuri la 10 minute (un gol)', en: '0 kinds within 10 minutes (a gap)' }, color: RAMP[t.mode][0], kind: 'fill' },
    { label: { ro: 'toate cele 8 tipuri la 10 minute', en: 'all 8 kinds within 10 minutes' }, color: RAMP[t.mode][1], kind: 'fill' },
    { label: { ro: 'mai transparent = mai putini locuitori (estimat)', en: 'more transparent = fewer residents (estimated)' }, color: RAMP[t.mode][1], kind: 'point' },
  ],
  gradient: (t) => ({ colors: RAMP[t.mode], ticks: ['0', '4', '8 / 8'] }),
  rows: (features) => {
    const by = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, string | number | null>;
      const id = String(p.id);
      if (!by.has(id)) by.set(id, { id, k: p.k === null ? null : Number(p.k), pop: Number(p.pop ?? 0) });
    }
    return [...by.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Celulele din zona vizibilă: tipuri de servicii la 10 minute și locuitori (estimat)', en: 'Cells in view: kinds of service within 10 minutes and residents (estimated)' },
    columns: [
      { key: 'id', label: { ro: 'Celula H3', en: 'H3 cell' } },
      { key: 'k', label: { ro: 'Tipuri (din 8)', en: 'Kinds (of 8)' }, format: 'number' },
      { key: 'pop', label: { ro: 'Locuitori', en: 'Residents' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(a.k ?? 0) - Number(b.k ?? 0) || Number(b.pop) - Number(a.pop)),
  }),
  stats: (rows): Stat[] => {
    const pop = rows.reduce((a, r) => a + Number(r.pop || 0), 0);
    const mean = pop ? Math.round((rows.reduce((a, r) => a + Number(r.pop || 0) * Number(r.k ?? 0), 0) / pop) * 10) / 10 : null;
    const low = rows.filter((r) => Number(r.k ?? 0) <= 2).reduce((a, r) => a + Number(r.pop || 0), 0);
    return [
      { label: { ro: 'Locuitori in zona vizibila (estimat)', en: 'Residents in view (estimated)' }, value: Math.round(pop) },
      { label: { ro: 'Tipuri la 10 minute, in medie', en: 'Kinds within 10 minutes, on average' }, value: mean },
      { label: { ro: 'Locuitori cu cel mult 2 tipuri', en: 'Residents with 2 kinds at most' }, value: Math.round(low) },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: in zona vizibila, ${s[0].value} de locuitori (estimat) au in medie ${s[1].value} din 8 tipuri de servicii la 10 minute pe jos.`
    : `${p.name.en}: in view, ${s[0].value} residents (estimated) have on average ${s[1].value} of 8 kinds of service within a 10-minute walk.`,
};

export default goluri;
