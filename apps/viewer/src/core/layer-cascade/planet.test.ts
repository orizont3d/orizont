// The planet cascade of a point with no place of its own, its labels and states, and the registry's completeness: a
// planet layer without a label, a licence, a citation or a tier FAILS here.
import { describe, expect, it } from 'vitest';
import { GLOBAL_REGISTRY, resolveLayer, TREAPTA_LABEL, treaptaLook, type PlanetEntry, type Registry } from './resolve';
import { heightLines, PLANET_KINDS, PLANET_LABEL, planetBase, planetCredits, planetEntryProblems, planetLine, planetLook, planetRows, planetUrl, pendingLine, resolutionText, resolvePlanet, resolvePlanetLayer } from './planet';
import { planetCreditKey, planetSources } from './planet-sources';

const clone = (): Registry => structuredClone(GLOBAL_REGISTRY);
/** The registry with every planet set served (what the launch looks like once the files are on the data host). */
const served = (): Registry => { const r = clone(); for (const v of Object.values(r.layers)) for (const e of v.planet ?? []) { e.served = true; delete e.verify; } return r; };
/** The registry as it was before the planet rasters were on the host: land cover and built-up age not served. */
const TODAY = (): Registry => { const r = structuredClone(GLOBAL_REGISTRY); for (const k of ['landcover', 'growth']) for (const e of r.layers[k].planet ?? []) e.served = false; return r; };
const all = Object.entries(GLOBAL_REGISTRY.layers).flatMap(([layer, v]) => (v.planet ?? []).map((e) => ({ layer, e })));

