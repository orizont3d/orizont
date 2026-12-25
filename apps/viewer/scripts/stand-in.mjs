// Every layer of the place gets its credit (source, licence) as place.json names it; the stats and series are
// plausible values for the stories' placeholders, never the real figures. `node scripts/stand-in.mjs` writes
// data/<place>/manifest.json (git-ignored) so the dev server has a manifest to serve.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '../../..');
export const DAYS = ['01', '02', '03', '04', '05'];
export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function dayStories() {
  // Only the stories of places that have stand-in figures (the hand-made ones); the per-city stories (tools/story-templates)
  // are checked against each city's real manifest in src/core/city-templates.test.ts.
  return readdirSync(join(root, 'stories')).filter((f) => DAYS.some((d) => f.startsWith(`${d}-`)) && f.endsWith('.json')).sort()
    .map((f) => ({ file: f, story: readJson(join(root, 'stories', f)) })).filter((e) => e.story.place in STATS);
}

const years = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const cum = (vals) => vals.reduce((a, v) => (a.push((a.at(-1) ?? 0) + v), a), []);
const label = (ro, en) => ({ ro, en });

/** Stats by `layer.key`, by place. A placeholder with no entry here is reported by the checks as a broken key. */
const STATS = {
  'cluj-napoca': {
    'trees.with_species_pct': 0.1, 'trees-canopy.count': 38429, 'terrain.min_m': 300, 'terrain.max_m': 770,
    'growth.built_ha': 4210, 'growth.after_2000_pct': 38.4, 'growth.before_1975_pct': 42.8, 'growth.elev_before_1975_m': 360, 'growth.elev_after_2000_m': 405, 'growth.slope_before_1975_deg': 3.5, 'growth.slope_after_2000_deg': 5.7, 'growth.elev_rise_after_1975_m': 39, 'growth.slope_ratio_after_1975': 1.6, 'pois.count': 9210, 'knots.count': 27,
    'knots.centru_n': 911, 'knots.buna_ziua_n': 147, 'route.minutes_round5': 35, 'knots.centru_ha': 77.2, 'knots.centru_kinds': 8, 'knots.strada_horea_n': 214, 'knots.calea_floresti_n': 180, 'knots.calea_floresti_kinds': 7,
    'services.health_n': 412, 'services.schools_n': 203, 'services.culture_n': 96, 'services.far_health_n': 3, 'services.far_name': 'Becaș', 'services.far_health_walk_min': 31,
    'services.near_name': 'Zorilor', 'services.near_health_walk_min': 4, 'services.near_schools_walk_min': 6, 'services.near_culture_walk_min': 9,
    'reach.pct6': 41.6, 'desert.pct_over5': 23.4, 'desert.pct_over10': 4.8, 'uat-noon.earliest': '12:07', 'uat-noon.latest': '12:11', 'uat-noon.spread_min': 4,
    'transit.line_numbers': 62, 'transit.stops_count': 1240, 'viewshed.cetatuia_km2': 38.4,
    'viewshed.cetatuia_sf-mihail_ro': 'se vede', 'viewshed.cetatuia_sf-mihail_en': 'in sight', 'viewshed.cetatuia_west-city_ro': 'se vede', 'viewshed.cetatuia_west-city_en': 'in sight',
    'viewshed.cetatuia_floresti_ro': 'se vede în parte', 'viewshed.cetatuia_floresti_en': 'partly in sight',
    'viewshed.cetatuia_sunrise_late_min': 4.4, 'viewshed.cetatuia_sunset_early_min': 8.8, 'viewshed.cetatuia_daylight_lost_min': 13.2, 'isovist.unirii_ha_median': 3.1, 'viewshed.cetatuia_city_km2': 41.2, 'viewshed.cetatuia_sunrise_almanac': '07:10', 'viewshed.cetatuia_sunrise_hills': '07:16', 'viewshed.cetatuia_sunset_hills': '16:50', 'viewshed.cetatuia_sunset_almanac': '17:01', 'viewshed.cetatuia_city_pct': 23.6,
  },
  manhattan: {
    'trees.species_count': 30, 'trees.in_park': 18000, 'buildings.with_year_pct': 96.2, 'pois.count': 52000, 'knots.count': 120,
    'knots.flatiron_district_n': 170, 'knots.harlem_n': 213, 'reach.pct6': 91.7, 'transit.line_numbers': 224, 'transit.lines_crossing': 249, 'transit.stops_count': 3650, 'water.inside_km': 1.5,
    'segments.max_from': 'W 4 St-Wash Sq', 'segments.max_to': 'Broadway-Lafayette St', 'segments.max_tph': 77, 'segments.median_tph': 31,
    'viewshed.empire-state_km2': 88.4, 'viewshed.empire-state_liberty_ro': 'se vede', 'viewshed.empire-state_liberty_en': 'in sight',
    'viewshed.empire-state_great-lawn_ro': 'se vede', 'viewshed.empire-state_great-lawn_en': 'in sight',
    // The deck on the buildings and the terrain.
    'viewshed.esb_city_km2': 6.1, 'viewshed.esb_city_pct': 10.4, 'viewshed.esb_liberty_ro': 'se vede', 'viewshed.esb_liberty_en': 'in sight', 'viewshed.esb_great-lawn_ro': 'nu se vede', 'viewshed.esb_great-lawn_en': 'hidden',
  },
};
const COUNTS = { 'cluj-napoca': { trees: 5881, buildings: 61000, pois: 9210, knots: 27, transit: 1240 }, manhattan: { trees: 202000, buildings: 1080000, pois: 52000, knots: 120, transit: 3650 } };

