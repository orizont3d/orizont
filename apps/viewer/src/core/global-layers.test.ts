import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIVE_SOURCES, liveSourcesFor, readLive, resetLiveReads } from './live-source';
import { markLive } from './live-status';
import { GLOBE_LAYERS, SLIDER_MAX_DAYS, attributionLines, daysFromPosition, sliderPosition, initialLayers, layerRows, layersFor, panelKey, recordGlobal, sliderFromWhen, sliderText, tableRows, toggled, whenFromSlider, type GlobeData } from './global-layers';
import { WIND_GRID, toWind, windSegments, windSource, windUrl } from './wind';
import { playSatellites, type SatPos } from './live-satellites';
import { tickClock, tickMs } from '../ui/use-global-layers';

const NOW = new Date('2026-11-18T12:34:56Z');
const all = new Set(GLOBE_LAYERS.map((l) => l.id));
const empty: GlobeData = { quakes: [], sats: [], wind: [], aircraft: [], fires: [], air: [], ships: [], readAt: {}, clock: NOW, imageryDay: '2026-11-17' };

beforeEach(() => resetLiveReads());

describe('the layers a profile is offered (F3)', () => {
  it('public gets every layer, commercial none of tier B or D (wind is B)', () => {
    expect(layersFor('public').map((l) => l.id)).toEqual(GLOBE_LAYERS.map((l) => l.id));
    const c = layersFor('commercial').map((l) => l.id);
    expect(c).not.toContain('wind');
    expect(c).toEqual(expect.arrayContaining(['satellites', 'quakes', 'daily-imagery', 'night-lights']));
    for (const l of layersFor('commercial')) expect(['A', 'C']).toContain(LIVE_SOURCES.find((s) => s.id === l.source)!.tier);
    expect(initialLayers('commercial').has('wind')).toBe(false);
  });
  it('shows no B / D row, no table row and no attribution in the commercial profile, even with the layer asked', () => {
    expect(layerRows('commercial', all, false, {}, NOW, 'en').map((r) => r.id)).not.toContain('wind');
    expect(tableRows('commercial', all, { ...empty, wind: [{ lat: 0, lng: 0, speed: 3, dir: 90 }] }, 'en').some((r) => r.layer === 'wind')).toBe(false);
    expect(attributionLines(all, 'commercial').join(' ')).not.toMatch(/Open-Meteo/);
    expect(liveSourcesFor('commercial').some((s) => s.id === 'wind')).toBe(false);
  });
  it('the public build holds the wind back until its particle field: no source, no row, no credit, no table row', () => {
    expect(liveSourcesFor('public', LIVE_SOURCES, true).some((s) => s.id === 'wind')).toBe(false);
    expect(liveSourcesFor('public', LIVE_SOURCES, false).some((s) => s.id === 'wind')).toBe(true);
    expect(layersFor('public', LIVE_SOURCES, true).map((l) => l.id)).toEqual(GLOBE_LAYERS.map((l) => l.id).filter((id) => id !== 'wind' && id !== 'satellites'));
    expect(layersFor('public', LIVE_SOURCES, false).map((l) => l.id)).toContain('wind');
    // the rows, the table and the credits follow layersFor: asked or not, the wind is not there in the public build
    const pub = layersFor('public', LIVE_SOURCES, true).map((l) => l.id);
    expect(pub).not.toContain('wind');
    expect(liveSourcesFor('commercial', LIVE_SOURCES, true).some((s) => s.id === 'wind')).toBe(false);
    // the other layers of the public globe stay
    expect(pub).toEqual(expect.arrayContaining(['daily-imagery', 'night-lights', 'quakes', 'aircraft', 'fires', 'air', 'ships']));
  });
  it('the public build holds the satellites back until the copy made outside Cloudflare; the dev server keeps them', () => {
    // CelesTrak does not answer the proxy from Cloudflare, so the layer could only say "no data"
    expect(liveSourcesFor('public', LIVE_SOURCES, true).some((s) => s.id === 'satellites')).toBe(false);
    expect(liveSourcesFor('public', LIVE_SOURCES, false).some((s) => s.id === 'satellites')).toBe(true);
    expect(layersFor('public', LIVE_SOURCES, true).map((l) => l.id)).not.toContain('satellites');
    expect(layersFor('public', LIVE_SOURCES, false).map((l) => l.id)).toContain('satellites');
  });
  it('has an attribution, a licence, a tier and a kind for every layer, and the map credit lists the layers on', () => {
    for (const l of GLOBE_LAYERS) {
      const s = LIVE_SOURCES.find((x) => x.id === l.source)!;
      expect(s, l.id).toBeDefined();
      expect(s.credit.attribution.trim(), l.id).not.toBe('');
      expect(s.credit.licence.trim(), l.id).not.toBe('');
      expect(['A', 'B', 'C', 'D']).toContain(s.tier);
      expect(['measured', 'estimated', 'scenario']).toContain(s.kind);
    }
    expect(attributionLines(all, 'public')).toHaveLength(GLOBE_LAYERS.length);
    expect(attributionLines(new Set(['wind']), 'public')).toEqual(['<a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (CC BY 4.0, non-commercial use, wind model output)']);
    expect(attributionLines(new Set(), 'public')).toEqual([]);
  });
  it('toggles without changing the set it was given', () => {
    const a = new Set(['quakes' as const]);
    expect([...toggled(a, 'wind')].sort()).toEqual(['quakes', 'wind']);
    expect([...toggled(a, 'quakes')]).toEqual([]);
    expect([...a]).toEqual(['quakes']);
  });
});

