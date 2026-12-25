import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { changedLayers, integrityOf, verifyOn, verifyPlace, wholeFiles } from './data-integrity';
import type { Manifest } from './manifest';

const enc = (s: string) => new TextEncoder().encode(s);
const d16 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const entry = (files: Record<string, string>) => ({ source: 's', license: 'l', extracted: 'e', count: 1, stats: {}, files });

describe('data integrity in the viewer (X4)', () => {
  it('is off unless the visit or the build asks for it', () => {
    expect(verifyOn('', {})).toBe(false);
    expect(verifyOn('?f=geo-istorie', {})).toBe(false);
    expect(verifyOn('?f=geo-istorie,verify-data', {})).toBe(true);
    expect(verifyOn('?f=verify-data', {})).toBe(true);
    expect(verifyOn('', { VITE_VERIFY_DATA: '1' })).toBe(true);
  });
  it('checks whole files only (PMTiles are checked on the host)', () => {
    const m: Manifest = { a: entry({ 'a.geojson': 'x', 'a.pmtiles': 'y' }), b: entry({ 'b.json': 'z' }) };
    expect(wholeFiles(m).map((f) => f[1])).toEqual(['a.geojson', 'b.json']);
  });
  it('reports a changed file, an unreachable one and passes a good one, in the pipeline lookup order', async () => {
    const good = '{"type":"FeatureCollection","features":[]}', bad = '{"x":1}';
    const m: Manifest = {
      ok: entry({ 'ok.geojson': d16(good) }),
      layer: entry({ 'in-folder.json': d16(good) }),
      changed: entry({ 'changed.geojson': d16(good) }),
      gone: entry({ 'gone.geojson': d16(good) }),
    };
    const served: Record<string, string> = { 'p/ok.geojson': good, 'p/layer/in-folder.json': good, 'p/changed.geojson': bad };
    const get = async (u: string) => (u in served ? enc(served[u]).buffer as ArrayBuffer : null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await verifyPlace('p', m, (layer, name) => [`p/${name}`, `p/${layer}/${name}`], get);
    expect(r.map((x) => [x.file, x.check.ok ? 'ok' : (x.check as { reason: string }).reason])).toEqual([
      ['ok.geojson', 'ok'], ['in-folder.json', 'ok'], ['changed.geojson', 'changed'], ['gone.geojson', 'unreachable'],
    ]);
    expect(changedLayers('p')).toEqual(['changed']);
    expect(integrityOf('none')).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
