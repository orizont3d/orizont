// Who lives within a 10-minute WALK of a park, on H3 cells of three sizes (the MAUP). Colour = the class of the cell's
// residents served (the pipeline's cuts, core/park-access.ts), height = residents per km2, the same scale at every
// size, so only the cell size changes between the three views. The people are a model (GHS-POP).
import type { OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';
import { BINS, CLASS_COLORS, HEIGHT_FULL_DENSITY, HEIGHT_FULL_M, legendItems, type ParkCell, type Res } from '@orizont3d/viewer/core/park-access.ts';

const SIZE: Record<Res, { ro: string; en: string }> = {
  9: { ro: 'celule de 0,11 km2', en: 'cells of 0.11 km2' },
  8: { ro: 'celule de 0,74 km2', en: 'cells of 0.74 km2' },
  7: { ro: 'celule de 5,2 km2', en: 'cells of 5.2 km2' },
};

/** One module per cell size (a story step picks modules, not variants): the same layer, the same colours and the same height
 *  scale, only the H3 resolution changes, so the three views differ by the cell size alone. They share a group: one is on at a time. */
export function parkAccess(res: Res): OdModule {
  const id = `acces-parc-${res}`;
  return {
  id,
  engine: 'g5-people',
  group: 'acces-parc',
  title: { ro: `Drumul pe jos până la un parc, ${SIZE[res].ro}`, en: `The walk to a park, ${SIZE[res].en}` },
  question: { ro: 'Câți locuitori ajung pe jos în 10 minute la un parc, și ce se schimbă când schimbăm mărimea hexagonului?', en: 'How many residents reach a park on foot in 10 minutes, and what changes when the hexagon changes size?' },
  appliesTo: ['oras'],
  requires: ['park-access'],
  credits: () => ['osm', 'ghsl-pop'],
  certainty: 'likely',
  simulation: {
    ro: ['Drumul pe jos e un model: rețeaua OSM pe unde se poate merge, 4,5 km/h, 4 pe poteci, 2 pe scări, fără pante și fără așteptat la treceri.', 'Un parc e atins la nodurile de lângă conturul lui (la cel mult 50 m); OSM nu spune dacă intrarea e deschisă sau drumul sigur.', 'Locuitorii sunt estimați (JRC GHS-POP 2025, celule de 100 m) și sunt același set la toate mărimile hexagonului: procentul servit nu se schimbă cu mărimea, se schimbă verdictul celulei.'],
    en: ['The walk is a model: the OSM network where people may walk, 4.5 km/h, 4 on paths, 2 on steps, no slopes and no waiting at crossings.', 'A park is reached at the network nodes next to its outline (within 50 m); OSM does not say whether an entrance is open or the way safe.', 'Residents are estimated (JRC GHS-POP 2025, 100 m cells) and are the same set at every hexagon size: the share served does not change with the size, the cell\'s verdict does.'],
  },
  limits: {
    ro: 'Locuitorii sunt un model care subestimează locurile cu creștere rapidă, ca Florești (în afara limitei orașului, deci nenumărat aici); în oraș modelul dă mai mulți oameni decât recensământul din 2021. Parcurile sunt cele cartate în OSM; pădurile (Hoia, Făget) sunt numărate separat. Nimic de aici nu măsoară cine merge unde.',
    en: 'Residents are a model that underestimates fast-growing places such as Floresti (outside the city line, so not counted here); in the city the model puts more people than the 2021 census counted. Parks are those mapped in OSM; the woods (Hoia, Faget) are counted apart. Nothing here measures who walks where.',
  },
  layers: () => [{
    id, type: 'fill-extrusion', source: 'park-access',
    filter: ['all', ['==', ['get', 'res'], res], ['>', ['get', 'pop'], 0]] as never,
    paint: {
      'fill-extrusion-height': ['interpolate', ['linear'], ['coalesce', ['get', 'density_km2'], 0], 0, 0, HEIGHT_FULL_DENSITY, HEIGHT_FULL_M] as never,
      'fill-extrusion-color': ['step', ['coalesce', ['get', 'walk_pct'], 0], CLASS_COLORS[0], BINS[0], CLASS_COLORS[1], BINS[1], CLASS_COLORS[2]] as never,
      'fill-extrusion-opacity': 0.88, 'fill-extrusion-vertical-gradient': true,
    },
  }],
  legend: () => legendItems(null, res, 'en').map((l, i) => ({ label: { ro: legendItems(null, res, 'ro')[i].label, en: l.label }, color: l.color })),
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as unknown as ParkCell;
      if (!byId.has(String(p.id))) byId.set(String(p.id), { id: String(p.id), res: p.res, pop: p.pop, walk_pct: p.walk_pct, line_pct: p.line_pct, mean_min: p.mean_min, density_km2: p.density_km2 });
    }
    return [...byId.values()];
  },
  listView: (rows) => ({
    caption: { ro: 'Cele mai dense celule din zona vizibilă: locuitori și câți ajung pe jos la un parc în 10 minute (estimat)', en: 'The densest cells in view: residents and how many reach a park on foot in 10 minutes (estimated)' },
    columns: [
      { key: 'id', label: { ro: 'Celula H3', en: 'H3 cell' } },
      { key: 'pop', label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, format: 'number' },
      { key: 'walk_pct', label: { ro: '% la 10 min pe jos', en: '% within 10 min on foot' }, format: 'number' },
      { key: 'line_pct', label: { ro: '% în cercul de 750 m', en: '% in the 750 m circle' }, format: 'number' },
      { key: 'density_km2', label: { ro: 'Locuitori pe km2', en: 'Residents per km2' }, format: 'number' },
    ],
    rows: [...rows].sort((a, b) => Number(b.density_km2 ?? 0) - Number(a.density_km2 ?? 0)).slice(0, 30),
  }),
  stats: (rows): Stat[] => {
    const people = rows.reduce((a, r) => a + Number(r.pop ?? 0), 0);
    const served = rows.reduce((a, r) => a + Number(r.pop ?? 0) * Number(r.walk_pct ?? 0) / 100, 0);
    return [
      { label: { ro: 'Celule în zonă', en: 'Cells in view' }, value: rows.length },
      { label: { ro: 'Locuitori în zonă (estimat)', en: 'Residents in view (estimated)' }, value: Math.round(people) },
      { label: { ro: 'Din ei, la 10 minute pe jos de un parc', en: 'Of them, within 10 minutes\' walk of a park' }, value: people > 0 ? Math.round(100 * served / people) : null, unit: '%' },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} celule în zona vizibilă, ${s[1].value} locuitori (estimat), ${s[2].value ?? '-'} % la 10 minute pe jos de un parc.`
    : `${p.name.en}: ${s[0].value} cells in view, ${s[1].value} residents (estimated), ${s[2].value ?? '-'}% within 10 minutes' walk of a park.`,
  };
}