describe('the registry: every planet layer is complete (the test that fails on a bare layer)', () => {
  it('there are planet entries, and each has a label, a licence, a citation, a tier, a kind, a url and both resolutions', () => {
    expect(all.length).toBeGreaterThanOrEqual(8);
    for (const { layer, e } of all) expect(planetEntryProblems(e), `${layer} / ${e.set}`).toEqual([]);
  });
  it('each of label, licence, citation and tier is really checked: take one away and the entry fails', () => {
    const good = GLOBAL_REGISTRY.layers.landcover.planet![0];
    expect(planetEntryProblems(good)).toEqual([]);
    for (const [field, word] of [['label', 'label'], ['license', 'licence'], ['citation', 'citation'], ['tier', 'tier']] as const) {
      const without: Partial<PlanetEntry> = { ...good }; delete without[field];
      expect(planetEntryProblems(without), field).toContain(word);
      expect(planetEntryProblems({ ...good, [field]: '  ' } as unknown as PlanetEntry), `${field} blank`).toContain(word);
    }
    expect(planetEntryProblems({ ...good, tier: 'E' as never })).toContain('tier');
    expect(planetEntryProblems({ ...good, label: 'global' })).toContain('label does not match the resolutions');
    expect(planetEntryProblems({ ...good, label: 'modeled-reduced' })).toContain('label does not match the step');
    expect(planetEntryProblems({ ...good, kind: 'raster-xyz' })).toContain('url does not fit the kind');
    expect(planetEntryProblems({ ...good, served: true, verify: 'read the licence again' })).toContain('served while something is still to verify');
  });
  it('every layer with a planet entry has a title in both languages, and every layer of the registry resolves', () => {
    for (const [k, v] of Object.entries(GLOBAL_REGISTRY.layers)) {
      expect(v.title?.en, k).toBeTruthy();
      expect(v.title?.ro, k).toBeTruthy();
    }
    expect(resolvePlanet().map((r) => r.layer)).toEqual(Object.keys(GLOBAL_REGISTRY.layers));
  });
  it('the planet files are config: relative urls under the data host, <base>_global/<set>/planet.pmtiles', () => {
    expect(planetBase()).toBe('https://data.maptheclouds.com/v1/');
    for (const { layer, e } of all) {
      if (/^https:/.test(e.url)) continue;
      expect(e.url, layer).toBe(`_global/${e.set}/planet.pmtiles`);
      expect(planetUrl(e), layer).toBe(`https://data.maptheclouds.com/v1/_global/${e.set}/planet.pmtiles`);
    }
    expect(planetUrl(GLOBAL_REGISTRY.layers.growth.planet![0], { planetBase: 'https://data.example.invalid/v9' })).toBe('https://data.example.invalid/v9/_global/ghsl-age/planet.pmtiles');
  });
  it('the base comes from the build (VITE_GLOBAL_BASE): a staging build reads staging, an unset or blank one reads the registry (production)', () => {
    const e = GLOBAL_REGISTRY.layers.landcover.planet![0];
    const staging = { VITE_GLOBAL_BASE: 'https://staging.example.invalid/v1' };
    expect(planetBase(GLOBAL_REGISTRY, undefined, staging)).toBe('https://staging.example.invalid/v1/');
    expect(planetUrl(e, {}, staging)).toBe('https://staging.example.invalid/v1/_global/esa-worldcover/planet.pmtiles');
    expect(planetBase(GLOBAL_REGISTRY, undefined, {})).toBe('https://data.maptheclouds.com/v1/');
    expect(planetBase(GLOBAL_REGISTRY, undefined, { VITE_GLOBAL_BASE: '  ' })).toBe('https://data.maptheclouds.com/v1/');
    // an explicit base (a test, a tool) wins over the build's
    expect(planetBase(GLOBAL_REGISTRY, 'https://x.example.invalid/v2', staging)).toBe('https://x.example.invalid/v2/');
    // no staging url may be written into the registry: the production default stays the only host in the file
    expect(JSON.stringify(GLOBAL_REGISTRY)).not.toContain('staging-data');
  });
  it('a set cut per place and its planet set keep the same citation, licence and tier', () => {
    for (const k of ['landcover', 'growth', 'terrain']) {
      const g = GLOBAL_REGISTRY.layers[k].global!, p = GLOBAL_REGISTRY.layers[k].planet![0];
      expect(p.citation, k).toBe(g.citation);
      expect(p.license, k).toBe(g.license);
      expect(p.tier, k).toBe(g.tier);
      expect(p.credit, k).toBe(g.credit);
    }
  });
  it('the building height order: OpenStreetMap, Urban Atlas, 3D-GloBFP, then the unknown height of 9 m, each step sourced', () => {
    const h = GLOBAL_REGISTRY.layers.buildings.planet![0].heights!;
    expect(h.map((s) => s.id)).toEqual(['osm', 'urban-atlas-bbh', '3d-globfp', 'unknown']);
    expect(h[3].meters).toBe(9);
    const lines = heightLines(h, 'en');
    expect(lines[0]).toBe('1. OpenStreetMap height and levels tags (ODbL 1.0, tier A): mapped height (OpenStreetMap tags)');
    expect(lines[3]).toBe('4. height unknown: drawn at 9 m, not a measured value');
    expect(heightLines(undefined, 'en')).toEqual([]);
  });
});

