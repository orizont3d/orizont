// The wiring of the H3 figures (app/h3-figures-read.ts): which files a point's place reads and from which base, the credits as
// L4 wrote them (tools/catalog/global-data/attribution.json onScreen), and the division polygon that becomes the card's boundary.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GLOBAL_REGISTRY } from '../core/layer-cascade/resolve';
import { resolvePlanet } from '../core/layer-cascade/planet';
import { heldLoc, putLocPlace } from '../core/loc-open';
import { locPlace } from '../core/loc-place';
import { divisionsUrl, DIVISIONS_SET, h3Credits, h3Files, resolveBoundary } from './h3-figures-read';

const ATTR = JSON.parse(readFileSync(new URL('../../../../tools/catalog/global-data/attribution.json', import.meta.url), 'utf8')) as { onScreen: Record<string, { text: string; url: string }>; sets: Record<string, { path: string }> };
afterEach(() => vi.unstubAllEnvs());

describe('the H3 files of a point', () => {
  const layers = () => resolvePlanet({ at: { lat: 46.77, lon: 23.59 } });
  it('are the two files of the registry under the data host: _global/h3-ccby-v1 and _global/h3-odbl-v1', () => {
    vi.stubEnv('VITE_GLOBAL_BASE', '');
    expect(h3Files(layers())).toEqual({
      ccby: 'https://data.maptheclouds.com/v1/_global/h3-ccby-v1/planet.pmtiles',
      odbl: 'https://data.maptheclouds.com/v1/_global/h3-odbl-v1/planet.pmtiles',
    });
    expect(ATTR.sets['h3-ccby-v1'].path).toBe('_global/h3-ccby-v1/planet.pmtiles');
    expect(ATTR.sets['h3-odbl-v1'].path).toBe('_global/h3-odbl-v1/planet.pmtiles');
  });
  it('follow VITE_GLOBAL_BASE, like the other global files', () => {
    vi.stubEnv('VITE_GLOBAL_BASE', 'https://data.example.test/v1');
    expect(h3Files(layers())).toEqual({ ccby: 'https://data.example.test/v1/_global/h3-ccby-v1/planet.pmtiles', odbl: 'https://data.example.test/v1/_global/h3-odbl-v1/planet.pmtiles' });
  });
  it('a file that is not served is null: nothing is asked of it', () => {
    const reg = JSON.parse(JSON.stringify(GLOBAL_REGISTRY));
    reg.layers['h3-odbl'].planet[0].served = false;
    const f = h3Files(resolvePlanet({ registry: reg }));
    expect(f.odbl).toBeNull();
    expect(f.ccby).not.toBeNull();
  });
  it('both are kind h3-pmtiles, give no map source, and carry the exact on-screen credit of the licence file', () => {
    for (const [layer, set] of [['h3-ccby', 'h3-ccby-v1'], ['h3-odbl', 'h3-odbl-v1']] as const) {
      const e = GLOBAL_REGISTRY.layers[layer].planet![0];
      expect(e.kind).toBe('h3-pmtiles');
      expect(e.set).toBe(set);
      expect(e.citation).toBe(ATTR.onScreen[set].text);
      expect(e.sourceUrl).toBe(`https://data.maptheclouds.com/v1/_global/${set}/${ATTR.onScreen[set].url}`);
    }
    expect(h3Credits().map((c) => c.text)).toEqual([ATTR.onScreen['h3-ccby-v1'].text, ATTR.onScreen['h3-odbl-v1'].text]);
    expect(h3Credits()[1].text).toContain('ODbL');
  });
});

describe('the division polygon of a point', () => {
  const FLORESTI = { lat: 46.7479, lon: 23.4905 };
  const square = { type: 'Polygon' as const, coordinates: [[[23.4, 46.7], [23.6, 46.7], [23.6, 46.8], [23.4, 46.8], [23.4, 46.7]] as [number, number][]] };
  it('the divisions file is read only when the registry serves it (the mirror is not up yet: no request)', () => {
    expect(GLOBAL_REGISTRY.layers['admin-boundary'].planet?.find((e) => e.set === DIVISIONS_SET)?.url).toBe('_global/overture-divisions-v1/planet.pmtiles');
    expect(divisionsUrl()).toBeNull();
  });
  it('a found division replaces the circle by the real boundary, once, and keeps the nearest town state', async () => {
    const lp = putLocPlace(locPlace(FLORESTI, null), { nearest: 'done' });
    const id = lp.place.id;
    expect(lp.boundary.kind).toBe('circle');
    const find = vi.fn(async () => ({ boundary: { geometry: square, set: DIVISIONS_SET, name: 'Florești' }, id: 'x', name: 'Florești', subtype: 'county', zoom: 12, tiles: 2, requests: 3 }));
    const f = await resolveBoundary(id, { find });
    expect(f?.name).toBe('Florești');
    const h = heldLoc(id)!;
    expect(h.lp.boundary).toMatchObject({ kind: 'admin', name: 'Florești', set: DIVISIONS_SET });
    expect(h.nearest).toBe('done');
    expect(await resolveBoundary(id, { find })).toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
  });
  it('nothing found keeps the circle, named as a circle', async () => {
    const lp = putLocPlace(locPlace({ lat: 30, lon: -40 }, null), { nearest: 'done' });
    expect(await resolveBoundary(lp.place.id, { find: async () => null })).toBeNull();
    expect(heldLoc(lp.place.id)!.lp.boundary.kind).toBe('circle');
  });
});
