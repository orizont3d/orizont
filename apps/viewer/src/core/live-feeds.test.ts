// F4: aircraft, fires, air, ships through the live-source contract: null = no data, read time, caps, LOD, the commercial
// filter, no keys, determinism with a fixed clock and a recorded snapshot.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIVE_SOURCES, liveSourcesFor, readLive, resetLiveReads, type LiveSource } from './live-source';
import { AIRCRAFT_CELL_IDS, FEED_CAPS, aircraftSource, airSource, firesSource, lodAircraft, lodFires, lodShips, pick, pm25Band, recordFeed, shipsSource, toAircraft, toAir, toFires, toShips } from './live-feeds';
import { GLOBE_LAYERS, attributionLines, layerRows, layersFor, recordGlobal, tableRows, type GlobeData, type GlobeLayerId } from './global-layers';
import { aircraftGeo, shapePixels } from '../map/global-layers-map';

const NOW = new Date('2026-11-18T12:34:56Z');
const VIEW = { bbox: [-180, -90, 180, 90] as [number, number, number, number] };
const PROXY = 'https://proxy.example';
beforeEach(() => resetLiveReads());

const answer = (body: unknown, ok = true) => async () => ({ ok, status: ok ? 200 : 502, json: async () => body });
const paths: string[] = [];
const spy = (body: unknown) => async (u: string) => { paths.push(u); return { ok: true, status: 200, json: async () => body }; };

describe('tiers and the commercial profile (F4)', () => {
  const tier = (id: string) => LIVE_SOURCES.find((s) => s.id === id)!.tier;
  it('holds A for fires and ships, B for aircraft and air until confirmed', () => {
    expect([tier('aircraft'), tier('fires'), tier('air'), tier('ships')]).toEqual(['B', 'A', 'B', 'A']);
  });
  it('keeps aircraft and air out of the commercial profile (sources, layers, rows, table, attribution), fires and ships stay', () => {
    const c = liveSourcesFor('commercial').map((s) => s.id);
    expect(c).not.toContain('aircraft'); expect(c).not.toContain('air');
    expect(c).toEqual(expect.arrayContaining(['fires', 'ships']));
    const ids = layersFor('commercial').map((l) => l.id);
    expect(ids).not.toContain('aircraft'); expect(ids).not.toContain('air');
    expect(ids).toEqual(expect.arrayContaining(['fires', 'ships']));
    const all = new Set(GLOBE_LAYERS.map((l) => l.id));
    expect(layerRows('commercial', all, false, {}, NOW, 'en').map((r) => r.id)).not.toEqual(expect.arrayContaining(['aircraft']));
    expect(attributionLines(all, 'commercial').join(' ')).not.toMatch(/adsb\.lol|Sensor\.Community/);
    expect(attributionLines(all, 'public').join(' ')).toMatch(/adsb\.lol/);
    const d = { ...empty(), aircraft: [{ lat: 1, lng: 1, track: 1, altFt: 1 }], air: [{ lat: 1.5, lng: 1.5, pm25: 9, n: 3 }] };
    expect(tableRows('commercial', all, d, 'en').some((r) => r.layer === 'aircraft' || r.layer === 'air')).toBe(false);
  });
  it('says kind, tier, licence and an attribution for each, and Finland / not official / not confirmed in the words', () => {
    for (const id of ['aircraft', 'fires', 'air', 'ships']) {
      const s = LIVE_SOURCES.find((x) => x.id === id)!;
      expect(s.kind).toBe('measured'); expect(s.credit.attribution).not.toBe(''); expect(s.credit.licence).not.toBe(''); expect(s.access).toBe('proxy');
    }
    expect(LIVE_SOURCES.find((s) => s.id === 'ships')!.credit.text).toMatch(/Finnish waters only/);
    expect(LIVE_SOURCES.find((s) => s.id === 'air')!.credit.text).toMatch(/not official/);
    expect(LIVE_SOURCES.find((s) => s.id === 'fires')!.credit.text).toMatch(/not confirmed fires/);
    expect(LIVE_SOURCES.find((s) => s.id === 'fires')!.credit.attribution).toMatch(/FIRMS/);
    expect(LIVE_SOURCES.find((s) => s.id === 'aircraft')!.credit.attribution).toBe('Contains information from adsb.lol, made available under the ODbL');
    expect(LIVE_SOURCES.find((s) => s.id === 'ships')!.credit.attribution).toMatch(/Fintraffic \/ digitraffic\.fi, license CC 4\.0 BY/);
  });
});

const empty = (): GlobeData => ({ quakes: [], sats: [], wind: [], aircraft: [], fires: [], air: [], ships: [], readAt: {}, clock: NOW, imageryDay: '2026-11-17' });

