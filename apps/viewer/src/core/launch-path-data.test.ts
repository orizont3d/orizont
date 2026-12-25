// The data files on the launch path (Cluj-Napoca and Manhattan: the manifest, the outline, the neighbourhoods, the
// landmarks, a story module's JSON) go through getData: a time limit, the status checked, and a missing file said
// in the notice over the map, with the callers' "no data" unchanged.
import { readFileSync } from 'node:fs';
import type { Map as MLMap } from 'maplibre-gl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onDataUnavailable } from '@orizont3d/data/get-data';
import { loadJsonSource } from '../map/json-sources';
import type { OdModule } from './module';
import type { Place } from './types';

const FILES = ['../../../../packages/data/src/manifest.ts', './boundary.ts', './subunits.ts', './landmarks.ts', '../map/json-sources.ts'];

describe('the launch path asks its data through getData', () => {
  it.each(FILES)('%s has no bare fetch', (f) => {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    expect(src).not.toMatch(/\bfetch\(/);
    expect(src).toMatch(/\bgetData[<(]/);
  });
  it('the app passes a failed file to the notice over the map (core/errors.ts takeDataFail; a layer\'s own file is only reported)', () => {
    for (const f of ['../main.tsx', '../main-core.tsx']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).toMatch(/onDataUnavailable\(\(f\) => takeDataFail\(f, Date\.now\(\)\)\)/);
    }
    expect(readFileSync(new URL('./errors.ts', import.meta.url), 'utf8')).toMatch(/if \(!f\.background\) keepError\(seen\.message/);
  });
});

describe("a story module's JSON source that is missing", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('is said once and the module stays empty, without throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response('missing', { status: 404, headers: { 'content-type': 'text/plain' } })));
    const said: string[] = [];
    const off = onDataUnavailable((x) => said.push(x.reason));
    const place = { id: 'cluj-napoca', sources: { flights: { kind: 'json', url: 'data/cluj-napoca/flights.json' } } } as unknown as Place;
    const mod = { loader: { kind: 'flights' } } as unknown as OdModule;
    await expect(loadJsonSource({} as MLMap, place, 'flights', mod, '2026-12-02T10:00')).resolves.toBeUndefined();
    off();
    expect(said).toEqual(['404']);
  });
});
