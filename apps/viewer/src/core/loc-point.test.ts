import { describe, expect, it } from 'vitest';
import cells from './fixtures/loc-point-cells.json';
import { cellOf, cellPath, cellsAround, clearCellCache, loadCell, nearestPlace, pickNearest, snapCell, type CellRow } from '@orizont3d/viewer/core/loc-point';

// The cells are rows of the real index (GeoNames, CC BY 4.0; the three cells near Cluj trimmed to 25 km around the points
// the tests use, the others whole). A cell that is not in the fixture answers 404, like an empty cell on the host.
const FILES = cells as unknown as Record<string, CellRow[]>;
const url = (p: string) => `https://data.test/${p}`;
let fetched: string[] = [];
const fetcher = (async (u: string) => {
  const key = u.replace(/^.*\/cells\//, '').replace('.json', '');
  fetched.push(key);
  return key in FILES ? new Response(JSON.stringify(FILES[key])) : new Response('', { status: 404 });
}) as unknown as typeof fetch;
const near = async (lat: number, lon: number, maxKm?: number) => { clearCellCache(); fetched = []; return nearestPlace(lat, lon, url, maxKm, fetcher); };

describe('cells', () => {
  it('floors lat and lon, also below zero', () => {
    expect(cellOf(46.7667, 23.6)).toEqual([46, 23]);
    expect(cellOf(-0.5, -0.5)).toEqual([-1, -1]);
    expect(cellOf(-33.9, 151.2)).toEqual([-34, 151]);
    expect(cellPath(-1, -180)).toBe('data/geonames/cells/-1_-180.json');
  });
  it('puts the boundaries in the cell they open', () => {
    expect(cellOf(47, 23)).toEqual([47, 23]);
    expect(cellOf(46.9999, 23.9999)).toEqual([46, 23]);
    expect(cellOf(0, 0)).toEqual([0, 0]);
  });
  it('lon 180 is -180 and lat 90 is in 89', () => {
    expect(cellOf(10, 180)).toEqual([10, -180]);
    expect(cellOf(10, -180)).toEqual([10, -180]);
    expect(cellOf(10, 179.9999)).toEqual([10, 179]);
    expect(cellOf(90, 0)).toEqual([89, 0]);
    expect(cellOf(-90, 0)).toEqual([-90, 0]);
  });
  it('reads one cell in the middle of a cell, four at a corner, never one outside the globe', () => {
    expect(cellsAround(46.5, 23.5)).toEqual([[46, 23]]);
    expect(cellsAround(46.9999, 23.9999).sort()).toEqual([[46, 23], [46, 24], [47, 23], [47, 24]].sort());
    expect(cellsAround(10.5, -179.99).map((c) => c.join('_')).sort()).toEqual(['10_-180', '10_179']);
    expect(cellsAround(89.99, 10).every(([a]) => a >= 88 && a <= 89)).toBe(true);
    expect(cellsAround(-89.99, 10).every(([a]) => a >= -90 && a <= -89)).toBe(true);
  });
  it('close to a pole the circle spans a row of cells in longitude', () => {
    const c = cellsAround(89.9, 10, 15);
    expect(c.length).toBeGreaterThan(9);
    expect(c.length).toBeLessThanOrEqual(2 * 360);
  });
});

describe('nearestPlace', () => {
  it('the centre of Cluj is Cluj-Napoca', async () => {
    const p = await near(46.7699, 23.5899);
    expect(p?.name).toBe('Cluj-Napoca');
    expect(p?.geonameid).toBe(681290);
    expect(p?.country).toBe('RO');
    expect(p?.km).toBeLessThan(1);
    expect(fetched).toEqual(['46_23']);
  });
  it('a village near Cluj is the village, not the city', async () => {
    const p = await near(46.791, 23.727);
    expect(p?.name).toBe('Sânnicoară');
    expect(p?.asciiname).toBe('Sannicoara');
    expect(p?.featureCode).toBe('PPL');
    expect(p!.km).toBeLessThan(0.3);
  });
  it('the nearest place can be across a cell boundary', async () => {
    // Pâglişa sits exactly on lat 47.0 (cell 47_23); the point is a few metres south of it, in 46_23
    const p = await near(46.9995, 23.6333);
    expect(p?.name).toBe('Pâglişa');
    expect(fetched).toContain('47_23');
    expect(fetched).toContain('46_23');
  });
  it('a tie goes to the larger population', async () => {
    // three places on (46.5833, 24.0): Tritenii de Jos 5008, Highişoaia 0, Fântânele 0; the point is on the boundary of 4 cells
    const p = await near(46.5833, 24.0);
    expect(p?.name).toBe('Tritenii de Jos');
    expect(p?.km).toBe(0);
  });
  it('is null in the middle of the ocean and reads a single empty cell', async () => {
    expect(await near(10.5, -30.5)).toBeNull();
    expect(fetched).toEqual(['10_-31']);
  });
  it('is null when the nearest place is further than maxKm, and found when maxKm allows it', async () => {
    expect(await near(46.7699, 23.5899, 0.01)).toBeNull();
    expect((await near(46.8, 23.5167, 15))?.name).toBe('Baciu');
    expect(await near(78.5, 15.6, 5)).toBeNull();
    expect((await near(78.5, 15.6, 40))?.name).toBe('Longyearbyen');
  });
  it('wraps over the antimeridian, from both sides', async () => {
    // Beringovskiy is at lon 179.35; the points are at -179.95 (35 km east of it, over the antimeridian) and 179.9
    expect((await near(63.061, -179.95, 40))?.name).toBe('Beringovskiy');
    expect((await near(63.061, 179.9, 40))?.name).toBe('Beringovskiy');
    expect(await near(63.061, -179.95, 15)).toBeNull();
    // lon 180 and lon -180 are the same point
    expect((await near(63.061, 180, 40))?.name).toBe('Beringovskiy');
    expect((await near(66.32, 181, 15))?.name).toBe('Egvekinot'); // 181 = -179
    expect(fetched).toContain('66_-180');
  });
  it('the poles: null at 90 and -90, the northernmost place is found from 15 km, no request outside the globe', async () => {
    expect(await near(90, 0)).toBeNull();
    expect(await near(-90, 0)).toBeNull();
    expect(await near(89.9, 123)).toBeNull();
    expect(fetched.every((k) => { const [a] = k.split('_').map(Number); return a >= -90 && a <= 89; })).toBe(true);
    expect((await near(78.2233, 15.6469))?.name).toBe('Longyearbyen');
  });
  it('a bad point is null without a request', async () => {
    expect(await near(NaN, 10)).toBeNull();
    expect(await near(91, 10)).toBeNull();
    expect(fetched).toEqual([]);
  });
  it('the app\'s page in place of a missing cell (200 text/html, as the dev server or a Pages site answer) is an empty cell', async () => {
    // A point in the Amazon (-4.8249, -62.8478), no file -5_-63.json, "could not be read"
    const page = (async () => new Response('<!doctype html><html><body><div id="root"></div></body></html>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })) as unknown as typeof fetch;
    clearCellCache();
    await expect(nearestPlace(-4.8249, -62.8478, url, 15, page)).resolves.toBeNull();
    // the same page with no content type, or a body that is not a list: no cell either
    const untyped = (async () => new Response('<!doctype html><p>app</p>', { status: 200, headers: { 'content-type': '' } })) as unknown as typeof fetch;
    clearCellCache();
    await expect(loadCell(-5, -63, url, untyped)).resolves.toEqual([]);
    const notList = (async () => new Response('{"error":"no"}', { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    clearCellCache();
    await expect(loadCell(-5, -63, url, notList)).resolves.toEqual([]);
    // a real cell still reads
    clearCellCache();
    const real = Object.keys(FILES)[0].split('_').map(Number);
    await expect(loadCell(real[0], real[1], url, fetcher)).resolves.toHaveLength(FILES[Object.keys(FILES)[0]].length);
  });
  it('a server error throws and is not kept', async () => {
    clearCellCache();
    const bad = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    await expect(loadCell(1, 1, url, bad)).rejects.toThrow('500');
    await expect(loadCell(1, 1, url, fetcher)).resolves.toEqual([]);
  });
});

describe('pickNearest', () => {
  it('equal distance: larger population, then lower id', () => {
    const r = (id: number, pop: number): CellRow => [id, `n${id}`, '', 10, 10, pop, 'PPL', 'XX', ''];
    expect(pickNearest([r(5, 1), r(3, 9), r(4, 9)], 10, 10)?.geonameid).toBe(3);
    expect(pickNearest([], 10, 10)).toBeNull();
  });
});

describe('snapCell', () => {
  it('is the same for the same point and for points a few metres apart', () => {
    expect(snapCell(46.76671, 23.60002)).toEqual(snapCell(46.76671, 23.60002));
    expect(snapCell(46.7667, 23.6000).key).toBe(snapCell(46.76672, 23.60003).key);
  });
  it('is about 100 m wide, east-west too, also far north', () => {
    for (const lat of [0, 46.77, 70]) {
      const c = snapCell(lat, 23.6);
      const e = snapCell(lat, c.lon + 0.0001 + 0.0015 / Math.cos((lat * Math.PI) / 180));
      const km = (e.lon - c.lon) * 111.32 * Math.cos((lat * Math.PI) / 180);
      expect(Math.abs(km)).toBeGreaterThan(0.05);
      expect(Math.abs(km)).toBeLessThan(0.25);
    }
  });
  it('lat steps by 0.001 degree and the centre is in the cell', () => {
    const c = snapCell(46.7667, 23.6);
    expect(c.lat).toBe(46.767);
    expect(Math.abs(c.lat - 46.7667)).toBeLessThanOrEqual(0.0005 + 1e-9);
    expect(snapCell(c.lat, c.lon).key).toBe(c.key);
  });
  it('wraps the antimeridian and survives the poles', () => {
    expect(snapCell(10, 180.0001).key).toBe(snapCell(10, -179.9999).key);
    expect(snapCell(89.9999, 10).key).toMatch(/^\d+_-?\d+$/);
    expect(Number.isFinite(snapCell(90, 0).lon)).toBe(true);
    expect(snapCell(-33.9, 151.2).key.startsWith('-33900_')).toBe(true);
  });
});