describe('null = no data, read time, no past', () => {
  const srcs: [string, (d: object) => LiveSource<unknown>, unknown][] = [
    ['aircraft', aircraftSource as never, { p: [[46.8, 23.6, 90, 30000]] }],
    ['fires', firesSource as never, { p: [[-12.6, 28.2, 21, 'h', '2026-11-18T11:30Z']] }],
    ['air', airSource as never, { p: [[46.5, 23.5, 12, 4]] }],
    ['ships', shipsSource as never, { p: [[60.1, 24.9, 42, 12.3]] }],
  ];
  for (const [id, make, body] of srcs) {
    it(`${id}: gives the snapshot with the read time, null without a proxy, on a failure, for a past moment`, async () => {
      const snap = await readLive(make({ proxy: PROXY, fetch: answer(body), now: () => NOW }) as LiveSource, VIEW, null, () => NOW);
      expect(snap?.readAt).toEqual(NOW); expect(snap?.items).toHaveLength(id === 'aircraft' ? AIRCRAFT_CELL_IDS.length : 1); expect(snap?.source).toBe(id);
      resetLiveReads();
      expect(await readLive(make({ proxy: '', fetch: answer(body) }) as LiveSource, VIEW, null, () => NOW)).toBeNull();
      resetLiveReads();
      expect(await readLive(make({ proxy: PROXY, fetch: answer({}, false) }) as LiveSource, VIEW, null, () => NOW)).toBeNull();
      resetLiveReads();
      expect(await readLive(make({ proxy: PROXY, fetch: async () => { throw new Error('offline'); } }) as LiveSource, VIEW, null, () => NOW)).toBeNull();
      resetLiveReads();
      expect(await readLive(make({ proxy: PROXY, fetch: answer(body) }) as LiveSource, VIEW, new Date('2026-11-10T00:00:00Z'), () => NOW)).toBeNull();
    });
  }
  it('does not call the network when no proxy is set (the default build): a layer without a proxy is "no data"', async () => {
    let called = 0;
    expect(await readLive(shipsSource({ proxy: '', fetch: async () => { called++; return { ok: true, status: 200, json: async () => ({}) }; } }) as LiveSource, VIEW, null, () => NOW)).toBeNull();
    expect(called).toBe(0);
  });
  it('respects the minimum refresh and never shows an older answer without its own time', async () => {
    const s = shipsSource({ proxy: PROXY, fetch: answer({ p: [[60, 25, 1, 1]] }), now: () => NOW });
    expect(s.refreshSeconds).toBe(60);
    const a = await readLive(s as LiveSource, VIEW, null, () => NOW);
    const b = await readLive(s as LiveSource, VIEW, null, () => new Date(NOW.getTime() + 30000));
    expect(b?.readAt).toEqual(a?.readAt);
    expect(aircraftSource().refreshSeconds).toBe(1200); expect(firesSource().refreshSeconds).toBe(900); expect(airSource().refreshSeconds).toBe(600);
  });
  it('aircraft: asks the six regions by id only, with no coordinates of ours and no key; null if none answers, a partial answer is an answer', async () => {
    paths.length = 0;
    const snap = await aircraftSource({ proxy: `${PROXY}/`, fetch: spy({ p: [[1, 2, 3, 4]] }), now: () => NOW }).read!(VIEW, null);
    expect(paths.sort()).toEqual([...AIRCRAFT_CELL_IDS].map((c) => `${PROXY}/live/aircraft?cell=${c}`).sort());
    expect(snap?.items).toHaveLength(6);
    let n = 0;
    const partial = await aircraftSource({ proxy: PROXY, fetch: async () => (n++ ? { ok: false, status: 502, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ p: [[1, 2, 3, 4]] }) }), now: () => NOW }).read!(VIEW, null);
    expect(partial?.items).toHaveLength(1);
    expect(await aircraftSource({ proxy: PROXY, fetch: answer({}, false) }).read!(VIEW, null)).toBeNull();
  });
  it('an answer that is not the proxy format gives no items, never a crash', async () => {
    expect((await shipsSource({ proxy: PROXY, fetch: answer({ unexpected: true }), now: () => NOW }).read!(VIEW, null))?.items).toEqual([]);
    expect(toShips('x')).toEqual([]); expect(toAircraft(null)).toEqual([]); expect(toFires({ p: 5 })).toEqual([]); expect(toAir({ p: [[1]] })).toEqual([]);
  });
});

