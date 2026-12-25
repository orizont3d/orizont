import { readFileSync } from 'node:fs';
import { dataUrl } from '@orizont3d/data/data';
import { describe, expect, it, vi } from 'vitest';
import { clearShardCache, loadShard, placeNear, searchRows, shardKey, type NameRow } from './name-index';

const ROWS: NameRow[] = [
  ['Târgu Jiu', 'Targu Jiu', 'RO', '11', 45.03, 23.27, 82504],
  ['Târgu Mureș', 'Targu Mures', 'RO', '26', 46.54, 24.56, 134290],
  ['Cluj-Napoca', '', 'RO', '13', 46.7667, 23.6, 324576],
  ['Napoca Mică', '', 'RO', '13', 46.0, 23.0, 600],
];

describe('name index', () => {
  it('keys by the first two folded characters', () => {
    expect(shardKey('Târgu')).toBe('ta');
    expect(shardKey('Cluj Napoca')).toBe('cl');
    expect(shardKey('c')).toBeNull();
  });
  it('finds with and without diacritics, hyphens or spaces', () => {
    expect(searchRows(ROWS, 'Targu')[0].name).toBe('Târgu Mureș'); // larger first
    expect(searchRows(ROWS, 'târgu j').map((h) => h.name)).toEqual(['Târgu Jiu']);
    expect(searchRows(ROWS, 'cluj napoca')[0].name).toBe('Cluj-Napoca');
    expect(searchRows(ROWS, 'Cluj-Napoca')[0].name).toBe('Cluj-Napoca');
    expect(searchRows(ROWS, 'mures')[0].name).toBe('Târgu Mureș'); // a later word
  });
  it('ranks a name start before a later word, and guesses nothing', () => {
    expect(searchRows(ROWS, 'napoca').map((h) => h.name)).toEqual(['Napoca Mică', 'Cluj-Napoca']);
    expect(searchRows(ROWS, 'zz')).toEqual([]);
    expect(searchRows(ROWS, 'a')).toEqual([]);
  });
  it('reads a key file once and does not keep a failure', async () => {
    clearShardCache();
    const f = vi.fn(async () => new Response(JSON.stringify(ROWS)));
    await loadShard('ta', (p) => `/d/${p}`, f as unknown as typeof fetch);
    await loadShard('ta', (p) => `/d/${p}`, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledWith('/d/data/geonames/ta.json');
    const bad = vi.fn(async () => new Response('x', { status: 500 }));
    await expect(loadShard('zz', (p) => p, bad as unknown as typeof fetch)).rejects.toThrow();
    await expect(loadShard('zz', (p) => p, bad as unknown as typeof fetch)).rejects.toThrow();
    expect(bad).toHaveBeenCalledTimes(2);
    expect(await loadShard('qq', (p) => p, (async () => new Response('', { status: 404 })) as unknown as typeof fetch)).toEqual([]);
  });
  it('tells a town with a story from one without', () => {
    const places = [{ id: 'cluj-napoca', center: [23.59, 46.77] as [number, number] }];
    expect(placeNear(23.6, 46.7667, places)?.id).toBe('cluj-napoca');
    expect(placeNear(24.56, 46.54, places)).toBeNull();
  });
  it('asks for the index where the data lives: data/geonames locally, v1/geonames on the data host', async () => {
    // `geonames/<key>.json` without `data/` missed the local folder and, on the host, left the place layout; data/...
    // is what dataUrl maps to both
    clearShardCache();
    const f = vi.fn(async () => new Response(JSON.stringify(ROWS)));
    await loadShard('cl', dataUrl, f as unknown as typeof fetch);
    expect(String((f.mock.calls[0] as unknown[])[0])).toMatch(/\/data\/geonames\/cl\.json$/);
  });
});


// The index live today has 7 columns; the rebuilt one adds the GeoNames id as an 8th. The public search must
// answer the same on both (the rebuild stays optional); only the new `geonameid` differs (null on the old files).
describe('name index with and without the geonameid column', () => {
  const NEW: NameRow[] = ROWS.map((r, i): NameRow => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], 680000 + i]);
  it('the public search gives the same hits on the 7-column and the 8-column files', () => {
    for (const q of ['targu', 'cluj', 'napoca', 'zz']) {
      const before = searchRows(ROWS, q), after = searchRows(NEW, q);
      expect(after.map(({ geonameid: _, ...h }) => h)).toEqual(before.map(({ geonameid: _, ...h }) => h));
      expect(before.every((h) => h.geonameid === null)).toBe(true);
    }
    expect(searchRows(NEW, 'cluj')[0].geonameid).toBe(680002);
  });
  it('the 7-column file read through loadShard still works', async () => {
    clearShardCache();
    const f = vi.fn(async () => new Response(JSON.stringify(ROWS), { status: 200 })) as unknown as typeof fetch;
    expect(searchRows(await loadShard('cl', (p) => p, f), 'cluj')[0]).toMatchObject({ name: 'Cluj-Napoca', geonameid: null });
  });
});

// Every populated place of Romania joins cities500 (pipeline/geonames_index.py --extra-country RO).
// fixtures/geonames-va-o10.json is cut unchanged from the rebuilt `va` key file: the rows whose folded name starts
// with "valea g". Valea Gârboului (GeoNames 663756, Cluj, 36 people) is not in cities500.
describe('name index with the villages of Romania', () => {
  const VA = JSON.parse(readFileSync(new URL('./fixtures/geonames-va-o10.json', import.meta.url), 'utf8')) as NameRow[];
  it('finds a village under 500 people by its name, with or without diacritics', () => {
    expect(shardKey('Valea Gârboului')).toBe('va');
    for (const q of ['Valea Gârboului', 'valea garboului', 'Valea Garbo']) {
      expect(searchRows(VA, q)[0]).toMatchObject({ name: 'Valea Gârboului', country: 'RO', admin1: '13', population: 36, geonameid: 663756 });
    }
    expect(searchRows(VA, 'Valea Garb').map((h) => h.name)).toEqual(['Valea Gârbea', 'Valea Gârboului']); // a shorter start: larger first
  });
  it('reads the village from its key file through loadShard', async () => {
    clearShardCache();
    const f = vi.fn(async () => new Response(JSON.stringify(VA), { status: 200 })) as unknown as typeof fetch;
    const hits = searchRows(await loadShard('va', dataUrl, f), 'Valea Gârboului');
    expect(hits.map((h) => h.geonameid)).toEqual([663756]);
  });
});