describe('the planet cascade today', () => {
  it('the base map layers and the terrain are shown; no per-place cut and no entry without a citation is ever used', () => {
    const now = Object.fromEntries(resolvePlanet().map((r) => [r.layer, r]));
    for (const k of ['buildings', 'streets', 'pois']) expect(now[k], k).toMatchObject({ source: 'planet', via: 'basemap', label: 'global', reduced: false, tier: 'A', license: 'ODbL 1.0', maxzoom: 14 });
    expect(now.terrain).toMatchObject({ source: 'planet', kind: 'raster-dem', via: 'source', maxzoom: 15 });
    for (const r of Object.values(now)) if (r.source === 'planet') { expect(r.citation, r.layer).toBeTruthy(); expect(r.url, r.layer).not.toContain('{place}'); }
  });
  it('buildings show the base map and NAME Overture as not served yet', () => {
    const r = resolvePlanetLayer('buildings');
    expect(r).toMatchObject({ source: 'planet', set: 'openfreemap' });
    expect(pendingLine(r, 'en')).toBe('Not served yet: Overture Maps buildings (ODbL-1.0 (footprints and tags from OpenStreetMap); CDLA Permissive 2.0 (footprints detected from imagery))');
    expect(pendingLine(r, 'ro')).toMatch(/^Încă neservit: Overture Maps buildings/);
    expect(pendingLine(resolvePlanetLayer('streets'), 'en')).toBeNull();
  });
  it('a planet set that is not on the host yet is missing and says so, never drawn', () => {
    for (const k of ['landcover', 'growth', 'admin-boundary']) {
      const r = resolvePlanetLayer(k, { registry: TODAY() });
      expect(r, k).toMatchObject({ source: 'unavailable', why: 'planet-not-served', url: null, treapta: null });
    }
    // as shipped land cover and built-up age are served from the data host; the boundaries are not
    expect(resolvePlanetLayer('landcover')).toMatchObject({ source: 'planet', kind: 'pmtiles-raster', url: 'https://data.maptheclouds.com/v1/_global/esa-worldcover/planet.pmtiles' });
    expect(resolvePlanetLayer('growth')).toMatchObject({ source: 'planet', kind: 'pmtiles-raster', url: 'https://data.maptheclouds.com/v1/_global/ghsl-age/planet.pmtiles' });
    expect(resolvePlanetLayer('admin-boundary')).toMatchObject({ source: 'unavailable', why: 'planet-not-served' });
    expect(planetLine(resolvePlanetLayer('landcover', { registry: TODAY() }), 'en')).toBe('Data unavailable: the planet-wide layer is not served yet (ESA WorldCover 10 m, CC BY 4.0)');
    expect(planetLine(resolvePlanetLayer('landcover', { registry: TODAY() }), 'ro')).toBe('Date indisponibile: stratul pentru toată planeta nu e servit încă (ESA WorldCover 10 m, CC BY 4.0)');
  });
  it('the canopy is cut per place only: "not cut for this place yet"; transit has no global set', () => {
    for (const k of ['trees', 'trees-canopy']) {
      const r = resolvePlanetLayer(k);
      expect(r).toMatchObject({ source: 'unavailable', why: 'global-not-cut' });
      expect(planetLine(r, 'en')).toBe('Data unavailable: the global layer is not cut for this place yet (Meta / WRI canopy height 1 m, CC BY 4.0)');
    }
    expect(resolvePlanetLayer('transit')).toMatchObject({ source: 'unavailable', why: 'no-global' });
    expect(planetLine(resolvePlanetLayer('transit'), 'en')).toBe('Data unavailable: no global set of transit lines exists (GTFS feeds are per operator)');
    expect(resolvePlanetLayer('noise')).toMatchObject({ source: 'unavailable', why: 'no-global' });
  });
});