describe('parsing leaves out what is not valid (null over wrong)', () => {
  it('drops impossible coordinates, unknown confidence, negative PM2.5; unknown numbers become null', () => {
    expect(toAircraft({ p: [[91, 0, 1, 1], [10, 20, null, 'x'], [10, 181, 1, 1]] })).toEqual([{ lat: 10, lng: 20, track: null, altFt: null }]);
    expect(toFires({ p: [[1, 2, null, 'h', '2026-11-18T10:00Z'], [1, 2, 3, 'x', 't'], [1, 2, 3, 'n', 5]] })).toEqual([{ lat: 1, lng: 2, frp: null, conf: 'h', time: '2026-11-18T10:00Z' }]);
    expect(toAir({ p: [[1, 2, -4, 3], [1, 2, 7, 3]] })).toEqual([{ lat: 1, lng: 2, pm25: 7, n: 3 }]);
    expect(toShips({ p: [[60, 25, null, null]] })).toEqual([{ lat: 60, lng: 25, cog: null, sog: null }]);
  });
});

describe('caps and level of detail', () => {
  const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
  it('never holds more than the cap, whatever the proxy sends', async () => {
    const big = { p: many(5000, (i) => [10 + (i % 50) / 10, 20 + Math.floor(i / 50) / 10, 90, 30000]) };
    const a = await aircraftSource({ proxy: PROXY, fetch: answer(big), now: () => NOW }).read!(VIEW, null);
    expect(a!.items.length).toBeLessThanOrEqual(FEED_CAPS.aircraft);
    expect((await shipsSource({ proxy: PROXY, fetch: answer(big), now: () => NOW }).read!(VIEW, null))!.items).toHaveLength(FEED_CAPS.ships);
    expect((await airSource({ proxy: PROXY, fetch: answer({ p: many(9000, () => [1, 2, 5, 3]) }), now: () => NOW }).read!(VIEW, null))!.items).toHaveLength(FEED_CAPS.air);
    expect((await firesSource({ proxy: PROXY, fetch: answer({ p: many(5000, () => [1, 2, 5, 'h', 't']) }), now: () => NOW }).read!(VIEW, null))!.items.length).toBeLessThanOrEqual(FEED_CAPS.fires);
  });
  it('shows fewer objects from afar, more as the view closes in, and the same picks every time', () => {
    const ac = many(900, (i) => ({ lat: i / 10, lng: 0, track: 0, altFt: 0 }));
    expect([lodAircraft(ac, 1).length, lodAircraft(ac, 4).length, lodAircraft(ac, 8).length]).toEqual([300, 600, 900]);
    expect(lodAircraft(ac, 1)).toEqual(lodAircraft(ac, 1));
    const sh = many(600, (i) => ({ lat: i / 10, lng: 0, cog: 0, sog: 0 }));
    expect([lodShips(sh, 2).length, lodShips(sh, 5).length, lodShips(sh, 9).length]).toEqual([200, 400, 600]);
    const fi = many(2000, (i) => ({ lat: i / 100, lng: 0, frp: 2000 - i, conf: 'h' as const, time: 't' }));
    expect(lodFires(fi, 1)).toHaveLength(800); expect(lodFires(fi, 1)[0].frp).toBe(2000); // the strongest stay
    expect(pick([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });
});

describe('the panel and the table (F4)', () => {
  const all = new Set<GlobeLayerId>(['aircraft', 'fires', 'air', 'ships']);
  it('each F4 layer is off by default, knows no past, and says so for a past moment', () => {
    for (const l of GLOBE_LAYERS.filter((x) => all.has(x.id))) { expect(l.defaultOn).toBe(false); expect(l.past).toBe('none'); }
    const rows = layerRows('public', all, true, {}, NOW, 'en');
    for (const r of rows.filter((x) => all.has(x.id))) expect(r.status).toBe('no-past');
  });
  it('a layer with no answer says "No data" and has a table row that says so (never old values)', () => {
    const rows = layerRows('public', all, false, {}, NOW, 'en').filter((r) => all.has(r.id));
    expect(rows.map((r) => r.status)).toEqual(['no-data', 'no-data', 'no-data', 'no-data']);
    const t = tableRows('public', all, empty(), 'en');
    expect(t).toHaveLength(4);
    for (const r of t) expect(r.value).toBe('No data');
  });
  it('writes the honest words: hotspot not fire, citizen sensors, Finland only, read time, no identifiers', () => {
    const d: GlobeData = { ...empty(), aircraft: [{ lat: 46.8, lng: 23.6, track: 143, altFt: 35100 }], fires: [{ lat: -12.6, lng: 28.2, frp: 21, conf: 'h', time: '2026-11-18T11:30Z' }],
      air: [{ lat: 46.5, lng: 23.5, pm25: 20, n: 3 }], ships: [{ lat: 60.1, lng: 24.9, cog: 42, sog: 12.3 }], readAt: { aircraft: NOW, fires: NOW, air: NOW, ships: NOW } };
    const t = tableRows('public', all, d, 'en');
    expect(t.find((r) => r.layer === 'fires')).toMatchObject({ what: 'Detected hotspot (not a confirmed fire)', value: 'FRP 21 MW, confidence high', time: '2026-11-18 11:30 UTC' });
    expect(t.find((r) => r.layer === 'air')).toMatchObject({ what: 'PM2.5, citizen sensors (not official)', value: '20.0 µg/m³, median of 3 sensors, above the WHO 24 h guideline (15)' });
    expect(t.find((r) => r.layer === 'ships')!.what).toBe('Vessel (AIS, Finland only)');
    expect(t.find((r) => r.layer === 'aircraft')).toMatchObject({ what: 'Aircraft', value: 'altitude 35100 ft, track 143°', time: '2026-11-18 12:34 UTC' });
    expect(JSON.stringify(t)).not.toMatch(/mmsi|hex|callsign|registration/i);
    expect(tableRows('public', all, d, 'ro').find((r) => r.layer === 'fires')!.what).toBe('Punct termic detectat (nu incendiu confirmat)');
    expect(pm25Band(10, 'en')).toMatch(/at or under/); expect(pm25Band(80, 'ro')).toMatch(/peste ținta/);
  });
  it('the table is capped per layer', () => {
    const d: GlobeData = { ...empty(), aircraft: Array.from({ length: 300 }, (_, i) => ({ lat: i / 10, lng: 0, track: 1, altFt: 1 })) };
    expect(tableRows('public', new Set<GlobeLayerId>(['aircraft']), d, 'en')).toHaveLength(10);
  });
});

describe('a recorded snapshot plays the same, calling nothing', () => {
  it('records the objects and the read times, and the same fixture gives the same table twice', () => {
    const d: GlobeData = { ...empty(), ships: [{ lat: 60.1, lng: 24.9, cog: 42, sog: 12.3 }], fires: [{ lat: 1, lng: 2, frp: 3, conf: 'n', time: '2026-11-18T10:00Z' }], readAt: { ships: NOW, fires: null } };
    const fx = recordGlobal(d, null);
    expect(fx.ships).toEqual(d.ships); expect(fx.readAt).toEqual({ ships: NOW.toISOString(), fires: null });
    const back = JSON.parse(JSON.stringify(fx));
    const play = (f: typeof fx): GlobeData => ({ ...empty(), ships: f.ships ?? [], fires: f.fires ?? [], readAt: Object.fromEntries(Object.entries(f.readAt).map(([k, v]) => [k, v ? new Date(v as string) : null])) as GlobeData['readAt'] });
    const on = new Set<GlobeLayerId>(['ships', 'fires']);
    expect(tableRows('public', on, play(back), 'en')).toEqual(tableRows('public', on, play(fx), 'en'));
    expect(recordFeed(null)).toBeNull();
    expect(recordFeed({ readAt: NOW, items: [1], source: 'ships' })).toEqual({ readAt: NOW.toISOString(), items: [1] });
  });
});

describe('the map shapes (not only colors) and the data it draws', () => {
  it('draws a different shape for each layer, white, with an alpha, deterministic', () => {
    const area = (k: 'arrow' | 'diamond' | 'square') => shapePixels(k).filter((_, i) => i % 4 === 3 && shapePixels(k)[i] > 0).length;
    const [a, d, s] = [area('arrow'), area('diamond'), area('square')];
    expect(new Set([a, d, s]).size).toBe(3);
    expect(shapePixels('arrow')).toEqual(shapePixels('arrow'));
    expect(shapePixels('diamond')[(15 * 32 + 15) * 4]).toBe(255);
  });
  it('points an arrow along the track (0 when unknown) and holds no identifier', () => {
    const g = aircraftGeo([{ lat: 1, lng: 2, track: 90, altFt: 100 }, { lat: 3, lng: 4, track: null, altFt: null }]);
    expect(g.features.map((f) => f.properties)).toEqual([{ track: 90 }, { track: 0 }]);
  });
});

describe('no keys', () => {
  it('has no key, token or MAP_KEY in the client source of F4 (the key lives in the Worker env only)', () => {
    for (const f of [join(__dirname, 'live-feeds.ts'), join(__dirname, '../map/global-layers-map.ts'), join(__dirname, '../ui/use-global-layers.ts')]) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/FIRMS_MAP_KEY|ADSBLOL_KEY|x-api-key|VITE_[A-Z_]*KEY/i);
      expect(t, f).not.toMatch(/[?&](api_?key|apikey|key|token|map_key)=/i);
      expect(t, f).not.toMatch(/firms\.modaps\.eosdis\.nasa\.gov\/api\/area\/csv|api\.adsb\.lol|meri\.digitraffic|data\.sensor\.community/);
    }
    expect(readdirSync(join(__dirname, '..')).length).toBeGreaterThan(0);
  });
});