describe('the rows of the panel with no network (null = no data)', () => {
  it('says source, tier, kind (Measured / Estimated) and "not read yet" for a layer never read, in EN and RO', () => {
    const en = layerRows('public', new Set(['satellites', 'wind']), false, {}, NOW, 'en');
    const sat = en.find((r) => r.id === 'satellites')!;
    expect(sat).toMatchObject({ kindText: 'Estimated', tier: 'A', status: 'no-data', statusText: 'No data', read: 'not read yet', on: true });
    expect(sat.source).toContain('CelesTrak');
    expect(en.find((r) => r.id === 'wind')).toMatchObject({ tier: 'B', tierText: 'Tier B, non-commercial', kindText: 'Estimated' });
    expect(en.find((r) => r.id === 'quakes')).toMatchObject({ kindText: 'Measured', status: 'off' });
    const ro = layerRows('public', new Set(['satellites']), false, {}, NOW, 'ro');
    expect(ro.find((r) => r.id === 'satellites')).toMatchObject({ kindText: 'Estimat', statusText: 'Fără date', read: 'necitit încă' });
  });
  it('a build without the proxy (no VITE_LIVE_PROXY_URL) says the proxied layers need one; the direct ones are unchanged', () => {
    const en = layerRows('public', new Set(['satellites', 'quakes']), false, {}, NOW, 'en', undefined, true);
    expect(en.find((r) => r.id === 'satellites')).toMatchObject({ status: 'no-proxy', statusText: 'Live data needs a proxy' });
    expect(en.find((r) => r.id === 'quakes')).toMatchObject({ status: 'no-data' });
    const ro = layerRows('public', new Set(['satellites']), false, {}, NOW, 'ro', undefined, true);
    expect(ro.find((r) => r.id === 'satellites')!.statusText).toBe('Datele live au nevoie de un proxy');
    const past = layerRows('public', new Set(['aircraft']), true, {}, NOW, 'en', undefined, true);
    expect(past.find((r) => r.id === 'aircraft')!.status).toBe('no-past');
  });
  it('a failed read says it failed (never "On"), a successful one carries its time; a layer with no past goes off for a past moment', async () => {
    markLive('quakes', true, new Date('2026-11-18T12:30:00Z'));
    markLive('satellites', false, new Date('2026-11-18T12:31:00Z'));
    const st = { quakes: { ok: new Date('2026-11-18T12:30:00Z') }, satellites: { failed: new Date('2026-11-18T12:31:00Z') } };
    const rows = layerRows('public', new Set(['quakes', 'satellites', 'wind']), false, st, NOW, 'en');
    expect(rows.find((r) => r.id === 'quakes')).toMatchObject({ status: 'on' });
    expect(rows.find((r) => r.id === 'quakes')!.read).toContain('min ago');
    expect(rows.find((r) => r.id === 'satellites')).toMatchObject({ status: 'failed', statusText: 'Read failed, nothing shown', on: true });
    expect(rows.find((r) => r.id === 'wind')).toMatchObject({ status: 'no-data' });
    // a picture of the start globe that did not come (globe-start/live-overlay.ts tells the live status)
    const lights = layerRows('public', new Set(['night-lights']), false, { 'night-lights': { failed: new Date('2026-11-18T12:31:00Z') } }, NOW, 'ro');
    expect(lights[0 + lights.findIndex((r) => r.id === 'night-lights')]).toMatchObject({ status: 'failed', statusText: 'Citirea a eșuat, nu se arată nimic' });
    const past = layerRows('public', new Set(['wind', 'night-lights']), true, {}, NOW, 'en');
    expect(past.find((r) => r.id === 'wind')).toMatchObject({ status: 'no-past' });
    expect(past.find((r) => r.id === 'night-lights')).toMatchObject({ status: 'on', read: 'undated composite' });
  });
  it('builds a table row "No data" for each layer that is on and empty, and nothing for a layer that is off', () => {
    const rows = tableRows('public', new Set(['quakes', 'satellites', 'wind']), empty, 'en');
    expect(rows.map((r) => [r.layer, r.value])).toEqual([['quakes', 'No data'], ['satellites', 'No data'], ['wind', 'No data']]);
    expect(tableRows('public', new Set(), empty, 'en')).toEqual([]);
  });
  it('fills what, where, value, time and source from the data, capped per layer', () => {
    const sat: SatPos = { id: 25544, name: 'ISS (ZARYA)', group: 'iss', line1: '', line2: '', epoch: NOW, lat: 12.34, lng: -45.6, altKm: 420.4 };
    const q = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, mag: 6 - i / 10, depth: 10, place: `Place ${i}`, time: NOW.getTime() - 3600000, lng: 10, lat: 20, daysBefore: 0 }));
    const rows = tableRows('public', new Set(['quakes', 'satellites', 'wind', 'daily-imagery']), { ...empty, quakes: q, sats: [sat], wind: [{ lat: 30, lng: -30, speed: 5.25, dir: 270 }], readAt: { wind: new Date('2026-11-18T12:00:00Z') } }, 'en');
    expect(rows.filter((r) => r.layer === 'quakes')).toHaveLength(10);
    expect(rows.find((r) => r.layer === 'satellites')).toEqual({ layer: 'satellites', what: 'ISS (ZARYA)', where: '12.3° N, 45.6° W', value: 'altitude 420 km (estimated)', time: '2026-11-18 12:34 UTC', source: 'Orbital data: CelesTrak' });
    expect(rows.find((r) => r.layer === 'wind')).toMatchObject({ where: '30.0° N, 30.0° W', value: '5.3 m/s from 270°', time: '2026-11-18 12:00 UTC' });
    expect(rows.find((r) => r.layer === 'daily-imagery')).toMatchObject({ value: 'MODIS Terra, 2026-11-17' });
    for (const r of rows) for (const k of ['what', 'where', 'value', 'time', 'source'] as const) expect(r[k].trim(), `${r.layer}.${k}`).not.toBe('');
  });
});

