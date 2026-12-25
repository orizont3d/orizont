import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import { creditLine, gpuLayerFlags, splatSpec, tilesSpecFromQuery, validateLayerSpec, type GpuLayerSpec } from './layer-spec';

const schema = JSON.parse(readFileSync(new URL('../../../../../schemas/gpu-layer.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ allErrors: true }).compile(schema);

const TILES: GpuLayerSpec = {
  id: 'cluj-mesh', kind: '3dtiles', url: 'https://example.org/cluj/tileset.json',
  provenance: { source: 'Example city', retrieved: '2026-11-20' },
  license: { name: 'CC-BY-4.0', tier: 'A', attribution: 'Example city, CC BY 4.0' },
};
const SPLAT: GpuLayerSpec = {
  id: 'splat-statue', kind: 'splat', url: 'https://example.org/statue.spz', anchor: { lon: 23.5899, lat: 46.7697 },
  pose: { up: '-y', heading: 30 }, provenance: { source: 'own capture' }, license: { name: 'own capture of a public domain work', tier: 'A' },
};

/** The code and the schema agree on every case. */
const both = (s: unknown, ok: boolean, opts?: { commercial?: boolean }) => {
  expect(validateLayerSpec(s as GpuLayerSpec, opts).length === 0).toBe(ok);
  if (!opts?.commercial) expect(validate(s)).toBe(ok);
};

describe('GPU layer contract (code and schema)', () => {
  it('a 3D Tiles set and a splat with provenance and a license tier pass', () => { both(TILES, true); both(SPLAT, true); });
  it('no provenance or no license: not drawn', () => {
    both({ ...TILES, provenance: { source: '' } }, false);
    both({ ...TILES, provenance: undefined }, false);
    both({ ...TILES, license: { name: 'CC-BY-4.0' } }, false);
    both({ ...TILES, license: { name: ' ', tier: 'A' } }, false);
    both({ ...TILES, license: { name: 'x', tier: 'E' } }, false);
  });
  it('http, a key in the link, the wrong file: refused', () => {
    both({ ...TILES, url: 'http://example.org/tileset.json' }, false);
    both({ ...TILES, url: 'https://example.org/tileset.json?key=abc' }, false);
    both({ ...TILES, url: 'https://example.org/tileset.json?x=1&access_token=abc' }, false);
    both({ ...TILES, url: 'https://example.org/model.glb' }, false);
    both({ ...SPLAT, url: 'https://example.org/statue.obj' }, false);
    both({ ...SPLAT, url: '//example.org/statue.spz' }, false);
  });
  it('the data host and the dev server are fine', () => {
    both({ ...SPLAT, url: '/data/cluj-napoca/splats/a.spz' }, true);
    both({ ...SPLAT, url: 'http://localhost:5400/data/cluj-napoca/splats/test-sintetic.splat' }, true);
    both({ ...SPLAT, url: 'http://127.0.0.1/a.ply' }, true);
  });
  it('a splat needs its anchor, in range', () => {
    both({ ...SPLAT, anchor: undefined }, false);
    both({ ...SPLAT, anchor: { lon: 200, lat: 46 } }, false);
  });
  it('tier D only as a link preview; B and D and previews never in the commercial build', () => {
    both({ ...SPLAT, license: { name: 'unknown', tier: 'D' } }, false);
    both({ ...SPLAT, license: { name: 'unknown', tier: 'D' }, preview: true }, true);
    both({ ...TILES, license: { name: 'CC-BY-NC-4.0', tier: 'B' } }, true);
    both({ ...TILES, license: { name: 'CC-BY-NC-4.0', tier: 'B' } }, false, { commercial: true });
    both({ ...SPLAT, license: { name: 'unknown', tier: 'D' }, preview: true }, false, { commercial: true });
    both(TILES, true, { commercial: true });
  });
  it('the reasons are words', () => {
    expect(validateLayerSpec({ ...TILES, url: 'https://x.org/t.json?token=1' })).toEqual(['url: a key in the link is refused (keys stay out of links)']);
  });
});

describe('specs from the app', () => {
  it('a published splat is tier A with its provenance; the link preview is tier D, a preview', () => {
    const own = splatSpec({ id: 'Matei_Corvin', name: { ro: 'a', en: 'a' }, lon: 23.59, lat: 46.77, url: 'cluj/splats/matei.spz', captured: '2026-11-12', work: { author: 'János Fadrusz', authorDied: 1903 } }, 'https://data.example.org/cluj/splats/matei.spz');
    expect(validateLayerSpec(own)).toEqual([]);
    expect(own).toMatchObject({ id: 'splat-matei-corvin', kind: 'splat', license: { tier: 'A' }, provenance: { source: 'own capture', captured: '2026-11-12' } });
    expect(own.license.name).toContain('János Fadrusz');
    const link = splatSpec({ id: 'link-preview', name: { ro: 'a', en: 'a' }, lon: 23.59, lat: 46.77, url: 'https://x.org/a.ply', captured: '' });
    expect(link).toMatchObject({ preview: true, license: { tier: 'D' } });
    expect(validateLayerSpec(link)).toEqual([]);
    expect(creditLine(link)).toContain('preview, license not confirmed');
  });
  it('a 3D Tiles set from the link carries what the link says, and nothing it does not', () => {
    const s = tilesSpecFromQuery('?f=tiles3d&tiles=https://example.org/t/tileset.json&tiles-source=Example%20city&tiles-license=CC-BY-4.0&tiles-tier=a');
    expect(s).toMatchObject({ kind: '3dtiles', url: 'https://example.org/t/tileset.json', license: { name: 'CC-BY-4.0', tier: 'A' }, provenance: { source: 'Example city' } });
    expect(validateLayerSpec(s)).toEqual([]);
    const bare = tilesSpecFromQuery('?f=tiles3d&tiles=https://example.org/t/tileset.json');
    expect(validateLayerSpec(bare).join(' ')).toMatch(/provenance.source.*license.name.*license.tier/);
    expect(tilesSpecFromQuery('?f=tiles3d')).toBeNull();
    const d = tilesSpecFromQuery('?tiles=https://x.org/tileset.json&tiles-source=x&tiles-license=not%20stated&tiles-tier=D&tiles-at=23.5894,46.7698,2');
    expect(d).toMatchObject({ preview: true, anchor: { lon: 23.5894, lat: 46.7698, height: 2 } });
    expect(validateLayerSpec(d)).toEqual([]);
    expect(validateLayerSpec(d, { commercial: true })).not.toEqual([]);
    expect(tilesSpecFromQuery('?tiles=https://x.org/tileset.json&tiles-at=a,b')?.anchor).toBeUndefined();
  });
  it('the flags, off by default', () => {
    expect(gpuLayerFlags('')).toEqual({ tiles3d: false, splatGpu: false });
    expect(gpuLayerFlags('?f=tiles3d,splat-gpu')).toEqual({ tiles3d: true, splatGpu: true });
    expect(gpuLayerFlags('?f=geo-istorie&f=SPLAT-GPU')).toEqual({ tiles3d: false, splatGpu: true });
  });
});
