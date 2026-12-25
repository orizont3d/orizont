import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearDataPaths, dataUrl, registerDataPaths, sourceShown } from './data';

describe('where the data files are read from', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('reads data/ next to the app when no store is set', () => {
    vi.stubEnv('VITE_DATA_BASE', '');
    expect(dataUrl('data/cluj-napoca/manifest.json')).toBe('http://localhost/data/cluj-napoca/manifest.json');
  });

  it('reads the places at the root of the store, without the local data/ prefix', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(dataUrl('data/cluj-napoca/manifest.json')).toBe('https://data.example/v1/cluj-napoca/manifest.json');
    expect(dataUrl('./data/manhattan/buildings.pmtiles')).toBe('https://data.example/v1/manhattan/buildings.pmtiles');
  });

  it('keeps the version folder when the base is written without its final slash', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1');
    expect(dataUrl('data/cluj-napoca/manifest.json')).toBe('https://data.example/v1/cluj-napoca/manifest.json');
  });

  it('lets absolute URLs through', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(dataUrl('https://tiles.example/a.pmtiles')).toBe('https://tiles.example/a.pmtiles');
  });
});

describe('private sources stay out of a published build', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it('shows a private source locally, hides it when reading the store', () => {
    vi.stubEnv('VITE_DATA_BASE', '');
    expect(sourceShown({ private: true })).toBe(true);
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(sourceShown({ private: true })).toBe(false);
    expect(sourceShown({})).toBe(true);
    expect(sourceShown(undefined)).toBe(false);
  });
});

describe('versioned data paths from the published manifest', () => {
  afterEach(() => { vi.unstubAllEnvs(); clearDataPaths(); });
  const manifest = { buildings: { paths: { 'buildings.pmtiles': 'b/20261120-efd5b701/buildings.pmtiles' } },
    flights: { paths: { 'flights/2026-11-01.json': 'b/20261120-efd5b701/flights/2026-11-01.json' } } };

  it('reads a listed file under its build on the store, the manifest itself at its plain path', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(registerDataPaths('cluj-napoca', manifest)).toBe(2);
    expect(dataUrl('data/cluj-napoca/buildings.pmtiles')).toBe('https://data.example/v1/cluj-napoca/b/20261120-efd5b701/buildings.pmtiles');
    expect(dataUrl('data/cluj-napoca/flights/2026-11-01.json')).toBe('https://data.example/v1/cluj-napoca/b/20261120-efd5b701/flights/2026-11-01.json');
    expect(dataUrl('data/cluj-napoca/manifest.json')).toBe('https://data.example/v1/cluj-napoca/manifest.json');
    expect(dataUrl('data/cluj-napoca/trees.pmtiles')).toBe('https://data.example/v1/cluj-napoca/trees.pmtiles');   // not listed: plain
    expect(dataUrl('data/manhattan/buildings.pmtiles')).toBe('https://data.example/v1/manhattan/buildings.pmtiles');  // another place
  });

  it('keeps the plain paths locally and before the manifest arrives', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(dataUrl('data/cluj-napoca/buildings.pmtiles')).toBe('https://data.example/v1/cluj-napoca/buildings.pmtiles');
    registerDataPaths('cluj-napoca', manifest);
    vi.stubEnv('VITE_DATA_BASE', '');
    expect(dataUrl('data/cluj-napoca/buildings.pmtiles')).toBe('http://localhost/data/cluj-napoca/buildings.pmtiles');
  });

  it('never follows a path out of the place folder', () => {
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    const bad = { x: { paths: { 'a.pmtiles': '../other/a.pmtiles', 'b.pmtiles': 'https://evil.example/b.pmtiles', 'c.pmtiles': '/c.pmtiles' } } };
    expect(registerDataPaths('cluj-napoca', bad)).toBe(0);
    expect(dataUrl('data/cluj-napoca/a.pmtiles')).toBe('https://data.example/v1/cluj-napoca/a.pmtiles');
    expect(registerDataPaths('cluj-napoca', null)).toBe(0);
  });
});

describe('the tiling candidate, locally only (?tc=)', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it('reads the named files from _tiling-candidat/ locally and never on the store', () => {
    vi.stubGlobal('location', { search: '?place=cluj-napoca&tc=buildings.pmtiles,noise-pa.pmtiles' });
    vi.stubEnv('VITE_DATA_BASE', '');
    expect(dataUrl('data/cluj-napoca/buildings.pmtiles')).toBe('http://localhost/data/cluj-napoca/_tiling-candidat/buildings.pmtiles');
    expect(dataUrl('data/cluj-napoca/trees.pmtiles')).toBe('http://localhost/data/cluj-napoca/trees.pmtiles');
    vi.stubEnv('VITE_DATA_BASE', 'https://data.example/v1/');
    expect(dataUrl('data/cluj-napoca/buildings.pmtiles')).toBe('https://data.example/v1/cluj-napoca/buildings.pmtiles');
  });
});

describe('the files a manifest lists', () => {
  it('a listed file is true, an unlisted one false, an unknown place null (its manifest not in yet)', async () => {
    const { listedFile, manifestLists } = await import('./data');
    clearDataPaths();
    expect(listedFile('cheile-aiudului', 'gazetteer.json')).toBeNull();
    registerDataPaths('cheile-aiudului', { 'street-index': { files: { 'streets.json': 'a' } } });
    expect(listedFile('cheile-aiudului', 'streets.json')).toBe(true);
    expect(listedFile('cheile-aiudului', 'gazetteer.json')).toBe(false);
    expect(manifestLists({ gazetteer: { files: { 'gazetteer.json': 'b' } } }, 'gazetteer.json')).toBe(true);
    expect(manifestLists({ canal: {} }, 'canal.geojson')).toBe(false);
    expect(manifestLists(null, 'canal.geojson')).toBe(false);
    clearDataPaths();
  });
});