describe('one shared time slider', () => {
  it('maps 0 to live and 1..30 to whole days back from the hour, and back again', () => {
    expect(whenFromSlider(0, NOW)).toBeUndefined();
    expect(whenFromSlider(1, NOW)).toBe('2026-11-17T12:00');
    expect(whenFromSlider(30, NOW)).toBe('2026-10-19T12:00');
    expect(whenFromSlider(99, NOW)).toBe(whenFromSlider(SLIDER_MAX_DAYS, NOW));
    for (const v of [0, 1, 7, 30]) expect(sliderFromWhen(whenFromSlider(v, NOW), NOW)).toBe(v);
    expect(sliderFromWhen('garbage', NOW)).toBe(0);
  });
  it('live is the right end of the range, under "Live"; 30 days back the left end', () => {
    expect(sliderPosition(0)).toBe(SLIDER_MAX_DAYS);
    expect(sliderPosition(SLIDER_MAX_DAYS)).toBe(0);
    expect(sliderPosition(7)).toBe(23);
    expect(sliderPosition(-3)).toBe(SLIDER_MAX_DAYS);
    expect(sliderPosition(99)).toBe(0);
    for (const d of [0, 1, 7, 29, 30]) expect(daysFromPosition(sliderPosition(d))).toBe(d);
    // the right end reads as live
    expect(whenFromSlider(daysFromPosition(SLIDER_MAX_DAYS), NOW)).toBeUndefined();
  });
  it('says its value in words (aria-valuetext), EN and RO', () => {
    expect(sliderText(0, NOW, 'en')).toBe('Now, live');
    expect(sliderText(1, NOW, 'en')).toBe('1 day ago, 2026-11-17 12:00 UTC');
    expect(sliderText(3, NOW, 'ro')).toBe('Acum 3 zile, 2026-11-15 12:00 UTC');
  });
  it('is deterministic for a fixed clock', () => {
    expect(whenFromSlider(5, NOW)).toBe(whenFromSlider(5, new Date(NOW)));
    expect(tickClock(NOW.getTime(), false)).toEqual(tickClock(NOW.getTime() + 1000, false));
    expect(tickMs(true)).toBeGreaterThan(tickMs(false));
  });
});

