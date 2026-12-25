// A place whose manifest does not list canal.geojson is never asked for it (the 404 in the public app's console).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearDataPaths, registerDataPaths } from '@orizont3d/data/data';
import { loadCanal } from './canal';

describe('canal: asked only when listed', () => {
  afterEach(() => { vi.unstubAllGlobals(); clearDataPaths(); });
  it('no fetch for a place whose manifest has no canal', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    registerDataPaths('manhattan-test', { 'street-index': { files: { 'streets.json': 'a' } } });
    expect(await loadCanal('manhattan-test')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('a place whose manifest is not in yet is still asked (the old behaviour)', async () => {
    const fetch = vi.fn(async () => ({ ok: false }));
    vi.stubGlobal('fetch', fetch);
    expect(await loadCanal('unknown-test')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