describe('the planet cascade once the sets are served', () => {
  const reg = served();
  it('land cover: global, shown at reduced resolution, both resolutions said', () => {
    const r = resolvePlanetLayer('landcover', { registry: reg });
    expect(r).toMatchObject({ source: 'planet', kind: 'pmtiles-raster', label: 'global-reduced', reduced: true, maxzoom: 10, url: 'https://data.maptheclouds.com/v1/_global/esa-worldcover/planet.pmtiles', pending: null });
    expect(planetLine(r, 'en')).toBe('Global, shown at reduced resolution: ESA WorldCover 10 m (CC BY 4.0, tier A); source 10 m, shown at about 150 m at the equator');
    expect(planetLine(r, 'ro')).toBe('Global, afișat la rezoluție redusă: ESA WorldCover 10 m (CC BY 4.0, nivel A); sursa 10 m, afișat la aproximativ 150 m la ecuator');
  });
  it('growth: global raster, shown coarser than its 100 m cells; buildings: Overture first, with its height order', () => {
    const g = resolvePlanetLayer('growth', { registry: reg });
    expect(g).toMatchObject({ source: 'planet', kind: 'pmtiles-raster', label: 'global-reduced', reduced: true, maxzoom: 10 });
    expect(g).not.toHaveProperty('sourceLayer');
    expect(planetLine(g, 'en')).toBe('Global, shown at reduced resolution: GHSL built-up age (JRC, GHS-AGE R2025A) (CC BY 4.0, tier A); source 100 m, shown at about 150 m at the equator');
    const b = resolvePlanetLayer('buildings', { registry: reg });
    expect(b).toMatchObject({ source: 'planet', set: 'overture-buildings', via: 'source', pending: null });
    if (b.source === 'planet') expect(b.heights?.map((h) => h.id)).toEqual(['osm', 'urban-atlas-bbh', 'unknown']);   // 3D-GloBFP: licence switch off
    expect(resolvePlanetLayer('admin-boundary', { registry: reg })).toMatchObject({ source: 'planet', set: 'osm-admin' });
  });
  it('the kind is pluggable: land cover as raster tiles by z / x / y (a WMTS) is one registry entry', () => {
    const r2 = served();
    Object.assign(r2.layers.landcover.planet![0], { kind: 'raster-xyz', url: 'https://tiles.example.invalid/wmts/worldcover/{z}/{y}/{x}.png', maxzoom: 13, resolution: { source: { en: '10 m', ro: '10 m' }, sourceM: 10, shownM: 19 } });
    expect(planetEntryProblems(r2.layers.landcover.planet![0])).toEqual([]);
    const r = resolvePlanetLayer('landcover', { registry: r2, planetBase: 'https://ignored.example.invalid/' });
    expect(r).toMatchObject({ source: 'planet', kind: 'raster-xyz', url: 'https://tiles.example.invalid/wmts/worldcover/{z}/{y}/{x}.png', reduced: true });
    expect(planetSources([r]).sources.landcover).toMatchObject({ kind: 'raster', maxzoom: 13 });
    expect(Object.keys(PLANET_KINDS).sort()).toEqual(['basemap', 'h3-pmtiles', 'pmtiles', 'pmtiles-raster', 'raster-dem', 'raster-xyz']);
  });
  it('a set that names its coverage says "no data here" outside it, and falls to the next entry when there is one', () => {
    const r2 = served();
    r2.layers.landcover.planet![0].bounds = [-180, -60, 180, 84];
    expect(resolvePlanetLayer('landcover', { registry: r2, at: { lat: 46.77, lon: 23.59 } }).source).toBe('planet');
    const out = resolvePlanetLayer('landcover', { registry: r2, at: { lat: -75, lon: 0 } });
    expect(out).toMatchObject({ source: 'unavailable', why: 'outside-coverage' });
    expect(planetLine(out, 'en')).toBe('No data here: this point is outside the coverage of the set (ESA WorldCover 10 m, CC BY 4.0)');
    r2.layers.buildings.planet![0].bounds = [-10, 35, 40, 70];
    expect(resolvePlanetLayer('buildings', { registry: r2, at: { lat: -33.9, lon: 151.2 } })).toMatchObject({ source: 'planet', set: 'openfreemap' });
  });
  it('the base map goes through its mirror when one is configured, the files do not', () => {
    expect(resolvePlanetLayer('streets', { registry: reg, planetUrl: 'https://mirror.example.invalid/planet' }).url).toBe('https://mirror.example.invalid/planet');
    expect(resolvePlanetLayer('growth', { registry: reg, planetUrl: 'https://mirror.example.invalid/planet' }).url).toBe('https://data.maptheclouds.com/v1/_global/ghsl-age/planet.pmtiles');
  });
});