describe('keyboard handlers', () => {
  it('Escape closes an open panel and nothing else does', () => {
    expect(panelKey('Escape', true)).toBe('close');
    expect(panelKey('Escape', false)).toBeNull();
    for (const k of ['Enter', ' ', 'ArrowLeft', 'Tab', 'Home']) expect(panelKey(k, true)).toBeNull();
  });
});

describe('G7 wind (tier B)', () => {
  it('asks Open-Meteo once for the whole grid, without a key', () => {
    const u = windUrl();
    expect(u).toMatch(/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=/);
    expect(u.match(/latitude=([^&]+)/)![1].split(',')).toHaveLength(WIND_GRID.length);
    expect(u).not.toMatch(/apikey|key=/i);
  });
  it('reads through the contract; a past moment, a failure and an empty answer are null', async () => {
    const raw = WIND_GRID.map(() => ({ current: { wind_speed_10m: 4, wind_direction_10m: 270 } }));
    const ok = async () => ({ ok: true, json: async () => raw });
    const snap = await readLive(windSource({ fetch: ok as never, now: () => NOW }), { bbox: [-180, -90, 180, 90] }, null, () => NOW);
    expect(snap?.items).toHaveLength(WIND_GRID.length);
    expect(snap?.readAt).toEqual(NOW);
    resetLiveReads();
    expect(await readLive(windSource({ fetch: ok as never }), { bbox: [-180, -90, 180, 90] }, new Date('2026-11-10T00:00:00Z'), () => NOW)).toBeNull();
    resetLiveReads();
    expect(await readLive(windSource({ fetch: async () => { throw new Error('offline'); } }), { bbox: [-180, -90, 180, 90] }, null, () => NOW)).toBeNull();
    resetLiveReads();
    expect(await readLive(windSource({ fetch: (async () => ({ ok: true, json: async () => [{ current: {} }] })) as never }), { bbox: [-180, -90, 180, 90] }, null, () => NOW)).toBeNull();
  });
  it('leaves out a point without both numbers and draws a line toward where the wind blows', () => {
    expect(toWind([{ current: { wind_speed_10m: null, wind_direction_10m: 10 } }, { current: { wind_speed_10m: 3, wind_direction_10m: 10 } }])).toHaveLength(1);
    // wind FROM the west (270) blows toward the east: the line ends east of its point
    const f = windSegments([{ lat: 0, lng: 0, speed: 5, dir: 270 }]).features[0].geometry as GeoJSON.LineString;
    expect(f.coordinates[1][0]).toBeGreaterThan(0);
    expect(Math.abs(f.coordinates[1][1])).toBeLessThan(0.01);
  });
});

describe('recorded snapshots for a clip', () => {
  it('records the data and the clock; playing needs no call and gives the same satellites', () => {
    const fx = recordGlobal({ ...empty, wind: [{ lat: 0, lng: 0, speed: 1, dir: 1 }], readAt: { wind: NOW } }, { readAt: NOW.toISOString(), clock: NOW.toISOString(), items: [] });
    expect(JSON.parse(JSON.stringify(fx))).toEqual(fx);
    expect(playSatellites(fx.satellites!)).toEqual(playSatellites(fx.satellites!));
    expect(fx.readAt.wind).toBe(NOW.toISOString());
  });
  it('the code that reads live is never called from the fixture path (the hook skips every read with a fixture)', () => {
    const t = readFileSync(join(__dirname, '../ui/use-global-layers.ts'), 'utf8');
    expect(t).toMatch(/wantSats = active && !fixture/);
    expect(t).toMatch(/wantWind = active && !fixture/);
  });
});