function seriesOf(place) {
  const decades = years(1, 13).map((i) => 1800 + i * 10);
  const stock = years(2010, 2026);
  const dir = years(0, 17).map((i) => String(i * 10)); // the bins of 10 degrees from north, folded to 0-180
  const rose = { id: 'street_rose', kind: 'categories', form: 'rose', unit: 'km', label: label('Orientarea strazilor (km pe directie)', 'Street orientation (km by bearing)'), x: dir, values: dir.map((_, i) => 40 + ((i * 37) % 90) / 1), note: label('strazile cu nume din OSM, pe segmente', 'named OSM streets, by segment') };
  const epochs = [1975, 1990, 2000, 2015, 2020];
  const units = ['Mănăștur', 'Gheorgheni', 'Mărăști', 'Grigorescu', 'Zorilor'].map((name, i) => ({ name, values: cum([200 - i * 20, 120, 90 + i * 10, 80, 40]) }));
  const pct = 41.6;
  const grid = { id: 'pct6_grid', kind: 'categories', form: 'grid', unit: '%', label: label('Din 100 de locuitori, cati ajung la 6 din 8 tipuri de servicii in 10 minute (estimat)', 'Of 100 residents, how many reach 6 of 8 kinds of service within 10 minutes (estimated)'), x: ['6+ / 8', '< 6 / 8'], values: [Math.round(pct), 100 - Math.round(pct)] };
  return place === 'cluj-napoca' ? {
    // The section the app computes from the belvedere (core/sight-profile.ts), a stand-in shape.
    sight: [{ id: 'west-city', kind: 'profile', form: 'profile', unit: 'm', label: label('Pamant gol de pe belvedere la West City Tower, si linia privirii', 'Bare ground from the belvedere to West City Tower, and the line of sight'), label2: label('linia privirii', 'the line of sight'), x: years(0, 11).map((i) => i * 0.3), values: years(0, 11).map((i) => 380 - i * 3), values2: years(0, 11).map((i) => 384 + i * 2) }],
    trees: [{ id: 'mapped_by_year', kind: 'years', label: label('Copaci cartati, la 1 ianuarie', 'Trees mapped, on 1 January'), unit: null, x: stock, values: cum(stock.map((_, i) => 300 + i * 25)) }],
    'street-axes': [rose],
    growth: [{ id: 'built_by_unit', kind: 'years', form: 'multiples', label: label('Suprafata construita pe cartiere, cumulat', 'Built-up area by neighbourhood, cumulative'), unit: 'ha', x: epochs, values: cum([400, 300, 250, 200, 120]), units, max: 800 },
      { id: 'built_ha_by_epoch', kind: 'years', label: label('Suprafata construita, cumulat', 'Built-up area, cumulative'), unit: 'ha', x: epochs, values: cum([1800, 900, 700, 500, 310]) },
      // The race of the neighbourhoods (pipeline/sources/growth_ghsl.py unit_race).
      { id: 'built_ha_by_unit', kind: 'race', label: label('Suprafata construita pe cartiere, cumulat', 'Built-up area by neighbourhood, cumulative'), unit: 'ha', x: epochs, values: cum([900, 300, 250, 200, 150]), units: [['Centru', [270, 280, 285, 290, 300]], ['Mănăștur', [240, 280, 320, 360, 400]], ['Gheorgheni', [200, 230, 260, 280, 290]], ['Mărăști', [190, 210, 230, 250, 260]], ['Grigorescu', [150, 180, 220, 260, 280]], ['Gruia', [220, 240, 260, 280, 300]], ['Borhanci', [75, 100, 140, 210, 290]]].map(([name, values], i) => ({ id: `u${i}`, name, values })) }],
    reach: [grid],
    transit: [{ id: 'route_100_profile', kind: 'profile', form: 'profile', unit: 'm', label: label('Altitudinea de-a lungul liniei 100, Cluj-Napoca', 'Height along line 100, Cluj-Napoca'), x: years(0, 112).map((i) => Math.round(i * 5) / 100), values: years(0, 112).map((i) => 337 - Math.round(i / 8)), min: 304, max: 769 }],
  } : {
    trees: [
      { id: 'species_known', kind: 'categories', form: 'treemap', unit: null, label: label('Copaci cu specia cunoscuta', 'Trees with a known species'), x: ['known', 'unknown'], values: [190000, 12000] },
      { id: 'species_top', kind: 'categories', unit: null, label: label('Cele mai frecvente specii', 'The most frequent species'), x: ['Gleditsia triacanthos', 'Platanus x acerifolia', 'Pyrus calleryana', 'Quercus palustris'], values: [31000, 25000, 18000, 12000] },
    ],
    'street-axes': [rose],
    departures: [{ id: 'departures_by_hour', kind: 'hours', form: 'radial', unit: null, label: label('Plecari pe ora, intr-o zi lucratoare (orarul)', 'Departures per hour on a weekday (the timetable)'), x: years(0, 23), values: [310, 140, 120, 130, 160, 420, 1380, 2210, 2480, 2190, 1760, 1700, 1690, 1700, 1760, 1900, 2150, 2400, 2280, 1830, 1490, 1220, 960, 560] }],
    buildings: [{ id: 'buildings_by_decade', kind: 'years', label: label('Cladiri pe decenii de constructie', 'Buildings by decade of construction'), unit: null, x: decades, values: decades.map((_, i) => 1000 + i * 700) }],
    reach: [grid],
  };
}

