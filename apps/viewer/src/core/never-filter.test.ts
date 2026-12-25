// A layer that must draw nothing has the filter `false`. `['==', 1, 0]` reads as a legacy filter to MapLibre (a key
// compared to a value) and is refused at run time with an error in the console, while the style check of
// module-styles.test.ts does not see that branch.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { modules } from './modules';
import { resolveTheme, themeIds } from './config';

const MODULES = new URL('../../../../modules/', import.meta.url);
type L = { id: string; type: string; source?: string; filter?: unknown };
const layersOf = (id: string, fx: Record<string, unknown> = {}) => modules[id].layers({ ...resolveTheme(themeIds[0]), fx } as never, undefined) as unknown as L[];
const valid = (layers: L[]) => validateStyleMin({ version: 8, glyphs: 'https://example.org/{fontstack}/{range}.pbf', sources: Object.fromEntries(layers.filter((l) => l.source).map((l) => [l.source, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }])), layers } as never).map((e) => e.message);

describe('a layer that draws nothing has the filter false', () => {
  it('no module writes the never-true legacy filter', () => {
    const hits: string[] = [];
    for (const d of readdirSync(MODULES)) {
      const f = new URL(`${d}/index.ts`, MODULES);
      if (!existsSync(f)) continue;
      readFileSync(f, 'utf8').split('\n').forEach((line, n) => { if (/\[\s*['"]==['"]\s*,\s*1\s*,\s*0\s*\]/.test(line.replace(/\/\/.*$/, ''))) hits.push(`modules/${d}/index.ts:${n + 1}`); });
    }
    expect(hits).toEqual([]);
  });
  it('the trail starts not asked for (fx.iconKinds without hike) are off with false, and the style is valid', () => {
    const off = layersOf('activitati', { iconKinds: ['castle', 'cave'] });
    expect(off.find((l) => l.id === 'activitati-trasee')?.filter).toBe(false);
    expect(valid(off)).toEqual([]);
    const on = layersOf('activitati', { iconKinds: ['hike', 'cave'] });
    expect(on.find((l) => l.id === 'activitati-trasee')?.filter).toEqual(['==', ['get', 'kind'], 'hike']);
    expect(valid(on)).toEqual([]);
  });
  it('with no zone the halo is off with false, and the style is valid', () => {
    const layers = layersOf('trasee-tur');
    expect(layers.find((l) => l.id === 'tur-halo')?.filter).toBe(false);
    expect(valid(layers)).toEqual([]);
  });
});