describe('M6: labels, states, look and credits', () => {
  const reg = served();
  it('the labels are the step words plus "shown at reduced resolution"', () => {
    expect(PLANET_LABEL.global).toBe(TREAPTA_LABEL.global);
    expect(PLANET_LABEL.modeled).toBe(TREAPTA_LABEL.modeled);
    expect(PLANET_LABEL['global-reduced']).toEqual({ en: 'Global, shown at reduced resolution', ro: 'Global, afișat la rezoluție redusă' });
    expect(PLANET_LABEL['modeled-reduced']).toEqual({ en: 'Global, modeled, shown at reduced resolution', ro: 'Global, modelat, afișat la rezoluție redusă' });
    expect(resolutionText({ source: { en: '10 m', ro: '10 m' }, sourceM: 10, shownM: 10 }, 'en')).toBe('source: 10 m');
  });
  it('the look is the step look (existing certainty tokens); a missing layer has the neutral look and is not drawn', () => {
    expect(planetLook(resolvePlanetLayer('landcover', { registry: reg }))).toEqual(treaptaLook('global'));
    expect(planetLook(resolvePlanetLayer('transit'))).toEqual(treaptaLook(null));
  });
  it('the rows: every layer, its state as a word, the reason and the source looked for when missing', () => {
    const rows = planetRows(resolvePlanet({ registry: TODAY() }), 'en', TODAY());
    expect(rows.map((r) => r.layer)).toEqual(Object.keys(GLOBAL_REGISTRY.layers));
    const by = Object.fromEntries(rows.map((r) => [r.layer, r]));
    expect(by.streets).toMatchObject({ title: 'Streets', state: 'shown', tag: 'Global', license: 'ODbL 1.0', tier: 'A', why: null });
    expect(by.landcover).toMatchObject({ title: 'Land cover', state: 'missing', tag: 'Missing', citation: null, looked: 'ESA WorldCover 10 m (CC BY 4.0)' });
    expect(by.landcover.why).toContain('not served yet');
    expect(by.transit).toMatchObject({ state: 'missing', looked: null });
    expect(by.buildings.pending).toMatch(/^Not served yet: Overture/);
    for (const r of rows) { expect(r.line, r.layer).toBeTruthy(); expect(r.tag, r.layer).toBeTruthy(); if (r.state !== 'missing') { expect(r.citation, r.layer).toBeTruthy(); expect(r.license, r.layer).toBeTruthy(); expect(r.tier, r.layer).toBeTruthy(); } }
    const later = Object.fromEntries(planetRows(resolvePlanet({ registry: reg }), 'ro', reg).map((r) => [r.layer, r]));
    expect(later.landcover).toMatchObject({ title: 'Acoperirea terenului', state: 'reduced', tag: 'Global, afișat la rezoluție redusă' });
    expect(later.buildings.heights).toHaveLength(3);   // without 3D-GloBFP while its licence switch is off
    expect(later.buildings.heights.join(' ')).not.toMatch(/GloBFP/);
  });
  it('the credits: one row per citation, the exact text, with the label said', () => {
    const credits = planetCredits(resolvePlanet({ registry: reg }), 'en');
    const texts = credits.map((c) => c.source);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts).toContain(`${GLOBAL_REGISTRY.layers.landcover.global!.citation} (Global, shown at reduced resolution)`);
    expect(texts.filter((t) => t.startsWith('OpenFreeMap'))).toHaveLength(1);
    for (const c of credits) { expect(c.license).toBeTruthy(); expect(['A', 'B', 'C', 'D']).toContain(c.tier); }
  });
  it('the sources of a bare point: only what a module draws from a file, each with its step, resolutions and citation', () => {
    const { sources, credits } = planetSources(resolvePlanet({ registry: reg }));
    expect(Object.keys(sources).sort()).toEqual(['admin-boundary', 'buildings', 'buildings-overture', 'growth', 'landcover', 'terrain']);
    expect(sources.landcover).toEqual({ kind: 'pmtiles-raster', url: 'https://data.maptheclouds.com/v1/_global/esa-worldcover/planet.pmtiles', credit: 'planet:esa-worldcover', maxzoom: 10, tileSize: 256,
      cascade: { treapta: 'global', name: 'ESA WorldCover 10 m', license: 'CC BY 4.0', tier: 'A', citation: GLOBAL_REGISTRY.layers.landcover.global!.citation, layer: 'landcover', reduced: true, sourceM: 10, shownM: 150 } });
    for (const s of Object.values(sources)) expect(credits[s.credit!], s.credit).toBeTruthy();
    expect(credits[planetCreditKey({ credit: 'openfreemap' })].text).toContain('OpenStreetMap');
    const today = planetSources(resolvePlanet({ registry: TODAY() }));
    expect(Object.keys(today.sources)).toEqual(['terrain']);
    expect(Object.keys(planetSources(resolvePlanet()).sources)).toEqual(['terrain', 'landcover', 'growth']);
  });
});

describe('the per-place cascade does not read the planet entries', () => {
  it('a place without data resolves exactly as before, whatever the planet entries say', () => {
    const p = { id: 'botosani', sources: {} };
    const bare = clone(); for (const v of Object.values(bare.layers)) { delete v.planet; delete v.title; } delete bare.planetBase;
    for (const k of Object.keys(bare.layers)) {
      for (const opts of [{}, { local: true }, { globalBase: 'https://data.example.invalid/v1/' }])
        expect(resolveLayer(p, k, null, { ...opts, registry: served() }), k).toEqual(resolveLayer(p, k, null, { ...opts, registry: bare }));
    }
  });
});