export function standInManifest(placeId) {
  const place = readJson(join(root, 'places', placeId, 'place.json'));
  const stats = STATS[placeId] ?? {};
  const series = seriesOf(placeId);
  const out = {};
  for (const [id, src] of Object.entries(place.sources ?? {})) {
    const c = src.credit ? place.credits[src.credit] : undefined;
    out[id] = { source: c?.text ?? id, url: c?.url ?? '', license: c?.license ?? 'unknown', extracted: '2026-10-20T09:00:00Z', count: COUNTS[placeId]?.[id] ?? 100, stats: {}, files: {}, ...(series[id] ? { series: series[id] } : {}) };
  }
  for (const [k, v] of Object.entries(stats)) {
    const [layer, ...rest] = k.split('.');
    // A layer the place.json does not list as a source (the manifest holds it all the same: desert, terrain...).
    out[layer] ??= { source: layer, url: '', license: 'unknown', extracted: '2026-10-20T09:00:00Z', count: 1, stats: {}, files: {} };
    out[layer].stats[rest.join('.')] = v;
  }
  for (const [layer, list] of Object.entries(series)) if (!out[layer]) out[layer] = { source: layer, url: '', license: 'unknown', extracted: '2026-10-20T09:00:00Z', count: 1, stats: {}, files: {}, series: list };
  return out;
}

/** Writes the stand-in manifests where the dev server serves data/ from, for the run; returns the cleanup (it leaves a real
 *  data/ alone). */
export function writeStandIn() {
  const made = [];
  for (const id of ['cluj-napoca', 'manhattan']) {
    const file = join(root, 'data', id, 'manifest.json');
    if (existsSync(file)) continue;
    mkdirSync(join(root, 'data', id), { recursive: true });
    writeFileSync(file, JSON.stringify(standInManifest(id)));
    made.push(join(root, 'data', id));
  }
  return () => { for (const d of made) rmSync(d, { recursive: true, force: true }); try { rmSync(join(root, 'data'), { recursive: false }); } catch { /* not empty or gone */ } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const id of ['cluj-napoca', 'manhattan']) {
    const dir = join(root, 'data', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(standInManifest(id), null, 2)}\n`);
    console.log(`stand-in manifest: data/${id}/manifest.json`);
  }
}
